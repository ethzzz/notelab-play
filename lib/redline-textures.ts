// 《赤线突击》高精度程序化 PBR 材质贴图工厂
// 通过灰度高度场 + 3×3 Sobel 卷积实时烘焙切线空间 NormalMap 与配对 RoughnessMap，
// 让第一人称枪械各向异性拉丝枪钢、菱形滚花碳纤握把、车削钛合金枪管、抛光紫铜线圈、
// 清水混凝土建筑与装甲战兵呈现锐利金属倒角高光与真实表面微质感。

import * as THREE from "three"

export interface RedlineMaterials {
  // 枪械专用高精物理材质
  gunmetalDark: THREE.MeshPhysicalMaterial
  gunmetalSlate: THREE.MeshPhysicalMaterial
  gunmetalRecess: THREE.MeshStandardMaterial
  polymerKnurl: THREE.MeshStandardMaterial
  titaniumBarrel: THREE.MeshPhysicalMaterial
  copperCoil: THREE.MeshPhysicalMaterial
  brassShell: THREE.MeshPhysicalMaterial
  accentCrimson: THREE.MeshPhysicalMaterial
  accentOrange: THREE.MeshStandardMaterial
  gloveLeather: THREE.MeshStandardMaterial
  gloveCarbon: THREE.MeshPhysicalMaterial
  opticGlass: THREE.MeshPhysicalMaterial

  // 建筑与道具 PBR 材质
  concreteLight: THREE.MeshStandardMaterial
  concreteDark: THREE.MeshStandardMaterial
  ceramicWhite: THREE.MeshPhysicalMaterial
  enamelRed: THREE.MeshPhysicalMaterial
  steelCorrugated: THREE.MeshStandardMaterial
  crateMetal: THREE.MeshStandardMaterial
  darkSteelTrim: THREE.MeshStandardMaterial
  barrelPbr: THREE.MeshStandardMaterial
  skylightGlow: THREE.MeshBasicMaterial
  enemyArmorNormal: THREE.DataTexture
  enemyArmorRough: THREE.CanvasTexture

  // 独立地板贴图克隆方便按地图尺寸平铺
  makeFloorMaterial: (dark: boolean, repX: number, repY: number) => THREE.MeshStandardMaterial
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

/** 3×3 Sobel 卷积：由高度场实时烘焙切线空间法线贴图 */
function bakeNormal(heightCanvas: HTMLCanvasElement, strength = 2.4, rx = 1, ry = 1): THREE.DataTexture {
  const w = heightCanvas.width
  const h = heightCanvas.height
  const src = heightCanvas.getContext("2d")!.getImageData(0, 0, w, h).data
  const out = new Uint8Array(w * h * 4)

  const at = (x: number, y: number) => {
    const wx = ((x % w) + w) % w
    const wy = ((y % h) + h) % h
    return src[(wy * w + wx) * 4] / 255
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = at(x - 1, y - 1)
      const t = at(x, y - 1)
      const tr = at(x + 1, y - 1)
      const l = at(x - 1, y)
      const r = at(x + 1, y)
      const bl = at(x - 1, y + 1)
      const b = at(x, y + 1)
      const br = at(x + 1, y + 1)

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl)
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr)
      let nx = -dx * strength
      let ny = -dy * strength
      const nz = 1.0
      const inv = 1 / Math.hypot(nx, ny, nz)
      nx *= inv
      ny *= inv

      const idx = (y * w + x) * 4
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255)
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      out[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255)
      out[idx + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.needsUpdate = true
  return tex
}

