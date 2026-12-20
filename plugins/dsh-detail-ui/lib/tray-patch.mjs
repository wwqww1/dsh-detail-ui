/**
 * Standalone asar patch tool for the desktop tray entry.
 *
 * Run by a plain `node.exe` (never in-process): Electron's asar layer intercepts
 * real paths that contain `.asar`, so the DSH host cannot rewrite the archive
 * itself.
 *
 * Modes:
 *   --check  exit 0 patched / 3 needs patch / 1 error
 *   --apply  patch in place (only when lib/main.js already holds its bytes; a
 *            same-length header plus an appended copy keeps every other entry's
 *            offset valid, so a running desktop app is not corrupted)
 *
 * Usage: node tray-patch.mjs --asar <path> --check|--apply
 */

import fs from 'node:fs'
import path from 'node:path'
import timeStamp from './tray-time.mjs'

const MARKER = 'restartApplicationFull'
const MAIN_ENTRY = '/lib/main.js'

const LOCALE_LABELS = [
  'Restart DeepSeek Harness',
  '重启 DeepSeek Harness',
  'DeepSeek Harness を再起動',
  'Reiniciar DeepSeek Harness',
  'Redémarrer DeepSeek Harness',
  'DeepSeek Harness neu starten',
  'Перезапустить DeepSeek Harness',
  'Reiniciar o DeepSeek Harness',
]

function fail(message) {
  process.stdout.write(JSON.stringify({ ok: false, error: String(message) }))
  process.exit(1)
}

function readHeader(handle, asarPath) {
  const head = Buffer.alloc(16)
  fs.readSync(handle, head, 0, 16, 0)
  const first = head.readUInt32LE(0)
  const a = head.readUInt32LE(4)
  const c = head.readUInt32LE(12)
  if (first !== 4 || c <= 0 || c > 64 * 1024 * 1024) fail('unexpected asar header in ' + asarPath)
  const json = Buffer.alloc(c)
  fs.readSync(handle, json, 0, c, 16)
  const header = JSON.parse(json.toString('utf8'))
  const pad = (4 - ((16 + c) % 4)) % 4
  const dataStart = 16 + c + pad
  if (dataStart !== 8 + a) fail('asar header framing mismatch')
  return { header, headerLength: c, dataStart }
}

function flatten(node, prefix, out) {
  for (const [name, entry] of Object.entries(node.files || {})) {
    const entryPath = prefix + '/' + name
    if (entry.files) flatten(entry, entryPath, out)
    else if (!entry.unpacked && !entry.link) out.push([entryPath, entry])
  }
}

function packedEntries(header) {
  const out = []
  flatten(header, '', out)
  return out
}

