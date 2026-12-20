# CHANGELOG

## 1.4.0 — 本地改版

- 适配手机 DSH Go：`package.json` 新增 `dshGo` 原生清单（composer 胶囊「细节UI」、面板 `detail-ui`、
  会话菜单/详情 `session.actions`「删除会话」），Host 端通过可选的 `ctx.dshGo`（只在 DSH Go 宿主存在时注入）提供：
  - 原生面板显示当前模型 / 推理强度 / Fast / 智能体协同状态，可选择 Off/Low/Medium/High/XHigh/Max/Ultra
    （Ultra = 选 max 并开启提示词注入）、切换 Fast、切换协同、重置（关闭注入与 Fast）；改动写入同一份宿主状态，
    与 Web 端滑杆互通；调整档位走 `sessionController.selectModel`，与官方 Web 模型选择一致。
  - `session.actions`「删除会话」：仅对已存档会话生效，两次点击（15 秒内）确认后调用与 Web 端相同的
    `deleteArchivedSession`，延迟返回 toast。
- Web 端（桌面浏览器/DSH Web）行为不变；托盘自动补丁逻辑只在 Windows 桌面端生效，手机上自动跳过。

## 1.3.0 — 本地改版

- 新增后台更新监视器 `dsh-detail-ui-watcher`（脱离式隐藏进程，用安装目录外的 Node 运行）：DSH 自动更新
  替换 `app.asar` 时，监视器会在应用启动前检测到未补丁状态并自动补丁，新版应用启动时托盘即有「重启」项；
  应用运行期间不写 `app.asar`。插件激活时自动安装并启动它，监视器只保留最近 2 份 asar 备份。
- 托盘状态区分「已补丁」与「补丁已写入但当前运行的应用启动早于补丁（需重启一次）」：通过 Electron
  主进程启动时间与 `app.asar` 修改时间判断，插件页给出明确提示。
- 修复 `tray-patch.mjs` 缺少 `path` 导入导致备份清理静默失败。

## 1.2.2 — 本地改版

- 修复「刚归档的会话删除失败」：DSH 会把普通会话的 Agent 保留在内存里直到进程结束，归档后仍算 live。
  现在删除允许空闲的 live 会话：等待空闲后取消并驱逐内存中的 Agent/Session 条目，再删除日志与缓存；
  正在运行或忙碌的会话仍会拒绝，并给出具体原因。
- 删除失败时会在提示与 `~/.dsh/effort-slider-delete.log` 中记录真实错误；插件挂载时写一份
  `~/.dsh/effort-slider-diag.json`（archived / live / agents），便于排查。

## 1.2.1 — 本地改版

- 显示名称改为「小细节UI」（英文 Detail UI），描述覆盖全部功能；不再只突出推理滑杆。
- 同步发布到 GitHub（wwqww1/dsh-detail-ui）并重新生成市场索引。

## 1.2.0 — 本地改版

- 右键已存档（archived）会话 → 菜单新增「删除会话」：先弹出确认提示，确认后永久删除会话日志、
  该会话的 subagent 后代日志与投影缓存，清除存档标记并通知前端移除该行（DSH 核心本身没有删除接口）。

## 1.1.0 — 本地改版

- 改名 `dsh-detail-ui`（上游 `dsh-effort-slider` 0.2.20 的基础上）。
- DSH 0.3 客户端兼容：`sessions.subagentAddress` 回退、`ModelDirectory.store` 回退。
- 滑杆面板新增「智能体协同」开关（读 `agentTeam` 投影，关闭需二次确认）。
- 新增桌面端托盘「重启 DeepSeek Harness」：插件挂载后自动检查 `app.asar` 并补丁；
  插件页（Plugins → 本插件）有状态与「补回托盘项」按钮，用于桌面端更新覆盖后恢复。
- 显示元数据：`locale/zh.json`、`locale/en.json`、`icon.svg`、`docs/DETAIL.md`。

## 0.2.20

- Ultra 回归所有路由：任何声明了 `max` 的模型（含 GPT `low/medium/high/xhigh/max`）都在最后追加 Ultra；
  原生档位仍按 `order` 升序，适配器若自带 ultra 也不会重复。
- Ultra 注入按 provider 选文案：DeepSeek 沿用「预算无上限」，OpenAI/Claude 等改用中立文案
  （`fallbackNotice` / `noticeByProvider` 可配）；`throttleProviders` 默认空数组 = 所有路由可注入。
- Max 档恢复专属观感：琥珀色填充/标题/触发器文字，且不点 Fast 时粒子也以 68 px/s 漂移；
  Max+Fast 95 px/s，Ultra 68、Ultra+Fast 118（带 1.2s 加速段）。
- reset 同时清掉合成 Ultra 的 armed 状态；模型链接提示改为 provider 中立的「Ultra = max 档 + 提示词」。
- 测试 40 项：新增 GPT 档位顺序、非 DeepSeek 路由 Ultra、Max 颜色/粒子、按 provider 选文案的覆盖。

## 0.2.19 — 2026-11-08

