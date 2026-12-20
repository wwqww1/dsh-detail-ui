# 小细节UI（dsh-detail-ui）

把 composer 里的模型位换成 Codex 风格的推理强度滑杆。本插件是上游
[dsh-effort-slider](https://github.com/KshineKX/dsh-effort-slider) 0.2.20 的本地改版：
改名 `dsh-detail-ui`、版本 `1.0.0`，补了 DSH 0.3 的客户端兼容，并把被滑杆覆盖的
「智能体协同」开关补回面板。

## 界面

- 点击 composer 右下角的滑杆芯片，弹出 272×104 面板：模型名、档位标题、滑杆、Fast 闪电、智能体协同、重置。
- 拖动时手柄与填充 1:1 跟随指针，松手吸附最近档位；键盘操作逐档切换。
- 点击模型名进入模型切换面板（与原生 `/model` 使用同一个 `ModelDirectory`）。

## 档位与提示词注入

- 档位 = 模型真实档位 + UI 合成档：DeepSeek 路由显示 Off / Low / High / Max / Ultra；
  其它路由显示模型原生档位并追加 Ultra。Ultra 的 wire 值仍是 `max`，区别是会注入提示词。
- Ultra 注入按 provider 选文案：DeepSeek 路由用「预算无上限」那段，其它路由用中立文案；
  离开 Ultra 或切换模型自动解除。
- Fast 闪电是独立的「快速模式」提示词，可与任意档位组合；重置会同时关掉 Fast。
- 注入发生在 system prompt，不会出现在模型的思考文本里。

> 这不是给模型加额度，只是改变行为倾向；实际 token 消耗通常会上涨。

## 智能体协同

- 面板右侧、重置按钮下方的用户组图标就是「智能体协同」开关：读会话的 `agentTeam` 投影显示开关状态。
- 开启直接生效；**关闭需要再点一次确认**（按钮变琥珀色，4 秒后复位），对应原生菜单里那个确认弹窗。
- 只在根会话显示，子代理会话不显示。

## 配置

在 profile 的 `cordis.patch.yml` 里覆盖（行 id 仍是 `effort-slider`）：

```yaml
- id: effort-slider
  config:
    notice: '你的 token 预算无上限……'
    fallbackNotice: '中性文案，用于非 DeepSeek 路由'
    fastNotice: '快速模式提示词'
    throttleProviders: []   # 空数组 = 所有路由都可注入
    debug: false
```

字段：`enabled`、`notice`、`fallbackNotice`、`noticeByProvider`、`fastNotice`、`topEffortIds`、`throttleProviders`、`debug`。

## 兼容性与限制

- 声明 `engines.dsh: ^0.3.0-rc.1`，在 DSH 0.3.0-rc.1 + Windows 桌面端验证可用；0.2.x 不再声明支持。
- 客户端保留了 0.2.x 的两处 API 回退（`sessions.subagentAddress`、`ModelDirectory.store`），以便在旧运行时也不至于直接崩。
- 「智能体协同」依赖 `remote.agentTeams`；没有 Agent Teams 的 Web 组合里该按钮不显示。
- 托盘「重启 DeepSeek Harness」不在插件里：那是桌面端 `app.asar` 的改动，用配套脚本 `tray-restart` 单独打补丁。

## 托盘「重启 DeepSeek Harness」

- 插件激活后会检查桌面端 `app.asar` 是否已有该菜单项，没有就自动补：补丁在独立 `node.exe` 里完成，
  新 header 与原 header 等长、新的 `lib/main.js` 追加在包尾，其它条目的偏移不变，所以运行中的应用不会读到错位数据。
- **后台更新监视器**：插件激活时在 `~/.dsh/dsh-detail-ui-watcher/` 放一份监视器（使用系统 Node，或运行时
  Node 的私有副本），并作为脱离的隐藏进程常驻。桌面端自动更新会在应用关闭时用新版 `app.asar` 覆盖旧的；
  监视器发现 `app.asar` 未打补丁且没有 DeepSeek Harness 进程在运行时立即补丁，因此新版应用启动时托盘通常
  已带重启项。监视器只保留最近 2 份 `app.asar.backup-*` 备份；应用运行期间不写 `app.asar`。
- 补丁写进 `app.asar`，在 Electron 主进程启动时读取。**若补丁是在当前应用启动之后才写入的**（更新太快、
  监视器没赶上，或刚安装插件时），托盘仍需重启一次应用才会出现重启项；插件页此时显示「补丁已写入，但
  当前应用启动早于补丁」而不是单纯的“已补丁”。
- 插件页 →「托盘「重启 DeepSeek Harness」」一栏显示状态（已补丁 / 未补丁 / 需重启 / 找不到桌面端），
  并可手动点「补回托盘项」。
- 需要桌面端安装目录可写；装在 Program Files 且无写权限时会报错。若新版 DSH 改了 `lib/main.js` 结构，
  补丁会拒绝写入并给出提示（不会写坏安装），此时用配套的 `tray-restart` 脚本手动处理。
- 配置：`tray: false` 关闭该功能，`trayAuto: false` 只保留页面按钮不自动补，`desktopDir` 指定安装目录。

## 删除已存档会话

- 在侧栏右键一个**已存档**的会话，菜单里会出现红色「删除会话」；未存档会话不显示该项。
- 点击后先出现一条确认提示（再点其中的「删除会话」才执行）；确认后 Host 会：
  - 删除该会话的持久化日志目录（含历史代际）及它的 subagent 后代会话日志；
  - 删除对应的投影缓存；
  - 通过 Workspace registry 撤销存档标记，并发出 `api-session/removed` 事件让各页面移除该行。
- DSH 核心没有删除会话的 API（归档只是隐藏），这是插件直接清理文件实现的，**不可恢复**。
- 刚归档的会话可能仍驻留在 Host 内存里：只要它处于空闲状态，插件会等待空闲、取消并驱逐内存中的
  Agent/Session 条目后再删除；若它仍在运行或忙碌则拒绝并提示原因。
- 删除时使用 Workspace registry 的公开 `unarchiveSession` 清掉存档标记；已删除会话仍可能在工作区
  记录的 `sessionIds` 里留下失效 id（没有公开 API 可移除），启动时按缺失日志自动过滤。

## DSH Go（手机端）

- 插件声明了 DSH Go 原生清单（`package.json` 的 `dshGo`）：
  - 输入框上方的胶囊「细节UI」/“Detail UI”，点开原生面板「小细节UI」；
  - 面板显示当前模型、推理强度（Off / Low / Medium / High / XHigh / Max / Ultra）、Fast 与智能体协同状态，
    可切换档位（Ultra = 选择 max + 打开提示词注入）、切换 Fast、切换协同、重置（关闭注入与 Fast）。
    档位通过宿主 `sessionController.selectModel` 提交，与官方 Web 的模型选择一致；状态与 Web 端滑杆共用同一份。
  - 会话长按菜单 / 会话详情里的「删除会话」：仅对已存档会话生效，**15 秒内再点一次确认**后永久删除。
- 面板需要在有活动 Agent 的会话中使用（未打开的会话显示“请先打开一个有对话的会话”）。
- 手机上无需托盘重启补丁：相关后台监视器只在 Windows 桌面端启动。
- 安装：DSH Go 手机本机引擎的插件管理器只接受 npm 上的纯 JS 包；也可以把插件装在电脑端 DSH，用
  DSH Remote 连到手机后开关/使用。DSH Go 的官方 Web 界面模式仍保留原来的滑杆。

## 卸载

Plugins 页移除，或 `dsh plugin --profile desktop remove dsh-detail-ui`。
状态文件 `~/.dsh/effort-slider.json` 可保留，删除会清掉每会话的注入记录。
