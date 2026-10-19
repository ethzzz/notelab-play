/**
 * 美术统一出口：素材加载（阶段3 Kenney CC0）+ 程序化科技风回退 + 视差星空背景
 * ------------------------------------------------------------------
 * 逻辑层不感知素材来源（红线：两条路径统一出口）。
 * 后端判定：
 *   · 有 document.createElement('canvas') → mode='canvas'，所有精灵离屏烘焙一次后 drawImage
 *   · node 无头 / 无 canvas                → mode='stub'，全部返回 null，绘制层自动跳过（红线4）
 * 缓存纪律：以「已存在的字符串/数字」做嵌套键（kind → color → size），
 *           禁止热路径拼接 key（拼接=分配）；命中即零分配。
 * 素材来源与许可记录在 assets/CREDITS.md（红线1：仅 CC0/公有领域）。
 */
import { W, H } from './config.js';

const SS = 2;                 // 烘焙超采样倍率（DPR 2 下清晰）

function makeCanvas(w, h) {
  try {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * SS));
    c.height = Math.max(1, Math.ceil(h * SS));
    const t = c.getContext('2d');
    if (!t) return null;
    t.scale(SS, SS);
    return { c, t, w, h };
  } catch (e) { return null; }
}

/** 嵌套缓存查找：k1/k2/k3 必须是既有字符串或数字（不触发分配） */
function cached(root, k1, k2, k3, make) {
  let a = root[k1];
  if (a === undefined) a = root[k1] = {};
  let b = a[k2];
  if (b === undefined) b = a[k2] = {};
  const hit = b[k3];
  if (hit !== undefined) return hit;
  const v = make();
  b[k3] = v;
  return v;
}

