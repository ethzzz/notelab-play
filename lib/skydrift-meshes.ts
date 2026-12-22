// 《星海巡航》高精度程序化 3D 建模、PBR 贴图库与自定义 GLSL Shader
// 设计底线：全采用 Lathe / Extrude(bezier bevel) / Tube / Torus / Sphere 平滑曲面
// + 程序化航空蒙皮/铆钉/岩层/草甸/警示条 CanvasTexture + PMREM 环境反射，零方块拼凑感。

import * as THREE from "three"
import type { CraftId, CraftSpec } from "./skydrift-types"

/** 共享程序化贴图资源包（由引擎统一创建并销毁） */
export interface SkyTextures {
  panelBump: THREE.CanvasTexture
  panelRough: THREE.CanvasTexture
  liveries: Record<CraftId, THREE.CanvasTexture>
  rockAlbedo: THREE.CanvasTexture
  rockBump: THREE.CanvasTexture
  grassAlbedo: THREE.CanvasTexture
  grassBump: THREE.CanvasTexture
  hazardStripe: THREE.CanvasTexture
  glowSprite: THREE.CanvasTexture
  cloudPuff: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")!
  return [c, ctx]
}

function seededRand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 创建航空蒙皮接缝 + 铆钉 + 拉丝微纹理（Bump & Roughness 成对） */
function createAeroPanelMaps(): { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const size = 512
  const [bc, bctx] = makeCanvas(size, size)
  const [rc, rctx] = makeCanvas(size, size)
  const rng = seededRand(20261221)

  bctx.fillStyle = "#929292"
  bctx.fillRect(0, 0, size, size)
  rctx.fillStyle = "#4c4c4c" // 金属主体较光滑
  rctx.fillRect(0, 0, size, size)

  // 细微拉丝金属方向纹理
  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.22) * 8 + (rng() - 0.5) * 18
    const bv = Math.max(0, Math.min(255, Math.round(146 + wave)))
    const rv = Math.max(0, Math.min(255, Math.round(74 + wave * 0.8)))
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`
    bctx.fillRect(0, y, size, 1)
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`
    rctx.fillRect(0, y, size, 1)
  }

  // 分块明暗微差模拟不同航空合金蒙皮板
  const gridX = [0, 128, 256, 384, 512]
  const gridY = [0, 96, 224, 352, 512]
  for (let yi = 0; yi < gridY.length - 1; yi++) {
    for (let xi = 0; xi < gridX.length - 1; xi++) {
      const shade = Math.floor((rng() - 0.5) * 26)
      bctx.fillStyle = `rgba(${145 + shade},${145 + shade},${145 + shade},0.28)`
      bctx.fillRect(gridX[xi] + 2, gridY[yi] + 2, gridX[xi + 1] - gridX[xi] - 4, gridY[yi + 1] - gridY[yi] - 4)
      rctx.fillStyle = `rgba(${68 + shade},${68 + shade},${68 + shade},0.3)`
      rctx.fillRect(gridX[xi] + 2, gridY[yi] + 2, gridX[xi + 1] - gridX[xi] - 4, gridY[yi + 1] - gridY[yi] - 4)
    }
  }

  // 凹槽板缝 + 高光边缘倒角
  const drawSeam = (x1: number, y1: number, x2: number, y2: number) => {
    bctx.strokeStyle = "rgba(32,32,32,0.75)"
    bctx.lineWidth = 2.4
    bctx.beginPath()
    bctx.moveTo(x1, y1)
    bctx.lineTo(x2, y2)
    bctx.stroke()
    bctx.strokeStyle = "rgba(215,215,215,0.35)"
    bctx.lineWidth = 1
    bctx.beginPath()
    bctx.moveTo(x1 + 1.5, y1 + 1.5)
    bctx.lineTo(x2 + 1.5, y2 + 1.5)
    bctx.stroke()

    rctx.strokeStyle = "rgba(185,185,185,0.8)" // 接缝处更粗糙
    rctx.lineWidth = 3
    rctx.beginPath()
    rctx.moveTo(x1, y1)
    rctx.lineTo(x2, y2)
    rctx.stroke()
  }

  for (const x of gridX) drawSeam(x, 0, x, size)
  for (const y of gridY) drawSeam(0, y, size, y)

  // 接缝两侧精细铆钉点阵
  const drawRivet = (x: number, y: number) => {
    bctx.fillStyle = "#484848"
    bctx.beginPath()
    bctx.arc(x, y, 2.2, 0, Math.PI * 2)
    bctx.fill()
    bctx.fillStyle = "#c8c8c8"
    bctx.beginPath()
    bctx.arc(x - 0.6, y - 0.6, 0.9, 0, Math.PI * 2)
    bctx.fill()
  }

  for (const x of gridX.slice(0, -1)) {
    for (let y = 14; y < size; y += 22) {
      drawRivet(x + 7, y)
      if (x > 0) drawRivet(x - 7, y)
    }
  }
  for (const y of gridY.slice(0, -1)) {
    for (let x = 16; x < size; x += 24) {
      drawRivet(x, y + 7)
      if (y > 0) drawRivet(x, y - 7)
    }
  }

  // 检修小口盖
  for (let i = 0; i < 6; i++) {
    const px = 28 + rng() * (size - 86)
    const py = 28 + rng() * (size - 72)
    bctx.strokeStyle = "rgba(40,40,40,0.65)"
    bctx.lineWidth = 1.6
    bctx.strokeRect(px, py, 34, 22)
    rctx.strokeStyle = "rgba(165,165,165,0.65)"
    rctx.lineWidth = 2
    rctx.strokeRect(px, py, 34, 22)
  }

  const bump = new THREE.CanvasTexture(bc)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  bump.repeat.set(2, 2)
  const rough = new THREE.CanvasTexture(rc)
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping
  rough.repeat.set(2, 2)
  return { bump, rough }
}

/** 创建三架飞艇各自专属涂装纹理（带条纹、赛号与精细蒙皮暗纹） */
function createCraftLiveryTexture(
  id: CraftId,
  base: string,
  accent: string,
  secondary: string,
  decal: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 512, 512)

  // 渐变光泽底色模拟复合漆面
  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0, "rgba(255,255,255,0.18)")
  grad.addColorStop(0.5, "rgba(0,0,0,0.02)")
  grad.addColorStop(1, "rgba(15,23,42,0.14)")
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  // 轻淡接缝线
  ctx.strokeStyle = "rgba(15,23,42,0.12)"
  ctx.lineWidth = 1.5
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 512)
    ctx.stroke()
  }
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(512, y)
    ctx.stroke()
  }

  if (id === "zephyr") {
    // 珍珠白 + 苍穹蓝双平行赛车拉花 + 细金银饰线
    ctx.fillStyle = accent
    ctx.fillRect(0, 180, 512, 34)
    ctx.fillStyle = secondary
    ctx.fillRect(0, 222, 512, 10)
    ctx.fillStyle = accent
    ctx.fillRect(0, 310, 512, 18)
    // 斜切箭头翼纹
    ctx.fillStyle = secondary
    for (let x = 0; x < 512; x += 128) {
      ctx.beginPath()
      ctx.moveTo(x, 120)
      ctx.lineTo(x + 42, 120)
      ctx.lineTo(x + 68, 162)
      ctx.lineTo(x + 26, 162)
      ctx.closePath()
      ctx.fill()
    }
  } else if (id === "solaris") {
    // 曜金钛合金 + 炽焰橙斜掠锋条 + 炭黑太阳能网格饰带
    ctx.fillStyle = "#1e293b"
    ctx.fillRect(0, 152, 512, 42)
    ctx.strokeStyle = "rgba(251,191,36,0.45)"
    ctx.lineWidth = 1.5
    for (let x = 0; x < 512; x += 24) {
      ctx.beginPath()
      ctx.moveTo(x, 152)
      ctx.lineTo(x, 194)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(0, 173)
    ctx.lineTo(512, 173)
    ctx.stroke()

    ctx.fillStyle = accent
    ctx.fillRect(0, 206, 512, 36)
    ctx.fillStyle = secondary
    ctx.fillRect(0, 250, 512, 12)
  } else {
    // 幻紫星曜陶瓷 + 青紫几何星带
    ctx.fillStyle = secondary
    ctx.fillRect(0, 140, 512, 24)
    ctx.fillStyle = accent
    ctx.fillRect(0, 174, 512, 44)
    ctx.fillStyle = "rgba(34,211,238,0.85)"
    ctx.fillRect(0, 224, 512, 8)
    for (let x = 0; x < 512; x += 96) {
      ctx.fillStyle = "rgba(34,211,238,0.5)"
      ctx.beginPath()
      ctx.moveTo(x + 48, 255)
      ctx.lineTo(x + 68, 280)
      ctx.lineTo(x + 48, 305)
      ctx.lineTo(x + 28, 280)
      ctx.closePath()
      ctx.fill()
    }
  }

  // 机身微编号标记
  ctx.fillStyle = id === "solaris" ? "#fbbf24" : id === "astral" ? "#22d3ee" : "#38bdf8"
  ctx.font = "bold 28px monospace"
  ctx.fillText(decal, 44, 108)
  ctx.fillText(decal, 300, 396)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 1)
  return tex
}

