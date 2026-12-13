/**
 * Build this plugin's browser bundle from the MIT-licensed Codex 1:1 replica
 * vendored under `vendor/codex-reasoning-effort-slider-client.js`, then apply
 * the small "full throttle / fast mode" integration.
 *
 * The vendored file is the UI wheel (structure, CSS, particles, animations,
 * model pane). Our additions are:
 *   - module id matches this package;
 *   - the far-right stop fills the whole rail (upstream stops half a knob short);
 *   - `/effort-slider/state` sync for two Host flags: effort `max` arms the
 *     "budget unlimited" injection, the bolt button arms a "fast mode"
 *     instruction, and both are reconciled against the live selection even when
 *     it changes through another entry (the `/model` command popup);
 *   - the Fast toggle is functional (it injects) instead of decorative;
 *   - the registration explicitly shadows the native composer model seat with
 *     priority -1 (the Host's documented way to replace a single slot).
 *
 * Run: node scripts/build-client.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const vendor = path.join(root, 'vendor', 'codex-reasoning-effort-slider-client.js')
const target = path.join(root, 'client.js')

if (!fs.existsSync(vendor)) {
  throw new Error('vendor source missing: ' + vendor)
}
let source = fs.readFileSync(vendor, 'utf8').replace(/\r\n/g, '\n')

/** Replace exactly once; a moved anchor should fail the build, not silently skip. */
function patch(label, before, after) {
  const hits = source.split(before).length - 1
  if (hits !== 1) throw new Error(`patch "${label}" expected 1 anchor, found ${hits}`)
  source = source.replace(before, after)
}

patch(
  'module id',
  "  id: '@local/dsh-codex-reasoning-effort-slider',",
  "  id: 'dsh-detail-ui',",
)

// Upstream geometry: a 30px knob rides a 26px rail (sticks out 2px top/bottom)
// and the fill stops at the knob centre (a crescent of empty rail stays visible
// at the far right). We keep the knob inside the rail and let the fill reach the
// knob's right edge at every stop.
patch(
  'knob fits inside the rail',
  'left:calc((100% - 30px)*var(--dsh-codex-reasoning-effort-slider-pos,0));top:-2px;width:30px;height:30px;border-radius:50%;',
  'left:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-pos,0));top:0;width:26px;height:26px;border-radius:50%;',
)
patch(
  'fill reaches the rail end',
  'width:calc((100% - 30px)*var(--dsh-codex-reasoning-effort-slider-pos,0) + 15px)',
  'width:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-pos,0) + 26px)',
)
patch(
  'solid stop dots on the rail centre line',
  '.dsh-codex-reasoning-effort-slider-dot{position:absolute;top:11px;left:calc((100% - 30px)*var(--dsh-codex-reasoning-effort-slider-tick) + 15px);width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--dsw-alias-label-caption);pointer-events:none;transition:opacity .18s ease .22s,transform .14s ease}',
  '.dsh-codex-reasoning-effort-slider-dot{position:absolute;top:10.5px;left:calc((100% - 26px)*var(--dsh-codex-reasoning-effort-slider-tick) + 13px);width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:#f5f6f8;box-shadow:0 0 0 1px rgba(0,0,0,.14),0 1px 2px rgba(0,0,0,.22);pointer-events:none;transition:opacity .18s ease .22s,transform .14s ease}',
)
patch(
  'solid passed dots',
  '.dsh-codex-reasoning-effort-slider-dot.passed{background:#ffffff65}',
  '.dsh-codex-reasoning-effort-slider-dot.passed{background:#ffffff;opacity:.98}',
)

// The knob must read as a solid physical puck. The theme token it used
// (--dsw-alias-bg-layer-2) is translucent in some skins (e.g. Herta), which let
// the fill show through; an explicit white puck is opaque in every theme.
patch(
  'opaque knob',
  'background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-panel);border:.5px solid var(--dsw-alias-border-l1);',
  'background:linear-gradient(180deg,#ffffff 0%,#eef0f3 100%);box-shadow:0 1px 3px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.9);border:1px solid rgba(0,0,0,.22);',
)

// Round both ends of the fill at every stop. Upstream keeps the right edge
// square and relies on an opaque knob to hide it; with a 26px knob riding the
// same-height rail the square corners peek out around the circle.
patch(
  'round the fill at every stop',
  'border-radius:16px 0 0 16px',
  'border-radius:16px',
)

// Per-stop accent colours: Low green, High blue, Ultra keeps the upstream
// purple glow. The rail/popup/trigger all carry data-effort so one attribute
// drives the fill, heading and trigger caption.
patch(
  'per-stop accent colours',
  '.dsh-codex-reasoning-effort-slider-fill{background:#3988f6;overflow:hidden}',
  '.dsh-codex-reasoning-effort-slider-fill{background:#3988f6;overflow:hidden}' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="low"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#34d399 0%,#22c55e 100%)}' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="medium"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#2dd4bf 0%,#0d9488 100%)}' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="high"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#60a5fa 0%,#3988f6 100%)}' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#a78bfa 0%,#7c3aed 100%)}' +
    '.dsh-codex-reasoning-effort-slider-popup[data-effort="low"] .dsh-codex-reasoning-effort-slider-heading{color:#22c55e}' +
    '.dsh-codex-reasoning-effort-slider-popup[data-effort="medium"] .dsh-codex-reasoning-effort-slider-heading{color:#0d9488}' +
    '.dsh-codex-reasoning-effort-slider-popup[data-effort="high"] .dsh-codex-reasoning-effort-slider-heading{color:#3989e9}' +
    '.dsh-codex-reasoning-effort-slider-popup[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-heading{color:#7c3aed}' +
    '.dsh-codex-reasoning-effort-slider-trigger[data-effort="low"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#22c55e}' +
    '.dsh-codex-reasoning-effort-slider-trigger[data-effort="medium"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#0d9488}' +
    '.dsh-codex-reasoning-effort-slider-trigger[data-effort="high"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#3989e9}' +
    '.dsh-codex-reasoning-effort-slider-trigger[data-effort="xhigh"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#7c3aed}',
)

