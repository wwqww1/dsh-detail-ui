/**
 * Generate the DSH plugin market index (format 1) for this repository.
 *
 * Usage (after committing the plugin under plugins/dsh-detail-ui):
 *   node scripts/make-index.mjs --repo https://github.com/<owner>/dsh-detail-ui
 *       [--commit <sha>] [--path plugins/dsh-detail-ui] [--author <name>]
 *       [--timestamp <unix-seconds>] [--version <x.y.z>] [--out index.json]
 *
 * Without --commit the script reads `git rev-parse HEAD`; run it in a git
 * checkout. It writes index.json at the repository root.
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function arg(name, fallback) {
  const index = process.argv.indexOf('--' + name)
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const repoUrl = arg('repo')
if (!repoUrl || !/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(repoUrl)) {
  console.error('pass --repo https://github.com/<owner>/<repo>')
  process.exit(1)
}
const pluginPath = arg('path', 'plugins/dsh-detail-ui')
const pluginDir = path.join(root, pluginPath)
if (!fs.existsSync(path.join(pluginDir, 'package.json'))) {
  console.error('plugin not found at ' + pluginDir)
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(pluginDir, 'package.json'), 'utf8'))
const commit = arg('commit', (() => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
})())
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error('no commit: pass --commit <40-char sha> (push the plugin first)')
  process.exit(1)
}

const version = arg('version', pkg.version)
const author = arg('author', repoUrl.split('/').pop())
const timestamp = Number(arg('timestamp', String(Math.floor(Date.now() / 1000))))
const owner = repoUrl.split('/')[3]
const rawBase = 'https://raw.githubusercontent.com/' + owner + '/' + repoUrl.split('/')[4] + '/main'

const index = {
  format: 1,
  title: {
    en: 'Detail UI',
    zh: '小细节UI',
  },
  description: {
    en: 'UI details for DeepSeek Harness: composer reasoning slider (Max/Ultra, Fast, Agent teamwork), a tray Restart entry, and permanent deletion of archived sessions.',
    zh: 'DSH 界面细节增强：composer 推理强度滑杆（Max/Ultra、Fast、智能体协同）、托盘「重启 DeepSeek Harness」，以及右键已存档会话永久删除。',
  },
  metadata: {
    categories: {
      'ui-enhancement': { title: { en: 'UI enhancement', zh: '界面增强' } },
    },
    labels: {
      'composer': { title: { en: 'Composer', zh: '输入框' } },
      'reasoning': { title: { en: 'Reasoning effort', zh: '推理强度' } },
      'desktop': { title: { en: 'Desktop', zh: '桌面端' } },
      'ui-panel': { title: { en: 'UI panel', zh: '界面面板' } },
    },
  },
  plugins: [
    {
      name: pkg.name,
      author,
      homepage: repoUrl + '/tree/main/' + pluginPath,
      repository: { url: repoUrl, directory: pluginPath },
      metadata: {
        category: 'ui-enhancement',
        keywords: [
          'reasoning', 'effort', 'slider', 'max', 'ultra', 'fast', 'agent team',
          'tray', 'restart', 'desktop', 'codex', 'delete session', 'archive', 'archived session',
          '推理强度', '滑杆', '托盘', '重启', '删除会话', '已存档', '小细节',
        ],
        labels: ['composer', 'reasoning', 'ui-panel', 'desktop'],
      },
      versions: [
        {
          version,
          publishTimestamp: timestamp,
          source: { type: 'git', url: repoUrl, commit, path: pluginPath },
          engines: { dsh: pkg.engines.dsh },
        },
      ],
      title: { en: 'Detail UI', zh: '小细节UI' },
      description: {
        en: 'Replaces the composer model seat with a Codex-style reasoning slider (Max/Ultra, Fast prompt switch, Agent teamwork toggle), keeps the desktop tray Restart DeepSeek Harness entry patched (including after a desktop update), and adds Delete session to archived sessions context menu.',
        zh: '把 composer 的模型位换成 Codex 风格滑杆（Max/Ultra、Fast 快速模式、智能体协同），自动补回桌面端托盘的「重启 DeepSeek Harness」项（更新覆盖后也会恢复），并可在已存档会话的右键菜单里永久删除该会话。',
      },
      icon: rawBase + '/' + pluginPath + '/icon.svg',
    },
  ],
}

const out = path.resolve(root, arg('out', 'index.json'))
fs.writeFileSync(out, JSON.stringify(index, null, 2) + '\n')
console.log('wrote ' + out)
console.log('install: plugin_manager install_bundle target=' + pkg.name + '@' + version)
