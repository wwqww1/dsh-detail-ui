window.__ModuleLoader__.load({
  id: 'dsh-detail-ui',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useState, useEffect, useLayoutEffect, useRef, useSyncExternalStore } = React;
    const NS = 'dsh-codex-reasoning-effort-slider';
    // apply(ctx) 的 ctx 不会进入组件作用域，宿主服务通过这个模块级引用桥接。
    const sessionsRef = { current: undefined };
    // 本插件自己的 Host 半：/effort-slider/state 记录两条按会话的状态——
    // 「最右档已装填 → 注入预算无上限」和「快速模式 → 注入速度优先提示」。
    const ROUTE_STATE = '/effort-slider/state';
    const THROTTLE_EFFORT = 'max';
    function postHostState(body) {
      return fetch(ROUTE_STATE, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body)
      }).then(response => response.json()).then(payload => {
        if (!payload || payload.ok !== true) throw new Error('host rejected the switch');
        return payload;
      });
    }
    function readHostState(sessionId) {
      return fetch(ROUTE_STATE + '?sessionId=' + encodeURIComponent(sessionId), {
        headers: { accept: 'application/json' }, credentials: 'same-origin'
      }).then(response => response.json()).then(payload => payload && payload.ok === true ? payload : undefined);
    }
    function writeHostState(sessionId, enabled, topEffortId) {
      const body = { sessionId, enabled: enabled === true };
      if (enabled === true && typeof topEffortId === 'string' && topEffortId.length > 0) body.topEffortId = topEffortId;
      return postHostState(body);
    }
    function writeFastState(sessionId, fast) {
      return postHostState({ sessionId, fast: fast === true });
    }
    const zh = {
      choose: '选择模型', effort: '思考等级', fast: '快速模式', usage: '优先交付，减少发散', visual: '(注入快速提示词)',
      reset: '重置为默认', warning: '更快消耗使用额度', model: '切换模型', back: '返回',
      loading: '正在加载模型', empty: '没有可用模型', unsupported: '此模型未提供思考等级',
      retry: '重试', busy: '正在切换', failed: '切换失败', unavailable: '此会话不能切换模型',
      team: '智能体协同', teamOn: '已开启，点击关闭', teamOff: '已关闭，点击开启', teamConfirm: '再点一次确认关闭',
      trayTitle: '托盘「重启 DeepSeek Harness」', trayLoading: '检查中…',
      trayPatched: '已补丁：托盘菜单里有重启项（重启应用后生效）',
      trayMissing: '未补丁：桌面端更新可能覆盖过，点下面按钮补回',
      trayNoApp: '没找到桌面端安装目录（可用 desktopDir 配置指定）',
      trayApply: '补回托盘项', trayApplying: '处理中…',
      trayDone: '已补回，重启 DeepSeek Harness 后托盘出现重启项', trayFail: '补丁失败：',
      trayRestart: '补丁写进 app.asar，需重启应用才会出现在托盘里。',
      trayPending: '补丁已写入，但当前运行的应用启动早于补丁——重启一次应用后托盘才出现「重启 DeepSeek Harness」。之后更新由后台监视器在应用启动前自动补丁。',
      deleteSession: '删除会话', deleteConfirmPrefix: '将永久删除会话「', deleteConfirmSuffix: '」及其日志，无法恢复。点右侧「删除会话」确认。',
      deleteConfirmAction: '删除会话', deleteFailed: '删除会话失败', deleteDone: '会话已删除'
    };
    const en = {
      choose: 'Select model', effort: 'Reasoning effort', fast: 'Fast mode', usage: 'Shortest path to usable', visual: '(Injects a prompt)',
      reset: 'Reset to default', warning: 'Consumes usage quota faster', model: 'Switch model', back: 'Back',
      loading: 'Loading models', empty: 'No available models', unsupported: 'No reasoning levels for this model',
      retry: 'Retry', busy: 'Switching', failed: 'Selection failed', unavailable: 'Model selection unavailable',
      team: 'Agent teamwork', teamOn: 'On — click to turn off', teamOff: 'Off — click to turn on', teamConfirm: 'Click again to confirm off',
      trayTitle: 'Tray: Restart DeepSeek Harness', trayLoading: 'Checking…',
      trayPatched: 'Patched: the tray menu has the restart entry (after an app restart)',
      trayMissing: 'Not patched: a desktop update may have overwritten it — apply it below',
      trayNoApp: 'Desktop install directory not found (set desktopDir to point at it)',
      trayApply: 'Restore tray entry', trayApplying: 'Working…',
      trayDone: 'Restored — restart DeepSeek Harness to see it in the tray', trayFail: 'Patch failed: ',
      trayRestart: 'The patch edits app.asar, so it shows in the tray only after the app restarts.',
      trayPending: 'The patch is on disk, but the running app started before it — restart once to see "Restart DeepSeek Harness" in the tray. After that, the background watcher patches future updates before the app starts.',
      deleteSession: 'Delete session', deleteConfirmPrefix: 'Permanently delete session "', deleteConfirmSuffix: '" and its logs? This cannot be undone. Use "Delete session" to confirm.',
      deleteConfirmAction: 'Delete session', deleteFailed: 'Delete session failed', deleteDone: 'Session deleted'
    };
    const labels = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max', ultra: 'Ultra' };
    const order = ['off', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
    const styles = `
      .dsh-codex-reasoning-effort-slider-root{position:relative;display:inline-flex;font-family:var(--dsw-font-family);font-size:14px;letter-spacing:0}
      .dsh-codex-reasoning-effort-slider-root *,.dsh-codex-reasoning-effort-slider-popup *{box-sizing:border-box;corner-shape:round}
      .dsh-codex-reasoning-effort-slider-root button,.dsh-codex-reasoning-effort-slider-popup button{font:inherit;cursor:pointer;border:0}
      .dsh-codex-reasoning-effort-slider-trigger{display:inline-flex;align-items:center;gap:5px;max-width:250px;height:28px;padding:0 7px;background:transparent;color:var(--dsw-alias-label-caption);border-radius:8px;font-size:13px!important}
      .dsh-codex-reasoning-effort-slider-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dsh-codex-reasoning-effort-slider-trigger>.dsh-codex-reasoning-effort-slider-icon{transition:transform .18s ease}
      .dsh-codex-reasoning-effort-slider-trigger[aria-expanded=true]>.dsh-codex-reasoning-effort-slider-icon{transform:rotate(180deg)}
      .dsh-codex-reasoning-effort-slider-trigger[aria-busy=true]{opacity:.7}
      .dsh-codex-reasoning-effort-slider-caption{display:var(--dsh-composer-model-text-display,inline);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dsh-codex-reasoning-effort-slider-trigger.ultra .dsh-codex-reasoning-effort-slider-trigger-effort{color:#9c4ce3}
      .dsh-codex-reasoning-effort-slider-trigger-bolt{width:14px;height:16px;flex:none;fill:currentColor;stroke:currentColor;stroke-width:.7;stroke-linejoin:round;color:var(--dsw-alias-label-primary)}
      .dsh-codex-reasoning-effort-slider-compact{display:var(--dsh-composer-model-icon-display,none)}
      .dsh-codex-reasoning-effort-slider-root button:disabled,.dsh-codex-reasoning-effort-slider-popup button:disabled{cursor:default;opacity:.5}
      .dsh-codex-reasoning-effort-slider-root button:focus-visible,.dsh-codex-reasoning-effort-slider-popup button:focus-visible,.dsh-codex-reasoning-effort-slider-rail:focus-visible{outline:2px solid var(--dsw-focus-ring-color);outline-offset:2px}
      .dsh-codex-reasoning-effort-slider-popup{font-family:var(--dsw-font-family);font-size:14px;letter-spacing:0;position:fixed;bottom:var(--dsh-codex-reasoning-effort-slider-bottom,40px);left:var(--dsh-codex-reasoning-effort-slider-left,12px);width:272px;max-width:calc(100vw - 24px);height:var(--dsh-codex-reasoning-effort-slider-height,104px);max-height:calc(100vh - var(--dsh-codex-reasoning-effort-slider-bottom,40px) - 12px);padding:0;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2));border-radius:14px;box-shadow:var(--dsw-elevation-panel);backdrop-filter:var(--dsw-menu-backdrop-filter);z-index:1100;transform-origin:bottom left;transition:opacity .18s ease,transform .18s ease,height .2s cubic-bezier(.2,.8,.2,1),visibility 0s}
      .dsh-codex-reasoning-effort-slider-popup.closed{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px) scale(.98);transition-delay:0s,0s,0s,.18s}
      .dsh-codex-reasoning-effort-slider-pane{position:absolute;left:0;right:0;bottom:0;opacity:1;transform:translateY(0);transition:opacity .14s ease,transform .2s ease,visibility 0s}
      .dsh-codex-reasoning-effort-slider-pane.hidden{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px);transition-delay:0s,0s,.14s}
      .dsh-codex-reasoning-effort-slider-main{height:104px}
      .dsh-codex-reasoning-effort-slider-icon{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
      .dsh-codex-reasoning-effort-slider-small{width:14px;height:14px}
      .dsh-codex-reasoning-effort-slider-tool{position:absolute;top:7px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;padding:0;background:transparent;border-radius:8px;color:var(--dsw-alias-label-caption)}
      .dsh-codex-reasoning-effort-slider-tool:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dsh-codex-reasoning-effort-slider-fast{left:7px}.dsh-codex-reasoning-effort-slider-reset{right:7px}.dsh-codex-reasoning-effort-slider-team{right:7px;top:36px}
      .dsh-codex-reasoning-effort-slider-tool>.dsh-codex-reasoning-effort-slider-icon{width:16px;height:16px}
      .dsh-codex-reasoning-effort-slider-fast.active{color:#3988f6}.dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-fast.active{color:#9b48eb}.dsh-codex-reasoning-effort-slider-team.active{color:#22c55e}.dsh-codex-reasoning-effort-slider-team.confirm{color:#f59e0b}
      .dsh-codex-reasoning-effort-slider-bolt{width:15px;height:17px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round}
      .dsh-codex-reasoning-effort-slider-fast.active .dsh-codex-reasoning-effort-slider-bolt{fill:currentColor;stroke-width:.7}
      .dsh-codex-reasoning-effort-slider-model-link{position:absolute;left:43px;right:43px;top:8px;height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px 4px;background:transparent;border-radius:5px;transition:opacity .2s ease}
      .dsh-codex-reasoning-effort-slider-model-link:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dsh-codex-reasoning-effort-slider-heading{display:flex;gap:3px;justify-content:center;align-items:center;max-width:100%;height:20px;color:#3989e9;font-size:14px;line-height:20px}
      .dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-heading{color:#9c4ce3}
      .dsh-codex-reasoning-effort-slider-heading .dsh-codex-reasoning-effort-slider-icon{width:10px;height:10px;color:var(--dsw-alias-label-caption)}
      .dsh-codex-reasoning-effort-slider-model{display:block;max-width:100%;height:18px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dsh-codex-reasoning-effort-slider-tool,.dsh-codex-reasoning-effort-slider-warning{transition:opacity .2s ease}
      .dsh-codex-reasoning-effort-slider-warning{position:absolute;left:29px;right:29px;top:20px;text-align:center;line-height:18px;font-size:13px;opacity:0;pointer-events:none}
      .dsh-codex-reasoning-effort-slider-warning span{display:inline-block;background:linear-gradient(90deg,#a965dd 0%,#a965dd 42%,#653780 50%,#a965dd 58%,#a965dd 100%);background-size:300% 100%;background-position:0% 0;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
      .dsh-codex-reasoning-effort-slider-popup.message .dsh-codex-reasoning-effort-slider-model-link,.dsh-codex-reasoning-effort-slider-popup.message .dsh-codex-reasoning-effort-slider-tool{opacity:0;pointer-events:none}
      .dsh-codex-reasoning-effort-slider-popup.message .dsh-codex-reasoning-effort-slider-warning{opacity:1}
      .dsh-codex-reasoning-effort-slider-popup.message .dsh-codex-reasoning-effort-slider-warning span{animation:dsh-codex-reasoning-effort-slider-sweep 1.1s linear .2s 1 both}
      @keyframes dsh-codex-reasoning-effort-slider-sweep{from{background-position:100% 0}to{background-position:0% 0}}
      .dsh-codex-reasoning-effort-slider-rail{position:absolute;left:12px;right:12px;top:65px;height:26px;border-radius:16px;background:var(--dsw-alias-border-l2);touch-action:none;cursor:grab}
      .dsh-codex-reasoning-effort-slider-rail.dragging{cursor:grabbing}.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-fill,.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob,.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-dot{transition:none}
      /* 填充色块只保留左端圆角，右端直角：一直伸到手柄正下方，不与手柄拼出两个圆角接缝 */
      .dsh-codex-reasoning-effort-slider-fill,.dsh-codex-reasoning-effort-slider-sparks{position:absolute;inset:0 auto 0 0;width:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-pos,0) + 26px);border-radius:16px;overflow:hidden;pointer-events:none;transition:width .18s cubic-bezier(.2,.8,.2,1)}
      .dsh-codex-reasoning-effort-slider-fill{background:#3988f6;overflow:hidden}.dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-fill,.dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-sparks{border-radius:16px}.dsh-codex-reasoning-effort-slider-rail[data-effort="low"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#34d399 0%,#22c55e 100%)}.dsh-codex-reasoning-effort-slider-rail[data-effort="medium"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#2dd4bf 0%,#0d9488 100%)}.dsh-codex-reasoning-effort-slider-rail[data-effort="high"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#60a5fa 0%,#3988f6 100%)}.dsh-codex-reasoning-effort-slider-rail[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#a78bfa 0%,#7c3aed 100%)}.dsh-codex-reasoning-effort-slider-popup[data-effort="low"] .dsh-codex-reasoning-effort-slider-heading{color:#22c55e}.dsh-codex-reasoning-effort-slider-popup[data-effort="medium"] .dsh-codex-reasoning-effort-slider-heading{color:#0d9488}.dsh-codex-reasoning-effort-slider-popup[data-effort="high"] .dsh-codex-reasoning-effort-slider-heading{color:#3989e9}.dsh-codex-reasoning-effort-slider-popup[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-heading{color:#7c3aed}.dsh-codex-reasoning-effort-slider-trigger[data-effort="low"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#22c55e}.dsh-codex-reasoning-effort-slider-trigger[data-effort="medium"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#0d9488}.dsh-codex-reasoning-effort-slider-trigger[data-effort="high"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#3989e9}.dsh-codex-reasoning-effort-slider-trigger[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#7c3aed}
      /* 手柄宽度 30，15px 刚好压到第一格；Off 档再压掉这半格，左端不留蓝色残影 */
      .dsh-codex-reasoning-effort-slider-rail[data-effort="off"] .dsh-codex-reasoning-effort-slider-fill{width:0;opacity:0}
      /* 运行中（runActive）思考档位被钉在本次回合的请求上，此时立刻提交会让已保存的历史与请求档位错配 */
      .dsh-codex-reasoning-effort-slider-rail[data-locked]{cursor:not-allowed}
      .dsh-codex-reasoning-effort-slider-popup.locked .dsh-codex-reasoning-effort-slider-knob{cursor:not-allowed}
      .dsh-codex-reasoning-effort-slider-fill:after{content:"";position:absolute;inset:-12px -24px;border-radius:28px;background:linear-gradient(95deg,#3065de 0%,#7757ee 32%,#b052f1 53%,#7d42e7 76%,#5631d0 100%);filter:blur(5px);opacity:0;mask-image:linear-gradient(90deg,transparent 0%,#000 22%,#000 78%,transparent 100%);-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 22%,#000 78%,transparent 100%);transform:translateX(42%);transform-origin:right center;transition:transform 1.8s cubic-bezier(.16,1,.3,1),opacity 1.25s ease,filter 1.8s ease}
      .dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-fill:after{opacity:.9;transform:translateX(0)}
      .dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-fill:before{content:"";position:absolute;inset:-10px -40px;background:linear-gradient(100deg,transparent 18%,#ffffff08 35%,#ffffff30 48%,#ffffff06 66%,transparent 84%);animation:dsh-codex-reasoning-effort-slider-shimmer 4.5s ease-in-out infinite alternate;z-index:1}
      @keyframes dsh-codex-reasoning-effort-slider-colorflow{from{background-position:0 0}to{background-position:100% 0}}
      @keyframes dsh-codex-reasoning-effort-slider-shimmer{from{transform:translateX(-45%)}to{transform:translateX(45%)}}
      .dsh-codex-reasoning-effort-slider-dot{position:absolute;top:10.5px;left:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-tick) + 13px);width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:#f5f6f8;box-shadow:0 0 0 1px rgba(0,0,0,.14),0 1px 2px rgba(0,0,0,.22);pointer-events:none;transition:opacity .18s ease .22s,transform .14s ease}
      .dsh-codex-reasoning-effort-slider-dot.passed{background:#ffffff;opacity:.98}.dsh-codex-reasoning-effort-slider-dot.hovered{transform:scale(1.75)}
      .dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-dot,.dsh-codex-reasoning-effort-slider-popup.fast-mode .dsh-codex-reasoning-effort-slider-dot.covered{opacity:0;transition-delay:0s}
      .dsh-codex-reasoning-effort-slider-sparks{opacity:0;transition:width .18s cubic-bezier(.2,.8,.2,1),opacity .25s ease}
      .dsh-codex-reasoning-effort-slider-popup.fast-mode .dsh-codex-reasoning-effort-slider-sparks{opacity:1;transition-delay:0s,.18s}
      .dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-sparks{opacity:1}
      .dsh-codex-reasoning-effort-slider-popup[data-effort="max"] .dsh-codex-reasoning-effort-slider-sparks{opacity:1}
      .dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#fbbf24 0%,#f97316 100%)}
      .dsh-codex-reasoning-effort-slider-popup[data-effort="max"] .dsh-codex-reasoning-effort-slider-heading{color:#f59e0b}
      .dsh-codex-reasoning-effort-slider-trigger[data-effort="max"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#f59e0b}
      .dsh-codex-reasoning-effort-slider-sparks-track{position:absolute;inset:0;display:flex;width:200%;height:26px;will-change:transform;animation:dsh-codex-reasoning-effort-slider-sparkdrift var(--dsh-codex-reasoning-effort-slider-spark-duration,2.75s) linear infinite}
      .dsh-codex-reasoning-effort-slider-particles{display:block;flex:0 0 50%;width:50%;height:26px}
      @keyframes dsh-codex-reasoning-effort-slider-sparkdrift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
      .dsh-codex-reasoning-effort-slider-knob{position:absolute;z-index:2;left:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-pos,0));top:0;width:26px;height:26px;border-radius:50%;background:linear-gradient(180deg,#ffffff 0%,#eef0f3 100%);box-shadow:0 1px 3px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.9);border:1px solid rgba(0,0,0,.22);pointer-events:auto;cursor:grab;transform:scale(1);transition:left .18s cubic-bezier(.2,.8,.2,1),transform .14s ease}
      .dsh-codex-reasoning-effort-slider-knob:hover,.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob{transform:none;box-shadow:0 1px 3px rgba(0,0,0,.35),0 0 0 3px rgba(255,255,255,.22)}
      .dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob{cursor:grabbing}
      .dsh-codex-reasoning-effort-slider-burst{position:absolute;left:calc(100% - 39px);top:-13px;width:52px;height:52px;pointer-events:none;z-index:4}
      .dsh-codex-reasoning-effort-slider-tooltip{position:absolute;bottom:calc(100% + 4px);padding:6px 9px;white-space:nowrap;background:var(--dsw-specific-menu,#24262d);box-shadow:0 8px 24px rgba(0,0,0,.45);border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.14));border-radius:8px;font-size:12px;line-height:18px;text-align:center;color:var(--dsw-alias-label-primary);opacity:0;pointer-events:none;transition:opacity .12s;z-index:130}
      .dsh-codex-reasoning-effort-slider-tooltip span{color:var(--dsw-alias-label-secondary)}
      .dsh-codex-reasoning-effort-slider-fast .dsh-codex-reasoning-effort-slider-tooltip span{display:block}
      .dsh-codex-reasoning-effort-slider-fast .dsh-codex-reasoning-effort-slider-tooltip span:first-child{color:var(--dsw-alias-label-primary)}
      .dsh-codex-reasoning-effort-slider-fast .dsh-codex-reasoning-effort-slider-tooltip{left:50%;transform:translateX(-50%)}.dsh-codex-reasoning-effort-slider-reset .dsh-codex-reasoning-effort-slider-tooltip{right:-15px}
      .dsh-codex-reasoning-effort-slider-team .dsh-codex-reasoning-effort-slider-tooltip{right:-15px}.dsh-codex-reasoning-effort-slider-team .dsh-codex-reasoning-effort-slider-tooltip span{display:block}.dsh-codex-reasoning-effort-slider-team .dsh-codex-reasoning-effort-slider-tooltip span:first-child{color:var(--dsw-alias-label-primary)}
      .dsh-codex-reasoning-effort-slider-tool:hover .dsh-codex-reasoning-effort-slider-tooltip,.dsh-codex-reasoning-effort-slider-tool:focus-visible .dsh-codex-reasoning-effort-slider-tooltip{opacity:1}
      .dsh-codex-reasoning-effort-slider-models{height:100%;padding:5px;overflow:auto;overscroll-behavior:contain}
      .dsh-codex-reasoning-effort-slider-menu-title{display:flex;align-items:center;justify-content:space-between;height:24px;padding:0 8px;color:var(--dsw-alias-label-caption);font-size:12px}
      .dsh-codex-reasoning-effort-slider-menu-back{display:flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border-radius:5px;background:transparent;color:inherit}
      .dsh-codex-reasoning-effort-slider-menu-back:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dsh-codex-reasoning-effort-slider-group{height:22px;padding:3px 8px;color:var(--dsw-alias-label-secondary);font-size:11px}
      .dsh-codex-reasoning-effort-slider-option{width:100%;height:30px;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding:0 8px;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font-size:13px!important}
      .dsh-codex-reasoning-effort-slider-option:hover,.dsh-codex-reasoning-effort-slider-option:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
      .dsh-codex-reasoning-effort-slider-option-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:19px}
      .dsh-codex-reasoning-effort-slider-status{padding:8px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
      .dsh-codex-reasoning-effort-slider-error{position:absolute;top:7px;left:37px;right:37px;display:flex;align-items:center;gap:4px;padding:3px 5px;max-height:48px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-state-error-primary);border-radius:5px;z-index:5}
      .dsh-codex-reasoning-effort-slider-error-text{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
      .dsh-codex-reasoning-effort-slider-sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
      .dsh-codex-reasoning-effort-slider-noeffort{position:absolute;top:65px;left:12px;right:12px;text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .dsh-codex-reasoning-effort-slider-tray{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin:8px 0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px}
      .dsh-codex-reasoning-effort-slider-tray-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
      .dsh-codex-reasoning-effort-slider-tray-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .dsh-codex-reasoning-effort-slider-tray-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-caption)}
      .dsh-codex-reasoning-effort-slider-tray-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-caption)}
      .dsh-codex-reasoning-effort-slider-tray-button{height:28px;padding:0 12px;border-radius:7px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:12px}
      .dsh-codex-reasoning-effort-slider-tray-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-pressed,var(--dsw-alias-interactive-bg-hover))}
    `;
    const particleSeeds = [[17,15],[20,12],[28,18],[48,21],[69,23],[95,15],[112,20],
      [134,15],[138,24],[150,9],[165,20],[177,10],[190,22],[198,26],[217,15],
      [237,18],[254,12],[275,24],[290,14],[315,20]];
    function icon(name, small = false) {
      const paths = {
        chevron: 'm9 18 6-6-6-6', down: 'm6 9 6 6 6-6',
        reset: 'M3 11a9 9 0 1 1 2.6 7M3 4v7h7',
        check: 'm20 6-11 11-5-5', back: 'm15 18-6-6 6-6',
        model: 'M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
        team: 'M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'
      };
      return h('svg', { className: `dsh-codex-reasoning-effort-slider-icon${small ? ' dsh-codex-reasoning-effort-slider-small' : ''}`, viewBox: '0 0 24 24', 'aria-hidden': true },
        h('path', { d: paths[name] || paths.model }));
    }
    // 插件页（Plugins → 本插件详情）：托盘「重启」项的补丁状态与一键补回。
    const ROUTE_TRAY = '/effort-slider/tray';
    function readTrayState() {
      return fetch(ROUTE_TRAY, { headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(response => response.json())
        .then(payload => (payload && payload.ok === true ? payload : { ok: false }))
        .catch(() => ({ ok: false }));
    }
    function requestTrayPatch() {
      return fetch(ROUTE_TRAY, { method: 'POST', headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(response => response.json())
        .then(payload => (payload && payload.ok === true ? payload : { ok: false }))
        .catch(() => ({ ok: false }));
    }
    // 右键已存档会话 → 删除会话：由 Host 清除日志/缓存并撤销存档标记。
    const ROUTE_SESSION_DELETE = '/effort-slider/session/delete';
    function requestSessionDelete(sessionId) {
      return fetch(ROUTE_SESSION_DELETE, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ sessionId })
      }).then(response => response.json().catch(() => null)).then(payload => {
        if (!payload || payload.ok !== true) {
          throw new Error((payload && payload.error) || 'delete failed');
        }
        return payload;
      });
    }
    function TrayPanel({ view, t }) {
      const [tray, setTray] = useState(null);
      const [busy, setBusy] = useState(false);
      const [note, setNote] = useState('');
      useEffect(() => {
        if (view !== 'page') return undefined;
        let alive = true;
        readTrayState().then(next => { if (alive) setTray(next); });
        return () => { alive = false; };
      }, [view]);
      if (view !== 'page') return null;
      const supported = tray !== null && tray.supported === true;
      const patched = tray !== null && tray.patched === true;
      const pending = tray !== null && tray.pendingRestart === true;
      const status = tray === null
        ? t('trayLoading')
        : supported ? (patched ? (pending ? t('trayPending') : t('trayPatched')) : t('trayMissing')) : t('trayNoApp');
      const onClick = () => {
        if (busy) return;
        setBusy(true);
        setNote('');
        requestTrayPatch().then(result => {
          if (result.supported === true) setTray(result);
          setNote(result.error ? t('trayFail') + ' ' + result.error : (result.changed ? t('trayDone') : t('trayPatched')));
        }).finally(() => setBusy(false));
      };
      return h('div', { className: 'dsh-codex-reasoning-effort-slider-tray' },
        h('div', { className: 'dsh-codex-reasoning-effort-slider-tray-title' }, t('trayTitle')),
        h('div', { className: 'dsh-codex-reasoning-effort-slider-tray-status' }, status),
        note ? h('div', { className: 'dsh-codex-reasoning-effort-slider-tray-note' }, note) : null,
        h('button', {
          className: 'dsh-codex-reasoning-effort-slider-tray-button',
          disabled: busy || !supported || patched,
          onClick
        }, busy ? t('trayApplying') : t('trayApply')),
        h('div', { className: 'dsh-codex-reasoning-effort-slider-tray-hint' }, t('trayRestart')));
    }
    function Selector({ directory, load, select, available, locked, sessionId, t, useProjection, setTeam }) {
      const state = useSyncExternalStore(fn => directory.subscribe(fn), () => directory.getSnapshot());
      const [open, setOpen] = useState(false);
      const [present, setPresent] = useState(false);
      const [pane, setPane] = useState('effort');
      const [fast, setFast] = useState(false);
      const [preview, setPreview] = useState(null);
      const [hovered, setHovered] = useState(-1);
      const [dragging, setDragging] = useState(false);
      const [dragPos, setDragPos] = useState(null);
      const [message, setMessage] = useState(false);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);
      // Ultra 是 UI 合成档：wire 值仍是 max，armed 决定 Host 是否注入预算提示词。
      const [armed, setArmed] = useState(false);
      // 智能体协同（Agent Teams）：本插件 shadow 了原生模型位，原来在那里的 Team 开关在这里补回。
      const agentTeam = useProjection('agentTeam');
      const [teamPending, setTeamPending] = useState(false);
      const [teamConfirm, setTeamConfirm] = useState(false);
      const rootRef = useRef(null), popupRef = useRef(null), railRef = useRef(null);
      const canvasRef = useRef(null), burstRef = useRef(null), triggerRef = useRef(null), trackRef = useRef(null);
      const previewRef = useRef(null), dragRef = useRef(false), dragPointerRef = useRef(null), mountedRef = useRef(true);
      const busyRef = useRef(false);
      const lockedRef = useRef(false);
      const pendingRef = useRef(null);
      const deferTimerRef = useRef(null);
      const retryRef = useRef(0);
      const fastWriteSeqRef = useRef(0);
      const timersRef = useRef([]);
      const latest = useRef({});
      const hostRef = useRef(undefined);
      const syncThrottleRef = useRef(() => {});
      const selection = state.pending || state.current;
      const group = state.groups.find(g => g.id === selection?.provider);
      const model = group?.models.find(m => m.id === selection?.model);
      const efforts = (model?.reasoning?.efforts || []).filter(e => order.includes(e.id) && e.id !== 'ultra')
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      // Ultra = max 之上的合成档（wire 仍是 max）：任何声明了 max 的路由都显示 Ultra。
      // 注入哪些文案由 Host 按 provider 选择（DeepSeek 用预算无上限，其余用中立文案）。
      const ultraCapable = efforts.some(e => e.id === 'max');
      if (ultraCapable) efforts.push({ id: 'ultra', name: 'Ultra' });
      const savedEffort = selection?.reasoningEffort || model?.reasoning?.defaultEffort;
      const armedUltra = ultraCapable && armed === true && savedEffort === 'max';
      const displayed = preview || (armedUltra ? 'ultra' : savedEffort);
      const index = Math.max(0, efforts.findIndex(e => e.id === displayed));
      const fraction = efforts.length > 1 ? index / (efforts.length - 1) : 0;
      const ultra = displayed === 'ultra';
      const modelName = model?.name || selection?.model || t('choose');
      // 回合进行中宿主会把 reasoningEffort 钉在本次 prompt 上；这时提交新档位会让已保存的
      // thinking 块与随后请求的档位不匹配，API 会拒掉整段历史（content[].thinking 必须原样回传）。
      // 注意：ModelDirectory 的快照里没有运行状态字段，必须向 sessions 服务实时查询。
      const running = Boolean(locked || state.pending);
      const disabled = Boolean(locked || !available || running);
      const motion = useRef({ speed: 0, from: 0, target: 0, changedAt: 0, travel: 0, burst: 0 });
      latest.current = { open: present, fast, ultra, pane, disabled, effort: displayed, position: fraction, sessionId };

      const teamEnabled = agentTeam?.enabled === true;
      const teamVisible = available !== false && agentTeam !== undefined && typeof setTeam === 'function';
      // 关闭 Team 需要二次确认：原生菜单用独立确认弹窗，这里用同一按钮的两步确认，4 秒后复位。
      function toggleTeam() {
        if (teamPending || !teamVisible) return;
        if (teamEnabled && !teamConfirm) {
          setTeamConfirm(true);
          setTimeout(() => { if (mountedRef.current) setTeamConfirm(false); }, 4000);
          return;
        }
        setTeamConfirm(false);
        const target = !teamEnabled;
        setTeamPending(true);
        Promise.resolve().then(() => setTeam(target)).then(failure => {
          if (failure) setError(String(failure));
        }).catch(err => {
          setError(String(err && err.message ? err.message : err));
        }).finally(() => {
          if (mountedRef.current) setTeamPending(false);
        });
      }

      // 「最右档 = 火力全开」：effort 为 max 时让 Host 注入预算无上限，离开 max 立刻解除。
      // 快速模式是独立开关：Host 端另有一段「速度优先」提示，可与任意档位组合。
      // 两者都按 live selection / Host 记录对账，所以从 /model 命令弹窗改档也能保持一致。
      function syncThrottle(want) {
        if (!sessionId) return;
        const desired = want === true;
        const host = hostRef.current;
        if (host !== undefined && host.enabled === desired) return;
        hostRef.current = { ...host, enabled: desired, topEffortId: desired ? THROTTLE_EFFORT : host ? host.topEffortId : undefined };
        writeHostState(sessionId, desired, desired ? THROTTLE_EFFORT : undefined).then(payload => {
          hostRef.current = { ...hostRef.current, enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined };
          setArmed(payload.enabled === true);
        }).catch(() => { hostRef.current = host; });
      }
      syncThrottleRef.current = syncThrottle;
      useEffect(() => {
        if (!sessionId) return undefined;
        let alive = true;
        readHostState(sessionId).then(payload => {
          if (!alive || !payload) return;
          hostRef.current = { enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined, fast: payload.fast === true };
          setFast(payload.fast === true);
          setArmed(payload.enabled === true);
        }).catch(() => {});
        return () => { alive = false; };
      }, [sessionId]);
      // 注入只在「DeepSeek 路由 + 选中 max + 本会话 armed」时装填；选 Max/更低档、
      // 或切到非 DeepSeek 模型都会自动解除。
      useEffect(() => {
        syncThrottleRef.current(armed === true && savedEffort === 'max' && ultraCapable);
      }, [armed, savedEffort, ultraCapable, sessionId]);
      useEffect(() => {
        if (!ultraCapable && armed === true) setArmed(false);
      }, [ultraCapable, armed]);

      // 运行中被挂起的操作：等回合结束再补提交，而不是直接丢掉用户的意图。
      useEffect(() => {
        if (disabled || !pendingRef.current) return;
        scheduleDeferredCommit();
      }, [disabled]);

      useEffect(() => {
        if (available) load();
      }, [available, load]);
      useEffect(() => () => {
        stopDeferTimer();
        pendingRef.current = null;
        fastWriteSeqRef.current += 1;
      }, [sessionId]);
      useLayoutEffect(() => {
        if (open) {
          setPresent(true);
          return;
        }
        const timer = setTimeout(() => setPresent(false), 180);
        return () => clearTimeout(timer);
      }, [open]);
      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
          timersRef.current.forEach(clearTimeout);
          stopDeferTimer();
          pendingRef.current = null;
        };
      }, []);
      function enterUltra() {
        timersRef.current.forEach(clearTimeout);
        setMessage(true);
        timersRef.current = [
          setTimeout(() => { motion.current.burst = performance.now(); }, 220),
          setTimeout(() => { if (mountedRef.current) setMessage(false); }, 1800)
        ];
      }
      function showEffort(id) {
        const before = previewRef.current || savedEffort;
        previewRef.current = id;
        setPreview(id);
        if (id === 'ultra' && before !== 'ultra') enterUltra();
        else if (id !== 'ultra') {
          timersRef.current.forEach(clearTimeout);
          motion.current.burst = 0;
          setMessage(false);
        }
      }
      // 向 sessions 服务实时询问该会话是否有进行中的回合。
      // ctx 只存在于 apply(ctx) 作用域，组件内拿不到，因此由模块级 sessionsRef 注入。
      async function sessionBusy() {
        const probe = sessionsRef.current;
        const key = sessionId;
        if (!probe || key === undefined) return false;
        try {
          // DSH 0.2.x 的 ISessions 没有 turnOf/state/isRunning；真实运行状态在
          // binding(id).session（SessionFace = ISession & ObservableSnapshot<SessionSnapshot>）里。
          if (typeof probe.binding === 'function') {
            const bound = probe.binding(key);
            const face = bound && bound.session;
            const snapshot = face && typeof face.getSnapshot === 'function' ? face.getSnapshot() : undefined;
            if (snapshot !== undefined && typeof snapshot.running === 'boolean') return snapshot.running;
          }
          if (typeof probe.turnOf === 'function') return Boolean(probe.turnOf(key));
          if (typeof probe.state === 'function') return Boolean(probe.state(key)?.turn);
          if (typeof probe.get === 'function') return Boolean(probe.get(key)?.turn);
          if (typeof probe.isRunning === 'function') return Boolean(probe.isRunning(key));
          if (typeof probe.running === 'function') return Boolean(probe.running(key));
        } catch { return false; }
        return false;
      }
      function stopDeferTimer() {
        if (deferTimerRef.current !== null) { clearInterval(deferTimerRef.current); deferTimerRef.current = null; }
      }
      // 回合进行中只记住完整目标选择（provider/model/effort）；只存 effort 会丢模型。
      function scheduleDeferredCommit() {
        if (deferTimerRef.current !== null) return;
        deferTimerRef.current = setInterval(async () => {
          const target = pendingRef.current;
          if (!target) { stopDeferTimer(); return; }
          if (busyRef.current) return;
          if (await sessionBusy()) return;
          if (pendingRef.current !== target) return;
          pendingRef.current = null;
          stopDeferTimer();
          lockedRef.current = true;
          void commit(target);
        }, 1200);
      }
      async function commit(next) {
        if (!next) return;
        if (busyRef.current) return;
        if (disabled) { pendingRef.current = next; scheduleDeferredCommit(); return; }
        busyRef.current = true;
        setBusy(true);
        setError('');
        let queued = false;
        try {
          // 走到这里才发现回合已经开始：完整保留目标选择，等回合结束再提交。
          if (await sessionBusy()) {
            queued = true;
            pendingRef.current = next;
            scheduleDeferredCommit();
            return;
          }
          const result = await select(next);
          if (result && !result.ok) throw new Error(result.error?.message || t('failed'));
          if (result === undefined) throw new Error(t('unavailable'));
          retryRef.current = 0;
          if (pendingRef.current === next) pendingRef.current = null;
        } catch (cause) {
          const message = String(cause && cause.message || '');
          // 宿主重启/连接重建时，DSH 客户端会把 selectModel 报成 “Failed to fetch”。
          // 传输层失败先静默重试两次，不把原始 client api 报错甩给用户。
          if (/failed to fetch|network|load failed|fetch/i.test(message) && retryRef.current < 2) {
            retryRef.current += 1;
            queued = true;
            pendingRef.current = next;
            scheduleDeferredCommit();
            return;
          }
          retryRef.current = 0;
          queued = false;
          if (pendingRef.current === next) { pendingRef.current = null; stopDeferTimer(); }
          if (mountedRef.current) { setPreview(null); previewRef.current = null; setError(message || t('failed')); }
        } finally {
          busyRef.current = false;
          if (mountedRef.current) {
            setBusy(false);
            // 挂起的操作保留预览，让用户看到意图已被接住；提交完成或失败后才清掉。
            if (!queued) { setPreview(null); previewRef.current = null; }
          }
        }
      }
      function chooseEffort(id) {
        if (!selection || busyRef.current || !efforts.some(e => e.id === id)) return;
        // Ultra 是合成档：wire 值仍是 max，armed 开关决定是否注入提示词。
        const wire = id === 'ultra' ? 'max' : id;
        // 运行中不落盘：先记住完整的意图，回合结束后由轮询补提交。
        showEffort(id);
        setArmed(id === 'ultra');
        if (wire === savedEffort) {
          pendingRef.current = null;
          stopDeferTimer();
          previewRef.current = null;
          setPreview(null);
          return;
        }
        void commit({ ...selection, reasoningEffort: wire });
      }
      function close() {
        discardDrag();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
      useLayoutEffect(() => {
        if (!open) return;
        let layoutFrame = 0;
        function outside(event) {
          if (!rootRef.current?.contains(event.target) && !popupRef.current?.contains(event.target)) close();
        }
        function escape(event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          if (latest.current.pane === 'models') setPane('effort');
          else close();
        }
        function align() {
          const trigger = triggerRef.current?.getBoundingClientRect();
          const popup = popupRef.current;
          if (!trigger || !popup) return;
          const width = Math.min(272, innerWidth - 24);
          const left = Math.max(12, Math.min((trigger.left + trigger.right - width) / 2, innerWidth - width - 12));
          // 弹层已 portal 到 body，定位变量必须写在弹层自身（跨树无法从 root 继承）
          const anchor = popupRef.current ?? rootRef.current;
          anchor.style.setProperty('--dsh-codex-reasoning-effort-slider-left', `${left}px`);
          anchor.style.setProperty('--dsh-codex-reasoning-effort-slider-bottom', `${Math.max(12, innerHeight - trigger.top + 8)}px`);
        }
        function resized() {
          cancelAnimationFrame(layoutFrame);
          const until = performance.now() + 500;
          function settle() {
            align();
            if (performance.now() < until) layoutFrame = requestAnimationFrame(settle);
          }
          layoutFrame = requestAnimationFrame(settle);
        }
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape, true);
        window.addEventListener('resize', resized);
        document.addEventListener('scroll', align, true);
        align();
        return () => {
          document.removeEventListener('pointerdown', outside);
          document.removeEventListener('keydown', escape, true);
          window.removeEventListener('resize', resized);
          document.removeEventListener('scroll', align, true);
          cancelAnimationFrame(layoutFrame);
        };
      }, [open]);
      useEffect(() => {
        if (!present || pane !== 'effort') return;
        let frame = 0, width = 248, drawnWidth = -1;
        const rail = railRef.current, canvas = canvasRef.current, burst = burstRef.current, track = trackRef.current;
        if (!rail || !canvas || !burst) return;
        const bctx = burst.getContext('2d');
        // 白点画一次进位图，漂移交给 CSS transform（合成线程），主线程忙时也不卡。
        const sprites = [canvas];
        if (track && track.children.length < 2) {
          const twin = document.createElement('canvas');
          twin.className = 'dsh-codex-reasoning-effort-slider-particles';
          twin.setAttribute('aria-hidden', 'true');
          track.appendChild(twin);
        }
        if (track && track.children[1]) sprites.push(track.children[1]);
        const observer = new ResizeObserver(entries => {
          width = entries[0].contentRect.width || 248;
          rail.style.setProperty('--dsh-codex-reasoning-effort-slider-rail-width', `${width}px`);
        });
        observer.observe(rail);
        function paintDots(pixelWidth) {
          for (const surface of sprites) {
            surface.width = Math.round(pixelWidth * 2);
            surface.height = 52;
            const context = surface.getContext('2d');
            context.clearRect(0, 0, surface.width, surface.height);
            context.fillStyle = '#fff';
            particleSeeds.forEach(([px, py], i) => {
              const phase = i * 2.39;
              const x = ((px / 346 * pixelWidth) % pixelWidth) * 2;
              const y = (py + Math.cos(phase) * .55) * 26 / 36 * 2;
              const radius = (i % 7 === 0 ? 2.1 : i % 4 === 0 ? 1.55 : 1.1) * 26 / 36;
              context.globalAlpha = .62 + .26 * (.5 + .5 * Math.sin(phase * 1.1));
              context.beginPath(); context.arc(x, y, radius * 2, 0, Math.PI * 2); context.fill();
            });
            context.globalAlpha = 1;
          }
          drawnWidth = pixelWidth;
        }
        function draw(time) {
          if (Math.abs(width - drawnWidth) > 0.5) paintDots(width);
          const current = latest.current;
          const m = motion.current;
          const effortSpeed = current.effort === 'low' ? 0.18 : current.effort === 'high' ? 0.45 : 0.3;
          const speed = current.ultra ? (current.fast ? 1 : 0.65) : current.fast ? effortSpeed : 0.65;
          // 统一用 px/s：Ultra 单独 68（已定稿），Ultra+Fast 118 并带 1.2s easeOutBack 加速段——
          // 从 Ultra 的速度冲上去、轻微过冲再落定，肉眼能看出“由 Ultra 过渡而来”。
          const fillWidth = 26 + (width - 26) * (current.position || 0);
          const isMax = current.effort === 'max';
          const targetPx = current.ultra
            ? (current.fast ? 118 : 68)
            : isMax ? (current.fast ? 95 : 68)
            : current.fast ? 120 * effortSpeed : 0;
          if (m.changedAt === 0) { m.speed = targetPx; m.from = targetPx; m.target = targetPx; }
          if (targetPx !== m.target) { m.from = m.speed; m.target = targetPx; m.changedAt = time; }
          const span = current.ultra ? 1200 : isMax ? 800 : 600;
          const p = Math.min(1, Math.max(0, (time - m.changedAt) / span));
          const accelerating = m.target > m.from;
          const c1 = 1.70158, c3 = c1 + 1;
          const q = p - 1;
          const eased = accelerating ? 1 + c3 * q * q * q + c1 * q * q : p * p * (3 - 2 * p);
          m.speed = m.from + (m.target - m.from) * eased;
          const seconds = m.speed > 0.5 ? fillWidth / m.speed : 2.75;
          if (track) track.style.setProperty('--dsh-codex-reasoning-effort-slider-spark-duration', seconds.toFixed(2) + 's');
          bctx.clearRect(0, 0, 144, 144);
          if (current.open && m.burst && time - m.burst < 520) {
            const age = (time - m.burst) / 1000;
            for (let i = 0; i < 22; i++) {
              const angle = i * 2.399 + .18;
              const x = 72 + Math.cos(angle) * (43 + (48 + i % 5 * 12) * age * 2);
              const y = 72 + Math.sin(angle) * (43 + (48 + i % 4 * 10) * age * 2);
              bctx.beginPath(); bctx.arc(x, y, (i % 6 === 0 ? 2.3 : 1.35) * 2 * (1 - age), 0, Math.PI * 2);
              bctx.fillStyle = 'rgba(165,107,233,' + (.7 * (1 - age / .52)) + ')'; bctx.fill();
            }
          }
          frame = requestAnimationFrame(draw);
        }
        paintDots(width);
        frame = requestAnimationFrame(draw);
        return () => { cancelAnimationFrame(frame); observer.disconnect(); };
      }, [efforts.length, pane, present]);
      function ratioAt(event) {
        const box = railRef.current.getBoundingClientRect();
        return Math.max(0, Math.min(1, (event.clientX - box.left - 13) / (box.width - 26)));
      }
      function nearest(event) {
        return Math.round(ratioAt(event) * (efforts.length - 1));
      }
      function pointerDown(event) {
        // 运行中仍允许拖动预览，但松手时 chooseEffort 只排队，不写配置（避免 thinking 历史错配）
        if (busyRef.current || (disabled && !running) || efforts.length < 2) return;
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = true;
        dragPointerRef.current = event.pointerId;
        setDragging(true); setHovered(-1);
        setDragPos(ratioAt(event));
        showEffort(efforts[nearest(event)].id);
      }
      function pointerMove(event) {
        if (dragRef.current && event.pointerId === dragPointerRef.current) {
          setDragPos(ratioAt(event));
          showEffort(efforts[nearest(event)].id);
        } else {
          const i = nearest(event), box = railRef.current.getBoundingClientRect();
          const tickX = box.left + 13 + i / Math.max(1, efforts.length - 1) * (box.width - 26);
          setHovered(Math.abs(event.clientX - tickX) < 10 && i !== index ? i : -1);
        }
      }
      function finish(event) {
        if (!dragRef.current || event.pointerId !== dragPointerRef.current) return;
        const next = previewRef.current;
        dragRef.current = false;
        dragPointerRef.current = null;
        setDragging(false);
        setDragPos(null);
        chooseEffort(next);
      }
      function discardDrag() {
        if (!dragRef.current) return;
        dragRef.current = false;
        dragPointerRef.current = null;
        setDragging(false);
        setDragPos(null);
        previewRef.current = null;
        setPreview(null);
        timersRef.current.forEach(clearTimeout);
        motion.current.burst = 0;
        setMessage(false);
      }
      function keyDown(event) {
        let next = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next++;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next--;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = efforts.length - 1;
        else return;
        event.preventDefault();
        chooseEffort(efforts[Math.max(0, Math.min(efforts.length - 1, next))]?.id);
      }
      function chooseModel(provider, nextModel) {
        if (disabled || busyRef.current) return;
        const same = selection?.provider === provider && selection?.model === nextModel.id;
        const id = same ? savedEffort : nextModel.reasoning?.defaultEffort;
        if (!same) setArmed(false);
        setPane('effort');
        timersRef.current.forEach(clearTimeout);
        motion.current.burst = 0;
        setMessage(false);
        void commit({ provider, model: nextModel.id, ...(id ? { reasoningEffort: id } : {}) });
      }
      function modelKeyDown(event) {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const options = [...popupRef.current.querySelectorAll('.dsh-codex-reasoning-effort-slider-models button:not(:disabled)')];
        if (!options.length) return;
        event.preventDefault();
        const active = options.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
          : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[next].focus({ preventScroll: true });
        options[next].scrollIntoView({ block: 'nearest' });
      }
      const classes = `dsh-codex-reasoning-effort-slider-popup${!open ? ' closed' : ''}${ultra ? ' ultra' : ''}${fast ? ' fast-mode' : ''}${message ? ' message' : ''}${running ? ' locked' : ''}`;
      const status = error || state.error || '';
      const currentLabel = labels[displayed] || state.retainedEffort || '';
      const triggerLabel = labels[displayed] || state.retainedEffort || '';
      const pendingStop = preview !== null && preview !== savedEffort;
      const modelCount = state.groups.reduce((count, provider) => count + provider.models.length, 0);
      const menuHeight = 34 + Math.max(1, modelCount) * 30 + (state.groups.length > 1 ? state.groups.length * 22 : 0);
      const modelsView = h('div', { className: `dsh-codex-reasoning-effort-slider-pane dsh-codex-reasoning-effort-slider-models${pane !== 'models' ? ' hidden' : ''}`,
        role: 'menu', 'aria-label': t('model'), inert: pane !== 'models' ? '' : undefined, onKeyDown: modelKeyDown },
        h('div', { className: 'dsh-codex-reasoning-effort-slider-menu-title' }, t('choose'),
          h('button', { className: 'dsh-codex-reasoning-effort-slider-menu-back', role: 'menuitem', 'aria-label': t('back'), title: t('back'), onClick: () => setPane('effort') }, icon('back', true))),
        ...state.groups.map(provider => h('div', { key: provider.id },
          state.groups.length > 1 ? h('div', { className: 'dsh-codex-reasoning-effort-slider-group' }, provider.name) : null,
          ...provider.models.map(option => h('button', {
            key: option.id, className: 'dsh-codex-reasoning-effort-slider-option', role: 'menuitemradio',
            'aria-checked': selection?.provider === provider.id && selection?.model === option.id,
            disabled: busy, onClick: () => chooseModel(provider.id, option)
          }, h('span', { className: 'dsh-codex-reasoning-effort-slider-option-name', title: option.name }, option.name),
          selection?.provider === provider.id && selection?.model === option.id ? icon('check', true) : null)))),
        !state.groups.length ? h('div', { className: 'dsh-codex-reasoning-effort-slider-status' }, state.status === 'loading' ? t('loading') : t('empty')) : null);
      // 弹层必须 portal 到 body：聊天面板带 backdrop-filter 时会给 position:fixed 的后代
      // 重新创建包含块，弹层会按面板坐标漂移。
      const popupNode = h('section', { className: classes, ref: popupRef, role: 'dialog', 'data-effort': displayed || '', 'aria-label': pane === 'models' ? t('model') : t('effort'),
        'aria-hidden': !open, inert: !open ? '' : undefined, style: { '--dsh-codex-reasoning-effort-slider-height': `${pane === 'models' ? menuHeight : 104}px` } },
          modelsView,
          h('div', { className: `dsh-codex-reasoning-effort-slider-pane dsh-codex-reasoning-effort-slider-main${pane !== 'effort' ? ' hidden' : ''}`, inert: pane !== 'effort' ? '' : undefined },
            h('button', { className: `dsh-codex-reasoning-effort-slider-tool dsh-codex-reasoning-effort-slider-fast${fast ? ' active' : ''}`, 'aria-label': t('fast'), 'aria-pressed': fast, onClick: () => {
                const previousFast = fast;
                const targetSession = sessionId;
                const seq = ++fastWriteSeqRef.current;
                const nextFast = !fast;
                setFast(nextFast);
                if (targetSession) {
                  writeFastState(targetSession, nextFast).then(payload => {
                    if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {
                    if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;
                    setFast(previousFast);
                    setError(t('failed'));
                  });
                }
              } },
              h('svg', { className: 'dsh-codex-reasoning-effort-slider-bolt', viewBox: '0 0 24 24', 'aria-hidden': true },
                h('path', { d: 'M14.4 2Q16 .2 15.8 2.5L15.1 8.5H20.5Q22 8.5 21 9.8L10.7 21.7Q9 23.4 9.2 21.2L10 14.2H4.2Q2.6 14.2 3.6 12.9L14.4 2Z' })),
              h('span', { className: 'dsh-codex-reasoning-effort-slider-tooltip', role: 'tooltip' },
                h('span', null, t('fast')), h('span', null, t('usage')), h('span', null, t('visual')))),
            teamVisible ? h('button', {
              className: `dsh-codex-reasoning-effort-slider-tool dsh-codex-reasoning-effort-slider-team${teamEnabled ? ' active' : ''}${teamConfirm ? ' confirm' : ''}`,
              'aria-label': t('team'), 'aria-pressed': teamEnabled, disabled: teamPending || locked, onClick: toggleTeam
            }, icon('team'),
              h('span', { className: 'dsh-codex-reasoning-effort-slider-tooltip', role: 'tooltip' },
                h('span', null, t('team')),
                h('span', null, teamConfirm ? t('teamConfirm') : teamEnabled ? t('teamOn') : t('teamOff')))) : null,
            h('button', { className: 'dsh-codex-reasoning-effort-slider-model-link', onClick: () => setPane('models'), 'aria-label': t('model'), title: ultra ? modelName + ' · Ultra = max 档 + 提示词' : modelName },
              h('span', { className: 'dsh-codex-reasoning-effort-slider-heading' }, currentLabel || t('choose'), icon('chevron', true)),
              h('span', { className: 'dsh-codex-reasoning-effort-slider-model' }, modelName)),
            h('div', { className: 'dsh-codex-reasoning-effort-slider-warning' }, h('span', null, t('warning'))),
            h('button', { className: 'dsh-codex-reasoning-effort-slider-tool dsh-codex-reasoning-effort-slider-reset', disabled: busy || !model?.reasoning, 'aria-label': t('reset'),
              onClick: () => {
                const previousFast = fast;
                const targetSession = sessionId;
                const seq = ++fastWriteSeqRef.current;
                setFast(false);
                setArmed(false);
                if (targetSession) {
                  writeFastState(targetSession, false).then(payload => {
                    if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {
                    if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;
                    setFast(previousFast);
                    setError(t('failed'));
                  });
                }
                chooseEffort(model?.reasoning?.defaultEffort);
              }
            }, icon('reset'), h('span', { className: 'dsh-codex-reasoning-effort-slider-tooltip', role: 'tooltip' }, t('reset'))),
            efforts.length ? h('div', { className: `dsh-codex-reasoning-effort-slider-rail${dragging ? ' dragging' : ''}`, ref: railRef,
              'data-effort': displayed || '', 'data-locked': locked ? '' : undefined,
              style: { '--dsh-codex-reasoning-effort-slider-pos': dragPos === null ? fraction : dragPos }, role: 'slider', tabIndex: 0,
              'aria-label': t('effort'), 'aria-valuemin': 0, 'aria-valuemax': efforts.length - 1,
              'aria-valuenow': index, 'aria-valuetext': currentLabel, 'aria-disabled': busy || disabled,
              onPointerDown: pointerDown, onPointerMove: pointerMove, onPointerUp: finish,
              onPointerCancel: finish, onLostPointerCapture: finish,
              onPointerLeave: () => setHovered(-1), onKeyDown: keyDown
            }, h('div', { className: 'dsh-codex-reasoning-effort-slider-fill' }),
            ...efforts.map((effort, i) => h('i', { key: effort.id,
              className: `dsh-codex-reasoning-effort-slider-dot${i <= index ? ' passed' : ''}${i < index ? ' covered' : ''}${hovered === i ? ' hovered' : ''}`,
              style: { '--dsh-codex-reasoning-effort-slider-tick': efforts.length > 1 ? i / (efforts.length - 1) : 0 } })),
            h('div', { className: 'dsh-codex-reasoning-effort-slider-sparks' },
              h('div', { className: 'dsh-codex-reasoning-effort-slider-sparks-track', ref: trackRef },
                h('canvas', { ref: canvasRef, className: 'dsh-codex-reasoning-effort-slider-particles', width: 496, height: 52 }))),
            h('div', { className: 'dsh-codex-reasoning-effort-slider-knob' }), h('canvas', { ref: burstRef, className: 'dsh-codex-reasoning-effort-slider-burst', width: 144, height: 144 }))
              : h('div', { className: 'dsh-codex-reasoning-effort-slider-noeffort' }, t('unsupported'))),
          busy ? h('div', { className: 'dsh-codex-reasoning-effort-slider-sr', role: 'status' }, t('busy')) : null,
          status ? h('div', { className: 'dsh-codex-reasoning-effort-slider-status dsh-codex-reasoning-effort-slider-error', role: 'alert' },
            h('span', { className: 'dsh-codex-reasoning-effort-slider-error-text', title: status }, status),
            h('button', { className: 'dsh-codex-reasoning-effort-slider-menu-back', 'aria-label': t('retry'), title: t('retry'),
              onClick: () => { setError(''); load(); } }, icon('reset', true))) : null);
      return h('div', { className: 'dsh-codex-reasoning-effort-slider-root', ref: rootRef, 'data-dsh-codex-reasoning-effort-slider-session': true },
        h('style', null, styles),
        h('button', { className: `dsh-codex-reasoning-effort-slider-trigger${displayed === 'ultra' ? ' ultra' : ''}`, 'data-effort': displayed || '', ref: triggerRef, disabled,
          'aria-label': `${modelName} ${triggerLabel}${pendingStop ? ' · pending' : ''}`, 'aria-expanded': open, 'aria-haspopup': 'dialog', 'aria-busy': busy || pendingStop,
          onClick: () => {
            if (open) close();
            else { setPane(model ? 'effort' : 'models'); setOpen(true); load(); }
          }
        }, fast ? h('svg', { className: 'dsh-codex-reasoning-effort-slider-trigger-bolt', viewBox: '0 0 24 24', 'aria-hidden': true },
          h('path', { d: 'M14.4 2Q16 .2 15.8 2.5L15.1 8.5H20.5Q22 8.5 21 9.8L10.7 21.7Q9 23.4 9.2 21.2L10 14.2H4.2Q2.6 14.2 3.6 12.9L14.4 2Z' })) : null,
        h('span', { className: 'dsh-codex-reasoning-effort-slider-compact' }, icon('model')),
        h('span', { className: 'dsh-codex-reasoning-effort-slider-caption' }, modelName,
          triggerLabel ? h('span', { className: 'dsh-codex-reasoning-effort-slider-trigger-effort' }, ` ${triggerLabel}`) : null), icon('down', true)),
        typeof document !== 'undefined' ? ReactDOM.createPortal(popupNode, document.body) : popupNode);
    }
    return {
      inject: ['slots', 'modelDirectories', 'sessions', 'locale', 'remote', 'remote.session', 'remote.agentTeams'],
      apply(ctx) {
        ctx.effect(() => { sessionsRef.current = ctx.sessions; });
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        ctx.slots.inject('conversation.input.model', () => ctx.slots.register({
          name: 'conversation.input.model',
          // single slot 的官方替换方式：不同 priority 可共存，最低的渲染。
          priority: -1,
          locale: NS,
          inject(sessionId) {
            const directory = ctx.modelDirectories.directoryFor(sessionId);
            // DSH 0.3.x removed sessions.subagentAddress(); the address now lives on
            // SessionSnapshot.subagent. Keep both so 0.2.x and 0.3.x both work.
            const available = typeof ctx.sessions.subagentAddress === 'function'
              ? ctx.sessions.subagentAddress(sessionId) === undefined
              : (ctx.sessions.binding(sessionId)?.session.getSnapshot().subagent ?? null) === null;
            return {
              available, directory: directory.store ?? directory, sessionId,
              load: () => { if (available) directory.load().catch(() => {}); },
              select: selection => available ? directory.select(selection) : Promise.resolve(undefined),
              setTeam: enabled => {
                let agentTeams;
                try { agentTeams = ctx.remote && ctx.remote.agentTeams; } catch (error) { agentTeams = undefined; }
                if (!agentTeams && typeof ctx.get === 'function') {
                  try { agentTeams = ctx.get('remote.agentTeams'); } catch (error) { agentTeams = undefined; }
                }
                if (!agentTeams || typeof agentTeams.setEnabled !== 'function') {
                  return Promise.resolve('agentTeams remote unavailable');
                }
                try {
                  return Promise.resolve(agentTeams.setEnabled(sessionId, enabled)).then(response => (
                    response && response.ok === true ? null
                      : String((response && response.error && response.error.message) || 'failed')
                  ));
                } catch (error) {
                  return Promise.resolve(String(error && error.message ? error.message : error));
                }
              }
            };
          }
        }, Selector));
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dsh-detail-ui',
          locale: NS,
        }, TrayPanel));
        // 右键已存档会话：在会话菜单里加「删除会话」。
        ctx.inject(['contextMenus', 'workspaces'], (scope) => {
          const t = scope.locale.bind(NS);
          scope.effect(() => scope.contextMenus.register({
            id: 'detail-ui.delete-archived-session',
            target: 'session',
            order: 650,
            observe: () => [scope.workspaces.list, scope.locale],
            resolve: (target) => {
              const snapshot = scope.workspaces.list.getSnapshot();
              const archived = !!(snapshot && Array.isArray(snapshot.archivedSessionIds) &&
                snapshot.archivedSessionIds.includes(target.sessionId));
              if (!archived) return [];
              const menus = scope.contextMenus;
              const sessionId = target.sessionId;
              const title = target.displayTitle || sessionId;
              return [{
                id: 'delete',
                label: t('deleteSession'),
                danger: true,
                separatorBefore: true,
                afterContent: true,
                failureLabel: t('deleteFailed'),
                run: () => {
                  menus.notify(t('deleteConfirmPrefix') + title + t('deleteConfirmSuffix'), false, {
                    label: t('deleteConfirmAction'),
                    failureLabel: t('deleteFailed'),
                    run: async () => {
                      try {
                        await requestSessionDelete(sessionId);
                        menus.notify(t('deleteDone'), true);
                      } catch (error) {
                        const detail = error && error.message ? error.message : String(error);
                        menus.notify(t('deleteFailed') + ': ' + detail, false);
                      }
                    }
                  });
                }
              }];
            }
          }), 'detail-ui: delete archived session menu');
        });
      }
    };
  }
});