export function createArt(env) {
  const opts = env || {};
  const probe = makeCanvas(4, 4);
  const art = {
    mode: probe ? 'canvas' : 'stub',
    source: 'procedural',          // 'kenney' | 'procedural'（素材包加载成功后切换）
    loaded: 0, total: 0, failed: false,
    stats: { baked: 0, hits: 0 },
    _cache: { bullet: {}, enemy: {}, item: {}, ship: {}, boss: {}, ui: {}, pack: {} },
    stars: null, nebula: null, planet: null, theme: null,
    pack: null,                    // Kenney CC0 贴图集（加载失败保持 null → 全程序化）
  };
  if (!probe) return artWithStubs(art);

  /* ================= Kenney CC0 素材包（Space Shooter Redux） =================
   * 逻辑键 → 仓库内文件。加载成功后 art.source='kenney'，精灵烘焙改走贴图分支；
   * 任一文件缺失/解码失败 → 整包放弃（source 保持 procedural），红线1/红线4。
   * 许可：CC0 1.0 Universal（assets/kenney/LICENSE-CC0.txt / CREDITS.md 登记）。 */
  const PACK = {
    ship_falcon: 'assets/kenney/sprites/ship_falcon.png',
    ship_bastion: 'assets/kenney/sprites/ship_bastion.png',
    ship_phantom: 'assets/kenney/sprites/ship_phantom.png',
    en_grunt: 'assets/kenney/sprites/en_grunt.png',
    en_dive: 'assets/kenney/sprites/en_dive.png',
    en_sine: 'assets/kenney/sprites/en_sine.png',
    en_aim: 'assets/kenney/sprites/en_aim.png',
    en_gun: 'assets/kenney/sprites/en_gun.png',
    en_elite: 'assets/kenney/sprites/en_elite.png',
    p_laser: 'assets/kenney/lasers/p_laser.png',
    star: 'assets/kenney/ui/star.png',
  };
  const PACK_KEYS = Object.keys(PACK);

  art.loadPack = function (base) {
    if (art.pack || art.packFailed) return Promise.resolve(!!art.pack);
    if (typeof Image === 'undefined') { art.packFailed = true; return Promise.resolve(false); }
    return new Promise((resolve) => {
      const out = {};
      let left = PACK_KEYS.length, ok = 0, settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (ok === PACK_KEYS.length) {
          art.pack = out; art.source = 'kenney'; art.loaded = ok; art.total = PACK_KEYS.length;
          // 丢弃程序化缓存（pack 缓存保留），后续烘焙自动改走贴图分支
          art._cache.bullet = {}; art._cache.enemy = {}; art._cache.item = {};
          art._cache.ship = {}; art._cache.boss = {}; art._cache.ui = {};
          resolve(true);
        } else {
          art.pack = null; art.failed = true; art.packFailed = true;
          art.total = PACK_KEYS.length; art.loaded = ok;
          resolve(false);
        }
      };
      PACK_KEYS.forEach((key) => {
        const img = new Image();
        img.onload = () => { out[key] = img; ok++; if (--left <= 0) finish(); };
        img.onerror = () => { if (--left <= 0) finish(); };
        img.src = (base || '') + PACK[key];
      });
      if (typeof setTimeout === 'function') setTimeout(finish, 5000);   // 超时保护
    });
  };

  /** 贴图精灵：等比缩放居中 + 亮度→配色重映射（保留原贴图明暗结构） */
  function packSprite(key, w, h, color, color2, glow) {
    const img = art.pack && art.pack[key];
    if (!img) return null;
    return cached(art._cache.pack, key, color, (Math.round(w) << 8) | (Math.round(h) & 255), () => {
      art.stats.baked++;
      const cv = makeCanvas(w, h);
      if (!cv) return null;
      const t = cv.t;
      // 等比 fit（不拉伸）
      const iw = img.width || img.naturalWidth || w, ih = img.height || img.naturalHeight || h;
      const sc = Math.min(w / iw, h / ih);
      const dw = iw * sc, dh = ih * sc;
      t.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      // 像素级重着色
      const dwp = cv.c.width, dhp = cv.c.height;
      let d;
      try { d = t.getImageData(0, 0, dwp, dhp); } catch (e) { return cv; }
      const px = d.data;
      // 配色锚点：阴影=主色×0.20 / 中间=主色×0.9 / 高光=主色→辅色 0.6
      const c0 = rgbOf(color), c1 = rgbOf(color2);
      const dk = [c0[0] * 0.2, c0[1] * 0.2, c0[2] * 0.22];
      const md = [c0[0] * 0.9, c0[1] * 0.9, c0[2] * 0.92];
      const lt = [c0[0] + (c1[0] - c0[0]) * 0.6, c0[1] + (c1[1] - c0[1]) * 0.6, c0[2] + (c1[2] - c0[2]) * 0.6];
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3];
        if (!a) continue;
        let L = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
        L = L < 0 ? 0 : L > 1 ? 1 : Math.pow(L, 1.5);
        let r, g, b;
        if (L < 0.45) { const k = L / 0.45; r = dk[0] + (md[0] - dk[0]) * k; g = dk[1] + (md[1] - dk[1]) * k; b = dk[2] + (md[2] - dk[2]) * k; }
        else { const k = (L - 0.45) / 0.55; r = md[0] + (lt[0] - md[0]) * k; g = md[1] + (lt[1] - md[1]) * k; b = md[2] + (lt[2] - md[2]) * k; }
        px[i] = r; px[i + 1] = g; px[i + 2] = b;
      }
      try { t.putImageData(d, 0, 0); } catch (e) { /* 保留未重着色原图 */ }
      return cv;
    });
  }

  /* ============ 精灵烘焙 ============ */

  /** 玩家弹：laser 长条 / shot 圆头 / pellet 霰弹丸 / missile 导弹 */
  art.bulletSprite = function (kind, color, color2, r, w, h) {
    if (art.pack && kind === 'p_laser') {
      const k = packSprite('p_laser', Math.max(6, w || 6) + 8, Math.max(10, h || 26) + 8, color, color2, 0.42);
      if (k) return k;
    }
    return cached(art._cache.bullet, kind, color, (Math.round(r * 2) << 6) | (Math.round(h) & 63), () => {
      art.stats.baked++;
      const ww = Math.max(4, w || r * 2), hh = Math.max(4, h || r * 2);
      const pad = 4;
      const cv = makeCanvas(ww + pad * 2, hh + pad * 2);
      if (!cv) return null;
      const t = cv.t;
      t.globalCompositeOperation = 'lighter';
      const cx = (ww + pad * 2) / 2, cy = (hh + pad * 2) / 2;
      // 外发光
      const g = t.createRadialGradient(cx, cy, 0, cx, cy, Math.max(ww, hh) * 0.72);
      g.addColorStop(0, hexA(color2 || color, 0.85));
      g.addColorStop(0.45, hexA(color, 0.42));
      g.addColorStop(1, hexA(color, 0));
      t.fillStyle = g;
      t.fillRect(0, 0, cv.w, cv.h);
      // 实体
      t.fillStyle = color2 || '#ffffff';
      if (kind === 'p_laser') {
        roundRect(t, cx - ww * 0.34, cy - hh * 0.5, ww * 0.68, hh, ww * 0.34);
        t.fill();
        t.fillStyle = hexA(color, 0.85);
        roundRect(t, cx - ww * 0.5, cy - hh * 0.42, ww, hh * 0.84, ww * 0.4);
        t.fill();
      } else if (kind === 'p_missile') {
        t.save(); t.translate(cx, cy);
        t.beginPath();
        t.moveTo(0, -hh * 0.5); t.lineTo(ww * 0.36, hh * 0.16);
        t.lineTo(ww * 0.2, hh * 0.5); t.lineTo(-ww * 0.2, hh * 0.5);
        t.lineTo(-ww * 0.36, hh * 0.16); t.closePath();
        t.fillStyle = '#fff8e1'; t.fill();
        t.strokeStyle = color; t.lineWidth = 1.1; t.stroke();
        t.restore();
      } else if (kind === 'p_pellet') {
        t.beginPath(); t.arc(cx, cy, Math.max(1.6, ww * 0.42), 0, 6.2832); t.fill();
        t.fillStyle = hexA(color, 0.7);
        t.beginPath(); t.arc(cx, cy, Math.max(2.4, ww * 0.62), 0, 6.2832); t.fill();
      } else {
        // 敌弹 / 通用圆弹：核心白 + 彩色环
        t.beginPath(); t.arc(cx, cy, Math.max(1.4, r * 0.52), 0, 6.2832); t.fill();
        t.strokeStyle = color; t.lineWidth = Math.max(1.2, r * 0.42);
        t.beginPath(); t.arc(cx, cy, Math.max(2, r * 0.78), 0, 6.2832); t.stroke();
      }
      return cv;
    });
  };

  /** 敌机：6 种科技风机体轮廓（霓虹描边 + 内部结构线 + 引擎辉光） */
  const ENEMY_PACK = { dart: 'en_grunt', blade: 'en_dive', wing: 'en_sine', pod: 'en_aim', turret: 'en_gun', core: 'en_elite' };
  art.enemySprite = function (shape, color, color2, r, sizeMul) {
    if (art.pack) {
      const key = ENEMY_PACK[shape];
      const R = r * (sizeMul || 1);
      const k = key && packSprite(key, R * 2 + 16, R * 2 + 16, color, color2, shape === 'core' ? 0.5 : 0.3);
      if (k) return k;
    }
    const sizeKey = Math.round(r * (sizeMul || 1) * 2);
    return cached(art._cache.enemy, shape, color, sizeKey, () => {
      art.stats.baked++;
      const R = r * (sizeMul || 1);
      const pad = 8;
      const cv = makeCanvas(R * 2 + pad * 2, R * 2 + pad * 2);
      if (!cv) return null;
      const t = cv.t;
      const cx = cv.w / 2, cy = cv.h / 2;
      t.lineJoin = 'round';
      // 引擎辉光（机体下方）
      t.globalCompositeOperation = 'lighter';
      const gg = t.createRadialGradient(cx, cy + R * 0.5, 0, cx, cy + R * 0.5, R * 1.15);
      gg.addColorStop(0, hexA(color, 0.5));
      gg.addColorStop(1, hexA(color, 0));
      t.fillStyle = gg;
      t.beginPath(); t.arc(cx, cy + R * 0.5, R * 1.15, 0, 6.2832); t.fill();
      t.globalCompositeOperation = 'source-over';

      const body = dark(color, 0.55);
      t.lineWidth = Math.max(1.4, R * 0.11);
      t.strokeStyle = color;
      t.fillStyle = body;
      switch (shape) {
        case 'dart':      // 直线下压：三角箭头
          pathPoly(t, cx, cy, [[0, -1], [0.62, 0.72], [0, 0.36], [-0.62, 0.72]], R);
          break;
        case 'blade':     // 俯冲刃：细长刀形
          pathPoly(t, cx, cy, [[0, -1.15], [0.3, 0.1], [0.5, 0.95], [0, 0.55], [-0.5, 0.95], [-0.3, 0.1]], R);
          break;
        case 'wing':      // 正弦摆动：宽翼
          pathPoly(t, cx, cy, [[0, -0.7], [1.1, 0.1], [0.72, 0.62], [0, 0.34], [-0.72, 0.62], [-1.1, 0.1]], R);
          break;
        case 'pod':       // 瞄准荚：椭球 + 炮口
          t.beginPath(); t.ellipse(cx, cy, R * 0.78, R * 0.92, 0, 0, 6.2832); t.fill(); t.stroke();
          t.beginPath(); t.moveTo(cx - R * 0.2, cy + R * 0.8); t.lineTo(cx + R * 0.2, cy + R * 0.8);
          t.lineTo(cx + R * 0.12, cy + R * 1.2); t.lineTo(cx - R * 0.12, cy + R * 1.2); t.closePath();
          t.fillStyle = color2; t.fill();
          break;
        case 'turret':    // 炮台机：六边形 + 双管
          pathPoly(t, cx, cy, hexPts(), R * 0.95);
          t.fillStyle = color2;
          t.fillRect(cx - R * 0.62, cy + R * 0.2, R * 0.26, R * 0.95);
          t.fillRect(cx + R * 0.36, cy + R * 0.2, R * 0.26, R * 0.95);
          break;
        case 'core':      // 精英：发光核心 + 装甲环
        default:
          t.beginPath(); t.arc(cx, cy, R * 0.98, 0, 6.2832); t.fill(); t.stroke();
          t.strokeStyle = color2; t.lineWidth = Math.max(1, R * 0.07);
          t.beginPath(); t.arc(cx, cy, R * 0.6, 0, 6.2832); t.stroke();
          t.globalCompositeOperation = 'lighter';
          const cg = t.createRadialGradient(cx, cy, 0, cx, cy, R * 0.62);
          cg.addColorStop(0, '#ffffff');
          cg.addColorStop(0.4, hexA(color2, 0.9));
          cg.addColorStop(1, hexA(color, 0));
          t.fillStyle = cg;
          t.beginPath(); t.arc(cx, cy, R * 0.62, 0, 6.2832); t.fill();
          break;
      }
      // 座舱高光
      t.globalCompositeOperation = 'lighter';
      t.fillStyle = hexA(color2, 0.55);
      t.beginPath(); t.ellipse(cx, cy - R * 0.18, R * 0.2, R * 0.3, 0, 0, 6.2832); t.fill();
      return cv;
    });
  };

  /** 道具徽章：圆角底板 + 字母/符号 + 外辉光 */
  art.itemSprite = function (key, color, glow, label) {
    if (art.pack && key === 'STAR') {
      const k = packSprite('star', 38, 38, color, glow, 0.5);
      if (k) return k;
    }
    return cached(art._cache.item, key, color, label, () => {
      art.stats.baked++;
      const S = 26, pad = 6;
      const cv = makeCanvas(S + pad * 2, S + pad * 2);
      if (!cv) return null;
      const t = cv.t, cx = cv.w / 2, cy = cv.h / 2;
      t.globalCompositeOperation = 'lighter';
      const g = t.createRadialGradient(cx, cy, 0, cx, cy, S * 0.8);
      g.addColorStop(0, hexA(glow, 0.75));
      g.addColorStop(1, hexA(glow, 0));
      t.fillStyle = g; t.fillRect(0, 0, cv.w, cv.h);
      t.globalCompositeOperation = 'source-over';
      if (key === 'STAR') {
        t.fillStyle = color;
        star(t, cx, cy, S * 0.52, S * 0.24, 5);
        t.fill();
        t.strokeStyle = hexA(glow, 0.9); t.lineWidth = 1.2; t.stroke();
      } else if (key === 'H') {
        t.fillStyle = color;
        heart(t, cx, cy + 1, S * 0.44);
        t.fill();
      } else if (key === 'D') {
        t.fillStyle = color;
        pathPoly(t, cx, cy, [[0, -0.62], [0.52, 0], [0, 0.62], [-0.52, 0]], S * 0.52);
        t.fill();
        t.strokeStyle = '#fff'; t.lineWidth = 1.2; t.stroke();
      } else {
        roundRect(t, cx - S * 0.42, cy - S * 0.42, S * 0.84, S * 0.84, 6);
        t.fillStyle = dark(color, 0.35); t.fill();
        t.strokeStyle = color; t.lineWidth = 2; t.stroke();
        t.fillStyle = '#ffffff';
        t.font = '900 ' + Math.round(S * 0.56) + 'px ui-monospace, Menlo, Consolas, monospace';
        t.textAlign = 'center'; t.textBaseline = 'middle';
        t.fillText(label, cx, cy + 1);
      }
      return cv;
    });
  };

  /** 玩家机体：三型霓虹战机（阶段3 若拿到 Kenney 贴图则改走贴图分支） */
  art.shipSprite = function (shipId, color, color2, accent) {
    if (art.pack) {
      const k = packSprite('ship_' + shipId, 66, 66, color, color2, 0.3);
      if (k) return k;
    }
    return cached(art._cache.ship, shipId, color, color2, () => {
      art.stats.baked++;
      const S = 46, pad = 10;
      const cv = makeCanvas(S + pad * 2, S + pad * 2);
      if (!cv) return null;
      const t = cv.t, cx = cv.w / 2, cy = cv.h / 2;
      // 引擎辉光
      t.globalCompositeOperation = 'lighter';
      const eg = t.createRadialGradient(cx, cy + S * 0.42, 0, cx, cy + S * 0.42, S * 0.42);
      eg.addColorStop(0, hexA(color2, 0.9));
      eg.addColorStop(0.5, hexA(color, 0.45));
      eg.addColorStop(1, hexA(color, 0));
      t.fillStyle = eg;
      t.beginPath(); t.ellipse(cx, cy + S * 0.42, S * 0.3, S * 0.36, 0, 0, 6.2832); t.fill();
      t.globalCompositeOperation = 'source-over';
      t.lineJoin = 'round';
      t.fillStyle = dark(color, 0.42);
      t.strokeStyle = color;
      t.lineWidth = 2;
      if (shipId === 'falcon') {
        pathPoly(t, cx, cy, [[0, -1], [0.24, -0.3], [0.86, 0.42], [0.5, 0.5], [0.3, 0.86], [0, 0.6],
          [-0.3, 0.86], [-0.5, 0.5], [-0.86, 0.42], [-0.24, -0.3]], S * 0.5);
        t.fill(); t.stroke();
      } else if (shipId === 'bastion') {
        pathPoly(t, cx, cy, [[0, -0.92], [0.5, -0.55], [0.95, -0.1], [0.95, 0.55], [0.42, 0.8],
          [0, 0.55], [-0.42, 0.8], [-0.95, 0.55], [-0.95, -0.1], [-0.5, -0.55]], S * 0.5);
        t.fill(); t.stroke();
        t.fillStyle = accent;
        t.fillRect(cx - S * 0.44, cy - S * 0.1, S * 0.14, S * 0.5);
        t.fillRect(cx + S * 0.3, cy - S * 0.1, S * 0.14, S * 0.5);
      } else {
        pathPoly(t, cx, cy, [[0, -1.05], [0.18, -0.2], [0.95, 0.5], [0.4, 0.35], [0.22, 0.8],
          [0, 0.5], [-0.22, 0.8], [-0.4, 0.35], [-0.95, 0.5], [-0.18, -0.2]], S * 0.5);
        t.fill(); t.stroke();
      }
      // 座舱
      t.globalCompositeOperation = 'lighter';
      const cg = t.createLinearGradient(cx, cy - S * 0.3, cx, cy + S * 0.1);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(1, hexA(color2, 0.2));
      t.fillStyle = cg;
      t.beginPath(); t.ellipse(cx, cy - S * 0.12, S * 0.1, S * 0.2, 0, 0, 6.2832); t.fill();
      // 翼尖灯
      t.fillStyle = color2;
      t.beginPath(); t.arc(cx - S * 0.42, cy + S * 0.3, 1.8, 0, 6.2832); t.fill();
      t.beginPath(); t.arc(cx + S * 0.42, cy + S * 0.3, 1.8, 0, 6.2832); t.fill();
      return cv;
    });
  };

  /* ============ 视差星空背景（3 层）+ 星云 + 星球 ============ */
  const LAYERS = [
    { n: 46, speed: 26, size: [0.7, 1.3], alpha: 0.42 },   // 远景
    { n: 34, speed: 62, size: [1.0, 1.9], alpha: 0.66 },   // 中景
    { n: 20, speed: 132, size: [1.5, 2.8], alpha: 0.95 },  // 近景（带拖尾）
  ];
  /**
   * Boss 机体：6 种大型舰体（程序化科技风：装甲分层 + 霓虹描边 + 能量核心 + 炮管）
   * shape: turret 双炮台 / carrier 母舰核心 / miner 布雷艇 / destroyer 双头驱逐舰 /
   *        gate 门禁守卫 / flagship 旗舰·雷霆
   * 画布按 R 放大（宽 3.6R × 高 2.6R），以容纳多部位（parts dx 最大 ±1.05R）。
   */
  art.bossSprite = function (shape, color, color2, accent, r) {
    const key = Math.round(r * 2);
    return cached(art._cache.boss, shape, color, key, () => {
      art.stats.baked++;
      const R = r;
      const cw = R * 3.6, chh = R * 2.6;
      const cv = makeCanvas(cw, chh);
      if (!cv) return null;
      const t = cv.t;
      const cx = cw / 2, cy = chh / 2;
      t.lineJoin = 'round'; t.lineCap = 'round';
      const body = dark(color, 0.42);
      const body2 = dark(color, 0.68);
      const line = Math.max(1.6, R * 0.055);

      // 底层辉光（能量溢出）
      t.globalCompositeOperation = 'lighter';
      const halo = t.createRadialGradient(cx, cy, 0, cx, cy, R * 1.5);
      halo.addColorStop(0, hexA(color, 0.42));
      halo.addColorStop(0.55, hexA(color, 0.14));
      halo.addColorStop(1, hexA(color, 0));
      t.fillStyle = halo;
      t.beginPath(); t.arc(cx, cy, R * 1.5, 0, 6.2832); t.fill();
      t.globalCompositeOperation = 'source-over';

      /** 装甲板：填充 + 霓虹描边 */
      const plate = (pts, rr, fillc) => {
        pathPoly(t, cx, cy, pts, rr);
        t.fillStyle = fillc || body; t.fill();
        t.strokeStyle = color; t.lineWidth = line; t.stroke();
      };
      /** 细节线（暗色面板缝） */
      const seam = (x0, y0, x1, y1, c, w) => {
        t.strokeStyle = c || hexA(color2, 0.35);
        t.lineWidth = w || Math.max(1, R * 0.03);
        t.beginPath(); t.moveTo(cx + x0 * R, cy + y0 * R); t.lineTo(cx + x1 * R, cy + y1 * R); t.stroke();
      };
      /** 炮管 */
      const barrel = (bx, by, len, w) => {
        t.fillStyle = body2;
        t.strokeStyle = color2; t.lineWidth = Math.max(1, R * 0.035);
        roundRect(t, cx + bx * R - w * R * 0.5, cy + by * R, w * R, len * R, w * R * 0.3);
        t.fill(); t.stroke();
        t.fillStyle = hexA(color2, 0.85);
        t.beginPath();
        t.arc(cx + bx * R, cy + (by + len) * R, w * R * 0.34, 0, 6.2832); t.fill();
      };
      /** 能量核心（发光球） */
      const core = (kx, ky, kr) => {
        t.globalCompositeOperation = 'lighter';
        const g2 = t.createRadialGradient(cx + kx * R, cy + ky * R, 0, cx + kx * R, cy + ky * R, kr * R * 2.1);
        g2.addColorStop(0, 'rgba(255,255,255,0.95)');
        g2.addColorStop(0.28, hexA(color2, 0.85));
        g2.addColorStop(1, hexA(color, 0));
        t.fillStyle = g2;
        t.beginPath(); t.arc(cx + kx * R, cy + ky * R, kr * R * 2.1, 0, 6.2832); t.fill();
        t.globalCompositeOperation = 'source-over';
      };

      switch (shape) {
        case 'turret': {                          // 双炮台
          plate([[-0.52, -0.34], [0.52, -0.34], [0.66, 0.2], [0.34, 0.52], [-0.34, 0.52], [-0.66, 0.2]], R);
          plate([[-1.22, -0.16], [-0.6, -0.16], [-0.5, 0.34], [-1.12, 0.34]], R, body2);
          plate([[1.22, -0.16], [0.6, -0.16], [0.5, 0.34], [1.12, 0.34]], R, body2);
          barrel(-0.86, 0.3, 0.5, 0.2); barrel(0.86, 0.3, 0.5, 0.2);
          seam(-0.4, -0.1, 0.4, -0.1); seam(-0.34, 0.16, 0.34, 0.16);
          t.fillStyle = accent || body2;
          roundRect(t, cx - R * 0.16, cy - R * 0.78, R * 0.32, R * 0.46, R * 0.08); t.fill();
          core(0, 0.05, 0.3);
          break;
        }
        case 'carrier': {                         // 母舰核心
          plate([[-1.5, -0.3], [-0.9, -0.62], [0.9, -0.62], [1.5, -0.3], [1.24, 0.42], [-1.24, 0.42]], R);
          plate([[-1.62, 0.1], [-1.16, 0.1], [-1.0, 0.62], [-1.5, 0.62]], R, body2);
          plate([[1.62, 0.1], [1.16, 0.1], [1.0, 0.62], [1.5, 0.62]], R, body2);
          barrel(-1.28, 0.5, 0.42, 0.18); barrel(1.28, 0.5, 0.42, 0.18);
          for (let i = -2; i <= 2; i++) seam(i * 0.3, -0.5, i * 0.34, 0.34);
          // 机库灯带
          t.fillStyle = hexA(color2, 0.5);
          for (let i = -3; i <= 3; i++) {
            t.beginPath(); t.arc(cx + i * R * 0.3, cy + R * 0.3, R * 0.045, 0, 6.2832); t.fill();
          }
          // 核心环
          t.strokeStyle = color2; t.lineWidth = Math.max(1.2, R * 0.06);
          t.beginPath(); t.arc(cx, cy - R * 0.02, R * 0.44, 0, 6.2832); t.stroke();
          t.strokeStyle = hexA(color, 0.7); t.lineWidth = Math.max(1, R * 0.03);
          t.beginPath(); t.arc(cx, cy - R * 0.02, R * 0.6, 0, 6.2832); t.stroke();
          core(0, -0.02, 0.36);
          break;
        }
        case 'miner': {                           // 布雷艇
          plate([[-0.9, -0.5], [0.9, -0.5], [1.16, 0.06], [0.7, 0.5], [-0.7, 0.5], [-1.16, 0.06]], R);
          plate([[-1.44, -0.1], [-0.86, -0.1], [-0.8, 0.36], [-1.34, 0.36]], R, body2);
          plate([[1.44, -0.1], [0.86, -0.1], [0.8, 0.36], [1.34, 0.36]], R, body2);
          // 布雷管（3 口）
          for (let i = -1; i <= 1; i++) {
            t.fillStyle = body2; t.strokeStyle = color2; t.lineWidth = Math.max(1, R * 0.04);
            t.beginPath(); t.arc(cx + i * R * 0.44, cy + R * 0.44, R * 0.17, 0, 6.2832); t.fill(); t.stroke();
            t.fillStyle = hexA('#a7ffeb', 0.75);
            t.beginPath(); t.arc(cx + i * R * 0.44, cy + R * 0.44, R * 0.075, 0, 6.2832); t.fill();
          }
          seam(-0.7, -0.22, 0.7, -0.22); seam(-0.5, 0.06, 0.5, 0.06);
          core(0, -0.24, 0.24);
          break;
        }
        case 'destroyer': {                       // 双头驱逐舰
          plate([[-1.66, -0.24], [-0.7, -0.56], [0.7, -0.56], [1.66, -0.24], [1.3, 0.34], [-1.3, 0.34]], R);
          // 两个头
          const head = (sx) => {
            plate([[sx * 0.72, -0.1], [sx * 1.34, -0.16], [sx * 1.46, 0.3], [sx * 0.86, 0.44]], R, body2);
            t.fillStyle = color2;
            t.beginPath(); t.arc(cx + sx * 1.12 * R, cy + 0.12 * R, R * 0.15, 0, 6.2832); t.fill();
            barrel(sx * 1.12, 0.34, 0.52, 0.22);
            core(sx * 1.12, 0.12, 0.16);
          };
          head(-1); head(1);
          // 舰桥
          plate([[-0.34, -0.86], [0.34, -0.86], [0.44, -0.4], [-0.44, -0.4]], R, body2);
          for (let i = -3; i <= 3; i++) seam(i * 0.22, -0.34, i * 0.24, 0.28);
          t.strokeStyle = hexA(color2, 0.6); t.lineWidth = Math.max(1, R * 0.035);
          t.beginPath(); t.moveTo(cx - R * 1.5, cy - R * 0.1); t.lineTo(cx + R * 1.5, cy - R * 0.1); t.stroke();
          core(0, 0.02, 0.3);
          break;
        }
        case 'gate': {                            // 门禁守卫
          plate([[-1.5, -0.62], [-0.86, -0.62], [-0.86, 0.62], [-1.5, 0.62]], R, body2);
          plate([[1.5, -0.62], [0.86, -0.62], [0.86, 0.62], [1.5, 0.62]], R, body2);
          plate([[-0.92, -0.5], [0.92, -0.5], [0.92, 0.16], [-0.92, 0.16]], R);
          // 能量栅栏
          t.globalCompositeOperation = 'lighter';
          t.strokeStyle = hexA(color2, 0.55); t.lineWidth = Math.max(1, R * 0.035);
          for (let i = -3; i <= 3; i++) {
            t.beginPath();
            t.moveTo(cx + i * R * 0.24, cy + 0.14 * R);
            t.lineTo(cx + i * R * 0.24, cy + 0.74 * R);
            t.stroke();
          }
          t.globalCompositeOperation = 'source-over';
          plate([[-0.42, 0.1], [0.42, 0.1], [0.3, 0.66], [-0.3, 0.66]], R, body2);
          barrel(-1.18, 0.5, 0.4, 0.2); barrel(1.18, 0.5, 0.4, 0.2);
          t.strokeStyle = color2; t.lineWidth = Math.max(1.2, R * 0.05);
          t.beginPath(); t.arc(cx, cy - R * 0.16, R * 0.3, 0, 6.2832); t.stroke();
          core(0, -0.16, 0.26);
          break;
        }
        case 'flagship':                          // 旗舰·雷霆
        default: {
          plate([[-1.1, -0.7], [1.1, -0.7], [1.42, -0.1], [0.94, 0.56], [-0.94, 0.56], [-1.42, -0.1]], R);
          plate([[-1.78, -0.34], [-1.1, -0.34], [-0.96, 0.34], [-1.62, 0.34]], R, body2);
          plate([[1.78, -0.34], [1.1, -0.34], [0.96, 0.34], [1.62, 0.34]], R, body2);
          barrel(-1.44, 0.28, 0.66, 0.24); barrel(1.44, 0.28, 0.66, 0.24);
          barrel(-0.52, 0.5, 0.4, 0.16); barrel(0.52, 0.5, 0.4, 0.16);
          // 舰冠
          plate([[-0.42, -1.08], [0.42, -1.08], [0.6, -0.62], [-0.6, -0.62]], R, body2);
          t.fillStyle = color2;
          t.beginPath();
          t.moveTo(cx, cy - R * 1.34); t.lineTo(cx + R * 0.1, cy - R * 1.02);
          t.lineTo(cx - R * 0.1, cy - R * 1.02); t.closePath(); t.fill();
          for (let i = -3; i <= 3; i++) seam(i * 0.26, -0.6, i * 0.3, 0.46);
          // 侧翼灯
          t.globalCompositeOperation = 'lighter';
          t.fillStyle = hexA(color2, 0.8);
          for (let i = 0; i < 4; i++) {
            t.beginPath(); t.arc(cx - R * (0.7 + i * 0.24), cy + R * 0.06, R * 0.045, 0, 6.2832); t.fill();
            t.beginPath(); t.arc(cx + R * (0.7 + i * 0.24), cy + R * 0.06, R * 0.045, 0, 6.2832); t.fill();
          }
          t.globalCompositeOperation = 'source-over';
          t.strokeStyle = color2; t.lineWidth = Math.max(1.4, R * 0.06);
          t.beginPath(); t.arc(cx, cy - R * 0.1, R * 0.46, 0, 6.2832); t.stroke();
          core(0, -0.1, 0.4);
          break;
        }
      }

      // 顶部引擎喷口辉光（所有 Boss 通用）
      t.globalCompositeOperation = 'lighter';
      const eg = t.createLinearGradient(0, cy - R * 0.9, 0, cy - R * 0.2);
      eg.addColorStop(0, hexA(color2, 0));
      eg.addColorStop(1, hexA(color2, 0.5));
      t.fillStyle = eg;
      t.fillRect(cx - R * 1.2, cy - R * 0.9, R * 2.4, R * 0.7);
      t.globalCompositeOperation = 'source-over';
      return cv;
    });
  };

  art.initBackground = function (theme, seed) {
    art.theme = theme || { bg: '#04070f', nebula: ['rgba(20,60,120,0.30)'], starHue: 205 };
    const total = LAYERS[0].n + LAYERS[1].n + LAYERS[2].n;
    if (!art.stars || art.stars.length !== total) {
      art.stars = new Array(total);
      for (let i = 0; i < total; i++) art.stars[i] = { x: 0, y: 0, r: 1, a: 1, layer: 0, tw: 0 };
    }
    let i = 0, s = (seed || 12345) >>> 0;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let L = 0; L < LAYERS.length; L++) {
      const cfg = LAYERS[L];
      for (let k = 0; k < cfg.n; k++, i++) {
        const st = art.stars[i];
        st.layer = L;
        st.x = rnd() * W;
        st.y = rnd() * H;
        st.r = cfg.size[0] + rnd() * (cfg.size[1] - cfg.size[0]);
        st.a = cfg.alpha * (0.6 + rnd() * 0.4);
        st.tw = rnd() * 6.283;
      }
    }
    // 星云：一次性烘焙（避免每帧建渐变）
    const cv = makeCanvas(W, H);
    if (cv) {
      const t = cv.t;
      const neb = art.theme.nebula || [];
      for (let n = 0; n < neb.length; n++) {
        const gx = W * (0.25 + 0.5 * ((n * 37) % 100) / 100);
        const gy = H * (0.2 + 0.22 * n);
        const g = t.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.62);
        g.addColorStop(0, neb[n]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        t.fillStyle = g;
        t.fillRect(0, 0, W, H);
      }
      art.nebula = cv;
    }
    return art.stars.length;
  };

  art.updateBackground = function (dt, scroll) {
    if (!art.stars) return;
    const mul = scroll == null ? 1 : scroll;
    for (let i = 0; i < art.stars.length; i++) {
      const st = art.stars[i];
      st.y += LAYERS[st.layer].speed * dt * mul;
      if (st.y > H + 4) { st.y = -4; st.x = Math.random() * W; }
    }
  };

  art.drawBackground = function (ctx, g) {
    if (!ctx) return;
    const th = art.theme || {};
    ctx.fillStyle = th.bg || '#04070f';
    ctx.fillRect(0, 0, W, H);
    g.stats.drawCalls++;
    if (art.nebula) { ctx.drawImage(art.nebula.c, 0, 0, W, H); g.stats.drawCalls++; }
    // 星球（关卡主题装饰）
    if (th.planet) {
      const pl = th.planet;
      ctx.save();
      ctx.globalAlpha = 0.55;
      const pg = ctx.createRadialGradient(pl.x - pl.r * 0.3, pl.y - pl.r * 0.3, pl.r * 0.1, pl.x, pl.y, pl.r);
      pg.addColorStop(0, pl.rim || '#4fc3f7');
      pg.addColorStop(0.55, pl.color || '#1b3a63');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r, 0, 6.2832); ctx.fill();
      ctx.restore();
      g.stats.drawCalls++;
    }
    if (!art.stars) return;
    const hue = th.starHue || 205;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 近景星拖尾（一条 path 批量描边，省绘制调用）
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = 'hsla(' + hue + ',90%,85%,1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < art.stars.length; i++) {
      const st = art.stars[i];
      if (st.layer !== 2) continue;
      ctx.moveTo(st.x, st.y); ctx.lineTo(st.x, st.y - st.r * 5);
    }
    ctx.stroke();
    g.stats.drawCalls++;
    // 三层星点：逐颗 alpha（闪烁），共 100 颗，成本恒定
    for (let L = 0; L < LAYERS.length; L++) {
      ctx.fillStyle = L === 2 ? 'hsla(' + hue + ',92%,90%,1)' : 'hsla(' + hue + ',72%,82%,1)';
      for (let i = 0; i < art.stars.length; i++) {
        const st = art.stars[i];
        if (st.layer !== L) continue;
        ctx.globalAlpha = st.a * (0.7 + Math.sin(g.t * 2.4 + st.tw) * 0.3);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, 6.2832);
        ctx.fill();
        g.stats.drawCalls++;
      }
    }
    ctx.restore();
  };

  return art;
}