/** 创建暗色玄武钛岩纹理（浮空要塞岩体用，沉稳硬核科技感） */
function createRockMaps(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [ac, actx] = makeCanvas(size, size)
  const [bc, bctx] = makeCanvas(size, size)
  const rng = seededRand(887766)

  actx.fillStyle = "#182233"
  actx.fillRect(0, 0, size, size)
  bctx.fillStyle = "#808080"
  bctx.fillRect(0, 0, size, size)

  // 水平暗黑合金岩层色带
  const palette = ["#141c2b", "#1e293b", "#263348", "#101724", "#2a3952", "#1a2436"]
  let y = 0
  while (y < size) {
    const h = 14 + rng() * 34
    actx.fillStyle = palette[Math.floor(rng() * palette.length)]
    actx.globalAlpha = 0.78
    actx.fillRect(0, y, size, h)

    const bv = Math.floor(85 + rng() * 95)
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`
    bctx.fillRect(0, y, size, h)
    y += h * 0.88
  }
  actx.globalAlpha = 1

  // 微弱青蓝能源岩脉细缝
  for (let i = 0; i < 12; i++) {
    const ly = rng() * size
    actx.strokeStyle = "rgba(56,189,248,0.22)"
    actx.lineWidth = 1.6
    actx.beginPath()
    actx.moveTo(0, ly)
    actx.lineTo(size, ly + (rng() - 0.5) * 16)
    actx.stroke()
  }

  // 纵向风化裂隙
  for (let i = 0; i < 65; i++) {
    let x = rng() * size
    let cy = rng() * size * 0.3
    actx.strokeStyle = "rgba(6,10,18,0.58)"
    actx.lineWidth = 1 + rng() * 2.5
    bctx.strokeStyle = "rgba(20,20,20,0.75)"
    bctx.lineWidth = 1.5 + rng() * 2.8
    actx.beginPath()
    bctx.beginPath()
    actx.moveTo(x, cy)
    bctx.moveTo(x, cy)
    for (let s = 0; s < 8; s++) {
      x += (rng() - 0.5) * 18
      cy += 22 + rng() * 44
      actx.lineTo(x, cy)
      bctx.lineTo(x, cy)
    }
    actx.stroke()
    bctx.stroke()
  }

  // 表面金属微粒
  for (let i = 0; i < 900; i++) {
    const px = rng() * size
    const py = rng() * size
    const r = 1 + rng() * 3.5
    actx.fillStyle = rng() > 0.5 ? "rgba(148,163,184,0.08)" : "rgba(5,10,18,0.18)"
    actx.beginPath()
    actx.arc(px, py, r, 0, Math.PI * 2)
    actx.fill()
  }

  const albedo = new THREE.CanvasTexture(ac)
  albedo.colorSpace = THREE.SRGBColorSpace
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping
  albedo.repeat.set(2, 1.5)
  const bump = new THREE.CanvasTexture(bc)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  bump.repeat.set(2, 1.5)
  return { albedo, bump }
}

/** 创建未来碳纤维停机坪/科技甲板纹理（替代明亮草甸，契合星海科技基调） */
function createGrassMaps(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256
  const [ac, actx] = makeCanvas(size, size)
  const [bc, bctx] = makeCanvas(size, size)

  actx.fillStyle = "#162235"
  actx.fillRect(0, 0, size, size)
  bctx.fillStyle = "#6c6c6c"
  bctx.fillRect(0, 0, size, size)

  // 科技六角/方格装甲暗纹
  actx.strokeStyle = "rgba(56,189,248,0.22)"
  actx.lineWidth = 1.6
  bctx.strokeStyle = "#3a3a3a"
  bctx.lineWidth = 2
  for (let p = 0; p <= size; p += 32) {
    actx.beginPath(); actx.moveTo(p, 0); actx.lineTo(p, size); actx.stroke()
    actx.beginPath(); actx.moveTo(0, p); actx.lineTo(size, p); actx.stroke()
    bctx.beginPath(); bctx.moveTo(p, 0); bctx.lineTo(p, size); bctx.stroke()
    bctx.beginPath(); bctx.moveTo(0, p); bctx.lineTo(size, p); bctx.stroke()
  }

  // 发光导引十字节点
  actx.fillStyle = "rgba(56,189,248,0.55)"
  for (let y = 32; y < size; y += 64) {
    for (let x = 32; x < size; x += 64) {
      actx.beginPath()
      actx.arc(x, y, 2.5, 0, Math.PI * 2)
      actx.fill()
    }
  }

  const albedo = new THREE.CanvasTexture(ac)
  albedo.colorSpace = THREE.SRGBColorSpace
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping
  albedo.repeat.set(2, 2)
  const bump = new THREE.CanvasTexture(bc)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  bump.repeat.set(2, 2)
  return { albedo, bump }
}

/** 创建高对比斜纹航空警示涂装（磁能浮标装甲环用） */
function createHazardStripeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128)
  ctx.fillStyle = "#1f2937"
  ctx.fillRect(0, 0, 256, 128)
  ctx.fillStyle = "#f59e0b"
  for (let x = -128; x < 384; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 24, 0)
    ctx.lineTo(x + 68, 128)
    ctx.lineTo(x + 44, 128)
    ctx.closePath()
    ctx.fill()
  }
  // 边缘金属铆钉条
  ctx.fillStyle = "#0f172a"
  ctx.fillRect(0, 0, 256, 18)
  ctx.fillRect(0, 110, 256, 18)
  ctx.fillStyle = "#64748b"
  for (let x = 12; x < 256; x += 24) {
    ctx.beginPath()
    ctx.arc(x, 9, 2.6, 0, Math.PI * 2)
    ctx.arc(x, 119, 2.6, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 1)
  return tex
}

/** 柔和高斯光晕 Sprite 贴图（替代生硬大球体，移动端零开销） */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0.0, "rgba(255,255,255,1.0)")
  g.addColorStop(0.22, "rgba(255,255,255,0.72)")
  g.addColorStop(0.55, "rgba(255,255,255,0.18)")
  g.addColorStop(1.0, "rgba(255,255,255,0.0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 柔和多层云团 Sprite 贴图（浮空岛底部云雾簇） */
function createCloudPuffTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 58, 8, 64, 64, 62)
  g.addColorStop(0.0, "rgba(255,252,248,0.92)")
  g.addColorStop(0.5, "rgba(240,246,255,0.48)")
  g.addColorStop(0.82, "rgba(218,230,246,0.12)")
  g.addColorStop(1.0, "rgba(218,230,246,0.0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createSkyTextures(): SkyTextures {
  const panel = createAeroPanelMaps()
  const rock = createRockMaps()
  const grass = createGrassMaps()
  const hazardStripe = createHazardStripeTexture()
  const glowSprite = createGlowSpriteTexture()
  const cloudPuff = createCloudPuffTexture()
  const liveries: Record<CraftId, THREE.CanvasTexture> = {
    zephyr: createCraftLiveryTexture("zephyr", "#cbd5e1", "#0ea5e9", "#0f172a", "ZP-01"),
    solaris: createCraftLiveryTexture("solaris", "#334155", "#f97316", "#fbbf24", "SL-07"),
    astral: createCraftLiveryTexture("astral", "#2e2654", "#a855f7", "#22d3ee", "AS-09"),
  }

  return {
    panelBump: panel.bump,
    panelRough: panel.rough,
    liveries,
    rockAlbedo: rock.albedo,
    rockBump: rock.bump,
    grassAlbedo: grass.albedo,
    grassBump: grass.bump,
    hazardStripe,
    glowSprite,
    cloudPuff,
    dispose: () => {
      panel.bump.dispose()
      panel.rough.dispose()
      rock.albedo.dispose()
      rock.bump.dispose()
      grass.albedo.dispose()
      grass.bump.dispose()
      hazardStripe.dispose()
      glowSprite.dispose()
      cloudPuff.dispose()
      Object.values(liveries).forEach((t) => t.dispose())
    },
  }
}

/** 递归释放 Object3D 树内的 geometry 与 material（不释放共享纹理与 Sprite 全局默认几何体） */
export function disposeObjectTree(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>()
  const mats = new Set<THREE.Material>()
  obj.traverse((child) => {
    if (!(child instanceof THREE.Sprite)) {
      const geo = (child as { geometry?: THREE.BufferGeometry }).geometry
      if (geo) geos.add(geo)
    }
    const mat = (child as { material?: THREE.Material | THREE.Material[] }).material
    if (Array.isArray(mat)) {
      mat.forEach((m) => mats.add(m))
    } else if (mat) {
      mats.add(mat)
    }
  })
  geos.forEach((g) => g.dispose())
  mats.forEach((m) => m.dispose())
}

/** 创建大气散射天空穹顶（随航程平滑插值晨曦 / 碧空 / 紫霞三套天色） */
export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color("#050b1a") },
    uHorizon: { value: new THREE.Color("#0d3857") },
    uSunColor: { value: new THREE.Color("#7dd3fc") },
    uSunDir: { value: new THREE.Vector3(0.45, 0.34, -1).normalize() },
    uTime: { value: 0 },
    uStarAlpha: { value: 0.9 },
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uStarAlpha;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.95 + 0.06, 0.0, 1.0);
        float t = pow(h, 0.52);
        vec3 col = mix(uHorizon, uZenith, t);

        // 地平线冷冽电离层辉光带
        float band = exp(-abs(d.y - 0.015) * 9.5);
        col += uSunColor * band * 0.24;

        // 科技感极光能量波纹丝带
        if (d.y > 0.04) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.65;
          float aurora = sin(cuv.x * 2.4 + uTime * 0.12) * cos(cuv.y * 3.2 - cuv.x * 0.9);
          float cMask = smoothstep(0.38, 0.95, aurora) * smoothstep(0.05, 0.25, d.y) * smoothstep(0.85, 0.35, d.y);
          col += uSunColor * cMask * 0.14;
        }

        // 克制的远方恒星冷光（零刺眼白斑）
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9978, 0.9993, sunDot);
        float sunGlow = pow(sunDot, 28.0) * 0.38;
        float sunWide = pow(sunDot, 5.5) * 0.15;
        col += uSunColor * (sunDisc * 0.95 + sunGlow + sunWide);

        // 全空域高对比闪烁星野
        if (uStarAlpha > 0.01 && d.y > 0.03) {
          vec2 suv = floor((d.xz / (d.y + 0.25)) * 210.0);
          float s = hash(suv);
          float twinkle = 0.55 + 0.45 * sin(uTime * 2.6 + s * 62.8);
          float star = step(0.9958, s) * twinkle * smoothstep(0.03, 0.32, d.y);
          col += mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.85, 0.98), fract(s * 97.3)) * star * uStarAlpha;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), mat)
  return { mesh, uniforms }
}

/** 创建脚下深邃翻涌的未来等离子云海 + 隐约流动的全息航道网格 */
export function createCloudOcean() {
  const uniforms = {
    uTime: { value: 0 },
    uCloudTop: { value: new THREE.Color("#133252") },
    uCloudBot: { value: new THREE.Color("#050d1c") },
    uCloudRim: { value: new THREE.Color("#38bdf8") },
    uFogColor: { value: new THREE.Color("#0a1c33") },
    uSpeedOffset: { value: 0 },
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeedOffset;
      varying vec2 vWorldXZ;
      varying float vHeight;
      varying float vDist;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 pos = position;
        vWorldXZ = vec2(pos.x, pos.z - uSpeedOffset);
        vec2 np = vec2(pos.x * 0.028, pos.z * 0.024 - uSpeedOffset * 0.024);
        float h = fbm(np) * 1.0 + fbm(np * 1.9 + 4.3) * 0.38;
        pos.y += (h - 0.55) * 9.8;
        vHeight = clamp(h * 0.86, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCloudTop;
      uniform vec3 uCloudBot;
      uniform vec3 uCloudRim;
      uniform vec3 uFogColor;
      varying vec2 vWorldXZ;
      varying float vHeight;
      varying float vDist;

      void main() {
        vec3 base = mix(uCloudBot, uCloudTop, smoothstep(0.18, 0.88, vHeight));
        float rim = smoothstep(0.58, 0.96, vHeight);
        vec3 col = mix(base, uCloudRim, rim * 0.32);

        // 科技全息经纬能量网（隐约映在云海表面，强化超音速纵深感！）
        vec2 gv = abs(fract(vWorldXZ * 0.065 - 0.5) - 0.5) / 0.032;
        float line = 1.0 - min(min(gv.x, gv.y), 1.0);
        float gridFade = smoothstep(185.0, 42.0, vDist);
        col += uCloudRim * line * 0.14 * gridFade;

        float fogFactor = smoothstep(65.0, 215.0, vDist);
        col = mix(col, uFogColor, fogFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const geo = new THREE.PlaneGeometry(360, 360, 96, 96)
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, -11.5, -105)
  return { mesh, uniforms }
}

/** 构造精细 8 叶涡轮风扇叶轮（装入引擎进气道内部可实时高速旋转） */
function buildTurbineFan(radius: number, bladeMat: THREE.Material, hubMat: THREE.Material): THREE.Group {
  const fan = new THREE.Group()
  const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.28, radius * 0.55, 16), hubMat)
  hub.rotation.x = -Math.PI / 2
  hub.position.z = -radius * 0.14
  fan.add(hub)

  const bladeGeo = new THREE.BoxGeometry(radius * 0.72, 0.016, radius * 0.22)
  bladeGeo.translate(radius * 0.42, 0, 0)
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(bladeGeo, bladeMat)
    b.rotation.z = (i / 8) * Math.PI * 2
    b.rotation.x = 0.42
    fan.add(b)
  }
  return fan
}

/** 构造 8 片矢量收敛喷口尾瓣 */
function buildExhaustPetals(radius: number, length: number, petalMat: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const petalShape = new THREE.Shape()
  const w = radius * 0.34
  petalShape.moveTo(-w, 0)
  petalShape.lineTo(w, 0)
  petalShape.quadraticCurveTo(w * 0.65, length * 0.72, w * 0.38, length)
  petalShape.lineTo(-w * 0.38, length)
  petalShape.quadraticCurveTo(-w * 0.65, length * 0.72, -w, 0)
  const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  })
  petalGeo.rotateX(Math.PI / 2)

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const pivot = new THREE.Group()
    pivot.rotation.z = a
    const p = new THREE.Mesh(petalGeo, petalMat)
    p.position.set(0, radius, 0)
    p.rotation.x = 0.18 // 向内收敛成矢量喷口锥（R_x(+α) 将 +z 向 -y 轴心偏转）
    pivot.add(p)
    group.add(pivot)
  }
  return group
}

export interface GliderRig {
  root: THREE.Group
  flameL: THREE.Group
  flameR: THREE.Group
  flameCenter: THREE.Group
  shieldMesh: THREE.Mesh
  glowMat: THREE.MeshStandardMaterial
  turbines: THREE.Group[]
  wingTipL: THREE.Object3D
  wingTipR: THREE.Object3D
  strobes: THREE.Sprite[]
  tailHalo?: THREE.Mesh
}

/** 创建博物馆级高精度流线型航空滑翔飞艇（三款机型各自拥有独立气动剪影 + 座舱内饰 + 旋转涡轮 + 矢量喷瓣） */
export function createGliderMesh(spec: CraftSpec, tex: SkyTextures): GliderRig {
  const root = new THREE.Group()
  const isSolaris = spec.id === "solaris"
  const isAstral = spec.id === "astral"

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: tex.liveries[spec.id],
    color: "#ffffff",
    metalness: isSolaris ? 0.56 : 0.36,
    roughness: 1.0,
    roughnessMap: tex.panelRough,
    bumpMap: tex.panelBump,
    bumpScale: 0.022,
    clearcoat: 0.94,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.25,
  })
  const plainBodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    metalness: isSolaris ? 0.55 : 0.38,
    roughness: 0.24,
    bumpMap: tex.panelBump,
    bumpScale: 0.014,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    metalness: 0.62,
    roughness: 0.2,
    clearcoat: 0.88,
    clearcoatRoughness: 0.1,
  })
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: "#1a2332",
    metalness: 0.88,
    roughness: 0.28,
    bumpMap: tex.panelBump,
    bumpScale: 0.012,
  })
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: "#334155",
    metalness: 0.82,
    roughness: 0.34,
  })
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: "#e2e8f0",
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.5,
  })
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: spec.canopyColor,
    metalness: 0.12,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.85,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.glowColor,
    emissive: spec.glowColor,
    emissiveIntensity: 2.4,
    roughness: 0.16,
  })
  const innerWhiteMat = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  // ==================== 1. 面积律流线机身（前端朝 -Z） ====================
  const fusePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 2.55),
    new THREE.Vector2(0.11, 2.42),
    new THREE.Vector2(0.28, 2.08),
    new THREE.Vector2(0.46, 1.5),
    new THREE.Vector2(0.61, 0.72),
    new THREE.Vector2(0.64, 0.08),
    new THREE.Vector2(0.56, -0.52), // 轻微蜂腰收窄
    new THREE.Vector2(0.58, -1.05),
    new THREE.Vector2(0.45, -1.68),
    new THREE.Vector2(0.3, -2.12),
    new THREE.Vector2(0.23, -2.26),
    new THREE.Vector2(0.0, -2.28),
  ]
  const fuseGeo = new THREE.LatheGeometry(fusePts, 44)
  fuseGeo.rotateX(-Math.PI / 2)
  fuseGeo.scale(1.02, 0.62, 1.0)
  const fuse = new THREE.Mesh(fuseGeo, bodyMat)
  fuse.castShadow = true
  fuse.receiveShadow = true
  root.add(fuse)

  // 机鼻雷达罩金属尖帽 + 精密空速管探针
  const radomeGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.42),
    new THREE.Vector2(0.12, 0.25),
    new THREE.Vector2(0.22, 0.0),
  ], 24)
  radomeGeo.rotateX(-Math.PI / 2)
  radomeGeo.scale(1.0, 0.64, 1.0)
  const radome = new THREE.Mesh(radomeGeo, darkMetalMat)
  radome.position.set(0, 0, -2.18)
  root.add(radome)

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 0.56, 10), chromeMat)
  pitot.rotation.x = Math.PI / 2
  pitot.position.set(0, 0, -2.76)
  root.add(pitot)
  const pitotTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), glowMat)
  pitotTip.position.set(0, 0, -3.04)
  root.add(pitotTip)

  // 机鼻双层精致装饰环
  const noseBand = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.036, 12, 32), accentMat)
  noseBand.position.set(0, 0.0, -1.68)
  noseBand.scale.set(1.02, 0.64, 1.0)
  root.add(noseBand)
  const noseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.018, 10, 32), chromeMat)
  noseTrim.position.set(0, 0.0, -1.52)
  noseTrim.scale.set(1.02, 0.64, 1.0)
  root.add(noseTrim)

  // 机腹光学传感球舱 + 腹鳍龙骨
  const sensorPod = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 12), darkMetalMat)
  sensorPod.scale.set(1.0, 0.72, 1.35)
  sensorPod.position.set(0, -0.27, -1.42)
  root.add(sensorPod)
  const sensorLens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), glowMat)
  sensorLens.position.set(0, -0.28, -1.55)
  root.add(sensorLens)

  const keelShape = new THREE.Shape()
  keelShape.moveTo(0.85, 0)
  keelShape.quadraticCurveTo(0.2, -0.2, -0.8, -0.22)
  keelShape.lineTo(-1.15, 0)
  keelShape.closePath()
  const keelGeo = new THREE.ExtrudeGeometry(keelShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  })
  keelGeo.rotateY(Math.PI / 2)
  keelGeo.translate(-0.03, 0, 0)
  const keel = new THREE.Mesh(keelGeo, gunmetalMat)
  keel.position.set(0, -0.34, 0.15)
  root.add(keel)

  // ==================== 2. 机背脊背整流罩 + 散热百叶 + 刀片天线 ====================
  const spineShape = new THREE.Shape()
  spineShape.moveTo(0.55, 0.02)
  spineShape.bezierCurveTo(-0.08, 0.28, -1.08, 0.25, -1.98, -0.02)
  spineShape.lineTo(-2.06, -0.06)
  spineShape.lineTo(0.55, -0.06)
  spineShape.closePath()
  const spineGeo = new THREE.ExtrudeGeometry(spineShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  })
  spineGeo.rotateY(Math.PI / 2)
  spineGeo.translate(-0.07, 0, 0)
  const spine = new THREE.Mesh(spineGeo, plainBodyMat)
  spine.position.set(0, 0.22, 0.28)
  spine.castShadow = true
  root.add(spine)

  // 机背 3 组斜向散热百叶格栅
  for (let i = 0; i < 3; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.18), darkMetalMat)
    vent.position.set(0, 0.44 - i * 0.025, 0.72 + i * 0.28)
    vent.rotation.x = 0.25
    root.add(vent)
    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.04), glowMat)
    ventGlow.position.set(0, 0.46 - i * 0.025, 0.72 + i * 0.28)
    root.add(ventGlow)
  }

  // 脊背刀片通讯天线 + 顶置频闪信标
  const antShape = new THREE.Shape()
  antShape.moveTo(0.14, 0)
  antShape.lineTo(-0.06, 0.34)
  antShape.lineTo(-0.18, 0.34)
  antShape.lineTo(-0.1, 0)
  antShape.closePath()
  const antGeo = new THREE.ExtrudeGeometry(antShape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 })
  antGeo.rotateY(Math.PI / 2)
  antGeo.translate(-0.012, 0, 0)
  const ant = new THREE.Mesh(antGeo, accentMat)
  ant.position.set(0, 0.42, 1.32)
  root.add(ant)

  const strobes: THREE.Sprite[] = []
  const dorsalStrobe = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: spec.glowColor,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  dorsalStrobe.position.set(0, 0.78, 1.44)
  dorsalStrobe.scale.set(0.38, 0.38, 1)
  root.add(dorsalStrobe)
  strobes.push(dorsalStrobe)

  // ==================== 3. 精细驾驶舱内饰 + 气泡玻璃座舱 + 金属舱框拱筋 ====================
  // 内凹座舱底盆
  const tub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), darkMetalMat)
  tub.scale.set(0.84, 0.35, 1.85)
  tub.position.set(0, 0.22, -0.38)
  root.add(tub)

  // 飞行员高靠背座椅 + 头枕
  const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 6, 12), gunmetalMat)
  seatBack.position.set(0, 0.33, -0.08)
  seatBack.rotation.x = -0.32
  root.add(seatBack)
  const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), accentMat)
  headrest.scale.set(1.1, 0.85, 0.75)
  headrest.position.set(0, 0.47, -0.02)
  root.add(headrest)

  // 全息仪表台 HUD 发光屏（透过玻璃清晰可见）
  const hudDash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.11),
    new THREE.MeshBasicMaterial({
      color: spec.glowColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  )
  hudDash.position.set(0, 0.36, -0.78)
  hudDash.rotation.x = -0.4
  root.add(hudDash)

  // 透明气泡玻璃罩
  const canopyGeo = new THREE.SphereGeometry(0.49, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)
  canopyGeo.scale(0.85, 0.74, 2.02)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.18, -0.36)
  root.add(canopy)

  // 座舱底圈金属密封法兰
  const canopyRim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.028, 10, 32), darkMetalMat)
  canopyRim.rotation.x = Math.PI / 2
  canopyRim.scale.set(0.86, 2.02, 1)
  canopyRim.position.set(0, 0.21, -0.36)
  root.add(canopyRim)

  // 2 道金属弧形座舱框架拱筋（明显提升工业精密度！）
  for (const [rz, scaleY, tilt] of [
    [-0.64, 0.72, -0.24],
    [-0.12, 0.78, 0.14],
  ] as [number, number, number][]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.022, 8, 22, Math.PI), gunmetalMat)
    arch.scale.set(0.88, scaleY, 1)
    arch.position.set(0, 0.2, rz)
    arch.rotation.x = tilt
    root.add(arch)
  }

  // ==================== 4. 侧身气动边条 + 前置鸭翼 ====================
  for (const side of [-1, 1]) {
    // 前置小鸭翼（增强高速机动视觉张力）
    const canardShape = new THREE.Shape()
    canardShape.moveTo(0.28, 0.24)
    canardShape.quadraticCurveTo(0.68, 0.1, 0.96, -0.18)
    canardShape.quadraticCurveTo(0.92, -0.28, 0.72, -0.26)
    canardShape.lineTo(0.26, -0.16)
    canardShape.closePath()
    const canardGeo = new THREE.ExtrudeGeometry(canardShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 12,
    })
    canardGeo.rotateX(-Math.PI / 2)
    const canard = new THREE.Mesh(canardGeo, accentMat)
    canard.position.set(0, -0.02, -1.25)
    canard.scale.x = side
    canard.rotation.z = side * 0.06
    canard.castShadow = true
    root.add(canard)

    // 侧身流线散热鳃边条
    const chine = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.35, 6, 12), gunmetalMat)
    chine.rotation.x = Math.PI / 2
    chine.scale.set(0.75, 1, 1.4)
    chine.position.set(side * 0.56, 0.02, -0.3)
    root.add(chine)
  }

  // ==================== 5. 主翼体系（三机型独立气动造型 + 副翼缝 + 翼根整流 + 弯折翼梢小翼） ====================
  const wingShape = new THREE.Shape()
  if (isSolaris) {
    // 炽阳号：宽弦前掠太阳翼 + 锋利梯形外翼
    wingShape.moveTo(0.32, 0.98)
    wingShape.bezierCurveTo(1.15, 0.85, 2.25, 0.35, 3.35, -0.45)
    wingShape.quadraticCurveTo(3.52, -0.68, 3.25, -0.88)
    wingShape.bezierCurveTo(2.35, -0.92, 1.25, -0.78, 0.38, -0.82)
  } else if (isAstral) {
    // 幻紫号：优雅新月掠翼（后掠转优雅弧尖）
    wingShape.moveTo(0.28, 0.82)
    wingShape.bezierCurveTo(1.4, 0.92, 2.35, 0.15, 3.22, -0.92)
    wingShape.quadraticCurveTo(3.26, -1.16, 2.94, -1.08)
    wingShape.bezierCurveTo(2.05, -0.68, 1.2, -0.58, 0.35, -0.72)
  } else {
    // 苍穹号：经典均衡海鸥后掠主翼
    wingShape.moveTo(0.3, 0.8)
    wingShape.bezierCurveTo(1.25, 0.68, 2.32, 0.08, 3.16, -0.72)
    wingShape.quadraticCurveTo(3.32, -0.94, 3.08, -1.05)
    wingShape.bezierCurveTo(2.15, -0.92, 1.12, -0.7, 0.36, -0.74)
  }
  wingShape.closePath()

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.048,
    bevelSize: 0.048,
    bevelSegments: 4,
    curveSegments: 22,
  })
  wingGeo.rotateX(-Math.PI / 2)

  // 翼面后缘可动副翼/襟翼控制面（按各机型实际后缘曲率贴合，避免外探穿模）
  const flapStartX = isSolaris ? 1.38 : 1.24
  const flapEndX = isSolaris ? 2.86 : isAstral ? 2.58 : 2.66
  const flapStartZ = isSolaris ? 0.78 : isAstral ? 0.56 : 0.72
  const flapEndZ = isSolaris ? 0.88 : isAstral ? 0.88 : 0.94
  const flapLen = Math.hypot(flapEndX - flapStartX, flapEndZ - flapStartZ)
  const flapAngle = Math.atan2(flapEndZ - flapStartZ, flapEndX - flapStartX)

  // 翼梢融合式弯折小翼（Winglet）
  const wingletShape = new THREE.Shape()
  wingletShape.moveTo(0.28, 0)
  wingletShape.quadraticCurveTo(0.05, 0.25, -0.22, 0.72)
  wingletShape.quadraticCurveTo(-0.34, 0.76, -0.38, 0.62)
  wingletShape.lineTo(-0.18, 0)
  wingletShape.closePath()
  const wingletGeo = new THREE.ExtrudeGeometry(wingletShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  })
  wingletGeo.rotateY(Math.PI / 2)
  wingletGeo.translate(-0.016, 0, 0)

  const wingTipX = isSolaris ? 3.38 : isAstral ? 3.12 : 3.22
  const wingTipZ = isSolaris ? 0.68 : isAstral ? 1.02 : 0.88

  for (const side of [-1, 1]) {
    // 主翼
    const wMesh = new THREE.Mesh(wingGeo, plainBodyMat)
    wMesh.position.set(0, -0.05, 0.08)
    wMesh.scale.x = side
    wMesh.castShadow = true
    wMesh.receiveShadow = true
    root.add(wMesh)

    // 翼根气动融合整流包
    const fillet = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.32, 8, 14), accentMat)
    fillet.rotation.x = Math.PI / 2
    fillet.scale.set(1.25, 1.0, 0.52)
    fillet.position.set(side * 0.62, 0.0, 0.06)
    root.add(fillet)

    // 外翼前缘亮银防冰饰条（从短舱外侧起点顺沿后掠前缘）
    const leadLen = isSolaris ? 1.75 : isAstral ? 1.55 : 1.62
    const leadBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, leadLen, 6, 10), chromeMat)
    leadBar.rotation.z = Math.PI / 2
    leadBar.rotation.y = -side * (isSolaris ? 0.44 : isAstral ? 0.58 : 0.48)
    leadBar.position.set(side * (isSolaris ? 2.18 : isAstral ? 2.04 : 2.06), -0.01, isSolaris ? 0.02 : isAstral ? 0.14 : 0.08)
    root.add(leadBar)

    // 翼面发光能量饰条（贴齐机翼上表面 +0.073，清晰醒目不埋面）
    const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, isSolaris ? 1.65 : 1.58, 6, 10), glowMat)
    strip.rotation.z = Math.PI / 2
    strip.rotation.y = -side * (isSolaris ? 0.42 : isAstral ? 0.52 : 0.45)
    strip.position.set(side * (isSolaris ? 1.98 : 1.72), 0.078, isSolaris ? 0.34 : 0.32)
    root.add(strip)

    // 贴合后缘的深色副翼控制面 + 2 组翼下作动筒整流罩
    const flapMidX = (flapStartX + flapEndX) * 0.5
    const flapMidZ = (flapStartZ + flapEndZ) * 0.5
    const flap = new THREE.Mesh(new THREE.BoxGeometry(flapLen, 0.042, 0.16), darkMetalMat)
    flap.position.set(side * flapMidX, 0.044, flapMidZ)
    flap.rotation.y = -side * flapAngle
    root.add(flap)

    for (const frac of [0.28, 0.72]) {
      const fx = THREE.MathUtils.lerp(flapStartX, flapEndX, frac)
      const fz = THREE.MathUtils.lerp(flapStartZ, flapEndZ, frac)
      const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.22, 6, 8), gunmetalMat)
      fairing.rotation.x = Math.PI / 2
      fairing.position.set(side * fx, -0.095, fz)
      root.add(fairing)
    }

    // 弯折融合翼梢小翼（Winglet）
    const winglet = new THREE.Mesh(wingletGeo, accentMat)
    winglet.position.set(side * (wingTipX - 0.14), 0.02, wingTipZ - 0.1)
    winglet.rotation.z = -side * (isAstral ? 0.72 : 0.42)
    winglet.castShadow = true
    root.add(winglet)

    // 翼尖航空红/绿航行灯（左红右绿，符合航空标准！）
    const navColor = side < 0 ? "#fb7185" : "#4ade80"
    const navBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshBasicMaterial({ color: navColor }),
    )
    navBulb.position.set(side * wingTipX, 0.04, wingTipZ)
    root.add(navBulb)

    const navSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.glowSprite,
        color: navColor,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    navSprite.position.set(side * wingTipX, 0.04, wingTipZ)
    navSprite.scale.set(0.45, 0.45, 1)
    root.add(navSprite)
    strobes.push(navSprite)

    // === 机型专属翼下挂件/强化结构 ===
    if (isSolaris) {
      // 炽阳号：翼面金色太阳能散热肋片（贴齐上表面）
      for (const ribX of [1.45, 1.92, 2.38]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.03, 0.88), accentMat)
        rib.position.set(side * ribX, 0.086, 0.2 + (ribX - 1.45) * 0.22)
        root.add(rib)
      }
    } else if (!isAstral) {
      // 苍穹号：翼下流线副油/能量胶囊舱
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.72, 8, 14), accentMat)
      tank.rotation.x = Math.PI / 2
      tank.position.set(side * 1.68, -0.17, 0.34)
      root.add(tank)
      const tankPylon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.28), gunmetalMat)
      tankPylon.position.set(side * 1.68, -0.1, 0.34)
      root.add(tankPylon)
    } else {
      // 幻紫号：优雅下倾腹鳍翼刀
      const vFin = new THREE.Mesh(wingletGeo, darkMetalMat)
      vFin.scale.set(0.8, 0.72, 0.8)
      vFin.position.set(side * 1.92, -0.06, 0.75)
      vFin.rotation.z = side * 2.35
      root.add(vFin)
    }

    // ==================== 6. 外倾双垂尾（三机型细节微异） ====================
    const finShape = new THREE.Shape()
    finShape.moveTo(0.24, 0)
    finShape.quadraticCurveTo(0.08, 0.22, -0.26, isSolaris ? 0.96 : 0.88)
    finShape.quadraticCurveTo(-0.48, 0.98, -0.58, 0.84)
    finShape.lineTo(-0.46, 0)
    finShape.closePath()
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 2,
    })
    finGeo.rotateY(Math.PI / 2)
    finGeo.translate(-0.021, 0, 0)

    const fin = new THREE.Mesh(finGeo, accentMat)
    fin.position.set(side * (isSolaris ? 0.62 : 0.48), 0.1, 1.38)
    fin.rotation.z = -side * (isAstral ? 0.7 : 0.5)
    fin.castShadow = true
    root.add(fin)

    // 垂尾尖端发光灯带
    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.04, 0.26), glowMat)
    finTip.position.set(side * (isSolaris ? 1.05 : 0.88), isSolaris ? 0.92 : 0.82, 1.66)
    finTip.rotation.z = -side * 0.5
    root.add(finTip)
  }

  // 幻紫号专属：悬浮青色新月能量稳定环（外扩至短舱外侧与尾翼后方，优雅框住双推引擎不穿模！）
  let tailHalo: THREE.Mesh | undefined
  if (isAstral) {
    tailHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.038, 12, 48, Math.PI * 0.96),
      glowMat,
    )
    tailHalo.position.set(0, 0.14, 1.96)
    tailHalo.rotation.z = Math.PI * 0.02
    root.add(tailHalo)
  }

  // ==================== 7. 高精度双涡扇短舱 + 支撑吊架 + 旋转扇叶 + 8 瓣矢量喷口 ====================
  const turbines: THREE.Group[] = []
  const podPts = [
    new THREE.Vector2(0.17, -0.94), // 进气道内唇口
    new THREE.Vector2(0.22, -0.96),
    new THREE.Vector2(0.27, -0.64),
    new THREE.Vector2(0.285, 0.06),
    new THREE.Vector2(0.24, 0.66),
    new THREE.Vector2(0.185, 0.94),
    new THREE.Vector2(0.145, 0.92),
  ]
  const podGeo = new THREE.LatheGeometry(podPts, 28)
  podGeo.rotateX(Math.PI / 2)

  const nacelleX = isSolaris ? 1.02 : 0.9
  const nacelleY = -0.11
  const nacelleZ = 0.8

  const createFlameCluster = (radius: number, length: number) => {
    const fg = new THREE.Group()
    const outerGeo = new THREE.ConeGeometry(radius, length, 18, 1, true)
    outerGeo.rotateX(Math.PI / 2)
    outerGeo.translate(0, 0, length * 0.5)
    const outer = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({
        color: spec.glowColor,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    fg.add(outer)

    const coreGeo = new THREE.ConeGeometry(radius * 0.52, length * 0.68, 14, 1, true)
    coreGeo.rotateX(Math.PI / 2)
    coreGeo.translate(0, 0, length * 0.34)
    const core = new THREE.Mesh(coreGeo, innerWhiteMat)
    fg.add(core)

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.glowSprite,
        color: spec.glowColor,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    flare.scale.set(radius * 4.8, radius * 4.8, 1)
    flare.position.z = 0.04
    fg.add(flare)
    return fg
  }

  const flames: THREE.Group[] = []
  for (const side of [-1, 1]) {
    // 物理连接机身与短舱的金属吊架（消除悬空漂浮感！）
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.86), gunmetalMat)
    pylon.position.set(side * (nacelleX - 0.28), nacelleY + 0.06, nacelleZ - 0.1)
    pylon.rotation.z = -side * 0.14
    root.add(pylon)

    const pod = new THREE.Mesh(podGeo, darkMetalMat)
    pod.position.set(side * nacelleX, nacelleY, nacelleZ)
    pod.castShadow = true
    root.add(pod)

    // 短舱外侧涂装饰环
    const midBand = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.022, 10, 28), accentMat)
    midBand.position.set(side * nacelleX, nacelleY, nacelleZ - 0.1)
    root.add(midBand)

    // 亮银金属进气唇环
    const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.032, 12, 28), chromeMat)
    intakeLip.position.set(side * nacelleX, nacelleY, nacelleZ - 0.94)
    root.add(intakeLip)

    // 进气道内发光引环 + 旋转 8 叶涡轮扇叶
    const fanGlow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 22), glowMat)
    fanGlow.position.set(side * nacelleX, nacelleY, nacelleZ - 0.8)
    root.add(fanGlow)

    const fan = buildTurbineFan(0.185, chromeMat, accentMat)
    fan.position.set(side * nacelleX, nacelleY, nacelleZ - 0.72)
    root.add(fan)
    turbines.push(fan)

    // 尾部 8 瓣收敛矢量喷口
    const petals = buildExhaustPetals(0.185, 0.28, gunmetalMat)
    petals.position.set(side * nacelleX, nacelleY, nacelleZ + 0.88)
    root.add(petals)

    const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 10, 24), glowMat)
    nozzleRing.position.set(side * nacelleX, nacelleY, nacelleZ + 0.96)
    root.add(nozzleRing)

    const flame = createFlameCluster(0.15, 1.75)
    flame.position.set(side * nacelleX, nacelleY, nacelleZ + 0.98)
    root.add(flame)
    flames.push(flame)
  }

  // 中央主尾喷口（8 瓣喷瓣 + 发光内环 + 中心加力焰锥）
  const centerPetals = buildExhaustPetals(0.22, 0.3, darkMetalMat)
  centerPetals.position.set(0, 0.0, 2.12)
  root.add(centerPetals)
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 12, 26), glowMat)
  coreRing.position.set(0, 0.0, 2.2)
  root.add(coreRing)
  const flameCenter = createFlameCluster(0.165, 1.9)
  flameCenter.position.set(0, 0.0, 2.22)
  root.add(flameCenter)

  // 翼尖尾迹锚点（引擎每帧读取世界坐标绘制丝滑翼尖拉烟/涡流带！）
  const wingTipL = new THREE.Object3D()
  wingTipL.position.set(-wingTipX, 0.04, wingTipZ)
  root.add(wingTipL)
  const wingTipR = new THREE.Object3D()
  wingTipR.position.set(wingTipX, 0.04, wingTipZ)
  root.add(wingTipR)

  // 护盾球形蜂巢光网
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.75, 2),
    new THREE.MeshBasicMaterial({
      color: spec.glowColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    }),
  )
  shieldMesh.scale.set(1.28, 0.56, 1.02)
  root.add(shieldMesh)

  return {
    root,
    flameL: flames[0],
    flameR: flames[1],
    flameCenter,
    shieldMesh,
    glowMat,
    turbines,
    wingTipL,
    wingTipR,
    strobes,
    tailHalo,
  }
}

/** 创建浮空能量星环（12 节航空桁架箍环 + 4 组曲面稳流塔翼 + 8 枚内向导引箭头 + GLSL 旋转漩涡力场） */
export function createGateMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: "#334155",
    metalness: 0.86,
    roughness: 0.24,
    bumpMap: tex.panelBump,
    bumpScale: 0.016,
    clearcoat: 0.78,
  })
  const darkClampMat = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    metalness: 0.88,
    roughness: 0.3,
  })
  const innerMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0ea5e9",
    emissiveIntensity: 2.35,
    roughness: 0.14,
  })

  // 外环主体
  const outer = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.23, 16, 56), outerMat)
  group.add(outer)

  // 12 道环形航空桁架锁紧箍环（打破光溜溜圆圈单调感，Pivot 确保每圈垂直包覆主环切面）
  const clampGeo = new THREE.TorusGeometry(0.285, 0.045, 8, 16)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const clampPivot = new THREE.Group()
    clampPivot.rotation.z = a
    const clamp = new THREE.Mesh(clampGeo, darkClampMat)
    clamp.position.set(3.38, 0, 0)
    clamp.rotation.x = Math.PI / 2
    clampPivot.add(clamp)
    group.add(clampPivot)
  }

  // 内圈高能导轨环
  const inner = new THREE.Mesh(new THREE.TorusGeometry(2.98, 0.085, 12, 52), innerMat)
  group.add(inner)

  // 8 枚内向发光导引箭头（清晰指示“从中心穿过！”）
  const chevShape = new THREE.Shape()
  chevShape.moveTo(0, -0.26)
  chevShape.lineTo(0.2, 0.12)
  chevShape.lineTo(0, 0.02)
  chevShape.lineTo(-0.2, 0.12)
  chevShape.closePath()
  const chevGeo = new THREE.ExtrudeGeometry(chevShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 })
  chevGeo.translate(0, 0, -0.02)
  const chevronGroup = new THREE.Group()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const chev = new THREE.Mesh(chevGeo, innerMat)
    chev.position.set(Math.cos(a) * 2.66, Math.sin(a) * 2.66, 0.12)
    chev.rotation.z = a - Math.PI / 2
    chevronGroup.add(chev)
  }
  group.add(chevronGroup)

  // 4 组雕塑感曲面能量塔柱 + 发光信标光晕
  const pylonShape = new THREE.Shape()
  pylonShape.moveTo(-0.28, 0)
  pylonShape.quadraticCurveTo(-0.22, 0.65, -0.07, 1.32)
  pylonShape.quadraticCurveTo(0, 1.46, 0.07, 1.32)
  pylonShape.quadraticCurveTo(0.22, 0.65, 0.28, 0)
  pylonShape.closePath()
  const pylonGeo = new THREE.ExtrudeGeometry(pylonShape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 })
  pylonGeo.translate(0, 0, -0.12)

  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4
    const holder = new THREE.Group()
    holder.rotation.z = a - Math.PI / 2
    const pylon = new THREE.Mesh(pylonGeo, outerMat)
    pylon.position.set(0, 3.45, 0)
    holder.add(pylon)

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.38), darkClampMat)
    collar.position.set(0, 3.62, 0)
    holder.add(collar)

    const beacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.glowSprite,
        color: "#7dd3fc",
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    beacon.position.set(0, 4.78, 0)
    beacon.scale.set(0.9, 0.9, 1)
    holder.add(beacon)
    group.add(holder)
  }

  // 自定义 GLSL 旋转星门漩涡能量场
  const portalUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color("#38bdf8") },
    uPassed: { value: 0 },
  }
  const portalMat = new THREE.ShaderMaterial({
    uniforms: portalUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPassed;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float ang = atan(vUv.y, vUv.x);
        float spiral = 0.5 + 0.5 * sin(ang * 5.0 - r * 14.0 + uTime * 3.8);
        float pulse = 0.5 + 0.5 * sin(r * 16.0 - uTime * 4.5);
        float rim = smoothstep(0.66, 0.99, r);
        float alpha = (rim * 0.48 + spiral * 0.14 * (1.0 - r * 0.5) + pulse * 0.08 * r);
        vec3 col = mix(uColor, vec3(0.95, 1.0, 1.0), rim * 0.55 + uPassed * 0.25);
        gl_FragColor = vec4(col, alpha * (1.0 - uPassed * 0.45));
      }
    `,
  })
  const portal = new THREE.Mesh(new THREE.CircleGeometry(2.92, 48), portalMat)
  group.add(portal)

  return { group, innerMat, portalUniforms, chevronGroup }
}

