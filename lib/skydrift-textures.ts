// 《星海巡航》高精度 1024×1024 程序化 PBR 贴图库
// 核心升级：由高度场通过 Sobel 算子实时烘焙切线空间 NormalMap（法线贴图）
// + 成对 RoughnessMap / EmissiveMap（自发光科技导槽）+ 远方气态行星云带贴图 + 高精光晕精灵，
// 让所有战机蒙皮接缝、铆钉、六角装甲与玄武钛岩在冷调轮廓光下呈现真实金属倒角高光。

import * as THREE from "three"
import type { CraftId } from "./skydrift-types"

export interface SkyTextures {
  panelNormal: THREE.DataTexture
  panelRough: THREE.CanvasTexture
  panelEmissive: THREE.CanvasTexture
  liveries: Record<CraftId, THREE.CanvasTexture>
  craftEmissive: Record<CraftId, THREE.CanvasTexture>
  rockAlbedo: THREE.CanvasTexture
  rockNormal: THREE.DataTexture
  rockEmissive: THREE.CanvasTexture
  deckAlbedo: THREE.CanvasTexture
  deckNormal: THREE.DataTexture
  deckEmissive: THREE.CanvasTexture
  hazardStripe: THREE.CanvasTexture
  planetAlbedo: THREE.CanvasTexture
  planetRing: THREE.CanvasTexture
  glowSprite: THREE.CanvasTexture
  cloudPuff: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return [c, c.getContext("2d")!]
}

function seededRand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 将灰度高度画布通过 3×3 Sobel 卷积实时烘焙为切线空间 NormalMap（DataTexture） */
function bakeNormalFromHeight(heightCanvas: HTMLCanvasElement, strength = 2.6, repeatX = 2, repeatY = 2): THREE.DataTexture {
  const w = heightCanvas.width
  const h = heightCanvas.height
  const ctx = heightCanvas.getContext("2d")!
  const src = ctx.getImageData(0, 0, w, h).data
  const out = new Uint8Array(w * h * 4)

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w
    const wy = ((y % h) + h) % h
    return src[(wy * w + wx) * 4] / 255
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1)
      const t = sample(x, y - 1)
      const tr = sample(x + 1, y - 1)
      const l = sample(x - 1, y)
      const r = sample(x + 1, y)
      const bl = sample(x - 1, y + 1)
      const b = sample(x, y + 1)
      const br = sample(x + 1, y + 1)

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl)
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr)
      let nx = -dx * strength
      let ny = -dy * strength
      let nz = 1.0
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len; ny /= len; nz /= len

      const i = (y * w + x) * 4
      out[i] = Math.round((nx * 0.5 + 0.5) * 255)
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      out[i + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.needsUpdate = true
  return tex
}

