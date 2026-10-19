/**
 * 像素精灵烘焙器（零外部资源）
 * ------------------------------------------------------------------
 * 每个精灵 = 调色板(pal) + 动画(anims: 名称 → 帧数组，每帧为字符串像素矩阵)。
 * 矩阵中每个字符映射调色板一种颜色，'.' 为透明。
 * 运行时一次性烘焙到离屏 canvas（ss 倍超采样），绘制只做 drawImage —— 绝不在每帧做像素级绘制。
 *
 * 变体(variant)：
 *   null    原色
 *   flash   受击闪白（描边转浅灰白，其余纯白）
 *   elite   精英：描边转红 + 眼转红（配合脚下红影与红光）
 * 翻转(flip)：水平镜像（玩家/弹道朝向），同样烘焙缓存，不占用每帧 transform。
 */
const registry = new Map();
const cache = new Map();

export function defineSprite(name, def) {
  def.anims = def.anims || { idle: def.frames || [[]] };
  if (def.frames) delete def.frames;
  def.ss = def.ss || 3;
  def.fps = def.fps || 6;
  // 预计算：宽高比 / 各动画帧数 / 显示倍率（绘制热路径零 Map 查询、零分配）
  const f0 = def.anims.idle ? def.anims.idle[0] : [['....']];
  def._aspect = f0.length / f0[0].length;
  def._nf = {};
  for (const k in def.anims) def._nf[k] = def.anims[k].length;
  def._dw = def.dw != null ? def.dw : 2.4;
  registry.set(name, def);
  return def;
}
export function spriteDef(name) { return registry.get(name); }
export function spriteNames() { return [...registry.keys()]; }
export function animNames(name) { const d = registry.get(name); return d ? Object.keys(d.anims) : []; }
export function frameCount(name, anim) {
  const d = registry.get(name);
  return d && d.anims[anim] ? d.anims[anim].length : 0;
}

/** 变体调色板 */
function paletteFor(def, variant) {
  if (!variant) return def.pal;
  const out = {};
  const ok = def.outline || 'o', ek = def.eye || 'e';
  for (const k in def.pal) {
    let c = def.pal[k];
    if (variant === 'flash') c = k === ok ? '#dfe6f2' : '#ffffff';
    else if (variant === 'elite') {
      if (k === ok) c = '#ff2d2d';
      else if (k === ek) c = '#ff5252';
    }
    out[k] = c;
  }
  return out;
}

/** 烘焙一帧 → { c:canvas, w, h, ss }（缓存）
 *  palOver/palKey：按调用方调色板覆盖（如死亡碎块沿用敌人配色），参与缓存键 */
export function bake(name, anim, frame, variant, flip, palOver, palKey) {
  const key = name + '|' + anim + '|' + frame + '|' + (variant || '') + '|' + (flip ? 1 : 0) + '|' + (palKey || '');
  const hit = cache.get(key);
  if (hit) return hit;
  const def = registry.get(name);
  if (!def) return null;
  const frames = def.anims[anim] || def.anims.idle;
  const rows = frames[((frame % frames.length) + frames.length) % frames.length];
  const ss = def.ss;
  const h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w * ss; c.height = h * ss;
  const t = c.getContext('2d');
  const pal = paletteFor(def, variant);
  if (palOver) for (const k in palOver) pal[k] = palOver[k];
  for (let y = 0; y < h; y++) {
    let row = rows[y];
    if (flip) row = row.split('').reverse().join('');
    let x = 0;
    while (x < w) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') { x++; continue; }
      let run = 1;
      while (x + run < w && row[x + run] === ch) run++;
      const col = pal[ch];
      if (col) { t.fillStyle = col; t.fillRect(x * ss, y * ss, run * ss, ss); }
      x += run;
    }
  }
  const spr = { c, w, h, ss, name, anim, frame, variant: variant || '', flip: !!flip };
  cache.set(key, spr);
  return spr;
}

/** 取精灵（默认原色、不翻转） */
export function pix(name, anim, frame, variant, flip) { return bake(name, anim || 'idle', frame || 0, variant, flip); }

/** 居中绘制（世界坐标）；dw/dh 为世界像素尺寸 */
export function drawPix(ctx, spr, x, y, dw, dh) {
  if (!spr) return;
  ctx.drawImage(spr.c, x - dw / 2, y - dh / 2, dw, dh);
}

