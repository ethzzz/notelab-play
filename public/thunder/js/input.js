/**
 * 输入：触控拖拽 + 鼠标拖拽 + 键盘（方向/WASD 移动、X 保险、P 暂停、Enter/Space 确认）
 * ------------------------------------------------------------------
 * 统一抽象为一个可变状态对象（零分配：事件里只写既有字段，不建对象）。
 * 红线4：无 window/document（node 无头）→ 不挂监听，仅提供 simulate API 供断言驱动。
 * 坐标：屏幕 client 坐标 → 逻辑 480×800 坐标（由 main 注入 view 换算参数）。
 */
export function createInput(env, handlers) {
  const H = handlers || {};
  const input = {
    mode: 'none',                 // 'key' | 'touch' | 'mouse' | 'none'
    ax: 0, ay: 0,                 // 键盘归一化轴
    fire: false,                  // 手动射击（自动射击关闭时生效）
    bombPressed: false,
    navLeft: false, navRight: false, navUp: false, navDown: false,
    pausePressed: false,
    confirmPressed: false,
    backPressed: false,
    keys: Object.create(null),
    drag: { active: false, id: -1, x: 0, y: 0, sx: 0, sy: 0, bx: 0, by: 0 },
    // hover：鼠标位置是否已知（收到过 mousemove）。用于 UI 命中测试驱动鼠标样式，
    //        未移动过鼠标时不参与命中，避免 (0,0) 初值误命中左上角元素。
    pointer: { x: 0, y: 0, down: false, moved: false, downT: 0, hover: false },
    view: { scale: 1, ox: 0, oy: 0, left: 0, top: 0 },
    attached: false,
    gain: 1.0,                    // 拖拽灵敏度（逻辑像素 / 屏幕像素）
  };

  /* ---- 逻辑坐标换算 ---- */
  function toLogical(cx, cy, out) {
    const v = input.view;
    out.x = (cx - v.left - v.ox) / v.scale;
    out.y = (cy - v.top - v.oy) / v.scale;
    return out;
  }
  const _pt = { x: 0, y: 0 };

  /* ---- 无头/无 DOM：仅提供模拟接口 ---- */
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    input.simulate = {
      key(code, down) {
        const a = KEY_MAP[code];
        if (a) input.keys[a] = !!down;
        if (down) {
          if (code === 'KeyX' || code === 'KeyB') input.bombPressed = true;
          else if (code === 'KeyP' || code === 'Escape') input.pausePressed = true;
          else if (code === 'Enter' || code === 'Space') input.confirmPressed = true;
          else if (code === 'ArrowLeft') input.navLeft = true;
          else if (code === 'ArrowRight') input.navRight = true;
          else if (code === 'ArrowUp') input.navUp = true;
          else if (code === 'ArrowDown') input.navDown = true;
        }
        refreshAxis(input);
        return input;
      },
      axis(x, y) { input.keys.left = x < 0; input.keys.right = x > 0; input.keys.up = y < 0; input.keys.down = y > 0; refreshAxis(input); return input; },
      tap(x, y) { if (H.onTap) H.onTap(x, y, input); return input; },
      dragTo(x, y) {
        input.mode = 'touch';
        const d = input.drag;
        if (!d.active) {
          d.active = true; d.sx = x; d.sy = y; d.bx = x; d.by = y; d.anchored = false;
          if (H.onDragStart) H.onDragStart(x, y, input);
        }
        d.x = d.bx + (x - d.sx) * input.gain;
        d.y = d.by + (y - d.sy) * input.gain;
        return input;
      },
      dragStart(x, y) {
        input.mode = 'touch';
        const d = input.drag;
        d.active = true; d.sx = x; d.sy = y; d.x = x; d.y = y; d.bx = x; d.by = y; d.anchored = false;
        if (H.onDragStart) H.onDragStart(x, y, input);
        return input;
      },
      dragEnd() { input.drag.active = false; return input; },
      bomb() { input.bombPressed = true; return input; },
      confirm() { input.confirmPressed = true; return input; },
      pause() { input.pausePressed = true; return input; },
    };
    return input;
  }

  /* ---- 浏览器：键盘 ---- */
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (KEY_MAP[e.code]) e.preventDefault(); return; }
    const a = KEY_MAP[e.code];
    if (a) { input.keys[a] = true; input.mode = 'key'; e.preventDefault(); }
    if (e.code === 'ArrowLeft') input.navLeft = true;
    else if (e.code === 'ArrowRight') input.navRight = true;
    else if (e.code === 'ArrowUp') input.navUp = true;
    else if (e.code === 'ArrowDown') input.navDown = true;
    // 仅记录边沿标志，由 main.step() 单一消费者处理（避免双路触发互相抵消）
    if (e.code === 'KeyX' || e.code === 'KeyB') input.bombPressed = true;
    else if (e.code === 'KeyP' || e.code === 'Escape') input.pausePressed = true;
    else if (e.code === 'Enter' || e.code === 'Space') {
      input.confirmPressed = true;
      input.fire = e.code === 'Space';
      e.preventDefault();
    }
    refreshAxis(input);
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    const a = KEY_MAP[e.code];
    if (a) { input.keys[a] = false; e.preventDefault(); }
    if (e.code === 'Space') input.fire = false;
    refreshAxis(input);
  }, { passive: false });

  window.addEventListener('blur', () => {
    for (const k in input.keys) input.keys[k] = false;
    refreshAxis(input);
    releaseDrag(input);
  });

  /* ---- 触控 / 鼠标 ---- */
  function pointerDown(cx, cy, id, isTouch) {
    toLogical(cx, cy, _pt);
    input.pointer.x = _pt.x; input.pointer.y = _pt.y;
    input.pointer.down = true; input.pointer.moved = false;
    input.pointer.downT = now();
    // UI 优先：菜单态点击交给 UI 命中测试，命中则不启动拖拽
    if (H.onTap && H.onTap(_pt.x, _pt.y, input, true) === true) { input.drag.active = false; return; }
    if (isTouch) input.mode = 'touch';
    else if (input.mode !== 'touch') input.mode = 'mouse';
    const d = input.drag;
    d.active = true; d.id = id;
    d.sx = _pt.x; d.sy = _pt.y;
    d.x = _pt.x; d.y = _pt.y;
    d.bx = _pt.x; d.by = _pt.y;   // 默认锚点=触点
    d.anchored = false;
    if (H.onDragStart) H.onDragStart(_pt.x, _pt.y, input);   // 可写回机体锚点并置 anchored
  }
  function pointerMove(cx, cy, id) {
    toLogical(cx, cy, _pt);
    input.pointer.x = _pt.x; input.pointer.y = _pt.y;
    const d = input.drag;
    if (!d.active || (id != null && d.id !== id && id !== -1)) return;
    if (Math.abs(_pt.x - d.sx) > 3 || Math.abs(_pt.y - d.sy) > 3) input.pointer.moved = true;
    d.x = d.bx + (_pt.x - d.sx) * input.gain;
    d.y = d.by + (_pt.y - d.sy) * input.gain;
  }
  function pointerUp(cx, cy, id) {
    toLogical(cx, cy, _pt);
    input.pointer.down = false;
    const d = input.drag;
    if (d.active && (id == null || d.id === id || d.id === -1)) {
      // 轻点（未拖动、时间短）视作 UI 点击
      if (!input.pointer.moved && now() - input.pointer.downT < 320) {
        if (H.onTap) H.onTap(_pt.x, _pt.y, input, false);
      }
      releaseDrag(input);
    }
  }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  input.attach = function (canvas) {
    if (input.attached || !canvas) return false;
    input.attached = true;
    canvas.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0]; if (!t) return;
      pointerDown(t.clientX, t.clientY, t.identifier, true);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        pointerMove(t.clientX, t.clientY, t.identifier);
      }
      e.preventDefault();
    }, { passive: false });
    const tup = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        pointerUp(t.clientX, t.clientY, t.identifier);
      }
      e.preventDefault();
    };
    canvas.addEventListener('touchend', tup, { passive: false });
    canvas.addEventListener('touchcancel', tup, { passive: false });
    canvas.addEventListener('mousedown', (e) => { pointerDown(e.clientX, e.clientY, -1, false); });
    // 鼠标移动：未按下时也要更新逻辑坐标，供 UI hover 命中（canvas 无 DOM 元素，
    //           鼠标样式只能按命中区动态切换）；按下时额外走拖拽换算。
    window.addEventListener('mousemove', (e) => {
      toLogical(e.clientX, e.clientY, _pt);
      input.pointer.x = _pt.x; input.pointer.y = _pt.y;
      input.pointer.hover = true;
      if (input.pointer.down) pointerMove(e.clientX, e.clientY, -1);
    });
    window.addEventListener('mouseup', (e) => { pointerUp(e.clientX, e.clientY, -1); });
    // 鼠标移出画布后不再有有效悬停位置（避免样式停留在最后一次命中的结果）
    canvas.addEventListener('mouseleave', () => { input.pointer.hover = false; });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    return true;
  };

  return input;
}

const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

/** 键盘轴 → 归一化（对角线不加速） */
export function refreshAxis(input) {
  const k = input.keys;
  let x = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  let y = (k.down ? 1 : 0) - (k.up ? 1 : 0);
  const l = Math.sqrt(x * x + y * y);
  if (l > 0) { x /= l; y /= l; }
  input.ax = x; input.ay = y;
  return input;
}

export function releaseDrag(input) {
  const d = input.drag;
  d.active = false; d.id = -1;
}

export { KEY_MAP };