/** 创建多晶簇星辉光晶（双层折射内核 + 3 枚斜生伴晶 + 双倾角星象环 + 柔和光晕） */
export function createCrystalMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: "#fde047",
    emissive: "#f59e0b",
    emissiveIntensity: 1.0,
    metalness: 0.18,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  })
  const coreMat = new THREE.MeshBasicMaterial({
    color: "#fffbeb",
    transparent: true,
    opacity: 0.96,
  })
  const goldMetal = new THREE.MeshStandardMaterial({
    color: "#fcd34d",
    emissive: "#d97706",
    emissiveIntensity: 0.65,
    metalness: 0.9,
    roughness: 0.18,
  })

  // 雕塑感六棱双锥主晶体（替代单调八面体）
  const gemPts = [
    new THREE.Vector2(0.0, 1.38),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.54, 0.08),
    new THREE.Vector2(0.46, -0.45),
    new THREE.Vector2(0.24, -0.95),
    new THREE.Vector2(0.0, -1.28),
  ]
  const gem = new THREE.Group()
  const mainOuter = new THREE.Mesh(new THREE.LatheGeometry(gemPts, 6), outerMat)
  gem.add(mainOuter)
  const mainInner = new THREE.Mesh(new THREE.LatheGeometry(gemPts, 6), coreMat)
  mainInner.scale.setScalar(0.52)
  gem.add(mainInner)

  // 3 枚环绕斜生伴生小晶柱
  const subGeo = new THREE.LatheGeometry(gemPts, 6)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const sub = new THREE.Mesh(subGeo, outerMat)
    sub.scale.set(0.36, 0.44, 0.36)
    sub.position.set(Math.cos(a) * 0.56, -0.25 + (i % 2) * 0.15, Math.sin(a) * 0.56)
    sub.rotation.z = -Math.cos(a) * 0.48
    sub.rotation.x = Math.sin(a) * 0.48
    gem.add(sub)
  }
  group.add(gem)

  // 双倾角旋转星象仪光环 + 4 颗微小星粒
  const ring = new THREE.Group()
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.036, 8, 32), goldMetal)
  r1.rotation.x = Math.PI / 2.5
  ring.add(r1)
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.024, 8, 28), goldMetal)
  r2.rotation.y = Math.PI / 3
  r2.rotation.x = -Math.PI / 4
  ring.add(r2)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat)
    dot.position.set(Math.cos(a) * 1.24, 0, Math.sin(a) * 1.24)
    r1.add(dot)
  }
  group.add(ring)

  // 柔和金色外光晕精灵
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#fde047",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  halo.scale.set(3.8, 3.8, 1)
  group.add(halo)

  return { group, gem, ring }
}