function patchMain(source) {
  if (source.includes(MARKER)) return { source, applied: [] }
  const applied = []

  const start = source.indexOf('var DesktopTray = class')
  if (start < 0) fail('DesktopTray class not found (unsupported DSH build)')
  const end = source.indexOf('//#endregion', start)
  if (end < 0) fail('DesktopTray class boundary not found')
  let region = source.slice(start, end)

  const anchor = '{ type: "separator" },'
  const quitLine = 'label: messages.quitApplication,'
  const anchorIndex = region.indexOf(anchor)
  const quitIndex = region.indexOf(quitLine)
  if (anchorIndex < 0 || quitIndex < 0 || quitIndex < anchorIndex) fail('tray menu template not found')

  const brace = region.lastIndexOf('{', quitIndex)
  const lineStart = region.lastIndexOf('\n', brace) + 1
  const indent = region.slice(lineStart, brace)
  if (indent.trim() !== '') fail('unexpected tray template indentation')

  const quitOpen = indent + '{\n' + indent + '\tlabel: messages.quitApplication,'
  const position = region.indexOf(quitOpen)
  if (position < 0) fail('tray quit item not recognised')
  const item = indent + '{\n'
    + indent + '\tlabel: messages.restartApplicationFull,\n'
    + indent + '\tclick: () => {\n'
    + indent + '\t\tthis.options.restart();\n'
    + indent + '\t}\n'
    + indent + '},\n'
  region = region.slice(0, position) + item + region.slice(position)
  source = source.slice(0, start) + region + source.slice(end)
  applied.push('tray menu item')

  const trayStart = source.indexOf('tray = new DesktopTray({')
  if (trayStart < 0) fail('DesktopTray construction not found')
  const trayEnd = source.indexOf('});', trayStart)
  if (trayEnd < 0) fail('DesktopTray construction end not found')
  let block = source.slice(trayStart, trayEnd)

  const quitActionIndex = block.indexOf('quit: () => {')
  if (quitActionIndex < 0) fail('tray quit action not found')
  const actionLineStart = block.lastIndexOf('\n', quitActionIndex) + 1
  const actionIndent = block.slice(actionLineStart, quitActionIndex)
  if (actionIndent.trim() !== '') fail('unexpected tray options indentation')

  const oldAction = 'quit: () => {\n' + actionIndent + '\tapp.quit();\n' + actionIndent + '}'
  if (!block.includes(oldAction)) fail('tray quit action body not recognised')
  const newAction = oldAction + ',\n'
    + actionIndent + 'restart: () => {\n'
    + actionIndent + '\tif (quitting) return;\n'
    + actionIndent + '\tapp.relaunch();\n'
    + actionIndent + '\tquitWithoutConfirmation();\n'
    + actionIndent + '}'
  block = block.replace(oldAction, newAction)
  source = source.slice(0, trayStart) + block + source.slice(trayEnd)
  applied.push('restart action')

  const lines = source.split('\n')
  const output = []
  let localeIndex = 0
  let added = 0
  for (const line of lines) {
    output.push(line)
    const trimmed = line.trim()
    if (trimmed.startsWith('restartApplication:') && trimmed.endsWith('",')) {
      if (localeIndex < LOCALE_LABELS.length) {
        const lineIndent = line.slice(0, line.length - line.trimStart().length)
        output.push(lineIndent + 'restartApplicationFull: "' + LOCALE_LABELS[localeIndex].replace(/"/g, '\\"') + '",')
        added += 1
      }
      localeIndex += 1
    }
  }
  if (added === 0) fail('no restartApplication locale entries found')
  applied.push(added + ' locale labels')
  return { source: output.join('\n'), applied }
}

function check(asarPath) {
  const handle = fs.openSync(asarPath, 'r')
  try {
    const { header, dataStart } = readHeader(handle, asarPath)
    const found = packedEntries(header).find(([entryPath]) => entryPath === MAIN_ENTRY)
    if (!found) fail('lib/main.js not found inside the archive')
    const buffer = Buffer.alloc(Number(found[1].size))
    fs.readSync(handle, buffer, 0, buffer.length, dataStart + Number(found[1].offset))
    return buffer.includes(MARKER)
  } finally {
    fs.closeSync(handle)
  }
}

/** Keep only the two newest app.asar backups written next to the archive. */
function pruneBackups(asarPath) {
  try {
    const dir = path.dirname(asarPath)
    const prefix = path.basename(asarPath) + '.backup-'
    const backups = fs.readdirSync(dir).filter(name => name.startsWith(prefix)).sort().reverse()
    for (const name of backups.slice(2)) {
      try { fs.rmSync(path.join(dir, name), { force: true }) } catch { /* best effort */ }
    }
  } catch { /* pruning is best effort */ }
}

function apply(asarPath) {
  const handle = fs.openSync(asarPath, 'r')
  let header
  let headerLength
  let dataStart
  let mainEntry
  let mainBuffer
  try {
    const parsed = readHeader(handle, asarPath)
    header = parsed.header
    headerLength = parsed.headerLength
    dataStart = parsed.dataStart
    const found = packedEntries(header).find(([entryPath]) => entryPath === MAIN_ENTRY)
    if (!found) fail('lib/main.js not found inside the archive')
    mainEntry = found[1]
    mainBuffer = Buffer.alloc(Number(mainEntry.size))
    fs.readSync(handle, mainBuffer, 0, mainBuffer.length, dataStart + Number(mainEntry.offset))
  } finally {
    fs.closeSync(handle)
  }

  if (mainBuffer.includes(MARKER)) return { ok: true, changed: false, patched: true }

  const { source, applied } = patchMain(mainBuffer.toString('utf8'))
  const newMain = Buffer.from(source, 'utf8')

  const entries = packedEntries(header)
  let dataLength = 0
  for (const [, entry] of entries) dataLength += Number(entry.size)
  const oldDataEnd = dataStart + dataLength
  if (fs.statSync(asarPath).size !== oldDataEnd) {
    fail('archive layout differs from the header (unexpected DSH build)')
  }

  mainEntry.size = newMain.length
  mainEntry.offset = String(dataLength)
  const json = Buffer.from(JSON.stringify(header), 'utf8')
  if (json.length > headerLength) {
    fail('header would grow; close DeepSeek Harness and use the tray patch script instead')
  }
  const padded = Buffer.concat([json, Buffer.alloc(headerLength - json.length, 0x20)])

  const backup = asarPath + '.backup-' + timeStamp()
  fs.copyFileSync(asarPath, backup)
  pruneBackups(asarPath)

  const writeHandle = fs.openSync(asarPath, 'r+')
  try {
    fs.writeSync(writeHandle, padded, 0, padded.length, 16)
    fs.writeSync(writeHandle, newMain, 0, newMain.length, oldDataEnd)
  } finally {
    fs.closeSync(writeHandle)
  }
  return { ok: true, changed: true, patched: true, backup, applied }
}

function main() {
  const args = process.argv.slice(2)
  const asarIndex = args.indexOf('--asar')
  if (asarIndex < 0 || !args[asarIndex + 1]) fail('missing --asar')
  const asarPath = args[asarIndex + 1]
  if (!fs.existsSync(asarPath)) fail('asar not found: ' + asarPath)
  if (args.includes('--check')) {
    const patched = check(asarPath)
    process.stdout.write(JSON.stringify({ ok: true, patched }))
    process.exit(patched ? 0 : 3)
  }
  if (args.includes('--apply')) {
    const result = apply(asarPath)
    process.stdout.write(JSON.stringify(result))
    process.exit(0)
  }
  fail('one of --check or --apply is required')
}

main()
