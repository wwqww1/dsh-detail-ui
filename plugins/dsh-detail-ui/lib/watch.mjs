/**
 * Background wrapper watcher for the desktop tray patch.
 *
 * DSH's auto-updater replaces resources/app.asar while the application is
 * closed and then relaunches it. The plugin Host can only patch after the new
 * Electron main has already built its tray menu, so the restart entry would be
 * missing until one more manual restart. This watcher runs detached (started by
 * the plugin Host) and re-applies the patch the moment the installer swaps in
 * an unpatched app.asar — normally before the new application process starts.
 *
 * It runs from a plain Node binary outside the installation directory (system
 * node, or a private copy of the bundled node), so it never locks files the
 * installer needs to replace.
 *
 * Usage: node watch.mjs --asar <path> [--interval 500] [--log <file>] [--plugin <dir>]
 */

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SELF = fileURLToPath(import.meta.url)
const HERE = path.dirname(SELF)
const LOCK = path.join(HERE, 'watch.lock')
const PATCH = path.join(HERE, 'tray-patch.mjs')

function arg(name, fallback) {
  const index = process.argv.indexOf('--' + name)
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const asar = path.resolve(arg('asar', ''))
const interval = Math.max(200, Number(arg('interval', '500')))
const logFile = arg('log', '')
const pluginDir = arg('plugin', '')
const force = process.argv.includes('--force')

function log(line) {
  try {
    fs.appendFileSync(logFile, '[' + new Date().toISOString() + '] ' + line + '\n')
  } catch { /* logging never stops the watcher */ }
}

if (!arg('asar', '')) {
  process.exit(2)
}

// Single instance per watcher directory.
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

try {
  const existing = Number(fs.readFileSync(LOCK, 'utf8').trim())
  if (existing && existing !== process.pid && alive(existing)) process.exit(0)
} catch { /* no lock yet */ }
fs.writeFileSync(LOCK, String(process.pid))

function releaseLock() {
  try {
    if (Number(fs.readFileSync(LOCK, 'utf8').trim()) === process.pid) fs.rmSync(LOCK, { force: true })
  } catch { /* ignore */ }
}
process.on('exit', releaseLock)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, () => process.exit(0))

/** True when the desktop shell process is currently running. */
function appRunning() {
  try {
    const out = spawnSync('tasklist.exe', ['/FI', 'IMAGENAME eq DeepSeek Harness.exe', '/NH'], {
      encoding: 'utf8', windowsHide: true, timeout: 5000,
    })
    if (out.error) return true
    return String(out.stdout || '').toLowerCase().includes('deepseek harness.exe')
  } catch {
    return true
  }
}

/** Ask the patch tool whether the archive is patched (0), needs patch (3), or is unreadable (-1). */
function check() {
  const out = spawnSync(process.execPath, [PATCH, '--asar', asar, '--check'], {
    encoding: 'utf8', windowsHide: true, timeout: 30000,
  })
  if (out.status === 0) return 'patched'
  if (out.status === 3) return 'unpatched'
  return 'invalid'
}

let lastSig = ''
let lastState = ''
let lastPatched = false
let warnedRunning = false

function tick() {
  try {
    if (pluginDir && !fs.existsSync(path.join(pluginDir, 'package.json'))) {
      log('plugin directory is gone; watcher exits')
      process.exit(0)
    }
    let stat
    try {
      stat = fs.statSync(asar)
    } catch {
      return
    }
    const sig = stat.mtimeMs + ':' + stat.size
    if (sig === lastSig && lastState === 'patched') return

    const state = check()
    if (state === 'patched') {
      if (sig !== lastSig) log('asar already patched (' + sig + ')')
      lastSig = sig
      lastState = 'patched'
      lastPatched = true
      warnedRunning = false
      return
    }
    if (state === 'invalid') {
      if (lastState !== 'invalid') log('asar is incomplete or unreadable; retrying')
      lastState = 'invalid'
      return
    }
    // needs patch
    if (!force && appRunning()) {
      if (!warnedRunning) log('asar needs patch but DeepSeek Harness is running; waiting until it exits')
      warnedRunning = true
      lastState = 'waiting'
      return
    }
    warnedRunning = false
    const result = spawnSync(process.execPath, [PATCH, '--asar', asar, '--apply'], {
      encoding: 'utf8', windowsHide: true, timeout: 180000,
    })
    const after = check()
    log('patched after update: status=' + String(result.status) + ' now=' + after + ' ' + String(result.stdout || '').trim().slice(0, 300))
    if (after === 'patched') {
      try {
        const fresh = fs.statSync(asar)
        lastSig = fresh.mtimeMs + ':' + fresh.size
      } catch { /* ignore */ }
      lastState = 'patched'
      lastPatched = true
    } else {
      lastState = 'failed'
    }
  } catch (error) {
    log('watcher error: ' + String(error && error.message ? error.message : error))
  }
}

log('watcher started pid=' + process.pid + ' asar=' + asar)
tick()
setInterval(tick, interval)