/** 生成 512×512 高精航天装甲板 Normal / Roughness / Emissive 三联贴图 */
function createAeroPanelMaps() {
  const size = 512
  const [hc, hctx] = makeCanvas(size, size)
  const [rc, rctx] = makeCanvas(size, size)
  const [ec, ectx] = makeCanvas(size, size)
  const rng = seededRand(20261222)

  hctx.fillStyle = "#969696"
  hctx.fillRect(0, 0, size, size)
  rctx.fillStyle = "#484848"
  rctx.fillRect(0, 0, size, size)
  ectx.fillStyle = "#000000"
  ectx.fillRect(0, 0, size, size)

  // 拉丝微槽金属纹
  for (let y = 0; y < size; y++) {
    const w = Math.sin(y * 0.25) * 6 + (rng() - 0.5) * 14
    const hv = Math.max(0, Math.min(255, Math.round(150 + w)))
    const rv = Math.max(0, Math.min(255, Math.round(70 + w * 0.7)))
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`
    hctx.fillRect(0, y, size, 1)
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`
    rctx.fillRect(0, y, size, 1)
  }

  // 多尺度航天合金蒙皮板格（高度微差形成真实金属接缝阶梯）
  const gx = [0, 96, 224, 352, 448, 512]
  const gy = [0, 80, 192, 320, 432, 512]
  for (let yi = 0; yi < gy.length - 1; yi++) {
    for (let xi = 0; xi < gx.length - 1; xi++) {
      const d = Math.floor((rng() - 0.5) * 34)
      hctx.fillStyle = `rgb(${150 + d},${150 + d},${150 + d})`
      hctx.fillRect(gx[xi] + 2, gy[yi] + 2, gx[xi + 1] - gx[xi] - 4, gy[yi + 1] - gy[yi] - 4)
      const rd = Math.max(38, Math.min(130, 68 - d))
      rctx.fillStyle = `rgb(${rd},${rd},${rd})`
      rctx.fillRect(gx[xi] + 2, gy[yi] + 2, gx[xi + 1] - gx[xi] - 4, gy[yi + 1] - gy[yi] - 4)
    }
  }

  // 深槽板缝 + 粗糙缝隙
  const seam = (x1: number, y1: number, x2: number, y2: number) => {
    hctx.strokeStyle = "#181818"
    hctx.lineWidth = 3.2
    hctx.beginPath(); hctx.moveTo(x1, y1); hctx.lineTo(x2, y2); hctx.stroke()
    rctx.strokeStyle = "#c8c8c8"
    rctx.lineWidth = 4
    rctx.beginPath(); rctx.moveTo(x1, y1); rctx.lineTo(x2, y2); rctx.stroke()
  }
  for (const x of gx) seam(x, 0, x, size)
  for (const y of gy) seam(0, y, size, y)

  // 斜向结构加强肋缝
  for (let i = 0; i < 4; i++) {
    const sx = gx[i]
    const sy = gy[i]
    seam(sx, sy, sx + 48, sy + 48)
  }

  // 精细内凹铆钉点阵
  const rivet = (x: number, y: number) => {
    hctx.fillStyle = "#2b2b2b"
    hctx.beginPath(); hctx.arc(x, y, 2.3, 0, Math.PI * 2); hctx.fill()
    hctx.fillStyle = "#dadada"
    hctx.beginPath(); hctx.arc(x - 0.5, y - 0.5, 0.9, 0, Math.PI * 2); hctx.fill()
  }
  for (const x of gx.slice(0, -1)) {
    for (let y = 14; y < size; y += 20) {
      rivet(x + 7, y)
      if (x > 0) rivet(x - 7, y)
    }
  }
  for (const y of gy.slice(0, -1)) {
    for (let x = 14; x < size; x += 22) {
      rivet(x, y + 7)
      if (y > 0) rivet(x, y - 7)
    }
  }

  // 微弱科技导槽自发光指示点（供敌舰/BOSS 舰体营造微光科幻质感）
  ectx.fillStyle = "#38bdf8"
  for (let i = 0; i < 16; i++) {
    const px = 20 + rng() * (size - 60)
    const py = 20 + rng() * (size - 40)
    if (i % 3 === 0) {
      ectx.fillRect(px, py, 24, 3)
    } else {
      ectx.fillRect(px, py, 4, 4)
    }
  }

  // 散热格栅百叶凹凸
  for (let g = 0; g < 3; g++) {
    const bx = 110 + g * 140
    const by = 210 + (g % 2) * 140
    for (let s = 0; s < 5; s++) {
      hctx.fillStyle = "#222222"
      hctx.fillRect(bx, by + s * 6, 36, 3)
      hctx.fillStyle = "#bcbcbc"
      hctx.fillRect(bx, by + s * 6 + 3, 36, 2)
    }
  }

  const normal = bakeNormalFromHeight(hc, 2.8, 2, 2)
  const rough = new THREE.CanvasTexture(rc)
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping
  rough.repeat.set(2, 2)
  const emissive = new THREE.CanvasTexture(ec)
  emissive.colorSpace = THREE.SRGBColorSpace
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping
  emissive.repeat.set(2, 2)
  return { normal, rough, emissive }
}

