/**
 * UI 像素美术：像素边框（9-slice data URL 注入 CSS）/ 16×16 图标 / 像素艺术字标题
 * 全部运行时烘焙；无 canvas/toDataURL 的环境（如 Node 无头自测）自动跳过，回退原有样式与 emoji。
 */
import { bake, bakeText } from './bake.js';
import { iconSpriteName } from './icons.js';
import './art-icons-sideeffect.js';

let injected = false;

/** 生成 15×15 像素边框贴图：外黑描边 + 主色 2px + 内亮/暗斜面（3D 立体感） */
function makeBorder(main, light, dark) {
  const S = 15;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const t = c.getContext('2d');
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const e = Math.min(x, y, S - 1 - x, S - 1 - y);      // 到边缘距离
      const corner = (Math.min(x, S - 1 - x) < 1 && Math.min(y, S - 1 - y) < 1);
      let col = null;
      if (e === 0) col = corner ? null : '#05070a';
      else if (e === 1 || e === 2) col = main;
      else if (e === 3) col = (y < S / 2 || x < S / 2) ? light : dark;
      if (!col) continue;
      t.fillStyle = col;
      t.fillRect(x, y, 1, 1);
    }
  }
  return typeof c.toDataURL === 'function' ? c.toDataURL('image/png') : null;
}

function borderCSS(sel, url, extra) {
  return sel + ' { border-style: solid; border-color: transparent; border-width: 5px; border-radius: 0;' +
    ' border-image-source: url(' + url + '); border-image-slice: 5; border-image-width: 5px;' + (extra || '') + ' }\n';
}