/** 创建重装甲磁能警戒浮标（GLSL 熔岩脉冲核心 + 警示斜纹赤道箍环 + 8 根倒角传感尖刺 + 双反向陀螺装甲环） */
export function createHazardMesh(tex: SkyTextures) {
  const group = new THREE.Group()

  const coreUniforms = {
    uTime: { value: 0 },
  }
  const coreMat = new THREE.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        float pulse = 0.5 + 0.5 * sin(uTime * 5.2);
        float veins = abs(sin(vLocal.x * 5.0 + uTime * 1.4) * cos(vLocal.y * 5.0 - uTime * 1.1) + sin(vLocal.z * 6.0));
        float glowMask = smoothstep(0.35, 0.95, veins);
        float fres = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.2);
        vec3 dark = vec3(0.24, 0.02, 0.08);
        vec3 hot = vec3(1.0, 0.16, 0.28);
        vec3 ember = vec3(1.0, 0.68, 0.2);
        vec3 col = mix(dark, hot, glowMask * (0.7 + pulse * 0.35));
        col += ember * fres * (0.85 + pulse * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 3), coreMat)
  group.add(core)

  // 赤道重装甲斜纹警示箍带
  const armorBandMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    metalness: 0.72,
    roughness: 0.34,
  })
  const armorBand = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.38, 28, 1, true), armorBandMat)
  group.add(armorBand)

  const darkMetal = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    metalness: 0.88,
    roughness: 0.28,
  })
  const lipGeo = new THREE.TorusGeometry(1.24, 0.06, 8, 28)
  for (const sy of [-0.19, 0.19]) {
    const lip = new THREE.Mesh(lipGeo, darkMetal)
    lip.rotation.x = Math.PI / 2
    lip.position.y = sy
    group.add(lip)
  }

  // 8 根带底座法兰的放射磁能传感尖刺 + 红光警灯头
  const prongGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.66),
    new THREE.Vector2(0.06, 0.56),
    new THREE.Vector2(0.11, 0.2),
    new THREE.Vector2(0.22, 0.06),
    new THREE.Vector2(0.24, 0.0),
  ], 10)
  const tipMat = new THREE.MeshBasicMaterial({ color: "#fb7185" })
  const dirs: THREE.Vector3[] = [
    new THREE.Vector3(1, 0.55, 0),
    new THREE.Vector3(-1, 0.55, 0),
    new THREE.Vector3(0, 0.55, 1),
    new THREE.Vector3(0, 0.55, -1),
    new THREE.Vector3(1, -0.55, 1),
    new THREE.Vector3(-1, -0.55, 1),
    new THREE.Vector3(1, -0.55, -1),
    new THREE.Vector3(-1, -0.55, -1),
  ]
  const up = new THREE.Vector3(0, 1, 0)
  for (const d of dirs) {
    d.normalize()
    const holder = new THREE.Group()
    holder.quaternion.setFromUnitVectors(up, d)
    const spike = new THREE.Mesh(prongGeo, darkMetal)
    spike.position.y = 1.06
    holder.add(spike)
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), tipMat)
    tip.position.y = 1.72
    holder.add(tip)
    group.add(holder)
  }

  // 双反向旋转陀螺装甲环（带结构连接凸耳）
  const r1 = new THREE.Group()
  r1.add(new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.13, 10, 36), armorBandMat))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), darkMetal)
    lug.position.set(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0)
    lug.rotation.z = a
    r1.add(lug)
  }

  const r2 = new THREE.Group()
  r2.add(
    new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.085, 10, 32),
      new THREE.MeshStandardMaterial({
        color: "#fb7185",
        emissive: "#e11d48",
        emissiveIntensity: 1.8,
        metalness: 0.4,
        roughness: 0.2,
      }),
    ),
  )
  r2.rotation.x = Math.PI / 2
  group.add(r1, r2)

  // 外围危险赤红微晕
  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#f43f5e",
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  aura.scale.set(5.4, 5.4, 1)
  group.add(aura)

  return { group, r1, r2, coreUniforms }
}

