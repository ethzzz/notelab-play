/**
 * 输入模块：键盘（WASD / 方向键）+ 全屏触屏虚拟摇杆
 * 摇杆规则：手指按下处即摇杆中心，拖动方向即移动方向，松手停止。
 */
export const inputState = {
  keys: Object.create(null),
  // 归一化移动向量（-1..1）
  mx: 0, my: 0,
  // 摇杆可视信息（供 canvas 绘制）
  joy: { active: false, ox: 0, oy: 0, dx: 0, dy: 0, len: 0 },
  pointerCount: 0,
};

const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

let handlers = null;
let touchId = null;          // 当前控制摇杆的触摸点 id
const JOY_MAX = 68;          // 摇杆最大半径（px）
const JOY_DEAD = 8;          // 死区（px），避免手指轻触就飘移
const JOY_FULL = 46;         // 达到满速所需的位移（px），越小越灵敏

export function initInput(canvas, h) {
  handlers = h || {};

  window.addEventListener('keydown', (e) => {
    const a = KEY_MAP[e.code];
    if (a) { inputState.keys[a] = true; e.preventDefault(); }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (handlers.onPause) handlers.onPause(); e.preventDefault(); }
    if (e.code === 'Enter' || e.code === 'Space') { if (handlers.onConfirm) handlers.onConfirm(); }
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    const a = KEY_MAP[e.code];
    if (a) { inputState.keys[a] = false; e.preventDefault(); }
  }, { passive: false });

  window.addEventListener('blur', () => { inputState.keys = Object.create(null); releaseJoy(); });

  // ---- 触屏 ----
  const down = (e) => {
    if (touchId !== null) return;                    // 只跟随第一根手指
    const t = e.changedTouches[0];
    if (!t) return;
    // 点在 UI 按钮上不劫持
    if (t.target && t.target.closest && t.target.closest('.screen, #btnPause')) return;
    touchId = t.identifier;
    inputState.joy.active = true;
    inputState.joy.ox = t.clientX; inputState.joy.oy = t.clientY;
    inputState.joy.dx = 0; inputState.joy.dy = 0; inputState.joy.len = 0;
    e.preventDefault();
  };
  const move = (e) => {
    if (touchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== touchId) continue;
      let dx = t.clientX - inputState.joy.ox, dy = t.clientY - inputState.joy.oy;
      const len = Math.hypot(dx, dy);
      const cl = Math.min(len, JOY_MAX);
      inputState.joy.len = len;
      if (len > JOY_DEAD) {
        const ux = dx / len, uy = dy / len;
        inputState.joy.dx = ux * cl;
        inputState.joy.dy = uy * cl;
        // 线性行程（死区→满速），保留模拟量微调能力
        const v = Math.min(1, (len - JOY_DEAD) / (JOY_FULL - JOY_DEAD));
        inputState.mx = ux * v;
        inputState.my = uy * v;
      } else {
        inputState.joy.dx = dx; inputState.joy.dy = dy;
        inputState.mx = 0; inputState.my = 0;
      }
      e.preventDefault();
    }
  };
  const up = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touchId) { releaseJoy(); e.preventDefault(); }
    }
  };
  canvas.addEventListener('touchstart', down, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', up, { passive: false });
  canvas.addEventListener('touchcancel', up, { passive: false });
  // 屏蔽双击缩放 / 右键菜单
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}

function releaseJoy() {
  touchId = null;
  inputState.joy.active = false;
  inputState.joy.dx = 0; inputState.joy.dy = 0; inputState.joy.len = 0;
  inputState.mx = 0; inputState.my = 0;
}

/** 每帧读取：合并键盘与摇杆，返回归一化向量（写入 out） */
export function readMove(out) {
  const k = inputState.keys;
  let x = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  let y = (k.down ? 1 : 0) - (k.up ? 1 : 0);
  if (x !== 0 || y !== 0) {
    const l = Math.hypot(x, y); out.x = x / l; out.y = y / l; out.moving = true;
  } else if (inputState.joy.active && inputState.joy.len > JOY_DEAD) {
    out.x = inputState.mx; out.y = inputState.my; out.moving = true;
  } else {
    out.x = 0; out.y = 0; out.moving = false;
  }
  return out;
}
