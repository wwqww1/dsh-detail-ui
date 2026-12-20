/**
 * Host-side helper for the desktop tray entry.
 *
 * The patch itself runs in a separate plain `node.exe`: Electron's asar layer
 * intercepts paths that contain `.asar`, so the DSH host cannot rewrite the
 * archive in-process.
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dshHome } from './state.js'

/** Route the browser half uses to read and apply the tray patch. */
export const ROUTE_TRAY = '/effort-slider/tray'

const SCRIPT = fileURLToPath(new URL('./tray-patch.mjs', import.meta.url))
const LIB_DIR = path.dirname(SCRIPT)
const PLUGIN_ROOT = path.dirname(LIB_DIR)
const CHECK_TIMEOUT_MS = 20000
const APPLY_TIMEOUT_MS = 180000

/** Directory holding the persistent watcher's own copies (outside the install dir). */
function watcherHome() {
  return path.join(dshHome(), 'dsh-detail-ui-watcher')
}

/** A Node binary outside the desktop install dir, so an update never fights a locked file. */
function watcherNode(appDir) {
  const systemCandidates = [
    process.env.DSH_TRAY_WATCH_NODE,
    'C:\\Program Files\\nodejs\\node.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'nodejs', 'node.exe') : undefined,
  ].filter(Boolean)
  for (const candidate of systemCandidates) {
    try { if (fs.existsSync(candidate)) return candidate } catch { /* keep looking */ }
  }
  const bundled = path.join(appDir, 'resources', 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node.exe')
  try {
    if (fs.existsSync(bundled)) {
      const dir = watcherHome()
      fs.mkdirSync(dir, { recursive: true })
      const target = path.join(dir, 'node.exe')
      let copy = true
      try { copy = fs.statSync(target).size !== fs.statSync(bundled).size } catch { /* missing */ }
      if (copy) fs.copyFileSync(bundled, target)
      return target
    }
  } catch { /* fall through */ }
  if (/node(\.exe)?$/i.test(process.execPath || '')) return process.execPath
  return undefined
}

/** Whether a PID is still alive. */
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch { return false }
}

/**
 * Ensure the detached update watcher is installed and running.
 *
 * The watcher patches app.asar as soon as the desktop updater swaps in a new
 * (unpatched) archive while the application is closed — normally before the
 * updated Electron main starts and builds its tray menu.
 */
export function ensureTrayWatcher(config) {
  try {
    const desktop = findDesktopDir(config)
    if (desktop === undefined || process.platform !== 'win32') return { started: false, error: 'desktop app not found' }
    const node = watcherNode(desktop.appDir)
    if (node === undefined) return { started: false, error: 'no Node binary available for the watcher' }
    const dir = watcherHome()
    fs.mkdirSync(dir, { recursive: true })
    for (const name of ['watch.mjs', 'tray-patch.mjs', 'tray-time.mjs']) {
      const from = path.join(LIB_DIR, name)
      const to = path.join(dir, name)
      try {
        const source = fs.readFileSync(from)
        let current
        try { current = fs.readFileSync(to) } catch { current = undefined }
        if (current === undefined || !source.equals(current)) fs.writeFileSync(to, source)
      } catch { /* keep the old copy if one exists */ }
    }
    const lock = path.join(dir, 'watch.lock')
    try {
      const pid = Number(fs.readFileSync(lock, 'utf8').trim())
      if (pid && pid !== process.pid && pidAlive(pid)) return { started: false, alreadyRunning: true }
    } catch { /* no lock */ }
    const log = path.join(dir, 'watch.log')
    const child = spawn(node, [path.join(dir, 'watch.mjs'), '--asar', desktop.asarPath, '--log', log, '--plugin', PLUGIN_ROOT], {
      detached: true, stdio: 'ignore', windowsHide: true, cwd: dir,
    })
    child.unref()
    return { started: true, pid: child.pid, log }
  } catch (error) {
    return { started: false, error: String(error && error.message ? error.message : error) }
  }
}