/** 1024×1024 隐身战机涂装 + 对应微发光导槽 EmissiveMap */
function createCraftLiveryMaps(
  id: CraftId,
  base: string,
  accent: string,
  secondary: string,
  glow: string,
  decal: string,
): { albedo: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const size = 1024
  const [ac, actx] = makeCanvas(size, size)
  const [ec, ectx] = makeCanvas(size, size)

  actx.fillStyle = base
  actx.fillRect(0, 0, size, size)
  ectx.fillStyle = "#000000"
  ectx.fillRect(0, 0, size, size)

  // 细腻金属光泽斜渐变
  const grad = actx.createLinearGradient(0, 0, 0, size)
  grad.addColorStop(0, "rgba(255,255,255,0.16)")
  grad.addColorStop(0.5, "rgba(0,0,0,0.03)")
  grad.addColorStop(1, "rgba(0,0,0,0.22)")
  actx.fillStyle = grad
  actx.fillRect(0, 0, size, size)

  // 隐身战机六角微暗纹（远近看都极具未来质感）
  actx.strokeStyle = "rgba(255,255,255,0.06)"
  actx.lineWidth = 2
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      actx.strokeRect(x + 4, y + 4, 56, 56)
    }
  }

  // 主拉花与荧光导槽
  if (id === "zephyr") {
    actx.fillStyle = secondary
    actx.fillRect(0, 320, size, 32)
    actx.fillStyle = accent
    actx.fillRect(0, 360, size, 64)
    actx.fillRect(0, 620, size, 36)
    // 锐利箭头锋纹
    for (let x = 0; x < size; x += 220) {
      actx.fillStyle = secondary
      actx.beginPath()
      actx.moveTo(x, 220); actx.lineTo(x + 90, 220); actx.lineTo(x + 140, 290); actx.lineTo(x + 50, 290)
      actx.closePath(); actx.fill()
    }
    ectx.fillStyle = glow
    ectx.fillRect(0, 356, size, 5)
    ectx.fillRect(0, 424, size, 6)
    ectx.fillRect(0, 658, size, 5)
  } else if (id === "solaris") {
    // 炭黑装甲+太阳能六角晶格+琥珀能量条
    actx.fillStyle = "#111827"
    actx.fillRect(0, 300, size, 96)
    actx.strokeStyle = "rgba(251,191,36,0.45)"
    actx.lineWidth = 3
    for (let x = 0; x < size; x += 48) {
      actx.beginPath(); actx.moveTo(x, 300); actx.lineTo(x, 396); actx.stroke()
    }
    actx.fillStyle = accent
    actx.fillRect(0, 412, size, 68)
    actx.fillStyle = secondary
    actx.fillRect(0, 492, size, 18)

    ectx.fillStyle = glow
    ectx.fillRect(0, 408, size, 7)
    ectx.fillRect(0, 484, size, 8)
    for (let x = 24; x < size; x += 96) {
      ectx.fillRect(x, 342, 48, 6)
    }
  } else {
    // 暗紫陶瓷 + 星轨青霓虹几何纹
    actx.fillStyle = "#15102b"
    actx.fillRect(0, 280, size, 52)
    actx.fillStyle = accent
    actx.fillRect(0, 348, size, 84)
    actx.fillStyle = secondary
    actx.fillRect(0, 446, size, 16)
    for (let x = 0; x < size; x += 192) {
      actx.fillStyle = "rgba(34,211,238,0.6)"
      actx.beginPath()
      actx.moveTo(x + 96, 510); actx.lineTo(x + 136, 560); actx.lineTo(x + 96, 610); actx.lineTo(x + 56, 560)
      actx.closePath(); actx.fill()
      ectx.fillStyle = glow
      ectx.beginPath()
      ectx.moveTo(x + 96, 535); actx.lineTo(x + 116, 560); actx.lineTo(x + 96, 585); actx.lineTo(x + 76, 560)
      ectx.closePath(); ectx.fill()
    }
    ectx.fillStyle = glow
    ectx.fillRect(0, 342, size, 6)
    ectx.fillRect(0, 444, size, 8)
  }

  // 高精战机识别码 + 警示小条
  actx.fillStyle = glow
  actx.font = "bold 54px monospace"
  actx.fillText(decal, 80, 204)
  actx.fillText(decal, 640, 810)
  actx.fillRect(80, 224, 150, 6)
  ectx.fillStyle = glow
  ectx.fillRect(80, 224, 150, 5)

  const albedo = new THREE.CanvasTexture(ac)
  albedo.colorSpace = THREE.SRGBColorSpace
  const emissive = new THREE.CanvasTexture(ec)
  emissive.colorSpace = THREE.SRGBColorSpace
  return { albedo, emissive }
}

