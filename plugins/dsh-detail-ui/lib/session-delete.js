/**
 * Permanently delete archived Sessions (and their subagent descendants).
 *
 * DSH core has no Session deletion API: the Session persistence README states
 * that logs accumulate until removed externally. This module therefore removes
 * the files and caches directly, then clears the archive marker through the
 * Workspace registry (its public `unarchiveSession`) and notifies connected
 * Clients with the forwarded `api-session/removed` event.
 */

import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { dshHome } from './state.js'

/** Current and historical Session log file names inside one Session directory. */
const LOG_FILE = /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/

/** Session ids are ASCII identifiers; reject anything path-like. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/

/** Optional Host service lookup; missing services must not throw. */
function service(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : undefined
  } catch {
    return undefined
  }
}

/**
 * Read-only snapshot used to diagnose a failed deletion.
 * @param ctx - Host context.
 * @returns archived ids, live Session ids and live Agent ids when available.
 */
export function sessionDiagnostics(ctx) {
  const out = { archived: null, live: null, agents: null }
  try {
    const registry = service(ctx, 'workspaceRegistry')
    out.archived = Array.isArray(registry && registry.archivedSessionIds) ? [...registry.archivedSessionIds] : null
  } catch (error) {
    out.archivedError = String(error && error.message ? error.message : error)
  }
  try {
    const sessions = service(ctx, 'sessions')
    out.live = sessions && typeof sessions.list === 'function' ? sessions.list().map(session => String(session.id)) : null
  } catch (error) {
    out.liveError = String(error && error.message ? error.message : error)
  }
  try {
    const agents = service(ctx, 'agents')
    out.agents = agents && typeof agents.list === 'function' ? agents.list().map(agent => String(agent.id)) : null
  } catch (error) {
    out.agentsError = String(error && error.message ? error.message : error)
  }
  return out
}

/**
 * Collect the Session and every subagent descendant whose header names it as parent.
 * @param snapshots - sessionPersistence.list() snapshots.
 * @param root - Session id to delete.
 * @returns ids in breadth-first order, root first.
 */
export function collectTree(snapshots, root) {
  const children = new Map()
  for (const snap of snapshots) {
    const header = snap && snap.header
    if (!header || typeof header.id !== 'string') continue
    if (header.origin === 'subagent' && typeof header.parentSession === 'string') {
      const list = children.get(header.parentSession) || []
      list.push(header.id)
      children.set(header.parentSession, list)
    }
  }
  const ids = []
  const seen = new Set()
  const queue = [root]
  while (queue.length > 0) {
    const id = queue.shift()
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    for (const child of children.get(id) || []) queue.push(child)
  }
  return ids
}

/**
 * Resolve the Session directories to remove from the persistence snapshots.
 * Only a directory that directly contains a Session log file is accepted.
 * @param snapshots - sessionPersistence.list() snapshots.
 * @param ids - Session ids to resolve.
 * @returns absolute directories.
 */
export function sessionDirectories(snapshots, ids) {
  const byId = new Map()
  for (const snap of snapshots) {
    if (snap && snap.header && typeof snap.header.id === 'string') byId.set(snap.header.id, snap)
  }
  const dirs = new Set()
  for (const id of ids) {
    const snap = byId.get(id)
    const location = snap && snap.location
    if (!location || location.kind !== 'jsonl' || typeof location.path !== 'string') continue
    const file = path.resolve(location.path)
    if (!LOG_FILE.test(path.basename(file))) throw new Error('unexpected session log path: ' + file)
    const dir = path.dirname(file)
    const parent = path.dirname(dir)
    if (dir === parent || parent === path.dirname(parent)) {
      throw new Error('refusing to delete a directory this close to the filesystem root: ' + dir)
    }
    dirs.add(dir)
  }
  return [...dirs]
}

/**
 * Permanently delete one archived Session and its subagent descendants.
 * @param ctx - Host context providing sessions / sessionPersistence / workspaceRegistry.
 * @param sessionId - Session id; must be archived and not live.
 * @returns what was deleted.
 */