/** stub 模式：所有查询返回 null（node 无头 / 无 canvas），绘制层自动跳过 */
function artWithStubs(art) {
  art.loadPack = () => Promise.resolve(false);
  art.bulletSprite = () => null;
  art.enemySprite = () => null;
  art.itemSprite = () => null;
  art.shipSprite = () => null;
  art.bossSprite = () => null;
  art.initBackground = () => 0;
  art.updateBackground = () => {};
  art.drawBackground = () => {};
  return art;
}

/* ================= 绘图工具 ================= */
function roundRect(t, x, y, w, h, r) {
  const rr = Math.min(r, Math.min(w, h) * 0.5);
  t.beginPath();
  t.moveTo(x + rr, y);
  t.lineTo(x + w - rr, y);
  t.quadraticCurveTo(x + w, y, x + w, y + rr);
  t.lineTo(x + w, y + h - rr);
  t.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  t.lineTo(x + rr, y + h);
  t.quadraticCurveTo(x, y + h, x, y + h - rr);
  t.lineTo(x, y + rr);
  t.quadraticCurveTo(x, y, x + rr, y);
  t.closePath();
}

function pathPoly(t, cx, cy, pts, R) {
  t.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = cx + pts[i][0] * R, y = cy + pts[i][1] * R;
    if (i === 0) t.moveTo(x, y); else t.lineTo(x, y);
  }
  t.closePath();
}