/** 按碰撞半径换算显示尺寸：世界宽 = r * dw 倍率 */
export function displaySize(def, r) {
  const k = def.dw != null ? def.dw : 2.4;
  const w = r * k;
  const fr = def.anims.idle ? def.anims.idle[0] : [];
  const hgt = fr.length || 16, wid = (fr[0] || '').length || 16;
  return { w, h: w * hgt / wid };
}

export function spriteCacheSize() { return cache.size; }
export function clearSpriteCache() { cache.clear(); }

/* ---------------- 图标 data URL（UI 用，失败时调用方回退 emoji） ---------------- */
const urlCache = new Map();
export function iconURL(name, px) {
  const key = name + '@' + (px || 32);
  if (urlCache.has(key)) return urlCache.get(key);
  let url = null;
  try {
    const spr = bake(name, 'idle', 0, null, false);
    if (spr && typeof spr.c.toDataURL === 'function') url = spr.c.toDataURL('image/png');
  } catch (e) { url = null; }
  urlCache.set(key, url);
  return url;
}

/* ---------------- 像素字体（5×7，用于标题大字 / 结算数字点缀） ---------------- */
export const FONT5 = {
  A: ['.##..', '#..#.', '####.', '#..#.', '#..#.'],
  B: ['###..', '#..#.', '###..', '#..#.', '###..'],
  C: ['.###.', '#....', '#....', '#....', '.###.'],
  D: ['###..', '#..#.', '#..#.', '#..#.', '###..'],
  E: ['####.', '#....', '###..', '#....', '####.'],
  F: ['####.', '#....', '###..', '#....', '#....'],
  G: ['.###.', '#....', '#.##.', '#..#.', '.###.'],
  H: ['#..#.', '#..#.', '####.', '#..#.', '#..#.'],
  I: ['###..', '.#...', '.#...', '.#...', '###..'],
  J: ['..##.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  L: ['#....', '#....', '#....', '#....', '####.'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#.', '##.#.', '#.##.', '#..#.', '#..#.'],
  O: ['.##..', '#..#.', '#..#.', '#..#.', '.##..'],
  P: ['###..', '#..#.', '###..', '#....', '#....'],
  Q: ['.##..', '#..#.', '#..#.', '#.##.', '.###.'],
  R: ['###..', '#..#.', '###..', '#.#..', '#..#.'],
  S: ['.###.', '#....', '.##..', '...#.', '###..'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#..#.', '#..#.', '#..#.', '#..#.', '.##..'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#..#.', '#..#.', '.##..', '#..#.', '#..#.'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['####.', '...#.', '.#...', '#....', '####.'],
  '0': ['.##..', '#..#.', '#..#.', '#..#.', '.##..'],
  '1': ['..#..', '.##..', '..#..', '..#..', '#####'],
  '2': ['###..', '...#.', '.##..', '#....', '####.'],
  '3': ['###..', '...#.', '.##..', '...#.', '###..'],
  '4': ['#..#.', '#..#.', '####.', '...#.', '...#.'],
  '5': ['####.', '#....', '###..', '...#.', '###..'],
  '6': ['.###.', '#....', '###..', '#..#.', '.##..'],
  '7': ['####.', '...#.', '..#..', '.#...', '.#...'],
  '8': ['.##..', '#..#.', '.##..', '#..#.', '.##..'],
  '9': ['.##..', '#..#.', '.###.', '...#.', '###..'],
  ' ': ['.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.###.', '.....', '.....'],
  ':': ['.....', '..#..', '.....', '..#..', '.....'],
  '!': ['..#..', '..#..', '..#..', '.....', '..#..'],
  '.': ['.....', '.....', '.....', '.....', '..#..'],
};

/** 把一段文字用像素字体烘焙成一张 canvas（scale 倍放大） */
export function bakeText(text, scale, color, shadow) {
  const chars = String(text).toUpperCase().split('');
  const cw = 6, ch = 5;
  const w = chars.length * cw, h = ch + 2;
  const c = document.createElement('canvas');
  c.width = Math.max(1, w * scale); c.height = Math.max(1, h * scale);
  const t = c.getContext('2d');
  const put = (gx, gy, col) => { t.fillStyle = col; t.fillRect(gx * scale, gy * scale, scale, scale); };
  for (let i = 0; i < chars.length; i++) {
    const gl = FONT5[chars[i]] || FONT5[' '];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      if (gl[y][x] !== '#') continue;
      const gx = i * cw + x + 1, gy = y + 1;
      if (shadow) { put(gx + 1, gy + 1, shadow); }
    }
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      if (gl[y][x] !== '#') continue;
      put(i * cw + x + 1, y + 1, color);
    }
  }
  return c;
}