- **Max 与 Ultra 拆成两档**：DeepSeek 路由在原生四档（off/low/high/max）之上合成一个 Ultra 档，
  wire 值仍是 `max`，唯一区别是 Ultra 会注入「预算无上限」提示词；同时保留**不带注入的纯 Max**。
  GPT 等路由保持原生档位（low/medium/high/xhigh/max）。
- **注入按 provider 门控**：Host gate 只对 `deepseek-official` / `deepseek-account` 注入，
  避免把「我们是 DeepSeek 公司」这段假前提发给 OpenAI/Claude 等模型；
  `throttleProviders: []` 可恢复旧的无限制行为。（0.2.20 起默认放开，文案按 provider 选）
- 滑块补齐 medium/xhigh 两档配色（青绿/紫罗兰），DeepSeek 四档显示不变。
- 测试：39 项通过（新增 Max/Ultra 拆档、provider 门控、GPT 路由等用例）。

## 0.2.18 — 2026-10-30

- reset 与 Fast 共用请求序号，迟到回复不会覆盖较新的开关意图。
- 切会话及卸载时丢弃旧会话回复，修正闭包内无效的 sessionId 自比较。
- 增加两项组件行为回归，CI 与 check 包含全部测试。
- 校正文档速度、安装示例、回退与未验证范围；不再承诺未测的性能效果。
- 保留 0.2.17 的动画参数、Host 逻辑和状态格式，未修改本机运行插件。

## 0.2.17

- Ultra+Fast 再快一点：95→118 px/s；加速段改为 1.2s easeOutBack（冲上去轻微过冲再落定），
  从 Ultra 的 68 px/s 过渡到 Ultra+Fast 时能看到明显“提速-回落”过程。
- Ultra 单独维持 68 px/s；Low/High+Fast 不变。

## 0.2.16

- Ultra 与 Ultra+Fast 再略快一点：Ultra 58.6→68 px/s（约 3.65s/圈），Ultra+Fast 82→95 px/s（约 2.6s/圈，仍为 1.4 倍），600ms 缓动过渡不变。
- Low/High+Fast 不变（120×系数）。

## 0.2.15

- Ultra+Fast 改为从 Ultra 平滑加速：Ultra 单独 58.6 px/s，Ultra+Fast 只快 1.4 倍（≈82 px/s），
  切换时 600ms 缓动过渡；撤销 0.2.13/0.2.14 的 240px/s（用户反馈明显过快）。
- Low/High+Fast 维持 120×系数（≈21.6 / 54 px/s）；Ultra 单独时长不变（约 4.23s/圈）。

## 0.2.14

- 修复 0.2.13 打包事故：发布 ZIP 里 `HANDOFF.md` 被脚本写成 0 字节；恢复完整交接文档（内容与 0.2.12 一致并更新版本/哈希）。
- 功能与 0.2.13 相同：Ultra+Fast ≈240 px/s（略快于 Codex 原版），Ultra 单独 2.75s÷0.65，Low/High+Fast 120×系数。

## 0.2.13

- Ultra+Fast 对齐 Codex 原版粒子速度并再快一点：约 240 px/s（填充宽度 ÷ 240 秒），比 0.2.12 的 90 px/s 明显更接近原版观感。
- Ultra 单独保持 0.2.10 的 2.75s÷0.65；Low/High+Fast 不变（120×系数）。

## 0.2.12

- 粒子速度回调：Ultra 与 Ultra+Fast 恢复 0.2.10 的时长（`2.75s ÷ 系数`，即约 4.23s / 2.75s），不再随 0.2.11 的通调变快。
- Low/High + Fast 改为 `填充宽度 ÷ (120 × 系数)` 的恒定 px/s（约 21.6 / 54 px/s），比 0.2.10 明显可见、又不至于像 0.2.11 那样过快。

## 0.2.11

- 修正弹层与触发器不一致：触发器档位文字/`data-effort` 现在跟随 `displayed`（含排队预览），
  排队时 aria 标注 pending，不再出现「弹层 High、触发器 Low」。
- 白点漂移速度改为按填充宽度换算恒定 px/s（320×系数）：Low+Fast 57.6px/s、High+Fast 144px/s，
  不再因为 Low 的填充窄而显得几乎不动。
- DSH 客户端把 `selectModel` 报成 `Failed to fetch`（宿主重启/连接重建）时静默重试两次，
  仍失败才清掉预览并显示错误，不再留下「界面 High、实际 Low」的中间态。

## 0.2.10

- 修复审核报告的 3 项行为问题（对应 0.2.9 的遗漏）：
  - **P1 排队保存完整选择**：回合中切换模型时，队列现在保存 `{ provider, model, reasoningEffort }`，
    回合结束后提交完整目标选择；此前后队列只存 effort，会提交成「旧模型 + 新模型默认档」。
  - **P2 reset 失败一致性**：Host 写入失败时回滚 Fast 显示并显示错误，不再出现「界面关了、Host 还开着」；
    闪电开关同样回滚，并用写入序号丢弃过期的迟到回复。
  - **P3 挂起档位保留预览**：回合中选的档位在排队期间保持预览显示，回合结束提交后才清掉，
    不再立刻跳回旧档；取消/失败/卸载/切换会话时清理队列。