export async function deleteArchivedSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) throw new Error('invalid session id')

  const registry = service(ctx, 'workspaceRegistry')
  const persistence = service(ctx, 'sessionPersistence')
  const sessions = service(ctx, 'sessions')
  if (registry === undefined || persistence === undefined) throw new Error('session services are unavailable')

  if (!Array.isArray(registry.archivedSessionIds) || !registry.archivedSessionIds.includes(sessionId)) {
    throw new Error('only archived sessions can be deleted')
  }

  const snapshots = await persistence.list()
  const ids = collectTree(snapshots, sessionId)
  if (!snapshots.some(snap => snap && snap.header && snap.header.id === sessionId)) {
    throw new Error('the archived session log was not found')
  }

  // DSH keeps ordinary Session agents alive for the whole Host process, so a
  // recently archived Session is still "live" in sessions.get / agents.get even
  // though it is idle. Allow those through only when idle, then evict them from
  // the Host's in-memory stores after deleting their files so listings and
  // refreshes stop returning them.
  const agents = service(ctx, 'agents')
  const liveAgents = new Map()
  const liveSessions = new Map()
  for (const id of ids) {
    const agent = agents !== undefined && typeof agents.get === 'function' ? agents.get(id) : undefined
    if (agent !== undefined) {
      if (agent.status === 'running') throw new Error('the session is still running: ' + id)
      if (typeof agent.whenIdle === 'function') {
        const idle = await Promise.race([
          Promise.resolve(agent.whenIdle()).then(() => true, () => false),
          new Promise(resolve => { const timer = setTimeout(() => resolve(false), 5000); timer.unref?.() }),
        ])
        if (idle !== true) throw new Error('the session is still busy: ' + id)
      }
      liveAgents.set(id, agent)
    }
    if (sessions !== undefined && typeof sessions.get === 'function') {
      const live = sessions.get(id)
      if (live !== undefined) liveSessions.set(id, live)
    }
  }

  const dirs = sessionDirectories(snapshots, ids)
  for (const dir of dirs) await fs.rm(dir, { recursive: true, force: true })

  // Derived projection cache, one JSON file per Session.
  const cacheDir = path.join(dshHome(), 'storages', 'session_projcache', 'sessions')
  let removedCache = 0
  for (const id of ids) {
    const file = path.join(cacheDir, id + '.json')
    if (fsSync.existsSync(file)) {
      await fs.rm(file, { force: true }).catch(() => {})
      removedCache += 1
    }
  }

  const warnings = []
  let evicted = 0
  for (const id of ids) {
    const agent = liveAgents.get(id)
    const live = liveSessions.get(id)
    if (agent === undefined && live === undefined) continue
    try {
      if (agent !== undefined && typeof agent.cancel === 'function') agent.cancel({ kind: 'disposed' }, { keepInbox: true })
    } catch (error) {
      warnings.push('cancel ' + id + ': ' + String(error && error.message ? error.message : error))
    }
    try {
      const store = agents !== undefined ? agents.store : undefined
      if (store instanceof Map) store.delete(id)
    } catch (error) {
      warnings.push('evict agent ' + id + ': ' + String(error && error.message ? error.message : error))
    }
    try {
      const store = sessions !== undefined ? sessions.store : undefined
      if (store instanceof Map) store.delete(id)
    } catch (error) {
      warnings.push('evict session ' + id + ': ' + String(error && error.message ? error.message : error))
    }
    try {
      if (agent !== undefined && typeof ctx.emit === 'function') ctx.emit('agent/disposed', { agent })
    } catch { /* lifecycle listeners are best effort */ }
    try {
      if (live !== undefined && typeof ctx.emit === 'function') ctx.emit('session/disposed', live)
    } catch { /* lifecycle listeners are best effort */ }
    evicted += 1
  }

  // Drop the archive marker through the public registry API so its in-memory
  // state and the durable workspace domain stay consistent.
  try {
    await registry.unarchiveSession(sessionId)
  } catch (error) {
    warnings.push('archive marker: ' + String(error && error.message ? error.message : error))
  }

  // Tell connected Clients to drop the Session from their list.
  try {
    if (typeof ctx.emit === 'function') ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    warnings.push('client notification: ' + String(error && error.message ? error.message : error))
  }

  return { deleted: ids.length, sessionIds: ids, directories: dirs.length, caches: removedCache, evicted, warnings }
}
