/**
 * 地面 chunk 烘焙：多层噪点草地（深绿基底 + 草叶纹理 + 石块/花朵点缀）
 * 全部在启动时烘焙成两张 pattern 贴图（基底 96px + 点缀 192px 错开周期），
 * 运行时每帧仅 2 次 fillRect 平铺，绝不做每帧像素绘制。
 */
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 基底草地：深绿 + 噪点 + 草叶 */
function bakeBase() {
  const S = 96, P = 2;                       // P = 像素粒度（保持像素风硬边）
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const t = c.getContext('2d');
  const rnd = mulberry(20260908);
  t.fillStyle = '#1c2c1f';
  t.fillRect(0, 0, S, S);
  // 层1：大块明暗斑（土壤起伏）
  for (let i = 0; i < 26; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0, w = (4 + rnd() * 10) | 0, h = (3 + rnd() * 8) | 0;
    t.fillStyle = rnd() > 0.5 ? 'rgba(38,62,42,0.5)' : 'rgba(18,32,22,0.55)';
    t.fillRect(x - x % P, y - y % P, w - w % P, h - h % P);
  }
  // 层2：细噪点
  for (let i = 0; i < 620; i++) {
    const x = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P, y = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P;
    const v = rnd();
    t.fillStyle = v > 0.82 ? 'rgba(122,178,124,0.30)' : v > 0.5 ? 'rgba(26,46,30,0.5)' : 'rgba(74,120,80,0.24)';
    t.fillRect(x, y, P, P);
  }
  // 层3：草叶纹理（2~3 像素的竖叶）
  for (let i = 0; i < 90; i++) {
    const x = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P, y = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P;
    const h = rnd() > 0.6 ? 6 : 4;
    t.fillStyle = rnd() > 0.5 ? 'rgba(104,166,108,0.42)' : 'rgba(56,98,62,0.55)';
    t.fillRect(x, y - h, P, h);
    t.fillRect(x + (rnd() > 0.5 ? P : -P), y - h + P, P, h - P);
  }
  return c;
}

/** 合成 chunk：基底 2×2 平铺 + 点缀（192px 周期，运行时仅 1 次 pattern fillRect） */
function bakeChunk(base) {
  const S = 192, P = 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const t = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) t.drawImage(base, x * 96, y * 96, 96, 96);
  const rnd = mulberry(777001);
  const px = (x, y, col) => { t.fillStyle = col; t.fillRect(x - x % P, y - y % P, P, P); };
  // 石块
  for (let i = 0; i < 5; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0, w = 3 + ((rnd() * 3) | 0);
    for (let k = 0; k < w; k++) {
      px(x + k * P, y, '#4d565e'); px(x + k * P, y + P, '#3a4147');
      if (k > 0 && k < w - 1) px(x + k * P, y - P, '#68737b');
    }
    px(x - P, y + P, '#3a4147'); px(x + w * P, y + P, '#3a4147');
  }
  // 花朵（三种花色）
  const FLOWERS = ['#a8607a', '#b9b4a0', '#b09a48'];
  for (let i = 0; i < 6; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0, col = FLOWERS[(rnd() * 3) | 0];
    px(x, y, col); px(x + P, y, col); px(x, y + P, col); px(x + P, y + P, col);
    px(x + P, y - P, '#f7f3e2'); px(x, y + P * 2, '#4c7a50');
  }
  // 亮草丛
  for (let i = 0; i < 14; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    px(x, y, '#5d9a64'); px(x + P, y - P, '#6fae76'); px(x - P, y - P, '#4c8553'); px(x, y - P * 2, '#7fc087');
  }
  // 枯枝
  for (let i = 0; i < 4; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    px(x, y, '#413425'); px(x + P, y, '#4a3b2a'); px(x + P * 2, y - P, '#3d3023');
  }
  return c;
}