// Wire the two intermediate native levels every OpenAI reasoning model in the
// pi-ai catalog publishes (low/medium/high/xhigh/max) into the slider. The
// upstream replica only knows off/low/high/max, so medium and xhigh were
// filtered out before they reached the rail. DeepSeek publishes
// off/low/high/max and keeps all four stops: the extra ids simply never occur
// on that route.
patch(
  'extended effort labels',
  "const labels = { off: 'Off', low: 'Low', high: 'High', max: 'Ultra' };",
  "const labels = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max', ultra: 'Ultra' };",
)
patch(
  'extended effort order',
  "const order = ['off', 'low', 'high', 'max'];",
  "const order = ['off', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];",
)

patch(
  'popup carries the effort as a data attribute',
  "const popupNode = h('section', { className: classes, ref: popupRef, role: 'dialog',",
  "const popupNode = h('section', { className: classes, ref: popupRef, role: 'dialog', 'data-effort': displayed || '',",
)

patch(
  'trigger carries the effort as a data attribute',
  "h('button', { className: `dsh-codex-reasoning-effort-slider-trigger${savedEffort === 'max' ? ' ultra' : ''}`, ref: triggerRef, disabled,",
  "h('button', { className: `dsh-codex-reasoning-effort-slider-trigger${displayed === 'max' ? ' ultra' : ''}`, 'data-effort': displayed || '', ref: triggerRef, disabled,",
)

// The popup already previews the pending stop, so the trigger must show the same
// value (otherwise a queued pick reads as "popup High / trigger Low").
patch(
  'trigger follows the displayed stop',
  "      const triggerLabel = labels[savedEffort] || state.retainedEffort || '';",
  "      const triggerLabel = labels[displayed] || state.retainedEffort || '';\n      const pendingStop = preview !== null && preview !== savedEffort;",
)
patch(
  'trigger tolerates a pending stop in its aria label',
  "'aria-label': `${modelName} ${triggerLabel}`, 'aria-expanded': open, 'aria-haspopup': 'dialog', 'aria-busy': busy,",
  "'aria-label': `${modelName} ${triggerLabel}${pendingStop ? ' · pending' : ''}`, 'aria-expanded': open, 'aria-haspopup': 'dialog', 'aria-busy': busy || pendingStop,",
)

// Same trap as the knob: the tooltip background was the theme token
// --dsw-alias-bg-layer-2, which some skins (Herta) set to transparent. The help
// text then floats over the page. Use an opaque menu surface + hairline border
// so both the Fast and Reset tooltips stay readable in every theme.
patch(
  'opaque tooltips',
  'white-space:nowrap;background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-panel);border-radius:8px;',
  'white-space:nowrap;background:var(--dsw-specific-menu,#24262d);box-shadow:0 8px 24px rgba(0,0,0,.45);border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.14));border-radius:8px;',
)

// Press/hover feedback must not make the puck overflow the rail again: scale
// stays 1, the ring carries the feedback instead.
patch(
  'hover ring instead of overshoot',
  '.dsh-codex-reasoning-effort-slider-knob:hover,.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob{transform:scale(1.08)}',
  '.dsh-codex-reasoning-effort-slider-knob:hover,.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob{transform:none;box-shadow:0 1px 3px rgba(0,0,0,.35),0 0 0 3px rgba(255,255,255,.22)}',
)
patch(
  'ultra burst centred on the smaller knob',
  'left:calc(100% - 41px);top:-13px;width:52px;height:52px',
  'left:calc(100% - 39px);top:-13px;width:52px;height:52px',
)

// Far right the square fill corner pokes past the rail's rounded cap because
// the knob is a circle: its diagonal corners show through. Round the fill only
// on the top stop, where it becomes the rail's own end cap.
patch(
  'round the far-right fill',
  '.dsh-codex-reasoning-effort-slider-fill{background:#3988f6;overflow:hidden}',
  '.dsh-codex-reasoning-effort-slider-fill{background:#3988f6;overflow:hidden}' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-fill,' +
    '.dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-sparks{border-radius:16px}',
)

// While the pointer is down the knob and fill must track the finger 1:1 (no
// stop-to-stop jumping); removing the class on release re-enables the CSS
// transition, which animates the short snap to the nearest stop.
patch(
  'drag follows the pointer without snapping',
  '.dsh-codex-reasoning-effort-slider-rail.dragging{cursor:grabbing}',
  '.dsh-codex-reasoning-effort-slider-rail.dragging{cursor:grabbing}' +
    '.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-fill,' +
    '.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-knob,' +
    '.dsh-codex-reasoning-effort-slider-rail.dragging .dsh-codex-reasoning-effort-slider-dot{transition:none}',
)