/** 创建高细节雕塑感云端浮空岛（层叠沉积岩 + 苍翠草甸 + 瀑布雾幕 + 弯曲大树 + 灯塔遗迹 + 环绕碎石 + 云簇） */
export function createFloatingIslandMesh(tex: SkyTextures, scale = 1, seed = 1) {
  const rng = seededRand(seed * 7919 + 13)
  const group = new THREE.Group()

  // 1. 多层有机削切沉积岩浮岛主体（非对称扰动顶点，绝无刻板圆锥感）
  const rockPts = [
    new THREE.Vector2(0.0, -7.2),
    new THREE.Vector2(0.7, -5.6),
    new THREE.Vector2(1.5, -4.4),
    new THREE.Vector2(1.9, -3.5),
    new THREE.Vector2(2.8, -2.5),
    new THREE.Vector2(2.6, -1.7),
    new THREE.Vector2(3.65, -0.75),
    new THREE.Vector2(4.25, 0.22),
    new THREE.Vector2(3.9, 0.65),
    new THREE.Vector2(0.0, 0.72),
  ]
  const rockGeo = new THREE.LatheGeometry(rockPts, 28)
  const posAttr = rockGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i)
    const y = posAttr.getY(i)
    const z = posAttr.getZ(i)
    const rad = Math.hypot(x, z)
    if (rad > 0.2) {
      const ang = Math.atan2(z, x)
      const n = 1 + 0.14 * Math.sin(ang * 3 + seed) + 0.08 * Math.cos(ang * 5 - y * 0.9) + 0.05 * Math.sin(y * 1.8)
      posAttr.setX(i, x * n)
      posAttr.setZ(i, z * n)
    }
  }
  rockGeo.computeVertexNormals()

  const rockMat = new THREE.MeshStandardMaterial({
    map: tex.rockAlbedo,
    bumpMap: tex.rockBump,
    bumpScale: 0.18,
    roughness: 0.88,
    metalness: 0.05,
  })
  const rock = new THREE.Mesh(rockGeo, rockMat)
  group.add(rock)

  // 2. 饱满起伏高原草甸冠顶
  const topGeo = new THREE.SphereGeometry(4.35, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42)
  topGeo.scale(1.04, 0.34, 0.96)
  const topPos = topGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < topPos.count; i++) {
    const x = topPos.getX(i)
    const z = topPos.getZ(i)
    const ang = Math.atan2(z, x)
    const n = 1 + 0.11 * Math.sin(ang * 3 + seed) + 0.05 * Math.cos(ang * 5)
    topPos.setX(i, x * n)
    topPos.setZ(i, z * n)
  }
  topGeo.computeVertexNormals()

  const topMat = new THREE.MeshStandardMaterial({
    map: tex.grassAlbedo,
    bumpMap: tex.grassBump,
    bumpScale: 0.08,
    roughness: 0.82,
    metalness: 0.02,
  })
  const top = new THREE.Mesh(topGeo, topMat)
  top.position.y = 0.28
  group.add(top)

  // 边缘点缀光滑圆润鹅卵岩块
  const boulderGeo = new THREE.DodecahedronGeometry(0.45, 1)
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2
    const r = 2.6 + rng() * 1.15
    const b = new THREE.Mesh(boulderGeo, rockMat)
    b.scale.set(0.8 + rng() * 0.6, 0.55 + rng() * 0.45, 0.8 + rng() * 0.6)
    b.position.set(Math.cos(a) * r, 0.92, Math.sin(a) * r)
    b.rotation.set(rng(), rng(), rng())
    group.add(b)
  }

  // 3. 2~4 座未来感能源雷达阵列塔（替代绿色圆树，强化星轨要塞科技感）
  const mastMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.85, roughness: 0.28 })
  const pylonGlowMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" })
  const pylonCount = 2 + Math.floor(rng() * 3)
  for (let i = 0; i < pylonCount; i++) {
    const a = (i / pylonCount) * Math.PI * 2 + rng() * 0.7
    const r = 1.65 + rng() * 1.45
    const tx = Math.cos(a) * r
    const tz = Math.sin(a) * r
    const th = 1.45 + rng() * 0.95

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, th, 8), mastMat)
    mast.position.set(tx, 0.95 + th * 0.5, tz)
    group.add(mast)

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32 + rng() * 0.14, 0.032, 8, 20), pylonGlowMat)
    ring.rotation.x = Math.PI / 2
    ring.position.set(tx, 0.95 + th * 0.72, tz)
    group.add(ring)

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), pylonGlowMat)
    tip.position.set(tx, 0.98 + th, tz)
    group.add(tip)
  }

  // 4. 雕塑感轨道信标尖塔 + 悬空旋转光晶信标
  const towerMat = new THREE.MeshPhysicalMaterial({
    color: "#334155",
    metalness: 0.78,
    roughness: 0.24,
    clearcoat: 0.85,
  })
  const towerTrimMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0ea5e9",
    emissiveIntensity: 1.5,
  })
  const spirePts = [
    new THREE.Vector2(0.0, 4.1),
    new THREE.Vector2(0.14, 3.2),
    new THREE.Vector2(0.32, 2.2),
    new THREE.Vector2(0.26, 1.55),
    new THREE.Vector2(0.54, 0.75),
    new THREE.Vector2(0.86, 0.0),
  ]
  const spire = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 18), towerMat)
  spire.position.set(0.35, 1.15, -0.35)
  group.add(spire)

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 10, 22), towerTrimMat)
  collar.rotation.x = Math.PI / 2
  collar.position.set(0.35, 2.95, -0.35)
  group.add(collar)

  const beaconCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0),
    new THREE.MeshBasicMaterial({ color: "#e0f2fe" }),
  )
  beaconCrystal.scale.set(0.75, 1.4, 0.75)
  beaconCrystal.position.set(0.35, 5.75, -0.35)
  group.add(beaconCrystal)

  const beaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  beaconHalo.position.set(0.35, 5.75, -0.35)
  beaconHalo.scale.set(2.4, 2.4, 1)
  group.add(beaconHalo)

  // 5. 垂挂流瀑（半透明发光水幕弧带 + 底部雾气云团柔化收口）
  const wfAngle = seed * 1.7
  const wfX = Math.cos(wfAngle)
  const wfZ = Math.sin(wfAngle)
  const wfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(wfX * 3.1, 0.85, wfZ * 3.1),
    new THREE.Vector3(wfX * 4.22, -0.15, wfZ * 4.22),
    new THREE.Vector3(wfX * 4.38, -2.6, wfZ * 4.38),
    new THREE.Vector3(wfX * 4.32, -5.1, wfZ * 4.32),
  ])
  const wfGeo = new THREE.TubeGeometry(wfCurve, 12, 0.22, 8, false)
  const waterfall = new THREE.Mesh(
    wfGeo,
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  group.add(waterfall)
  for (let m = 0; m < 2; m++) {
    const mist = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.cloudPuff,
        color: "#0ea5e9",
        transparent: true,
        opacity: 0.36 - m * 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    mist.position.set(wfX * (4.3 + m * 0.25), -5.0 - m * 0.7, wfZ * (4.3 + m * 0.25))
    const ms = 2.6 + m * 1.5
    mist.scale.set(ms * 1.15, ms * 0.78, 1)
    group.add(mist)
  }

  // 6. 环绕浮岛的 3 颗卫星碎浮石
  const satellites: THREE.Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed
    const sr = 5.4 + rng() * 1.4
    const sGeo = new THREE.DodecahedronGeometry(0.45 + rng() * 0.45, 1)
    sGeo.scale(1.1, 1.35, 0.95)
    const sat = new THREE.Mesh(sGeo, rockMat)
    sat.position.set(Math.cos(a) * sr, -1.6 + rng() * 2.4, Math.sin(a) * sr)
    sat.rotation.set(rng(), rng(), rng())
    group.add(sat)
    satellites.push(sat)
  }

  // 7. 柔和层叠云团精灵（替代僵硬单圈白环）
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.4
    const cr = 3.2 + rng() * 1.6
    const puff = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.cloudPuff,
        color: "#1e3a5f",
        transparent: true,
        opacity: 0.28 + rng() * 0.12,
        depthWrite: false,
      }),
    )
    const sz = 4.6 + rng() * 2.8
    puff.scale.set(sz * 1.35, sz * 0.72, 1)
    puff.position.set(Math.cos(a) * cr, -2.0 + rng() * 1.3, Math.sin(a) * cr)
    group.add(puff)
  }

  group.scale.setScalar(scale)
  return { group, beaconCrystal, satellites }
}