- 把 Fast/Ultra 白点漂移从每帧 canvas 绘制改为**CSS 合成层跑马灯**（`transform` 动画 + 静态位图），
  主线程忙于流式渲染时依旧平滑；Ultra 爆发保留 canvas。档位速度映射不变：Low `0.18×`、High `0.45×`、
  Ultra `0.65×`、Ultra+Fast `1×`，用动画时长换算。
- 测试：新增 9 项真实组件回调的 VM/hook 行为测试（来自独立审核夹具），共 **32 项通过**。

## 0.2.9

- 修复「重置为默认」只关界面、不清 Host 状态的问题：reset 现在同时 `POST /effort-slider/state
  { fast: false }`，Host 不再继续注入「快速模式」提示词（上游的 Fast 是装饰开关，reset 只关了
  本地状态；我们把 Fast 改成真实注入后漏改了这里）。
- 修复「回合进行中不提交档位」的保护实际不生效：旧代码探测的 `sessions.turnOf / state / get /
  isRunning / running` 在 DSH 0.2.x 的 `ISessions` 里都不存在，探测恒为 false。0.2.9 改用
  `sessions.binding(id).session.getSnapshot().running`（`SessionSnapshot.running`），并让排队的
  档位用独立定时器轮询，回合真正结束后才提交——不再依赖 `disabled` 状态变化触发补交。
- 新增 3 条回归测试：reset 必须清 Host Fast、busy 探测必须读会话快照、回合中的档位必须排队补交。

## 0.2.8

- 拉大 High 与 Low 的粒子流速差：Low `0.18×`、High `0.45×`（约 2.5 倍），解决上一版
  `0.26/0.34` 差 30% 肉眼几乎感觉不到的问题；Ultra 单独 `0.65×`、Ultra+Fast `1.0×` 不变。

## 0.2.7

- Fast 模式的粒子漂移按档位微调：Low `0.26×`、High `0.34×`（比 Low 快约 30%），
  Ultra 单独 `0.65×`、Ultra+Fast `1.0×`。
- 回归测试同步锁定这三档速度系数。

## 0.2.6

- Fast 模式下的白点粒子会向左缓慢漂移：Fast-only 约 0.3 倍速，Ultra 单独 0.65 倍速，
  Ultra+Fast 1 倍速（慢于 Ultra 的流动速度）。
- 补充粒子流动的回归测试。

## 0.2.5

- 档位配色：Low 绿色、High 蓝色、Ultra 保持紫色（填充 / 标题 / 触发器档位文字都由 `data-effort` 驱动）。
- README 说明：新会话默认档位来自 DSH profile 的 `agent-default-model.reasoningEffort`，不由插件决定。

## 0.2.4

- 新增 `tools/inspect-session.mjs`：从 DSH 会话日志的 `system/message` 事件里读出每个请求实际
  渲染的 system prompt，列出哪些请求带了 Ultra / Fast 注入（seq + 时间），用于核对「注入是否真的
  到达模型」（CoT 里不会出现注入文本，这是正常的）。
- README 增加「验证注入是否真的生效」一节（会话日志 / Host 状态接口 / 行为探针三种方式）。

## 0.2.3

- 修复 Fast（闪电）与「重置为默认」两个工具提示：背景不再使用大黑塔皮肤下为透明的主题 token，
  改为不透明菜单面 + 细边框 + 阴影，文字不再浮在页面内容上。
- 补充工具提示不透明度的回归测试。

## 0.2.2

- 手柄改为不透明白色渐变实体（不再使用可能半透明的主题 token），悬停/按下改为光环反馈，不再放大越界。
- 填充与粒子两端始终 16px 圆角（不再出现「只有 Ultra 才圆润」）。
- 档位点改为实心白点（5px + 描边/投影）。
- 拖动改为连续跟手，松手才吸附最近档并提交。
- 插件自包含：上游 UI 源码移入 `vendor/`，构建不再依赖仓库外副本。
- 补充 `HANDOFF.md`、测试与许可文件。

## 0.2.1

- 修正滑轨几何：26px 手柄与滑轨同高、填充填到手柄右缘。
- 修正上一版在 `Fast` 与 Ultra 叠加时的状态同步。

## 0.2.0

- 浏览器层切换为 Codex 1:1 复刻（fork 自 bakabaicai/DSH-Codex-reasoning-effort-slider，MIT）。
- 以 `priority: -1` 替换原生 composer 模型位。
- Host 层：每会话 `{ throttle, topEffortId, fast }` 状态 + `/effort-slider/state` + 两个 system prompt 段。
- Ultra = 火力全开；Fast 从装饰改为真实注入。
- lib/state、gate、route 基于 lizilong1993/dsh-unlimited-effort（MIT）重写。

## 0.1.0

- 初版：composer 右侧「思考强度」芯片 + GPT 风格滑杆，最右档启停火力全开。
