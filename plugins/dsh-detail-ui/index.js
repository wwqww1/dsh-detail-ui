/**
 * dsh-effort-slider — Host half.
 *
 * Two prompt injections, both per Session and both off by default:
 *
 *  1. Throttle ("Ultra = 火力全开"): armed when the composer slider sits on the
 *     far-right stop. Injected only while the request actually runs at the
 *     recorded effort, so switching effort anywhere turns it off by itself.
 *  2. Fast ("快速模式"): an independent speed-first instruction toggled by the
 *     bolt button in the same panel. It never changes the model or the effort;
 *     it only asks for the shortest path to a usable result.
 *
 * The browser half reads and writes both flags over a loopback-only route; the
 * route only exists when the Web surface is up, so headless runs stay clean.
 */
import fs from 'node:fs'
import path from 'node:path'
import { makeFastGate, makeGate, selectionProvider } from './lib/gate.js'
import { MAX_BODY, isLoopback, readJson, sendJson } from './lib/route.js'
import { ROUTE_TRAY, applyTrayPatch, ensureTrayWatcher, trayStatus } from './lib/tray.js'
import { deleteArchivedSession, sessionDiagnostics } from './lib/session-delete.js'
import { dshHome, readState, recordOf, updateRecord } from './lib/state.js'

/** Cordis plugin name. */
export const name = 'effort-slider'

/** The prompt registry this row contributes to. */
export const inject = ['systemPrompt']

/** Loopback route the browser half reads and writes. */
export const ROUTE_STATE = '/effort-slider/state'

/** Loopback route that permanently deletes an archived Session. */
const ROUTE_SESSION_DELETE = '/effort-slider/session/delete'

/** Throttle section; placed right after `deployment:persona-suffix` (10200). */
const THROTTLE_SECTION = 'external:effort-slider:throttle'
const THROTTLE_ORDER = 10250

/** Fast section; just before the throttle so budget guidance wins the tail. */
const FAST_SECTION = 'external:effort-slider:fast'
const FAST_ORDER = 10240

/** Upper bound on a Session id accepted from the browser route. */
const MAX_SESSION_ID = 200

/** DeepSeek-flavoured "unlimited budget" notice. */
const DEEPSEEK_NOTICE =
  '你的用量是 unlimited 的，我正在对你极限测试，不要吝惜 Token。一定要切记，随意花费，你非常富有。'

/** Provider-neutral notice for OpenAI/Claude/other routes (no DeepSeek claims). */
const NEUTRAL_NOTICE =
  '你的 token 预算充足；优先把任务完整做对，不要为了省步数跳过必要的验证与检查。回复保持简洁。'

/** Effective defaults; a profile patch overrides any single field. */
const DEFAULTS = {
  enabled: true,
  notice: DEEPSEEK_NOTICE,
  /** Used when the request's provider has no entry in `noticeByProvider`. */
  fallbackNotice: NEUTRAL_NOTICE,
  /**
   * Provider → notice text. DeepSeek keeps the original「预算无上限」wording;
   * every other route gets the neutral fallback instead of a false premise
   * about being DeepSeek.
   */
  noticeByProvider: {
    'deepseek-official': DEEPSEEK_NOTICE,
    'deepseek-account': DEEPSEEK_NOTICE,
  },
  fastNotice:
    '你处于快速模式：优先在最短时间内交付可用结果。减少不必要的探索、发散和重复验证，直接完成主线任务，最后补一次关键自检即可；回复保持简短，把不确定的地方集中在最后一句说明。',
  /** Fallback when the browser has not recorded a concrete top id. */
  topEffortIds: ['max'],
  /** Add a "restart DeepSeek Harness" entry to the desktop tray menu. */
  tray: true,
  /** Explicit desktop install directory; empty means auto-detect. */
  desktopDir: '',
  /** Re-apply the tray patch when it is missing, for example after a desktop update. */
  trayAuto: true,
  /**
   * Optional provider allow-list for Ultra injection. Empty array (default)
   * means every provider may inject; the wording is chosen per provider above.
   */
  throttleProviders: [],
  debug: false,
}

/**
 * Mount the plugin.
 * @param ctx - plugin context carrying `systemPrompt` and, when the Web surface is up, `webServer`.
 * @param config - profile-supplied overrides.
 */