/** 暗色玄武钛岩 Albedo + 真实法线 NormalMap + 青蓝微光能源脉 EmissiveMap */
function createRockMaps() {
  const size = 512
  const [ac, actx] = makeCanvas(size, size)
  const [hc, hctx] = makeCanvas(size, size)
  const [ec, ectx] = makeCanvas(size, size)
  const rng = seededRand(887766)

  actx.fillStyle = "#172132"
  actx.fillRect(0, 0, size, size)
  hctx.fillStyle = "#808080"
  hctx.fillRect(0, 0, size, size)
  ectx.fillStyle = "#000000"
  ectx.fillRect(0, 0, size, size)

  const palette = ["#111a28", "#1d283a", "#26344a", "#0e1522", "#2b3b54", "#182233"]
  let y = 0
  while (y < size) {
    const h = 14 + rng() * 34
    actx.fillStyle = palette[Math.floor(rng() * palette.length)]
    actx.globalAlpha = 0.85
    actx.fillRect(0, y, size, h)
    const bv = Math.floor(65 + rng() * 125)
    hctx.fillStyle = `rgb(${bv},${bv},${bv})`
    hctx.fillRect(0, y, size, h)
    y += h * 0.86
  }
  actx.globalAlpha = 1

  // 发光能源岩脉
  for (let i = 0; i < 10; i++) {
    const ly = 24 + rng() * (size - 48)
    const grad = ectx.createLinearGradient(0, ly - 4, 0, ly + 4)
    grad.addColorStop(0, "rgba(0,0,0,0)")
    grad.addColorStop(0.5, "rgba(56,189,248,0.85)")
    grad.addColorStop(1, "rgba(0,0,0,0)")
    ectx.fillStyle = grad
    ectx.fillRect(0, ly - 3, size, 6)
    actx.fillStyle = "rgba(56,189,248,0.28)"
    actx.fillRect(0, ly - 1.5, size, 3)
  }

  // 纵向风化深裂隙
  for (let i = 0; i < 70; i++) {
    let x = rng() * size
    let cy = rng() * size * 0.3
    actx.strokeStyle = "rgba(4,8,15,0.68)"
    actx.lineWidth = 1.2 + rng() * 2.5
    hctx.strokeStyle = "#101010"
    hctx.lineWidth = 2 + rng() * 3
    actx.beginPath(); hctx.beginPath()
    actx.moveTo(x, cy); hctx.moveTo(x, cy)
    for (let s = 0; s < 8; s++) {
      x += (rng() - 0.5) * 18
      cy += 22 + rng() * 44
      actx.lineTo(x, cy); hctx.lineTo(x, cy)
    }
    actx.stroke(); hctx.stroke()
  }

  const albedo = new THREE.CanvasTexture(ac)
  albedo.colorSpace = THREE.SRGBColorSpace
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping
  albedo.repeat.set(2, 1.5)
  const normal = bakeNormalFromHeight(hc, 3.6, 2, 1.5)
  const emissive = new THREE.CanvasTexture(ec)
  emissive.colorSpace = THREE.SRGBColorSpace
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping
  emissive.repeat.set(2, 1.5)
  return { albedo, normal, emissive }
}