patch(
  'fast tooltip copy (zh)',
  "      choose: '选择模型', effort: '思考等级', fast: '1.5倍速', usage: '用量更多', visual: '(无实际作用)',",
  "      choose: '选择模型', effort: '思考等级', fast: '快速模式', usage: '优先交付，减少发散', visual: '(注入快速提示词)',",
)
patch(
  'fast tooltip copy (en)',
  "      choose: 'Select model', effort: 'Reasoning effort', fast: '1.5x speed', usage: 'Uses more quota', visual: '(No actual effect)',",
  "      choose: 'Select model', effort: 'Reasoning effort', fast: 'Fast mode', usage: 'Shortest path to usable', visual: '(Injects a prompt)',",
)

patch(
  'host sync helpers',
  "    // apply(ctx) 的 ctx 不会进入组件作用域，宿主服务通过这个模块级引用桥接。\n    const sessionsRef = { current: undefined };",
  `    // apply(ctx) 的 ctx 不会进入组件作用域，宿主服务通过这个模块级引用桥接。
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
    }`,
)

patch(
  'host state refs',
  '      const latest = useRef({});',
  '      const latest = useRef({});\n      const hostRef = useRef(undefined);\n      const syncThrottleRef = useRef(() => {});',
)

patch(
  'reconcile effects',
  '      latest.current = { open: present, fast, ultra, pane, disabled };',
  `      latest.current = { open: present, fast, ultra, pane, disabled };

      // 「最右档 = 火力全开」：effort 为 max 时让 Host 注入预算无上限，离开 max 立刻解除。
      // 快速模式是独立开关：Host 端另有一段「速度优先」提示，可与任意档位组合。
      // 两者都按 live selection / Host 记录对账，所以从 /model 命令弹窗改档也能保持一致。
      function syncThrottle(effortId) {
        if (!sessionId) return;
        const want = effortId === THROTTLE_EFFORT;
        const host = hostRef.current;
        if (host !== undefined && host.enabled === want && (!want || host.topEffortId === THROTTLE_EFFORT)) return;
        hostRef.current = { ...host, enabled: want, topEffortId: want ? THROTTLE_EFFORT : host ? host.topEffortId : undefined };
        writeHostState(sessionId, want, want ? THROTTLE_EFFORT : undefined).then(payload => {
          hostRef.current = { ...hostRef.current, enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined };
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
          syncThrottleRef.current(savedEffort);
        }).catch(() => {});
        return () => { alive = false; };
      }, [sessionId]);
      useEffect(() => { syncThrottleRef.current(savedEffort); }, [savedEffort]);`,
)

patch(
  'fast toggle is functional',
  'onClick: () => setFast(!fast) }',
  `onClick: () => {
                const nextFast = !fast;
                setFast(nextFast);
                if (sessionId) {
                  writeFastState(sessionId, nextFast).then(payload => {
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {});
                }
              } }`,
)

// ---- 0.2.9: make the two Host-facing paths honest ----
// P1: Fast is a real injection now, so the reset button must also clear the
//     Host record. Upstream only flipped the (decorative) local state.
patch(
  'reset clears the host fast record',
  '              onClick: () => { setFast(false); chooseEffort(model?.reasoning?.defaultEffort); }',
  `              onClick: () => {
                setFast(false);
                if (sessionId) {
                  writeFastState(sessionId, false).then(payload => {
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {});
                }
                chooseEffort(model?.reasoning?.defaultEffort);
              }`,
)

// P2a: DSH 0.2.x ISessions has no turnOf/state/get/isRunning/running; the live
//      turn flag is SessionBinding.session (a SessionFace snapshot) .running.
patch(
  'busy probe uses the session snapshot',
  `          if (typeof probe.turnOf === 'function') return Boolean(probe.turnOf(key));`,
  `          // DSH 0.2.x 的 ISessions 没有 turnOf/state/isRunning；真实运行状态在
          // binding(id).session（SessionFace = ISession & ObservableSnapshot<SessionSnapshot>）里。
          if (typeof probe.binding === 'function') {
            const bound = probe.binding(key);
            const face = bound && bound.session;
            const snapshot = face && typeof face.getSnapshot === 'function' ? face.getSnapshot() : undefined;
            if (snapshot !== undefined && typeof snapshot.running === 'boolean') return snapshot.running;
          }
          if (typeof probe.turnOf === 'function') return Boolean(probe.turnOf(key));`,
)

// P2b: queue the stop instead of silently applying it mid-turn, and poll until
//      the turn ends — the old effect only re-ran on `disabled` changes, which
//      never happen for a normal running turn.
patch(
  'deferred stop applies after the turn ends',
  `          if (await sessionBusy()) {
            pendingRef.current = next.reasoningEffort ?? null;
            return;
          }`,
  `          if (await sessionBusy()) {
            pendingRef.current = next.reasoningEffort ?? null;
            const wanted = next.reasoningEffort ?? null;
            if (deferTimerRef.current !== null) clearInterval(deferTimerRef.current);
            deferTimerRef.current = setInterval(async () => {
              if (pendingRef.current !== wanted) { clearInterval(deferTimerRef.current); deferTimerRef.current = null; return; }
              if (await sessionBusy()) return;
              if (pendingRef.current !== wanted) { clearInterval(deferTimerRef.current); deferTimerRef.current = null; return; }
              clearInterval(deferTimerRef.current);
              deferTimerRef.current = null;
              chooseEffort(wanted);
            }, 1200);
            return;
          }`,
)

patch(
  'deferred commit timer ref',
  '      const pendingRef = useRef(null);',
  '      const pendingRef = useRef(null);\n      const deferTimerRef = useRef(null);',
)

