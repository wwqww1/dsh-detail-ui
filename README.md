# dsh-detail-ui

DSH（DeepSeek Harness）界面细节插件：把 composer 的模型位换成 Codex 风格的推理强度滑杆，
并内置桌面端托盘的「重启 DeepSeek Harness」补丁。

> 上游是 [KshineKX/dsh-effort-slider](https://github.com/KshineKX/dsh-effort-slider) 0.2.20（MIT）。
> 本仓库在其基础上改名 `dsh-detail-ui`、补了 DSH 0.3 兼容、加回被滑杆覆盖的「智能体协同」开关，
> 并把原本要单独打补丁的托盘项做进插件。

![preview](plugins/dsh-detail-ui/docs/preview.png)

## 功能

- **推理强度滑杆**：composer 右下角的滑杆芯片，点开是 272×104 面板（模型名、档位、滑杆、Fast、协同、重置）。
  DeepSeek 路由显示 Off / Low / High / Max / Ultra；其它路由显示原生档位并追加 Ultra。
- **Ultra = 提示词注入**：Ultra 的 wire 值仍是 `max`，区别是会往 system prompt 追加行为指导
  （DeepSeek 用「预算无上限」文案，其它 provider 用中立文案）；离开 Ultra 自动解除。
- **Fast 快速模式**：独立提示词开关，可与任意档位组合，重置时一并关闭。
- **智能体协同**：滑杆面板里补回 Agent Teams 开关（读会话 `agentTeam` 投影，关闭需二次确认）。
- **托盘「重启 DeepSeek Harness」**：插件激活后检查桌面端 `app.asar`，没有该菜单项就补上
  （等长 header + 包尾追加，不破坏运行中的应用）；Plugins → 本插件页面可看状态、一键补回，
  桌面端更新覆盖后下次启动会自动再补。

## 安装

三种方式，任选其一：

1. **插件市场索引**（推荐）：DSH 侧栏 Plugins → 发现 → 管理索引源，添加
   `git+https://github.com/wwqww1/dsh-detail-ui.git`（仓库根目录的 `index.json`），
   然后在发现页搜索 “Detail UI”。
2. **命令行（GitHub）**：
   ```bat
   "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "github:wwqww1/dsh-detail-ui#main&path:/plugins/dsh-detail-ui"
   ```
3. **npm**（如果已发布到 npm）：`dsh plugin --profile desktop add dsh-detail-ui@1.1.0`

装完刷新页面；托盘项需要在插件激活后重启一次应用才出现。

## 兼容性

- `engines.dsh: ^0.3.0-rc.1`（在 DSH 0.3.0-rc.1 + Windows 桌面端验证）。
- 0.2.x 不再声明支持；需要旧版请用上游 `dsh-effort-slider` 0.2.20。
- 托盘补丁只对 Windows 桌面端有意义；装在 Program Files 且无写权限会失败（页面会显示原因）。

## 配置

在 profile 的 `cordis.patch.yml` 里覆盖（行 id 仍是 `effort-slider`）：

```yaml
- id: effort-slider
  config:
    notice: '你的 token 预算无上限……'
    fallbackNotice: '非 DeepSeek 路由使用的中立文案'
    fastNotice: '快速模式提示词'
    throttleProviders: []   # 空数组 = 所有路由都可注入
    tray: true              # 关闭托盘补丁功能
    trayAuto: true          # false = 只保留插件页按钮，不自动补
    desktopDir: 'D:\DSH'    # 自动探测失败时指定安装目录
    debug: false
```

## 风险

- Ultra/Fast 只是往 system prompt 注入提示词，**不增加额度**，但通常会让 token 消耗上涨。
- 托盘补丁会修改桌面端 `app.asar`（自动备份为 `app.asar.backup-*`）；DSH 自动更新会覆盖它，插件会再补。
- 第三方社区改版，非 DeepSeek 官方产品。

## 许可

MIT。见 [LICENSE](LICENSE)；上游与依赖的许可见 `plugins/dsh-detail-ui/LICENSES/` 与 `NOTICE.md`。