function toTex(c: HTMLCanvasElement, isColor: boolean, rx = 1, ry = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.anisotropy = 4
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createRedlineMaterials(): RedlineMaterials {
  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj)
    return obj
  }

  // ==================== 1) 无缝微拉丝阳极氧化枪钢（纯各向异性微纹理，适配任意倒角 Extrude UV） ====================
  const [gunH, gh] = makeCanvas(256, 256)
  const [gunR, gr] = makeCanvas(256, 256)
  const [gunA, ga] = makeCanvas(256, 256)
  const rnd1 = seededRand(104729)

  gh.fillStyle = "#808080"
  gh.fillRect(0, 0, 256, 256)
  gr.fillStyle = "#525252" // ~0.32 基础金属粗糙度
  gr.fillRect(0, 0, 256, 256)
  ga.fillStyle = "#4a5364" // 略提亮底色以保证高 metalness 在 IBL 下层次分明不发黑
  ga.fillRect(0, 0, 256, 256)

  // 高密各向异性拉丝与喷砂氧化微颗粒
  for (let i = 0; i < 2400; i++) {
    const x = rnd1() * 256
    const y = rnd1() * 256
    const len = 18 + rnd1() * 72
    const bright = rnd1() > 0.48
    gh.fillStyle = bright ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.09)"
    gh.fillRect(x, y, len, 1)
    if (x + len > 256) gh.fillRect(x - 256, y, len, 1)

    gr.fillStyle = bright ? "rgba(32,32,32,0.22)" : "rgba(135,135,135,0.18)"
    gr.fillRect(x, y, len, 1.1)
    if (x + len > 256) gr.fillRect(x - 256, y, len, 1.1)

    ga.fillStyle = bright ? "rgba(226,238,255,0.07)" : "rgba(10,14,22,0.09)"
    ga.fillRect(x, y, len, 1.1)
    if (x + len > 256) ga.fillRect(x - 256, y, len, 1.1)
  }

  // 微喷砂毛孔点阵
  for (let i = 0; i < 1800; i++) {
    const x = rnd1() * 256
    const y = rnd1() * 256
    gh.fillStyle = rnd1() > 0.5 ? "rgba(220,220,220,0.12)" : "rgba(35,35,35,0.14)"
    gh.fillRect(x, y, 1.5, 1.5)
  }

  const gunNormal = track(bakeNormal(gunH, 1.85, 6, 6))
  const gunRoughTex = track(toTex(gunR, false, 6, 6))
  const gunAlbTex = track(toTex(gunA, true, 6, 6))

  const gunmetalDark = track(new THREE.MeshPhysicalMaterial({
    map: gunAlbTex,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: gunRoughTex,
    roughness: 0.72,
    metalness: 0.78,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.38,
  }))

  const gunmetalSlate = track(new THREE.MeshPhysicalMaterial({
    color: 0x8090a8,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: gunRoughTex,
    roughness: 0.62,
    metalness: 0.86,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.48,
  }))

  const gunmetalRecess = track(new THREE.MeshStandardMaterial({
    color: 0x13171f,
    roughness: 0.72,
    metalness: 0.55,
  }))

  // ==================== 2) 菱形滚花战术聚合物 + 碳纤编织装甲手套 ====================
  const [knurlH, kh] = makeCanvas(128, 128)
  const [knurlR, kr] = makeCanvas(128, 128)
  kh.fillStyle = "#383838"; kh.fillRect(0, 0, 128, 128)
  kr.fillStyle = "#c0c0c0"; kr.fillRect(0, 0, 128, 128)
  const step = 10
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      kh.fillStyle = "#e0e0e0"
      kh.beginPath()
      kh.moveTo(x + step / 2, y + 1.2)
      kh.lineTo(x + step - 1.2, y + step / 2)
      kh.lineTo(x + step / 2, y + step - 1.2)
      kh.lineTo(x + 1.2, y + step / 2)
      kh.closePath()
      kh.fill()
      kr.fillStyle = "#888888"
      kr.fillRect(x + 2.5, y + 2.5, step - 5, step - 5)
    }
  }
  const knurlNormal = track(bakeNormal(knurlH, 2.8, 6, 6))
  const knurlRough = track(toTex(knurlR, false, 6, 6))
  const polymerKnurl = track(new THREE.MeshStandardMaterial({
    color: 0x262b34,
    normalMap: knurlNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: knurlRough,
    roughness: 0.82,
    metalness: 0.16,
    envMapIntensity: 1.05,
  }))

  const gloveLeather = track(new THREE.MeshStandardMaterial({
    color: 0x2e333c,
    normalMap: knurlNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.72,
    metalness: 0.1,
  }))

  const gloveCarbon = track(new THREE.MeshPhysicalMaterial({
    color: 0x454f60,
    normalMap: knurlNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.36,
    metalness: 0.55,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.3,
  }))

  // ==================== 3) 精密车削钛合金枪管 + 紫铜电磁线圈 + 抛光黄铜底缘 ====================
  const [tiH, th] = makeCanvas(128, 128)
  th.fillStyle = "#808080"; th.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 4) {
    th.fillStyle = y % 8 === 0 ? "#c4c4c4" : "#444444"
    th.fillRect(0, y, 128, 2)
  }
  const tiNormal = track(bakeNormal(tiH, 1.8, 3, 8))
  const titaniumBarrel = track(new THREE.MeshPhysicalMaterial({
    color: 0xd0dce9,
    normalMap: tiNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.2,
    metalness: 0.94,
    clearcoat: 0.32,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.6,
  }))

  const copperCoil = track(new THREE.MeshPhysicalMaterial({
    color: 0xe68d3a,
    normalMap: tiNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.28,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.55,
  }))

  const brassShell = track(new THREE.MeshPhysicalMaterial({
    color: 0xf0be38,
    roughness: 0.18,
    metalness: 0.94,
    clearcoat: 0.3,
    envMapIntensity: 1.5,
  }))

  const accentCrimson = track(new THREE.MeshPhysicalMaterial({
    color: 0xd92130,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.28,
    metalness: 0.26,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.35,
  }))

  const accentOrange = track(new THREE.MeshStandardMaterial({
    color: 0xd9531e,
    normalMap: knurlNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.52,
    metalness: 0.16,
  }))

  const opticGlass = track(new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  }))

  // ==================== 4) 清水混凝土建筑 PBR（伸缩缝 + 模板螺栓孔凹陷法线 + 抛光地板粗糙度变化） ====================
  const buildConcreteSet = (dark: boolean) => {
    const [aC, ag] = makeCanvas(512, 512)
    const [hC, hg] = makeCanvas(512, 512)
    const [rC, rg] = makeCanvas(512, 512)
    const rnd = seededRand(dark ? 8821 : 4419)

    ag.fillStyle = dark ? "#2a303b" : "#bec7d1"
    ag.fillRect(0, 0, 512, 512)
    hg.fillStyle = "#888888"
    hg.fillRect(0, 0, 512, 512)
    rg.fillStyle = dark ? "#767676" : "#8c8c8c"
    rg.fillRect(0, 0, 512, 512)

    // 板块间细微色差与抛光差异
    const tiles = [[0, 0], [256, 0], [0, 256], [256, 256]]
    tiles.forEach(([tx, ty], i) => {
      ag.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.032)" : "rgba(0,0,0,0.038)"
      ag.fillRect(tx, ty, 256, 256)
      rg.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.09)"
      rg.fillRect(tx, ty, 256, 256)
    })

    // 粗野主义混凝土骨料微坑
    for (let i = 0; i < 4200; i++) {
      const x = rnd() * 512
      const y = rnd() * 512
      const sz = 1.5 + rnd() * 3.5
      const light = rnd() > 0.52
      ag.fillStyle = light
        ? (dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.16)")
        : (dark ? "rgba(0,0,0,0.22)" : "rgba(30,41,59,0.085)")
      ag.fillRect(x, y, sz, sz)
      hg.fillStyle = light ? "rgba(210,210,210,0.14)" : "rgba(40,40,40,0.18)"
      hg.fillRect(x, y, sz, sz)
      rg.fillStyle = light ? "rgba(180,180,180,0.15)" : "rgba(65,65,65,0.12)"
      rg.fillRect(x, y, sz * 1.4, sz * 1.4)
    }

    // 深刻伸缩缝
    for (const ctx of [ag, hg]) {
      ctx.strokeStyle = ctx === hg ? "#181818" : (dark ? "rgba(0,0,0,0.52)" : "rgba(51,65,85,0.34)")
      ctx.lineWidth = ctx === hg ? 5 : 3
      ctx.strokeRect(1.5, 1.5, 509, 509)
      ctx.beginPath()
      ctx.moveTo(256, 0); ctx.lineTo(256, 512)
      ctx.moveTo(0, 256); ctx.lineTo(512, 256)
      ctx.stroke()
    }

    // 模板对拉螺栓凹孔
    const holes = [48, 208, 304, 464]
    for (const hx of holes) {
      for (const hy of holes) {
        ag.fillStyle = dark ? "rgba(0,0,0,0.5)" : "rgba(51,65,85,0.38)"
        ag.beginPath(); ag.arc(hx, hy, 5, 0, Math.PI * 2); ag.fill()
        hg.fillStyle = "#121212"
        hg.beginPath(); hg.arc(hx, hy, 6, 0, Math.PI * 2); hg.fill()
      }
    }

    return {
      alb: track(toTex(aC, true, 1, 1)),
      norm: track(bakeNormal(hC, 2.8, 1, 1)),
      rough: track(toTex(rC, false, 1, 1)),
    }
  }

  const concL = buildConcreteSet(false)
  const concD = buildConcreteSet(true)

  const concreteLight = track(new THREE.MeshStandardMaterial({
    map: concL.alb,
    normalMap: concL.norm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: concL.rough,
    roughness: 0.78,
    metalness: 0.08,
  }))

  const concreteDark = track(new THREE.MeshStandardMaterial({
    map: concD.alb,
    normalMap: concD.norm,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: concD.rough,
    roughness: 0.68,
    metalness: 0.14,
  }))

  // ==================== 5) 陶瓷白墙 / 绯红烤漆 / 波纹集装箱钢板 / 补给箱 / 爆破油桶 ====================
  const [cerH, ch] = makeCanvas(256, 256)
  ch.fillStyle = "#d0d0d0"; ch.fillRect(0, 0, 256, 256)
  ch.strokeStyle = "#222222"; ch.lineWidth = 5
  ch.strokeRect(2.5, 2.5, 251, 251)
  ch.beginPath(); ch.moveTo(0, 128); ch.lineTo(256, 128); ch.stroke()
  const cerNorm = track(bakeNormal(cerH, 2.6, 1, 1))

  const ceramicWhite = track(new THREE.MeshPhysicalMaterial({
    color: 0xe6ebf0,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.36,
    metalness: 0.06,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
  }))

  const enamelRed = track(new THREE.MeshPhysicalMaterial({
    color: 0xc21e2c,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  }))

  // 波纹工业集装箱钢板
  const [stH, sh] = makeCanvas(256, 256)
  const [stA, sa] = makeCanvas(256, 256)
  sa.fillStyle = "#3e4857"; sa.fillRect(0, 0, 256, 256)
  sh.fillStyle = "#606060"; sh.fillRect(0, 0, 256, 256)
  for (let x = 0; x < 256; x += 24) {
    sh.fillStyle = "#d8d8d8"; sh.fillRect(x + 4, 16, 12, 224)
    sa.fillStyle = "rgba(255,255,255,0.06)"; sa.fillRect(x + 4, 16, 12, 224)
  }
  sa.fillStyle = "#eab308"; sa.fillRect(0, 214, 256, 22)
  sa.fillStyle = "#18181b"
  for (let x = -256; x < 512; x += 28) {
    sa.beginPath()
    sa.moveTo(x, 214); sa.lineTo(x + 14, 214); sa.lineTo(x + 4, 236); sa.lineTo(x - 10, 236)
    sa.closePath(); sa.fill()
  }
  const stNorm = track(bakeNormal(stH, 3.0, 1, 1))
  const stAlb = track(toTex(stA, true, 1, 1))
  const steelCorrugated = track(new THREE.MeshStandardMaterial({
    map: stAlb,
    normalMap: stNorm,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.42,
    metalness: 0.68,
  }))

  const crateMetal = track(new THREE.MeshStandardMaterial({
    color: 0xa67c46,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.62,
    metalness: 0.24,
  }))

  const darkSteelTrim = track(new THREE.MeshStandardMaterial({
    color: 0x262d38,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.4,
    metalness: 0.78,
  }))

  const skylightGlow = track(new THREE.MeshBasicMaterial({
    color: 0xf4f9ff,
  }))

  // 高爆油桶 PBR（带水平加强筋法线 + 黄黑警戒带）
  const [barA, ba] = makeCanvas(256, 256)
  const [barH, bh] = makeCanvas(256, 256)
  ba.fillStyle = "#b91c1c"; ba.fillRect(0, 0, 256, 256)
  bh.fillStyle = "#7a7a7a"; bh.fillRect(0, 0, 256, 256)
  for (const ry of [22, 92, 164, 224]) {
    bh.fillStyle = "#f0f0f0"; bh.fillRect(0, ry, 256, 10)
    ba.fillStyle = "#27272a"; ba.fillRect(0, ry, 256, 10)
  }
  ba.fillStyle = "#facc15"; ba.fillRect(0, 108, 256, 44)
  ba.fillStyle = "#18181b"
  for (let x = -256; x < 512; x += 34) {
    ba.beginPath()
    ba.moveTo(x, 108); ba.lineTo(x + 17, 108); ba.lineTo(x + 4, 152); ba.lineTo(x - 13, 152)
    ba.closePath(); ba.fill()
  }
  const barrelPbr = track(new THREE.MeshStandardMaterial({
    map: track(toTex(barA, true, 1, 1)),
    normalMap: track(bakeNormal(barH, 3.0, 1, 1)),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.38,
    metalness: 0.52,
  }))

  const makeFloorMaterial = (dark: boolean, repX: number, repY: number) => {
    const src = dark ? concD : concL
    const alb = track(src.alb.clone())
    const norm = track(src.norm.clone())
    const rough = track(src.rough.clone())
    alb.repeat.set(repX, repY); alb.needsUpdate = true
    norm.repeat.set(repX, repY); norm.needsUpdate = true
    rough.repeat.set(repX, repY); rough.needsUpdate = true
    return track(new THREE.MeshStandardMaterial({
      map: alb,
      normalMap: norm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: rough,
      roughness: dark ? 0.56 : 0.64,
      metalness: dark ? 0.16 : 0.12,
    }))
  }

  return {
    gunmetalDark,
    gunmetalSlate,
    gunmetalRecess,
    polymerKnurl,
    titaniumBarrel,
    copperCoil,
    brassShell,
    accentCrimson,
    accentOrange,
    gloveLeather,
    gloveCarbon,
    opticGlass,
    concreteLight,
    concreteDark,
    ceramicWhite,
    enamelRed,
    steelCorrugated,
    crateMetal,
    darkSteelTrim,
    barrelPbr,
    skylightGlow,
    enemyArmorNormal: gunNormal,
    enemyArmorRough: gunRoughTex,
    makeFloorMaterial,
    dispose: () => {
      for (const d of disposables) d.dispose()
    },
  }
}