// ==================== 空战对战 3D 建模（敌机编队 / 重装炮艇 / 巨型战舰 BOSS / 补给核 / 瞄准准星） ====================

/** 创建流线型敌方轻型拦截机（机头朝向 +Z 迎向玩家，暗铁+赤红涂装，极具压迫感） */
export function createEnemyInterceptorMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: "#2b3545",
    metalness: 0.72,
    roughness: 0.28,
    bumpMap: tex.panelBump,
    bumpScale: 0.018,
    clearcoat: 0.72,
    emissive: "#000000",
    emissiveIntensity: 0,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: "#e11d48",
    metalness: 0.55,
    roughness: 0.24,
    clearcoat: 0.85,
  })
  const glowMat = new THREE.MeshBasicMaterial({ color: "#fb7185" })

  // 锐利梭形机身（朝 +Z）
  const fuseGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 1.85),
    new THREE.Vector2(0.24, 1.2),
    new THREE.Vector2(0.46, 0.2),
    new THREE.Vector2(0.38, -0.95),
    new THREE.Vector2(0.18, -1.45),
    new THREE.Vector2(0.0, -1.52),
  ], 18)
  fuseGeo.rotateX(Math.PI / 2)
  fuseGeo.scale(1.0, 0.62, 1.0)
  group.add(new THREE.Mesh(fuseGeo, hullMat))

  // 赤红狭长电子眼座舱
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), glowMat)
  visor.scale.set(0.85, 0.5, 1.6)
  visor.position.set(0, 0.22, 0.35)
  group.add(visor)

  // 前掠镰刀双翼
  const wingShape = new THREE.Shape()
  wingShape.moveTo(0.28, 0.45)
  wingShape.quadraticCurveTo(1.25, 0.88, 2.25, 1.15)
  wingShape.lineTo(2.05, 0.62)
  wingShape.quadraticCurveTo(1.25, -0.15, 0.32, -0.68)
  wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  })
  wingGeo.rotateX(Math.PI / 2)

  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, hullMat)
    w.scale.x = side
    w.position.set(0, 0.02, 0.05)
    group.add(w)

    const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 1.35, 6, 8), accentMat)
    blade.rotation.z = Math.PI / 2
    blade.rotation.y = side * 0.32
    blade.position.set(side * 1.25, 0.02, 0.58)
    group.add(blade)

    // 翼根双炮口
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 8), accentMat)
    gun.rotation.x = Math.PI / 2
    gun.position.set(side * 0.72, -0.08, 0.82)
    group.add(gun)
  }

  // 双斜向小垂尾
  const finGeo = new THREE.ConeGeometry(0.18, 0.82, 8)
  for (const side of [-1, 1]) {
    const f = new THREE.Mesh(finGeo, accentMat)
    f.position.set(side * 0.48, 0.36, -0.78)
    f.rotation.z = -side * 0.45
    f.rotation.x = -0.35
    group.add(f)
  }

  // 引擎核心红光精灵（正面远距即可清晰识别敌机位置！）
  const coreSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#fb7185",
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  coreSprite.scale.set(2.4, 2.4, 1)
  coreSprite.position.set(0, 0.05, 0.4)
  group.add(coreSprite)

  return { group, hullMat }
}