patch(
  'clear the deferred timer on unmount',
  `        return () => {
          mountedRef.current = false;
          timersRef.current.forEach(clearTimeout);
        };`,
  `        return () => {
          mountedRef.current = false;
          timersRef.current.forEach(clearTimeout);
          if (deferTimerRef.current !== null) clearInterval(deferTimerRef.current);
        };`,
)

patch(
  'slot priority',
  `          name: 'conversation.input.model',
          locale: NS,`,
  `          name: 'conversation.input.model',
          // single slot 的官方替换方式：不同 priority 可共存，最低的渲染。
          priority: -1,
          locale: NS,`,
)

patch(
  'ultra tooltip',
  "'aria-label': t('model'), title: modelName },",
  "'aria-label': t('model'), title: ultra ? modelName + ' · Ultra = 火力全开（已注入预算无上限）' : modelName },",
)

// ---- draggable feel: continuous finger tracking, snap only on release ----

patch(
  'drag position state',
  '      const [dragging, setDragging] = useState(false);',
  '      const [dragging, setDragging] = useState(false);\n      const [dragPos, setDragPos] = useState(null);',
)

patch(
  'pointer ratio helper (26px knob)',
  `      function nearest(event) {
        const box = railRef.current.getBoundingClientRect();
        return Math.round(Math.max(0, Math.min(1, (event.clientX - box.left - 15) / (box.width - 30))) * (efforts.length - 1));
      }`,
  `      function ratioAt(event) {
        const box = railRef.current.getBoundingClientRect();
        return Math.max(0, Math.min(1, (event.clientX - box.left - 13) / (box.width - 26)));
      }
      function nearest(event) {
        return Math.round(ratioAt(event) * (efforts.length - 1));
      }`,
)

patch(
  'pointer down starts continuous drag',
  '        setDragging(true); setHovered(-1);\n        showEffort(efforts[nearest(event)].id);',
  '        setDragging(true); setHovered(-1);\n        setDragPos(ratioAt(event));\n        showEffort(efforts[nearest(event)].id);',
)

patch(
  'pointer move tracks the finger',
  '        if (dragRef.current && event.pointerId === dragPointerRef.current) {\n          showEffort(efforts[nearest(event)].id);',
  '        if (dragRef.current && event.pointerId === dragPointerRef.current) {\n          setDragPos(ratioAt(event));\n          showEffort(efforts[nearest(event)].id);',
)

patch(
  'hover tick uses the 26px knob geometry',
  '          const tickX = box.left + 15 + i / Math.max(1, efforts.length - 1) * (box.width - 30);',
  '          const tickX = box.left + 13 + i / Math.max(1, efforts.length - 1) * (box.width - 26);',
)

patch(
  'release snaps to the nearest stop',
  '        setDragging(false);\n        chooseEffort(next);',
  '        setDragging(false);\n        setDragPos(null);\n        chooseEffort(next);',
)

patch(
  'discarding a drag clears the finger position',
  '        setDragging(false);\n        previewRef.current = null;',
  '        setDragging(false);\n        setDragPos(null);\n        previewRef.current = null;',
)

patch(
  'rail position follows the finger while dragging',
  "style: { '--dsh-codex-reasoning-effort-slider-pos': fraction }, role: 'slider', tabIndex: 0,",
  "style: { '--dsh-codex-reasoning-effort-slider-pos': dragPos === null ? fraction : dragPos }, role: 'slider', tabIndex: 0,",
)

// Fast mode should also make the spark dots drift leftwards, slower than the
// Ultra flow. Upstream only moves the dots when Ultra+Fast are both on.
patch(
  'spark dots move in fast mode too (slower than ultra)',
  'const target = current.ultra && current.fast ? 1 : 0;',
  'const target = current.ultra ? (current.fast ? 1 : 0.65) : current.fast ? 0.3 : 0;',
)

// Within Fast mode the drift follows the selected effort: Low is gentle, High
// clearly quicker (about 2.5x), so the difference is visible at a glance while
// still staying slower than Ultra.
patch(
  'fast drift scales with the effort stop',
  'const target = current.ultra ? (current.fast ? 1 : 0.65) : current.fast ? 0.3 : 0;',
  'const effortSpeed = current.effort === \'low\' ? 0.18 : current.effort === \'high\' ? 0.45 : 0.3;\n          const target = current.ultra ? (current.fast ? 1 : 0.65) : current.fast ? effortSpeed : 0;',
)

patch(
  'latest state carries the effort id for the drift speed',
  'latest.current = { open: present, fast, ultra, pane, disabled };',
  'latest.current = { open: present, fast, ultra, pane, disabled, effort: displayed, position: fraction };',
)
patch(
  'spark travel accumulates for fast as well',
  '          if (current.ultra) m.travel += delta * m.speed;',
  '          if (current.ultra || current.fast) m.travel += delta * m.speed;',
)
patch(
  'spark opacity follows the fast speed',
  '            const t = time / 1000, speed = current.ultra ? m.speed : 0;',
  '            const t = time / 1000, speed = current.ultra || current.fast ? m.speed : 0;',
)
patch(
  'fast spark drift is slower than ultra',
  '              const offset = current.ultra ? m.travel * (145 + i % 6 * 17) : 0;',
  '              const offset = current.ultra ? m.travel * (145 + i % 6 * 17) : current.fast ? m.travel * (70 + i % 6 * 9) : 0;',
)

// ---- 0.2.10: queue the full selection, fail-safe Host writes, truthful preview ----