/** 轨道要塞碳纤维甲板：Albedo + NormalMap + 停机坪微光指示网格 EmissiveMap */
function createDeckMaps() {
  const size = 512
  const [ac, actx] = makeCanvas(size, size)
  const [hc, hctx] = makeCanvas(size, size)
  const [ec, ectx] = makeCanvas(size, size)

  actx.fillStyle = "#132033"
  actx.fillRect(0, 0, size, size)
  hctx.fillStyle = "#888888"
  hctx.fillRect(0, 0, size, size)
  ectx.fillStyle = "#000000"
  ectx.fillRect(0, 0, size, size)

  // 科技装甲分格
  actx.strokeStyle = "rgba(56,189,248,0.22)"
  actx.lineWidth = 2.4
  hctx.strokeStyle = "#222222"
  hctx.lineWidth = 4
  for (let p = 0; p <= size; p += 64) {
    actx.beginPath(); actx.moveTo(p, 0); actx.lineTo(p, size); actx.stroke()
    actx.beginPath(); actx.moveTo(0, p); actx.lineTo(size, p); actx.stroke()
    hctx.beginPath(); hctx.moveTo(p, 0); hctx.lineTo(p, size); hctx.stroke()
    hctx.beginPath(); hctx.moveTo(0, p); hctx.lineTo(size, p); hctx.stroke()
  }

  // 发光十字节点与跑道引导虚线
  ectx.fillStyle = "#38bdf8"
  for (let y = 64; y < size; y += 128) {
    for (let x = 64; x < size; x += 128) {
      ectx.beginPath(); ectx.arc(x, y, 5, 0, Math.PI * 2); ectx.fill()
      ectx.fillRect(x - 16, y - 1, 32, 2)
      ectx.fillRect(x - 1, y - 16, 2, 32)
    }
  }

  const albedo = new THREE.CanvasTexture(ac)
  albedo.colorSpace = THREE.SRGBColorSpace
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping
  albedo.repeat.set(2, 2)
  const normal = bakeNormalFromHeight(hc, 2.5, 2, 2)
  const emissive = new THREE.CanvasTexture(ec)
  emissive.colorSpace = THREE.SRGBColorSpace
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping
  emissive.repeat.set(2, 2)
  return { albedo, normal, emissive }
}

/** 斜纹工业警示装甲带 */
function createHazardStripeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128)
  ctx.fillStyle = "#161e2b"
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = "#f59e0b"
  for (let x = -128; x < 640; x += 56) {
    ctx.beginPath()
    ctx.moveTo(x, 0); ctx.lineTo(x + 28, 0); ctx.lineTo(x + 76, 128); ctx.lineTo(x + 48, 128)
    ctx.closePath(); ctx.fill()
  }
  ctx.fillStyle = "#0b111c"
  ctx.fillRect(0, 0, 512, 18)
  ctx.fillRect(0, 110, 512, 18)
  ctx.fillStyle = "#64748b"
  for (let x = 14; x < 512; x += 28) {
    ctx.beginPath(); ctx.arc(x, 9, 2.8, 0, Math.PI * 2); ctx.arc(x, 119, 2.8, 0, Math.PI * 2); ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 1)
  return tex
}

/** 远方巨型星际气态行星大气条带贴图 */
function createPlanetTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256)
  const rng = seededRand(334455)
  ctx.fillStyle = "#64748b"
  ctx.fillRect(0, 0, 512, 256)
  for (let y = 0; y < 256; y += 2) {
    const shade = Math.sin(y * 0.09) * 32 + Math.cos(y * 0.23) * 18 + (rng() - 0.5) * 16
    const v = Math.max(40, Math.min(240, Math.round(155 + shade)))
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(0, y, 512, 2)
  }
  // 气旋椭圆风暴眼
  const g = ctx.createRadialGradient(210, 148, 4, 210, 148, 38)
  g.addColorStop(0, "rgba(255,255,255,0.65)")
  g.addColorStop(1, "rgba(255,255,255,0.0)")
  ctx.fillStyle = g
  ctx.beginPath(); ctx.ellipse(210, 148, 42, 16, 0, 0, Math.PI * 2); ctx.fill()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 行星光环透明同心环纹贴图 */
function createPlanetRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 32)
  const rng = seededRand(998877)
  ctx.clearRect(0, 0, 512, 32)
  for (let x = 0; x < 512; x++) {
    const u = x / 512
    const edge = Math.sin(u * Math.PI)
    const gap = Math.abs(u - 0.62) < 0.045 || Math.abs(u - 0.31) < 0.02 ? 0.08 : 1.0
    const alpha = Math.max(0, Math.min(0.85, edge * gap * (0.45 + 0.45 * Math.sin(u * 48) + (rng() - 0.5) * 0.2)))
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`
    ctx.fillRect(x, 0, 1, 32)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 柔和高斯光晕 Sprite 贴图 */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0.0, "rgba(255,255,255,1.0)")
  g.addColorStop(0.2, "rgba(255,255,255,0.72)")
  g.addColorStop(0.52, "rgba(255,255,255,0.16)")
  g.addColorStop(1.0, "rgba(255,255,255,0.0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 柔和多层云团 Sprite 贴图 */
function createCloudPuffTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 58, 8, 64, 64, 62)
  g.addColorStop(0.0, "rgba(255,252,248,0.92)")
  g.addColorStop(0.5, "rgba(235,245,255,0.44)")
  g.addColorStop(0.82, "rgba(200,220,245,0.1)")
  g.addColorStop(1.0, "rgba(200,220,245,0.0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createSkyTextures(): SkyTextures {
  const panel = createAeroPanelMaps()
  const rock = createRockMaps()
  const deck = createDeckMaps()
  const hazardStripe = createHazardStripeTexture()
  const planetAlbedo = createPlanetTexture()
  const planetRing = createPlanetRingTexture()
  const glowSprite = createGlowSpriteTexture()
  const cloudPuff = createCloudPuffTexture()

  const z = createCraftLiveryMaps("zephyr", "#8ea0b5", "#0ea5e9", "#0f172a", "#38bdf8", "ZP-01")
  const s = createCraftLiveryMaps("solaris", "#2c384a", "#f97316", "#fbbf24", "#fbbf24", "SL-07")
  const a = createCraftLiveryMaps("astral", "#281e4f", "#a855f7", "#22d3ee", "#22d3ee", "AS-09")

  return {
    panelNormal: panel.normal,
    panelRough: panel.rough,
    panelEmissive: panel.emissive,
    liveries: { zephyr: z.albedo, solaris: s.albedo, astral: a.albedo },
    craftEmissive: { zephyr: z.emissive, solaris: s.emissive, astral: a.emissive },
    rockAlbedo: rock.albedo,
    rockNormal: rock.normal,
    rockEmissive: rock.emissive,
    deckAlbedo: deck.albedo,
    deckNormal: deck.normal,
    deckEmissive: deck.emissive,
    hazardStripe,
    planetAlbedo,
    planetRing,
    glowSprite,
    cloudPuff,
    dispose: () => {
      panel.normal.dispose()
      panel.rough.dispose()
      panel.emissive.dispose()
      rock.albedo.dispose()
      rock.normal.dispose()
      rock.emissive.dispose()
      deck.albedo.dispose()
      deck.normal.dispose()
      deck.emissive.dispose()
      hazardStripe.dispose()
      planetAlbedo.dispose()
      planetRing.dispose()
      glowSprite.dispose()
      cloudPuff.dispose()
      z.albedo.dispose(); z.emissive.dispose()
      s.albedo.dispose(); s.emissive.dispose()
      a.albedo.dispose(); a.emissive.dispose()
    },
  }
}