/** 注入整套像素 UI 样式（只执行一次；失败静默回退） */
export function injectPixelCSS() {
  if (injected) return injected;
  injected = true;
  let gray, purple, teal, gold, red;
  try {
    gray = makeBorder('#5a708c', '#9fb4cf', '#2b3a4d');
    purple = makeBorder('#8d6bd6', '#c9b3ff', '#4a3585');
    teal = makeBorder('#3aa796', '#8fe3d4', '#1d5c52');
    gold = makeBorder('#d8a93c', '#ffe9a8', '#7a5a17');
    red = makeBorder('#c05050', '#ffb3ab', '#5e1d1d');
  } catch (e) { return false; }
  if (!gray) return false;
  const css = `
/* ===== 像素风 UI（运行时注入） ===== */
.screen { background: radial-gradient(ellipse at center, rgba(12,18,26,.9), rgba(2,4,8,.97)); }
.panel, #chestBox, #pauseStats, .resList { background: rgba(10,15,22,.92); }
.panel, #chestBox { ${''}border-style: solid; border-color: transparent; border-width: 5px;
  border-image-source: url(${gray}); border-image-slice: 5; border-image-width: 5px; border-radius: 0; }
.btn { border-radius: 0; border: none; letter-spacing: 3px;
  border-style: solid; border-color: transparent; border-width: 5px;
  border-image-source: url(${gold}); border-image-slice: 5; border-image-width: 5px;
  background: linear-gradient(180deg,#3a2c10,#241a08); box-shadow: 0 4px 0 rgba(0,0,0,.6); }
.btn.ghost { border-image-source: url(${gray}); background: linear-gradient(180deg,#1c2735,#131c28); }
.btn.danger { border-image-source: url(${red}); background: linear-gradient(180deg,#3a1414,#240b0b); }
.btn:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0,0,0,.6); }
/* HUD 条：像素边框 + 端头装饰 */
.bar { border-radius: 0; border: none; height: 15px;
  border-style: solid; border-color: transparent; border-width: 4px;
  border-image-source: url(${gray}); border-image-slice: 5; border-image-width: 4px;
  background: rgba(6,10,14,.8); }
.bar > i { inset: 2px; }
#hpFill { background: repeating-linear-gradient(180deg,#ff6b6b 0 3px,#c62828 3px 6px); }
#xpFill { background: repeating-linear-gradient(180deg,#7ee081 0 3px,#2e7d32 3px 6px); }
#hpBar::before, #hpBar::after, #xpBar::before, #xpBar::after {
  content: ''; position: absolute; top: -3px; width: 4px; height: calc(100% + 6px); background: #9fb4cf; z-index: 2; }
#hpBar::before, #xpBar::before { left: -4px; }
#hpBar::after, #xpBar::after { right: -4px; }
#bossBar { border-radius: 0; border-image-source: url(${red}); border-image-slice: 5; border-image-width: 4px;
  border-style: solid; border-color: transparent; border-width: 4px; }
#bossFill { background: repeating-linear-gradient(180deg,#ff8a65 0 3px,#b71c1c 3px 6px); }
/* 难度三卡：像素 9-slice 边框（青/金/红）+ 选中态内发光 */
.diffCard { border-style: solid; border-color: transparent; border-width: 4px;
  border-image-slice: 5; border-image-width: 4px; border-radius: 0; }
.diffCard.d-normal { border-image-source: url(${teal}); }
.diffCard.d-hard { border-image-source: url(${gold}); }
.diffCard.d-hell { border-image-source: url(${red}); }
.diffCard.on { background: linear-gradient(180deg,#2a3648,#141d29);
  box-shadow: 0 0 0 2px rgba(255,255,255,.13) inset, 0 3px 0 rgba(0,0,0,.55); }
.diffCard .dIcon .pxico, #btnSound .pxico { width: 22px; height: 22px; vertical-align: -6px; }
/* 像素数字风格：等宽 + 硬描边 */
#timer, #killBox, #coinBox, #lvlBadge, .bar > span, .resRow b, .mName span {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  text-shadow: 2px 0 0 #000, -2px 0 0 #000, 0 2px 0 #000, 0 -2px 0 #000, 2px 2px 0 #000; }
#timer { letter-spacing: 3px; }
/* 图标格 */
.ico { border-radius: 0; background: rgba(8,12,18,.85);
  border-style: solid; border-color: transparent; border-width: 4px;
  border-image-source: url(${gray}); border-image-slice: 5; border-image-width: 4px; }
.ico.evo { border-image-source: url(${gold}); }
.ico.pass { border-image-source: url(${teal}); }
.pxico { width: 22px; height: 22px; image-rendering: pixelated; display: block; }
.ico .pxico { width: 22px; height: 22px; }
/* 三选一卡片：像素边框 + 稀有度底色 */
.card { border-radius: 0; border: none; box-shadow: 0 6px 0 rgba(0,0,0,.5);
  border-style: solid; border-color: transparent; border-width: 5px;
  border-image-source: url(${gray}); border-image-slice: 5; border-image-width: 5px;
  background: linear-gradient(180deg,#232f40,#161f2c); }
.card.w-weapon { border-image-source: url(${purple}); background: linear-gradient(180deg,#2b2440,#1a1626); }
.card.w-passive { border-image-source: url(${teal}); background: linear-gradient(180deg,#1d3336,#12211f); }
.card.w-coin { border-image-source: url(${gold}); background: linear-gradient(180deg,#3a2c10,#241a08); }
.card.w-evo { border-image-source: url(${gold});
  background: linear-gradient(180deg,#3d2c55,#241a33); box-shadow: 0 0 22px rgba(255,213,79,.35), 0 6px 0 rgba(0,0,0,.5); }
.card .cIcon { line-height: 0; }
.card .cIcon .pxico { width: 44px; height: 44px; margin: 0 auto; }
/* 局外强化 */
.metaRow .mIcon { line-height: 0; }
.metaRow .mIcon .pxico { width: 30px; height: 30px; margin: 0 auto; }
.pip { width: 12px; height: 12px; border-radius: 0; background: #22303f;
  border: 2px solid #05070a; box-shadow: inset 2px 2px 0 rgba(255,255,255,.08); }
.pip.on { background: linear-gradient(180deg,#ffe9a8,#d8a93c); border-color: #05070a;
  box-shadow: inset 2px 2px 0 rgba(255,255,255,.5); }
.buyBtn { border-radius: 0; border: 3px solid #05070a; box-shadow: inset 2px 2px 0 rgba(255,255,255,.45), inset -2px -2px 0 rgba(0,0,0,.35); }
.buyBtn.max, .buyBtn.poor { background: #26333f; box-shadow: inset 2px 2px 0 rgba(255,255,255,.12); }
/* 结算 / 暂停 */
.resRow { border-bottom: 2px dashed rgba(159,180,207,.25); }
.resTitle { text-shadow: 3px 3px 0 #000; letter-spacing: 6px; }
h2.sec { text-shadow: 2px 2px 0 #000; }
/* 标题像素字 */
#menuWord { line-height: 0; margin-bottom: 6px; }
#menuWord img { image-rendering: pixelated; width: min(86vw, 560px); }
.title { font-size: clamp(22px, 6vw, 40px); letter-spacing: 10px;
  text-shadow: 3px 3px 0 #000, 0 0 24px rgba(255,157,60,.35); }
#chestIcon { line-height: 0; }
#chestIcon .pxico { width: 92px; height: 92px; margin: 0 auto; image-rendering: pixelated; }
.evoCard { margin: 4px auto 12px; padding: 10px 14px; width: min(80vw, 340px);
  border-style: solid; border-color: transparent; border-width: 5px;
  border-image-source: url(${gold}); border-image-slice: 5; border-image-width: 5px;
  background: linear-gradient(180deg,#3d2c55,#241a33); text-align: center; }
.evoCard .pxico { width: 56px; height: 56px; margin: 0 auto 6px; image-rendering: pixelated; }
`;
  try {
    const st = document.createElement('style');
    st.id = 'pxcss';
    st.textContent = css;
    const head = document.head || document.documentElement;
    if (head && head.appendChild) head.appendChild(st);
    return true;
  } catch (e) { return false; }
}

/** 图标 HTML（<img data URL>）；不可用时返回 null 由调用方回退 emoji */
export function iconHTML(key, cls) {
  const name = iconSpriteName(key);
  if (!name) return null;
  let url = null;
  try { url = bake(name, 'idle', 0).c.toDataURL('image/png'); } catch (e) { url = null; }
  if (!url) return null;
  return '<img class="pxico' + (cls ? ' ' + cls : '') + '" src="' + url + '" alt="">';
}

/** 开始页像素艺术字标题（像素矩阵拼大字 → data URL） */
export function wordmarkHTML() {
  try {
    const c = bakeText('NIGHT SURVIVORS', 6, '#ffd54f', '#6d1f2c');
    if (typeof c.toDataURL !== 'function') return null;
    return '<img src="' + c.toDataURL('image/png') + '" alt="NIGHT SURVIVORS">';
  } catch (e) { return null; }
}