patch(
  'queue keeps the full selection',
  `      async function commit(next) {
        if (disabled || busyRef.current || !next) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
          // 二次确认：走到这里才发现回合已经开始，就把提交交还给挂起队列。
          if (await sessionBusy()) {
            pendingRef.current = next.reasoningEffort ?? null;
            const wanted = next.reasoningEffort ?? null;
            if (deferTimerRef.current !== null) clearInterval(deferTimerRef.current);
            deferTimerRef.current = setInterval(async () => {
              if (pendingRef.current !== wanted) { clearInterval(deferTimerRef.current); deferTimerRef.current = null; return; }
              if (await sessionBusy()) return;
              if (pendingRef.current !== wanted) { clearInterval(deferTimerRef.current); deferTimerRef.current = null; return; }
              clearInterval(deferTimerRef.current);
              deferTimerRef.current = null;
              chooseEffort(wanted);
            }, 1200);
            return;
          }
          const result = await select(next);
          if (result && !result.ok) throw new Error(result.error?.message || t('failed'));
          if (result === undefined) throw new Error(t('unavailable'));
          // 真正落盘成功，清掉挂起意图
          if (pendingRef.current === next.reasoningEffort) pendingRef.current = null;
        } catch (cause) {
          if (mountedRef.current) setError(cause.message || t('failed'));
        } finally {
          busyRef.current = false;
          if (mountedRef.current) {
            setBusy(false);
            setPreview(null);
            previewRef.current = null;
          }
        }
      }
      function chooseEffort(id) {
        if (!selection || busyRef.current || !efforts.some(e => e.id === id)) return;
        // 运行中不落盘：先记住用户的意图，回合结束后由轮询 effect 补提交。
        // 否则宿主把旧档位的 thinking 块写进历史、新档位发下一次请求，API 直接 400。
        showEffort(id);
        if (id === savedEffort) {
          pendingRef.current = null;
          previewRef.current = null;
          setPreview(null);
          return;
        }
        pendingRef.current = id;
        // commit() 内部会再向 sessions 确认一次；这里不提前拦截，避免 UI 状态滞后导致漏提交。
        void commit({ ...selection, reasoningEffort: id });
      }`,
  `      function stopDeferTimer() {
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
        // 运行中不落盘：先记住完整的意图，回合结束后由轮询补提交。
        showEffort(id);
        if (id === savedEffort) {
          pendingRef.current = null;
          stopDeferTimer();
          previewRef.current = null;
          setPreview(null);
          return;
        }
        void commit({ ...selection, reasoningEffort: id });
      }`,
)

patch(
  'pending effect reuses the shared scheduler',
  `      // 运行中被挂起的档位：等回合结束、滑块重新可用时再补提交，而不是直接丢掉用户的意图。
      useEffect(() => {
        if (disabled || !pendingRef.current) return;
        let cancelled = false;
        const timer = setInterval(async () => {
          if (cancelled || busyRef.current) return;
          const busy = await sessionBusy();
          if (cancelled || busy || !pendingRef.current) return;
          const next = pendingRef.current;
          pendingRef.current = null;
          clearInterval(timer);
          lockedRef.current = true;
          chooseEffort(next);
        }, 1200);
        return () => { cancelled = true; clearInterval(timer); };
      }, [disabled]);`,
  `      // 运行中被挂起的操作：等回合结束再补提交，而不是直接丢掉用户的意图。
      useEffect(() => {
        if (disabled || !pendingRef.current) return;
        scheduleDeferredCommit();
      }, [disabled]);`,
)

patch(
  'session change clears the queue',
  `      useEffect(() => {
        if (available) load();
      }, [available, load]);`,
  `      useEffect(() => {
        if (available) load();
      }, [available, load]);
      useEffect(() => () => {
        stopDeferTimer();
        pendingRef.current = null;
      }, [sessionId]);`,
)

patch(
  'fast write sequence ref',
  '      const pendingRef = useRef(null);\n      const deferTimerRef = useRef(null);',
  '      const pendingRef = useRef(null);\n      const deferTimerRef = useRef(null);\n      const retryRef = useRef(0);\n      const fastWriteSeqRef = useRef(0);',
)

patch(
  'reset rolls back a failed host write',
  `              onClick: () => {
                setFast(false);
                if (sessionId) {
                  writeFastState(sessionId, false).then(payload => {
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {});
                }
                chooseEffort(model?.reasoning?.defaultEffort);
              }`,
  `              onClick: () => {
                const previousFast = fast;
                const targetSession = sessionId;
                setFast(false);
                if (targetSession) {
                  writeFastState(targetSession, false).then(payload => {
                    if (sessionId !== targetSession) return;
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {
                    if (sessionId !== targetSession) return;
                    setFast(previousFast);
                    setError(t('failed'));
                  });
                }
                chooseEffort(model?.reasoning?.defaultEffort);
              }`,
)

patch(
  'fast toggle rolls back a failed host write',
  `onClick: () => {
                const nextFast = !fast;
                setFast(nextFast);
                if (sessionId) {
                  writeFastState(sessionId, nextFast).then(payload => {
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {});
                }
              } }`,
  `onClick: () => {
                const previousFast = fast;
                const targetSession = sessionId;
                const seq = ++fastWriteSeqRef.current;
                const nextFast = !fast;
                setFast(nextFast);
                if (targetSession) {
                  writeFastState(targetSession, nextFast).then(payload => {
                    if (seq !== fastWriteSeqRef.current || sessionId !== targetSession) return;
                    hostRef.current = { ...hostRef.current, fast: payload.fast === true };
                    setFast(payload.fast === true);
                  }).catch(() => {
                    if (seq !== fastWriteSeqRef.current || sessionId !== targetSession) return;
                    setFast(previousFast);
                    setError(t('failed'));
                  });
                }
              } }`,
)