/** 熔岩基底：暗红岩面 + 噪点 + 灼热裂纹底色 */
function bakeBaseLava() {
  const S = 96, P = 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const t = c.getContext('2d');
  const rnd = mulberry(20260500);
  t.fillStyle = '#200a0a';
  t.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0, w = (4 + rnd() * 10) | 0, h = (3 + rnd() * 8) | 0;
    t.fillStyle = rnd() > 0.5 ? 'rgba(58,20,16,0.55)' : 'rgba(14,5,5,0.6)';
    t.fillRect(x - x % P, y - y % P, w - w % P, h - h % P);
  }
  for (let i = 0; i < 620; i++) {
    const x = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P, y = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P;
    const v = rnd();
    t.fillStyle = v > 0.86 ? 'rgba(150,52,30,0.34)' : v > 0.5 ? 'rgba(30,10,8,0.5)' : 'rgba(96,34,22,0.26)';
    t.fillRect(x, y, P, P);
  }
  // 玄武岩碎块纹理
  for (let i = 0; i < 70; i++) {
    const x = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P, y = ((rnd() * S) | 0) - ((rnd() * S) | 0) % P;
    const h = rnd() > 0.6 ? 5 : 3;
    t.fillStyle = rnd() > 0.5 ? 'rgba(74,26,20,0.4)' : 'rgba(24,8,8,0.55)';
    t.fillRect(x, y - h, P, h);
  }
  return c;
}

/** 熔岩 chunk：基底 2×2 + 裂纹（暗缝）+ 裂纹发光点（橙红）+ 焦岩 */
function bakeChunkLava(base) {
  const S = 192, P = 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const t = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) t.drawImage(base, x * 96, y * 96, 96, 96);
  const rnd = mulberry(880021);
  const px = (x, y, col) => { t.fillStyle = col; t.fillRect(x - x % P, y - y % P, P, P); };
  // 裂纹：随机游走折线，缝内暗色 + 缝缘灼光
  for (let i = 0; i < 7; i++) {
    let x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    let dx = rnd() > 0.5 ? P : -P, dy = rnd() > 0.5 ? P : -P;
    const len = 10 + ((rnd() * 16) | 0);
    for (let k = 0; k < len; k++) {
      px(x, y, '#160404');
      if (k % 3 === 0) px(x + (rnd() > 0.5 ? P : -P), y, 'rgba(255,87,34,0.5)');
      if (k % 5 === 2) px(x, y + (rnd() > 0.5 ? P : -P), 'rgba(255,152,0,0.42)');
      if (rnd() > 0.72) { const t2 = dx; dx = dy; dy = t2; }
      if (rnd() > 0.86) dx = -dx;
      if (rnd() > 0.86) dy = -dy;
      x += dx; y += dy;
      if (x < 0 || y < 0 || x >= S || y >= S) break;
    }
    // 裂纹交汇处的发光点
    px(x, y, '#ff7043'); px(x + P, y, '#ffb74d'); px(x, y + P, '#ff5722');
  }
  // 焦岩块
  for (let i = 0; i < 5; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0, w = 3 + ((rnd() * 3) | 0);
    for (let k = 0; k < w; k++) {
      px(x + k * P, y, '#4a2c28'); px(x + k * P, y + P, '#2e1a17');
      if (k > 0 && k < w - 1) px(x + k * P, y - P, '#6b3a30');
    }
  }
  // 余烬亮点
  for (let i = 0; i < 10; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    px(x, y, '#ff8a65'); px(x + P, y, '#ffccbc');
  }
  return c;
}

/** 地面主题混合系数：5:00 BOSS 登场起 2s 交叉淡入到熔岩（之后保持熔岩） */
export function groundMix(g) {
  const t = g.t || 0;
  if (t < 300) return 0;
  return Math.min(1, (t - 300) / 2);
}

/** 屏幕四周暗角（烘焙一次，每帧 1 次 drawImage） */
function bakeVignetteDark(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, w | 0); c.height = Math.max(2, h | 0);
  const t = c.getContext('2d');
  const gr = t.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.34,
    c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.74);
  gr.addColorStop(0, 'rgba(4,8,6,0)');
  gr.addColorStop(0.62, 'rgba(4,8,6,0.10)');
  gr.addColorStop(0.85, 'rgba(3,6,4,0.34)');
  gr.addColorStop(1, 'rgba(2,4,3,0.62)');
  t.fillStyle = gr;
  t.fillRect(0, 0, c.width, c.height);
  return c;
}

export function rebuildVignetteDark(g) {
  g.vignetteDark = bakeVignetteDark(g.vw, g.vh);
}

export function buildGroundArt(ctx, g) {
  g.groundBase = ctx.createPattern(bakeChunk(bakeBase()), 'repeat');
  g.groundLava = ctx.createPattern(bakeChunkLava(bakeBaseLava()), 'repeat');   // 第二主题：熔岩
  g.groundDeco = null;
  g.vignetteDark = bakeVignetteDark(g.vw, g.vh);
}