/** 创建重装双体炮艇（高血量 + 旋转背炮 + 警示斜纹装甲舱 + 稳定掉落强化球） */
export function createEnemyGunshipMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: "#334155",
    metalness: 0.78,
    roughness: 0.3,
    bumpMap: tex.panelBump,
    bumpScale: 0.022,
    clearcoat: 0.6,
    emissive: "#000000",
    emissiveIntensity: 0,
  })
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    metalness: 0.7,
    roughness: 0.35,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: "#f97316",
    metalness: 0.58,
    roughness: 0.25,
    clearcoat: 0.8,
  })
  const coreMat = new THREE.MeshBasicMaterial({ color: "#fb923c" })

  // 中央圆润厚重装甲主舰体
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 16), hullMat)
  body.scale.set(1.38, 0.68, 1.32)
  group.add(body)

  // 正面重型警示撞角环
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.16, 10, 32), hazardMat)
  band.rotation.x = Math.PI / 2
  band.scale.set(1.36, 1.25, 1)
  group.add(band)

  // 中央脉冲能量眼
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 12), coreMat)
  eye.position.set(0, 0.05, 1.62)
  group.add(eye)

  // 左右双侧重装甲武器浮舱
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.58, 1.9, 10, 16), hullMat)
    pod.rotation.x = Math.PI / 2
    pod.position.set(side * 2.25, -0.05, 0.15)
    group.add(pod)

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.09, 8, 22), accentMat)
    collar.position.set(side * 2.25, -0.05, 0.96)
    group.add(collar)

    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 1.1), hazardMat)
    strut.position.set(side * 1.48, -0.02, 0.1)
    group.add(strut)

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 10), accentMat)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(side * 2.25, -0.05, 1.45)
    group.add(barrel)
  }

  // 顶部旋转双联炮塔
  const turret = new THREE.Group()
  turret.position.set(0, 0.85, 0.1)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat)
  turret.add(dome)
  for (const sx of [-0.22, 0.22]) {
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 8), hullMat)
    tb.rotation.x = Math.PI / 2
    tb.position.set(sx, 0.2, 0.65)
    turret.add(tb)
  }
  group.add(turret)

  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#fb923c",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  aura.scale.set(4.5, 4.5, 1)
  aura.position.set(0, 0.1, 1.2)
  group.add(aura)

  return { group, hullMat, turret }
}