patch(
  'unmount clears the queue',
  `        return () => {
          mountedRef.current = false;
          timersRef.current.forEach(clearTimeout);
          if (deferTimerRef.current !== null) clearInterval(deferTimerRef.current);
        };`,
  `        return () => {
          mountedRef.current = false;
          timersRef.current.forEach(clearTimeout);
          stopDeferTimer();
          pendingRef.current = null;
        };`,
)

// ---- 0.2.10: move the spark drift onto the compositor (CSS transform track) ----

patch(
  'spark track ref',
  '      const canvasRef = useRef(null), burstRef = useRef(null), triggerRef = useRef(null);',
  '      const canvasRef = useRef(null), burstRef = useRef(null), triggerRef = useRef(null), trackRef = useRef(null);',
)

patch(
  'sparks markup uses a compositor track',
  `            h('div', { className: 'dsh-codex-reasoning-effort-slider-sparks' }, h('canvas', { ref: canvasRef, className: 'dsh-codex-reasoning-effort-slider-particles', width: 496, height: 52 })),`,
  `            h('div', { className: 'dsh-codex-reasoning-effort-slider-sparks' },
              h('div', { className: 'dsh-codex-reasoning-effort-slider-sparks-track', ref: trackRef },
                h('canvas', { ref: canvasRef, className: 'dsh-codex-reasoning-effort-slider-particles', width: 496, height: 52 }))),`,
)

patch(
  'spark CSS uses a compositor track',
  '      .dsh-codex-reasoning-effort-slider-particles{display:block;width:var(--dsh-codex-reasoning-effort-slider-rail-width,248px);height:26px}',
  `      .dsh-codex-reasoning-effort-slider-sparks-track{position:absolute;inset:0;display:flex;width:200%;height:26px;will-change:transform;animation:dsh-codex-reasoning-effort-slider-sparkdrift var(--dsh-codex-reasoning-effort-slider-spark-duration,2.75s) linear infinite}
      .dsh-codex-reasoning-effort-slider-particles{display:block;flex:0 0 50%;width:50%;height:26px}
      @keyframes dsh-codex-reasoning-effort-slider-sparkdrift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}`,
)

patch(
  'spark draw loop paints once and lets CSS animate the drift',
  `      useEffect(() => {
        if (!present || pane !== 'effort') return;
        let frame = 0, last = 0, width = 248;
        const rail = railRef.current, canvas = canvasRef.current, burst = burstRef.current;
        if (!rail || !canvas || !burst) return;
        const ctx = canvas.getContext('2d'), bctx = burst.getContext('2d');
        const observer = new ResizeObserver(entries => {
          width = entries[0].contentRect.width || 248;
          canvas.width = Math.round(width * 2);
          rail.style.setProperty('--dsh-codex-reasoning-effort-slider-rail-width', \`\${width}px\`);
        });
        observer.observe(rail);
        function draw(time) {
          const delta = last ? Math.min(time - last, 50) / 1000 : 0;
          last = time;
          const current = latest.current;
          const m = motion.current;
          const effortSpeed = current.effort === 'low' ? 0.18 : current.effort === 'high' ? 0.45 : 0.3;
          const target = current.ultra ? (current.fast ? 1 : 0.65) : current.fast ? effortSpeed : 0;
          if (target !== m.target) {
            m.from = m.speed; m.target = target; m.changedAt = time;
          }
          const p = Math.min(1, Math.max(0, (time - m.changedAt) / (m.target ? 600 : 750)));
          m.speed = m.from + (m.target - m.from) * p * p * (3 - 2 * p);
          if (current.ultra || current.fast) m.travel += delta * m.speed;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          bctx.clearRect(0, 0, 144, 144);
          if (current.open) {
            const t = time / 1000, speed = current.ultra || current.fast ? m.speed : 0;
            particleSeeds.forEach(([px, py], i) => {
              const phase = i * 2.39;
              const offset = current.ultra ? m.travel * (145 + i % 6 * 17) : current.fast ? m.travel * (70 + i % 6 * 9) : 0;
              const x = ((px / 346 * width - offset + Math.sin(t * 9 + phase) * .7 * (1 - speed)) % width + width) % width;
              const y = (py + Math.cos(t * 10 + phase) * .55 * (1 - speed) + Math.sin(t * 1.3 + phase) * .8 * speed) * 26 / 36;
              const idle = .55 + .3 * (.5 + .5 * Math.sin(t * 1.1 + phase));
              const moving = .3 + .45 * (.5 + .5 * Math.sin(t * 2.4 + phase));
              const radius = (i % 7 === 0 ? 2.1 : i % 4 === 0 ? 1.55 : 1.1) * 26 / 36;
              ctx.beginPath(); ctx.arc(x * 2, y * 2, radius * 2, 0, Math.PI * 2);
              ctx.fillStyle = \`rgba(255,255,255,\${idle + (moving - idle) * speed})\`; ctx.fill();
            });
            if (m.burst && time - m.burst < 520) {
              const age = (time - m.burst) / 1000;
              for (let i = 0; i < 22; i++) {
                const angle = i * 2.399 + .18;
                const x = 72 + Math.cos(angle) * (43 + (48 + i % 5 * 12) * age * 2);
                const y = 72 + Math.sin(angle) * (43 + (48 + i % 4 * 10) * age * 2);
                bctx.beginPath(); bctx.arc(x, y, (i % 6 === 0 ? 2.3 : 1.35) * 2 * (1 - age), 0, Math.PI * 2);
                bctx.fillStyle = \`rgba(165,107,233,\${.7 * (1 - age / .52)})\`; bctx.fill();
              }
            }
          }
          frame = requestAnimationFrame(draw);
        }
        frame = requestAnimationFrame(draw);
        return () => { cancelAnimationFrame(frame); observer.disconnect(); };
      }, [efforts.length, pane, present]);`,
  `      useEffect(() => {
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
          rail.style.setProperty('--dsh-codex-reasoning-effort-slider-rail-width', \`\${width}px\`);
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
          const targetPx = current.ultra
            ? (current.fast ? 118 : 68)
            : current.fast ? 120 * effortSpeed : 0;
          if (m.changedAt === 0) { m.speed = targetPx; m.from = targetPx; m.target = targetPx; }
          if (targetPx !== m.target) { m.from = m.speed; m.target = targetPx; m.changedAt = time; }
          const span = current.ultra ? 1200 : 600;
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
      }, [efforts.length, pane, present]);`,
)