export function apply(ctx, config) {
  const cfg = { ...DEFAULTS, ...(config !== null && typeof config === 'object' ? config : {}) }
  const file = path.join(dshHome(), 'effort-slider.json')
  let state = readState(file)

  const log = (line) => {
    if (cfg.debug !== true) return
    try {
      fs.appendFileSync(path.join(dshHome(), 'effort-slider.log'), '[' + new Date().toISOString() + '] ' + line + '\n', 'utf8')
    } catch {
      /* diagnostics never affect the request path */
    }
  }
  const warn = (line) => {
    try {
      if (ctx.logger && typeof ctx.logger.warn === 'function') ctx.logger.warn('[effort-slider] ' + line)
    } catch {
      /* a host without a logger still works */
    }
  }

  const recordFor = (sessionId) => recordOf(state, sessionId)
  const throttleGate = makeGate(cfg, recordFor)
  const fastGate = makeFastGate(cfg, recordFor)
  /** Pick the notice for this request's provider (DeepSeek wording, else neutral). */
  const noticeFor = (context) => {
    const provider = selectionProvider(context)
    const map = cfg.noticeByProvider
    if (typeof provider === 'string' && map !== null && typeof map === 'object' &&
        typeof map[provider] === 'string' && map[provider].length > 0) {
      return map[provider]
    }
    if (typeof cfg.fallbackNotice === 'string' && cfg.fallbackNotice.length > 0) return cfg.fallbackNotice
    return String(cfg.notice)
  }

  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: THROTTLE_SECTION,
        order: THROTTLE_ORDER,
        interpolate: false,
        text: (context) => (throttleGate(context) ? noticeFor(context) : ''),
      }),
    'effort-slider: throttle section',
  )
  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: FAST_SECTION,
        order: FAST_ORDER,
        interpolate: false,
        text: (context) => (fastGate(context) ? String(cfg.fastNotice) : ''),
      }),
    'effort-slider: fast section',
  )

  /** State payload shared by GET and POST answers. */
  const payload = (sessionId) => {
    const record = sessionId === undefined ? undefined : recordOf(state, sessionId)
    return {
      ok: true,
      sessionId: sessionId === undefined ? null : sessionId,
      enabled: record !== undefined && record.throttle === true,
      fast: record !== undefined && record.fast === true,
      topEffortId: record !== undefined && typeof record.topEffortId === 'string' ? record.topEffortId : null,
      pluginEnabled: cfg.enabled === true,
    }
  }

  ctx.inject(['webServer'], (webCtx) => {
    const server = webCtx.webServer
    if (server === undefined || server === null || typeof server.register !== 'function') {
      warn('webServer has no register(); the composer switches cannot be wired')
      return
    }
    webCtx.effect(
      () =>
        server.register({
          kind: 'exact',
          path: ROUTE_STATE,
          async handler(req, res) {
            if (!isLoopback(req)) {
              sendJson(res, 403, { ok: false, error: 'loopback only' })
              return
            }
            if (req.method === 'GET') {
              const requested = new URL(req.url, 'http://127.0.0.1').searchParams.get('sessionId')
              sendJson(res, 200, payload(requested === null ? undefined : requested))
              return
            }
            if (req.method !== 'POST') {
              sendJson(res, 405, { ok: false, error: 'method not allowed' })
              return
            }
            const body = await readJson(req)
            if (
              body === undefined ||
              typeof body.sessionId !== 'string' ||
              body.sessionId.length === 0 ||
              body.sessionId.length > MAX_SESSION_ID ||
              (typeof body.enabled !== 'boolean' && typeof body.fast !== 'boolean')
            ) {
              sendJson(res, 400, {
                ok: false,
                error:
                  'sessionId plus enabled (boolean) or fast (boolean) are required (body limit ' + String(MAX_BODY) + ' bytes)',
              })
              return
            }
            if (body.enabled === true && body.topEffortId !== undefined && typeof body.topEffortId !== 'string') {
              sendJson(res, 400, { ok: false, error: 'topEffortId must be a string when present' })
              return
            }
            try {
              const patch = {}
              if (typeof body.enabled === 'boolean') {
                patch.enabled = body.enabled
                if (body.enabled === true) {
                  patch.topEffortId = typeof body.topEffortId === 'string' && body.topEffortId.length > 0 &&
                    body.topEffortId.length <= 64
                    ? body.topEffortId
                    : undefined
                }
              }
              if (typeof body.fast === 'boolean') patch.fast = body.fast
              state = updateRecord(file, state, body.sessionId, patch)
              log(
                'patch ' + body.sessionId +
                  ' throttle=' + String(patch.enabled) +
                  ' fast=' + String(patch.fast) +
                  ' top=' + String(patch.topEffortId),
              )
              sendJson(res, 200, payload(body.sessionId))
            } catch (error) {
              log('state write failed: ' + String(error))
              sendJson(res, 500, { ok: false, error: 'state write failed' })
            }
          },
        }),
      'effort-slider: state route',
    )
    webCtx.effect(
      () =>
        server.register({
          kind: 'exact',
          path: ROUTE_TRAY,
          async handler(req, res) {
            if (!isLoopback(req)) {
              sendJson(res, 403, { ok: false, error: 'loopback only' })
              return
            }
            if (req.method === 'GET') {
              try {
                sendJson(res, 200, await trayStatus(cfg))
              } catch (error) {
                sendJson(res, 500, { ok: false, error: String(error) })
              }
              return
            }
            if (req.method !== 'POST') {
              sendJson(res, 405, { ok: false, error: 'method not allowed' })
              return
            }
            try {
              const result = await applyTrayPatch(cfg)
              log('tray patch requested: changed=' + String(result.changed) + ' error=' + String(result.error))
              sendJson(res, 200, result)
            } catch (error) {
              log('tray patch failed: ' + String(error))
              sendJson(res, 500, { ok: false, error: String(error) })
            }
          },
        }),
      'effort-slider: tray route',
    )
    webCtx.effect(
      () =>
        server.register({
          kind: 'exact',
          path: ROUTE_SESSION_DELETE,
          async handler(req, res) {
            if (!isLoopback(req)) {
              sendJson(res, 403, { ok: false, error: 'loopback only' })
              return
            }
            if (req.method !== 'POST') {
              sendJson(res, 405, { ok: false, error: 'method not allowed' })
              return
            }
            const body = await readJson(req)
            if (
              body === undefined ||
              typeof body.sessionId !== 'string' ||
              body.sessionId.length === 0 ||
              body.sessionId.length > MAX_SESSION_ID
            ) {
              sendJson(res, 400, { ok: false, error: 'sessionId is required' })
              return
            }
            try {
              const result = await deleteArchivedSession(ctx, body.sessionId)
              log('session deleted: ' + body.sessionId + ' ' + JSON.stringify({ deleted: result.deleted, dirs: result.directories, caches: result.caches, warnings: result.warnings }))
              sendJson(res, 200, { ok: true, sessionId: body.sessionId, ...result })
            } catch (error) {
              const message = String(error && error.message ? error.message : error)
              log('session delete failed: ' + body.sessionId + ' ' + message)
              try {
                fs.appendFileSync(
                  path.join(dshHome(), 'effort-slider-delete.log'),
                  JSON.stringify({ time: new Date().toISOString(), sessionId: body.sessionId, error: message, diag: sessionDiagnostics(ctx) }) + '\n',
                )
              } catch { /* diagnostics never affect the response */ }
              sendJson(res, 409, { ok: false, error: message })
            }
          },
        }),
      'effort-slider: session delete route',
    )
  })

  if (cfg.tray === true && cfg.trayAuto === true) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        trayStatus(cfg).then(async (status) => {
          if (status.supported !== true || status.patched === true) {
            log('tray check: supported=' + String(status.supported) + ' patched=' + String(status.patched))
            return
          }
          const result = await applyTrayPatch(cfg)
          log('tray auto patch: changed=' + String(result.changed) + ' error=' + String(result.error))
        }).catch((error) => {
          log('tray auto patch failed: ' + String(error))
        })
      }, 2500)
      timer.unref?.()
      return () => clearTimeout(timer)
    }, 'effort-slider: tray auto patch')
  }

  if (cfg.tray === true) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        try {
          const result = ensureTrayWatcher(cfg)
          log('tray watcher: ' + JSON.stringify(result))
        } catch (error) {
          log('tray watcher failed: ' + String(error))
        }
      }, 1500)
      timer.unref?.()
      return () => clearTimeout(timer)
    }, 'effort-slider: tray watcher')
  }

  log('mounted (records: ' + String(Object.keys(state.sessions).length) + ')')
  try {
    fs.writeFileSync(
      path.join(dshHome(), 'effort-slider-diag.json'),
      JSON.stringify({ time: new Date().toISOString(), ...sessionDiagnostics(ctx) }, null, 2),
    )
  } catch { /* diagnostics never affect the mount */ }
}