export interface BossRig {
  group: THREE.Group
  hullMat: THREE.MeshPhysicalMaterial
  coreMat: THREE.MeshBasicMaterial
  coreRing1: THREE.Group
  coreRing2: THREE.Group
  turretL: THREE.Group
  turretR: THREE.Group
  coreHalo: THREE.Sprite
  hitFlashMats: THREE.MeshPhysicalMaterial[]
}

/** 创建震撼巨型浮空战舰 BOSS（宽约 22 单位，双侧可转向副炮 + 陀螺能量核心 + 多层指挥舰桥） */
export function createBossMesh(tex: SkyTextures, hullHex: string, accentHex: string, glowHex: string): BossRig {
  const group = new THREE.Group()

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex,
    metalness: 0.78,
    roughness: 0.28,
    bumpMap: tex.panelBump,
    bumpScale: 0.032,
    clearcoat: 0.75,
    emissive: "#000000",
    emissiveIntensity: 0,
  })
  const armorAccent = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 0.85,
    emissive: "#000000",
    emissiveIntensity: 0,
  })
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    metalness: 0.72,
    roughness: 0.34,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 2.3,
    roughness: 0.15,
  })
  const coreMat = new THREE.MeshBasicMaterial({ color: "#ffffff" })

  // 1. 中央巨型纺锤舰体（面向 +Z）
  const mainGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 5.8),
    new THREE.Vector2(1.4, 4.9),
    new THREE.Vector2(2.8, 2.8),
    new THREE.Vector2(3.6, 0.2),
    new THREE.Vector2(3.1, -3.2),
    new THREE.Vector2(1.9, -5.6),
    new THREE.Vector2(0.0, -6.2),
  ], 32)
  mainGeo.rotateX(Math.PI / 2)
  mainGeo.scale(1.45, 0.52, 1.0)
  group.add(new THREE.Mesh(mainGeo, hullMat))

  // 上层流线指挥舰桥 + 发光舰桥舷窗带
  const bridge = new THREE.Mesh(new THREE.SphereGeometry(2.35, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), armorAccent)
  bridge.scale.set(1.3, 0.68, 1.65)
  bridge.position.set(0, 1.15, -0.45)
  group.add(bridge)

  const visorBand = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.11, 10, 32, Math.PI * 0.85), glowMat)
  visorBand.rotation.x = Math.PI / 2
  visorBand.rotation.z = Math.PI * 0.075
  visorBand.scale.set(1.22, 1.48, 1)
  visorBand.position.set(0, 1.65, -0.2)
  group.add(visorBand)

  // 2. 宏伟掠翼重甲甲板（左右延展至 ±11 单位！）
  const wingShape = new THREE.Shape()
  wingShape.moveTo(2.4, 3.1)
  wingShape.bezierCurveTo(5.6, 2.8, 8.8, 1.4, 11.2, -1.6)
  wingShape.quadraticCurveTo(11.6, -2.6, 10.6, -3.2)
  wingShape.bezierCurveTo(8.0, -3.4, 5.2, -2.8, 2.5, -3.2)
  wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.2,
    bevelSegments: 3,
    curveSegments: 20,
  })
  wingGeo.rotateX(Math.PI / 2)

  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, hullMat)
    w.scale.x = side
    w.position.set(0, 0.28, -0.3)
    group.add(w)

    // 翼面警示边甲条
    const strip = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 0.72), hazardMat)
    strip.position.set(side * 6.4, 0.34, 0.55)
    strip.rotation.y = -side * 0.32
    group.add(strip)

    // 能量导管发光条
    const conduit = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 5.2, 8, 12), glowMat)
    conduit.rotation.z = Math.PI / 2
    conduit.rotation.y = -side * 0.28
    conduit.position.set(side * 6.0, 0.52, -0.45)
    group.add(conduit)

    // 背部竖立护盾塔柱 + 信标光晕
    const pylon = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.6, 10), armorAccent)
    pylon.position.set(side * 5.2, 2.05, -0.9)
    pylon.rotation.z = -side * 0.22
    group.add(pylon)

    const pGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.glowSprite,
        color: glowHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    pGlow.position.set(side * 5.6, 3.85, -0.9)
    pGlow.scale.set(2.4, 2.4, 1)
    group.add(pGlow)

    // 翼下悬浮推进巨环引擎 ×2
    for (const ex of [3.8, 8.2]) {
      const eng = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.2, 10, 22), hazardMat)
      eng.rotation.x = Math.PI / 2
      eng.position.set(side * ex, -0.92, -0.5)
      group.add(eng)
      const flame = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.glowSprite,
          color: glowHex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      flame.position.set(side * ex, -1.5, -0.5)
      flame.scale.set(2.5, 2.5, 1)
      group.add(flame)
    }
  }

  // 3. 左右双侧可跟踪瞄准副炮塔
  const buildBossTurret = (xPos: number) => {
    const t = new THREE.Group()
    t.position.set(xPos, -0.15, 2.1)
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.96, 18, 14), armorAccent)
    pod.scale.set(1.0, 0.78, 1.25)
    t.add(pod)
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), coreMat)
    lens.position.set(0, 0.05, 1.02)
    t.add(lens)
    for (const bx of [-0.34, 0.34]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.2, 10), hullMat)
      barrel.rotation.x = Math.PI / 2
      barrel.position.set(bx, -0.18, 1.45)
      t.add(barrel)
    }
    group.add(t)
    return t
  }
  const turretL = buildBossTurret(-5.6)
  const turretR = buildBossTurret(5.6)

  // 4. 中央巨型陀螺能量核心（最醒目的玩家集火弱点！）
  const corePos = new THREE.Vector3(0, -0.1, 4.35)
  const coreSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 2), coreMat)
  coreSphere.position.copy(corePos)
  group.add(coreSphere)

  const coreRing1 = new THREE.Group()
  coreRing1.position.copy(corePos)
  coreRing1.add(new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.16, 12, 40), glowMat))
  group.add(coreRing1)

  const coreRing2 = new THREE.Group()
  coreRing2.position.copy(corePos)
  const r2Mesh = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.11, 10, 44), hazardMat)
  r2Mesh.rotation.x = Math.PI / 2
  coreRing2.add(r2Mesh)
  group.add(coreRing2)

  const coreHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: glowHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  coreHalo.position.copy(corePos)
  coreHalo.scale.set(6.8, 6.8, 1)
  group.add(coreHalo)

  return {
    group,
    hullMat,
    coreMat,
    coreRing1,
    coreRing2,
    turretL,
    turretR,
    coreHalo,
    hitFlashMats: [hullMat, armorAccent],
  }
}

/** 创建战场空投补给核（火力 / 护盾 / 武器切换） */
export function createPickupMesh(
  tex: SkyTextures,
  colorHex: string,
  kind: "power" | "shield" | "weapon",
) {
  const group = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.45,
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
  })
  const coreGeo =
    kind === "shield"
      ? new THREE.CylinderGeometry(0.75, 0.75, 0.32, 6)
      : kind === "weapon"
        ? new THREE.DodecahedronGeometry(0.72, 0)
        : new THREE.OctahedronGeometry(0.82, 0)

  const core = new THREE.Mesh(coreGeo, mat)
  if (kind === "shield") core.rotation.x = Math.PI / 2
  group.add(core)

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  group.add(ring)

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.36, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  ring2.rotation.x = Math.PI / 2.2
  group.add(ring2)

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  halo.scale.set(3.4, 3.4, 1)
  group.add(halo)

  return { group, core, ring, ring2 }
}

/** 创建全息 3D 前方瞄准准星（星际火狐风空间景深参照！） */
export function createReticleMesh() {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({
    color: "#7dd3fc",
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const outer = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.15, 32), mat)
  group.add(outer)

  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), mat)
  group.add(dot)

  const tickGeo = new THREE.PlaneGeometry(0.45, 0.09)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const t = new THREE.Mesh(tickGeo, mat)
    t.position.set(Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0)
    t.rotation.z = a
    group.add(t)
  }
  return { group, mat }
}