/** Candidate desktop install directories, most specific first. */
function candidates(config) {
  const list = []
  const add = (value) => {
    if (typeof value === 'string' && value.trim() !== '') list.push(value.trim())
  }
  add(config && config.desktopDir)
  add(process.env.DSH_DESKTOP_DIR)
  const execPath = process.execPath || ''
  const resources = execPath.toLowerCase().indexOf('\\resources\\')
  if (resources > 0) list.push(execPath.slice(0, resources))
  if (/deepseek harness\.exe$/i.test(execPath)) list.push(path.dirname(execPath))
  add('D:\\DSH')
  if (process.env.LOCALAPPDATA) add(path.join(process.env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness'))
  if (process.env.ProgramFiles) add(path.join(process.env.ProgramFiles, 'DeepSeek Harness'))
  if (process.env['ProgramFiles(x86)']) add(path.join(process.env['ProgramFiles(x86)'], 'DeepSeek Harness'))
  return list
}

/** Find the desktop install directory that owns an `app.asar`. */
export function findDesktopDir(config) {
  for (const dir of candidates(config)) {
    const asarPath = path.join(dir, 'resources', 'app.asar')
    try {
      if (fs.existsSync(asarPath)) return { appDir: dir, asarPath }
    } catch {
      /* keep looking */
    }
  }
  return undefined
}

/** A plain node binary that is not the Electron executable. */
function nodeBinary(appDir) {
  const bundled = path.join(appDir, 'resources', 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node.exe')
  if (fs.existsSync(bundled)) return bundled
  if (/node(\.exe)?$/i.test(process.execPath || '')) return process.execPath
  return process.platform === 'win32' ? 'node.exe' : 'node'
}

/** Run one patch-script command and collect its JSON answer. */
function runScript(node, args, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = ''
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    let child
    try {
      child = spawn(node, [SCRIPT, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch (error) {
      finish({ code: -1, output: '', error: String(error) })
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish({ code: -1, output: stdout, error: 'timeout' })
    }, timeoutMs)
    timer.unref?.()
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8') })
    child.on('error', (error) => { clearTimeout(timer); finish({ code: -1, output: stdout, error: String(error) }) })
    child.on('close', (code) => { clearTimeout(timer); finish({ code: typeof code === 'number' ? code : -1, output: stdout }) })
  })
}

/** Parse the script's single-line JSON answer. */
function parseAnswer(output) {
  try {
    const parsed = JSON.parse(String(output || '').trim())
    return parsed !== null && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined
  }
}

/** Run a short command and collect stdout (used for the desktop shell start time). */
function runCapture(command, args, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = ''
    let child
    try {
      child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      resolve('')
      return
    }
    const timer = setTimeout(() => { try { child.kill() } catch { /* ignore */ } resolve(stdout) }, timeoutMs)
    timer.unref?.()
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8') })
    child.on('error', () => { clearTimeout(timer); resolve('') })
    child.on('close', () => { clearTimeout(timer); resolve(stdout) })
  })
}

let shellStartCache
/**
 * Start time (ms since epoch) of the running Electron main process.
 *
 * The tray menu is built by that process at startup; the Host process may have
 * been spawned or restarted later, so the Host's own uptime is not a usable
 * proxy. Falls back to the Host start when PowerShell or the process list is
 * unavailable.
 */
async function shellStartMs() {
  if (shellStartCache !== undefined) return shellStartCache
  const fallback = Date.now() - process.uptime() * 1000
  try {
    const out = await runCapture('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      "(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Sort-Object StartTime | Select-Object -First 1).StartTime.ToFileTimeUtc()",
    ], 8000)
    const fileTime = BigInt(String(out).trim())
    if (fileTime > 0n) {
      shellStartCache = Number((fileTime - 116444736000000000n) / 10000n)
      return shellStartCache
    }
  } catch { /* fall through */ }
  return fallback
}

/** Report the tray patch state for the desktop app. */
export async function trayStatus(config) {
  const desktop = findDesktopDir(config)
  if (desktop === undefined) {
    return { ok: true, supported: false, patched: false, error: 'desktop app not found' }
  }
  const result = await runScript(nodeBinary(desktop.appDir), ['--asar', desktop.asarPath, '--check'], CHECK_TIMEOUT_MS)
  const answer = parseAnswer(result.output)
  const patched = result.code === 0 && answer !== undefined && answer.patched === true
  // The Electron main process builds the tray menu at startup. When the archive
  // was patched after this Host process started, the running shell still shows
  // the old menu; a restart is needed once for that patch to take effect.
  let pendingRestart = false
  if (patched) {
    try {
      const stat = fs.statSync(desktop.asarPath)
      const shellStart = await shellStartMs()
      pendingRestart = stat.mtimeMs > shellStart + 500
    } catch { /* ignore */ }
  }
  return {
    ok: true,
    supported: true,
    appDir: desktop.appDir,
    patched,
    pendingRestart,
    error: patched ? undefined : (result.code === 3 ? undefined : (answer && answer.error) || result.error || 'check failed'),
  }
}

/** Apply the tray patch; returns what changed. */
export async function applyTrayPatch(config) {
  const desktop = findDesktopDir(config)
  if (desktop === undefined) {
    return { ok: true, supported: false, patched: false, changed: false, error: 'desktop app not found' }
  }
  const result = await runScript(nodeBinary(desktop.appDir), ['--asar', desktop.asarPath, '--apply'], APPLY_TIMEOUT_MS)
  const answer = parseAnswer(result.output) || {}
  return {
    ok: true,
    supported: true,
    appDir: desktop.appDir,
    patched: answer.patched === true,
    changed: answer.changed === true,
    backup: typeof answer.backup === 'string' ? answer.backup : undefined,
    error: answer.ok === false ? String(answer.error || 'apply failed') : (result.code === 0 ? undefined : (result.error || 'apply failed')),
  }
}