patch("live session identity", "latest.current = { open: present, fast, ultra, pane, disabled, effort: displayed, position: fraction };", "latest.current = { open: present, fast, ultra, pane, disabled, effort: displayed, position: fraction, sessionId };")
patch("reset shares Fast sequence", "const targetSession = sessionId;\n                setFast(false);", "const targetSession = sessionId;\n                const seq = ++fastWriteSeqRef.current;\n                setFast(false);")
{ const before = "if (sessionId !== targetSession) return;"; if (source.split(before).length - 1 !== 2) throw new Error("reset reply identity anchor count"); source = source.split(before).join("if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;"); }
{ const before = "if (seq !== fastWriteSeqRef.current || sessionId !== targetSession) return;"; if (source.split(before).length - 1 !== 2) throw new Error("toggle reply identity anchor count"); source = source.split(before).join("if (!mountedRef.current || seq !== fastWriteSeqRef.current || latest.current.sessionId !== targetSession) return;"); }
patch("invalidate Fast responses on session cleanup", "        stopDeferTimer();\n        pendingRef.current = null;", "        stopDeferTimer();\n        pendingRef.current = null;\n        fastWriteSeqRef.current += 1;")
// ---- 0.2.19: Max 与 Ultra 拆成两档；Ultra = max + 预算提示词 ----
// DeepSeek 官方档位只有 low/high/max（thinking off 之外），没有比 max 更高的真档位。
// 这里在 UI 上合成一个 Ultra 档：wire 值仍是 max，区别只在它会让 Host 注入提示词；
// 同时保留纯 max 档，让用户可以选择「要 max 但不要提示词」。两个档位只在 DeepSeek
// 路由上出现（GPT 等路由保持原生档位，Host 端另有 provider 门控）。
patch(
  'armed state',
  '      const [busy, setBusy] = useState(false);',
  `      const [busy, setBusy] = useState(false);
      // Ultra 是 UI 合成档：wire 值仍是 max，armed 决定 Host 是否注入预算提示词。
      const [armed, setArmed] = useState(false);`,
)

patch(
  'synthetic Ultra stop',
  `      const efforts = (model?.reasoning?.efforts || []).filter(e => order.includes(e.id))
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      const savedEffort = selection?.reasoningEffort || model?.reasoning?.defaultEffort;
      const displayed = preview || savedEffort;`,
  `      const efforts = (model?.reasoning?.efforts || []).filter(e => order.includes(e.id))
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      // Ultra = max 之上的合成档：只在 DeepSeek 路由上出现；wire 仍是 max。
      const ultraCapable = /^deepseek[-_]/.test(selection?.provider || '') && efforts.some(e => e.id === 'max');
      if (ultraCapable) efforts.push({ id: 'ultra', name: 'Ultra' });
      const savedEffort = selection?.reasoningEffort || model?.reasoning?.defaultEffort;
      const armedUltra = ultraCapable && armed === true && savedEffort === 'max';
      const displayed = preview || (armedUltra ? 'ultra' : savedEffort);`,
)

patch(
  'ultra styling follows the synthetic stop',
  "      const ultra = displayed === 'max';",
  "      const ultra = displayed === 'ultra';",
)

patch(
  'throttle reconcile by armed state',
  `      function syncThrottle(effortId) {
        if (!sessionId) return;
        const want = effortId === THROTTLE_EFFORT;
        const host = hostRef.current;
        if (host !== undefined && host.enabled === want && (!want || host.topEffortId === THROTTLE_EFFORT)) return;
        hostRef.current = { ...host, enabled: want, topEffortId: want ? THROTTLE_EFFORT : host ? host.topEffortId : undefined };
        writeHostState(sessionId, want, want ? THROTTLE_EFFORT : undefined).then(payload => {
          hostRef.current = { ...hostRef.current, enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined };
        }).catch(() => { hostRef.current = host; });
      }
      syncThrottleRef.current = syncThrottle;`,
  `      function syncThrottle(want) {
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
      syncThrottleRef.current = syncThrottle;`,
)