function hexPts() {
  const p = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    p.push([Math.cos(a) * 0.92, Math.sin(a) * 0.92]);
  }
  return p;
}

function star(t, cx, cy, R, r, n) {
  t.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n;
    const rad = i % 2 === 0 ? R : r;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) t.moveTo(x, y); else t.lineTo(x, y);
  }
  t.closePath();
}

function heart(t, cx, cy, s) {
  t.beginPath();
  t.moveTo(cx, cy + s * 0.72);
  t.bezierCurveTo(cx - s * 1.3, cy - s * 0.2, cx - s * 0.5, cy - s * 1.0, cx, cy - s * 0.34);
  t.bezierCurveTo(cx + s * 0.5, cy - s * 1.0, cx + s * 1.3, cy - s * 0.2, cx, cy + s * 0.72);
  t.closePath();
}

/** '#rrggbb' + alpha → 'rgba(...)'（仅烘焙期调用，非热路径） */
function rgbOf(hex) {
  if (!hex) return [255, 255, 255];
  if (hex.charAt(0) === '#') {
    if (hex.length === 4) return [parseInt(hex[1] + hex[1], 16), parseInt(hex[2] + hex[2], 16), parseInt(hex[3] + hex[3], 16)];
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  const m = String(hex).match(/rgba?\(([^)]+)\)/i);       // dark() 返回 rgb(...) 串
  if (m) {
    const p = m[1].split(/[,/\s]+/).filter((x) => x.length).map(parseFloat);
    return [p[0] | 0, p[1] | 0, p[2] | 0];
  }
  return [255, 255, 255];
}
function mixHex(h1, h2, k) {
  const a = rgbOf(h1), b = rgbOf(h2);
  const to = (v) => ('0' + Math.round(v).toString(16)).slice(-2);
  return '#' + to(a[0] + (b[0] - a[0]) * k) + to(a[1] + (b[1] - a[1]) * k) + to(a[2] + (b[2] - a[2]) * k);
}

