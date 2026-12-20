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

/** Route the browser half uses to read and apply the tray patch. */
export const ROUTE_TRAY = '/effort-slider/tray'

const SCRIPT = fileURLToPath(new URL('./tray-patch.mjs', import.meta.url))
const CHECK_TIMEOUT_MS = 20000
const APPLY_TIMEOUT_MS = 180000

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

/** Report the tray patch state for the desktop app. */
export async function trayStatus(config) {
  const desktop = findDesktopDir(config)
  if (desktop === undefined) {
    return { ok: true, supported: false, patched: false, error: 'desktop app not found' }
  }
  const result = await runScript(nodeBinary(desktop.appDir), ['--asar', desktop.asarPath, '--check'], CHECK_TIMEOUT_MS)
  const answer = parseAnswer(result.output)
  const patched = result.code === 0 && answer !== undefined && answer.patched === true
  return {
    ok: true,
    supported: true,
    appDir: desktop.appDir,
    patched,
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