patch(
  'armed state drives the host record',
  `          hostRef.current = { enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined, fast: payload.fast === true };
          setFast(payload.fast === true);
          syncThrottleRef.current(savedEffort);
        }).catch(() => {});
        return () => { alive = false; };
      }, [sessionId]);
      useEffect(() => { syncThrottleRef.current(savedEffort); }, [savedEffort]);`,
  `          hostRef.current = { enabled: payload.enabled === true, topEffortId: payload.topEffortId || undefined, fast: payload.fast === true };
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
      }, [ultraCapable, armed]);`,
)

patch(
  'ultra activates the burst',
  `        if (id === 'max' && before !== 'max') enterUltra();
        else if (id !== 'max') {`,
  `        if (id === 'ultra' && before !== 'ultra') enterUltra();
        else if (id !== 'ultra') {`,
)

patch(
  'chooseEffort maps Ultra to wire max',
  `      function chooseEffort(id) {
        if (!selection || busyRef.current || !efforts.some(e => e.id === id)) return;
        // 运行中不落盘：先记住完整的意图，回合结束后由轮询补提交。
        showEffort(id);
        if (id === savedEffort) {
          pendingRef.current = null;
          stopDeferTimer();
          previewRef.current = null;
          setPreview(null);
          return;
        }
        void commit({ ...selection, reasoningEffort: id });
      }`,
  `      function chooseEffort(id) {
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
      }`,
)

patch(
  'model switch disarms Ultra',
  '        const id = same ? savedEffort : nextModel.reasoning?.defaultEffort;',
  '        const id = same ? savedEffort : nextModel.reasoning?.defaultEffort;\n        if (!same) setArmed(false);',
)

patch(
  'trigger styling follows displayed stop id',
  "h('button', { className: `dsh-codex-reasoning-effort-slider-trigger${displayed === 'max' ? ' ultra' : ''}`, 'data-effort': displayed || '', ref: triggerRef, disabled,",
  "h('button', { className: `dsh-codex-reasoning-effort-slider-trigger${displayed === 'ultra' ? ' ultra' : ''}`, 'data-effort': displayed || '', ref: triggerRef, disabled,",
)

patch(
  'model link title names the synthetic stop',
  "title: ultra ? modelName + ' · Ultra = 火力全开（已注入预算无上限）' : modelName",
  "title: ultra ? modelName + ' · Ultra = max 档 + 预算提示词' : modelName",
)

// ---- 0.2.20: Ultra on every max-capable route, Max gets its own colour/speed ----

patch(
  'efforts never duplicate a native ultra stop',
  `      const efforts = (model?.reasoning?.efforts || []).filter(e => order.includes(e.id))
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));`,
  `      const efforts = (model?.reasoning?.efforts || []).filter(e => order.includes(e.id) && e.id !== 'ultra')
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));`,
)

patch(
  'ultraCapable covers any provider with a max stop',
  `      // Ultra = max 之上的合成档：只在 DeepSeek 路由上出现；wire 仍是 max。
      const ultraCapable = /^deepseek[-_]/.test(selection?.provider || '') && efforts.some(e => e.id === 'max');`,
  `      // Ultra = max 之上的合成档（wire 仍是 max）：任何声明了 max 的路由都显示 Ultra。
      // 注入哪些文案由 Host 按 provider 选择（DeepSeek 用预算无上限，其余用中立文案）。
      const ultraCapable = efforts.some(e => e.id === 'max');`,
)

patch(
  'Max drifts without Fast and Ultra stays the fastest',
  `          const targetPx = current.ultra
            ? (current.fast ? 118 : 68)
            : current.fast ? 120 * effortSpeed : 0;`,
  `          const isMax = current.effort === 'max';
          const targetPx = current.ultra
            ? (current.fast ? 118 : 68)
            : isMax ? (current.fast ? 95 : 68)
            : current.fast ? 120 * effortSpeed : 0;`,
)

patch(
  'Max eases over a shorter span than Ultra',
  '          const span = current.ultra ? 1200 : 600;',
  '          const span = current.ultra ? 1200 : isMax ? 800 : 600;',
)

patch(
  'Max gets its own amber accent and visible sparks',
  '.dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-sparks{opacity:1}',
  `.dsh-codex-reasoning-effort-slider-popup.ultra .dsh-codex-reasoning-effort-slider-sparks{opacity:1}
      .dsh-codex-reasoning-effort-slider-popup[data-effort="max"] .dsh-codex-reasoning-effort-slider-sparks{opacity:1}
      .dsh-codex-reasoning-effort-slider-rail[data-effort="max"] .dsh-codex-reasoning-effort-slider-fill{background:linear-gradient(90deg,#fbbf24 0%,#f97316 100%)}
      .dsh-codex-reasoning-effort-slider-popup[data-effort="max"] .dsh-codex-reasoning-effort-slider-heading{color:#f59e0b}
      .dsh-codex-reasoning-effort-slider-trigger[data-effort="max"] .dsh-codex-reasoning-effort-slider-trigger-effort{color:#f59e0b}`,
)

patch(
  'reset disarms the synthetic Ultra stop',
  `                setFast(false);
                if (targetSession) {`,
  `                setFast(false);
                setArmed(false);
                if (targetSession) {`,
)

patch(
  'model link title is provider neutral',
  "title: ultra ? modelName + ' · Ultra = max 档 + 预算提示词' : modelName",
  "title: ultra ? modelName + ' · Ultra = max 档 + 提示词' : modelName",
)

fs.writeFileSync(target, source, 'utf8')
console.log('built ' + target + ' (' + String(Buffer.byteLength(source)) + ' bytes)')