export function hexA(hex, a) {
  if (!hex) return 'rgba(255,255,255,' + a + ')';
  if (hex.charAt(0) !== '#') return hex;
  let r = 255, g = 255, b = 255;
  if (hex.length === 7) {
    r = parseInt(hex.substr(1, 2), 16); g = parseInt(hex.substr(3, 2), 16); b = parseInt(hex.substr(5, 2), 16);
  } else if (hex.length === 4) {
    r = parseInt(hex.charAt(1), 16) * 17; g = parseInt(hex.charAt(2), 16) * 17; b = parseInt(hex.charAt(3), 16) * 17;
  }
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

/** 变暗（机体填充色由主色派生，避免数据表里堆一堆颜色） */
export function dark(hex, k) {
  if (!hex || hex.charAt(0) !== '#') return 'rgba(20,26,38,0.9)';
  const n = hex.length === 7 ? hex.substr(1) : hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2) + hex.charAt(3) + hex.charAt(3);
  const v = parseInt(n, 16);
  const r = Math.round(((v >> 16) & 255) * k), g = Math.round(((v >> 8) & 255) * k), b = Math.round((v & 255) * k);
  return 'rgb(' + (r * 0.35 | 0) + ',' + (g * 0.35 | 0) + ',' + (b * 0.4 | 0) + ')';
}
