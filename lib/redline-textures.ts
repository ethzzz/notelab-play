// 《赤线突击》高精度程序化 PBR 材质贴图工厂（v2：低噪缎面阳极枪钢 + 真实建筑压纹）
// 通过平滑微纹高度场 + 3×3 Sobel 卷积烘焙切线空间 NormalMap 与配对 RoughnessMap，
// 彻底杜绝近景噪点颗粒感与拉伸纹，让枪械呈现缎面黑钛、车削亮钢、抛光紫铜与高光烤漆的强烈材质对比。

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
  accentOrange: THREE.MeshPhysicalMaterial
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
function bakeNormal(heightCanvas: HTMLCanvasElement, strength = 1.6, rx = 1, ry = 1): THREE.DataTexture {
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

  // ==================== 1) 缎面精密拉丝枪钢（超细腻低噪微丝，开镜近看无任何雪花噪点！） ====================
  const [gunH, gh] = makeCanvas(512, 512)
  const [gunR, gr] = makeCanvas(512, 512)
  const rnd1 = seededRand(104729)

  gh.fillStyle = "#808080"
  gh.fillRect(0, 0, 512, 512)
  gr.fillStyle = "#484848" // 丝滑缎面基础粗糙度 (~0.28)
  gr.fillRect(0, 0, 512, 512)

  // 极柔和连续拉丝条纹（低对比度 + 宽带平滑过渡，模拟真实数控铝阳极氧化拉丝）
  for (let y = 0; y < 512; y += 2) {
    const shade = 122 + Math.floor(rnd1() * 14)
    gh.fillStyle = `rgb(${shade},${shade},${shade})`
    gh.fillRect(0, y, 512, 2)
    const rShade = 64 + Math.floor(rnd1() * 24)
    gr.fillStyle = `rgb(${rShade},${rShade},${rShade})`
    gr.fillRect(0, y, 512, 2)
  }

  const gunNormal = track(bakeNormal(gunH, 0.55, 2, 2))
  const gunRoughTex = track(toTex(gunR, false, 2, 2))

  // 主机匣：深邃黑钛阳极氧化枪钢（强金属镜面高光 + 清漆边缘高光）
  const gunmetalDark = track(new THREE.MeshPhysicalMaterial({
    color: 0x1c222d,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: gunRoughTex,
    roughness: 0.92, // 乘以 roughnessMap(~0.28) ≈ 0.26 实测光泽
    metalness: 0.88,
    clearcoat: 0.48,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.35,
  }))

  // 辅件/导轨/护木：精铣深钛灰钢（与黑钛形成精致两段色差，不再发灰发白！）
  const gunmetalSlate = track(new THREE.MeshPhysicalMaterial({
    color: 0x3b4556,
    normalMap: gunNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: gunRoughTex,
    roughness: 0.82,
    metalness: 0.92,
    clearcoat: 0.42,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45,
  }))

  // 镂空内槽/膛口阴影：哑光炭黑
  const gunmetalRecess = track(new THREE.MeshStandardMaterial({
    color: 0x0c0f15,
    roughness: 0.85,
    metalness: 0.35,
  }))

  // ==================== 2) 细腻磨砂碳纤战术聚合物（握把/弹匣/腮垫：深哑炭黑，无锯齿像素格） ====================
  const [polyH, ph] = makeCanvas(512, 512)
  const rnd2 = seededRand(7721)
  ph.fillStyle = "#7c7c7c"
  ph.fillRect(0, 0, 512, 512)
  // 精致微斜编织纹（高分辨率抗锯齿绘制，开镜近看依然丝滑）
  ph.strokeStyle = "rgba(255,255,255,0.14)"
  ph.lineWidth = 2
  for (let i = -512; i < 1024; i += 14) {
    ph.beginPath(); ph.moveTo(i, 0); ph.lineTo(i + 512, 512); ph.stroke()
    ph.beginPath(); ph.moveTo(i + 512, 0); ph.lineTo(i, 512); ph.stroke()
  }
  for (let i = 0; i < 900; i++) {
    ph.fillStyle = rnd2() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)"
    ph.fillRect(rnd2() * 512, rnd2() * 512, 3, 3)
  }
  const polyNormal = track(bakeNormal(polyH, 0.7, 3, 3))
  const polymerKnurl = track(new THREE.MeshStandardMaterial({
    color: 0x151820,
    normalMap: polyNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.7,
    metalness: 0.14,
    envMapIntensity: 0.9,
  }))

  // ==================== 3) 精密车削亮钛合金枪管 + 抛光紫铜线圈 + 镜面黄铜弹底 ====================
  const [tiH, th] = makeCanvas(256, 256)
  th.fillStyle = "#808080"; th.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 6) {
    th.fillStyle = y % 12 === 0 ? "#969696" : "#6c6c6c"
    th.fillRect(0, y, 256, 3)
  }
  const tiNormal = track(bakeNormal(tiH, 0.65, 1, 5))
  const titaniumBarrel = track(new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e2,
    normalMap: tiNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.16,
    metalness: 0.96,
    clearcoat: 0.35,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.65,
  }))

  const copperCoil = track(new THREE.MeshPhysicalMaterial({
    color: 0xdf8132,
    normalMap: tiNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.18,
    metalness: 0.94,
    clearcoat: 0.32,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.6,
  }))

  const brassShell = track(new THREE.MeshPhysicalMaterial({
    color: 0xf2c13c,
    roughness: 0.15,
    metalness: 0.96,
    clearcoat: 0.35,
    envMapIntensity: 1.6,
  }))

  const accentCrimson = track(new THREE.MeshPhysicalMaterial({
    color: 0xc91625,
    roughness: 0.22,
    metalness: 0.22,
    clearcoat: 0.82,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.35,
  }))

  const accentOrange = track(new THREE.MeshPhysicalMaterial({
    color: 0xd94b16,
    normalMap: polyNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.38,
    metalness: 0.18,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  }))

  const opticGlass = track(new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.2,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  }))

  // ==================== 4) 清水混凝土建筑 PBR（深浅对比增强 + 模板缝与拉杆凹孔法线） ====================
  const buildConcreteSet = (dark: boolean) => {
    const [aC, ag] = makeCanvas(512, 512)
    const [hC, hg] = makeCanvas(512, 512)
    const [rC, rg] = makeCanvas(512, 512)
    const rnd = seededRand(dark ? 8821 : 4419)

    ag.fillStyle = dark ? "#262c36" : "#b3bec9"
    ag.fillRect(0, 0, 512, 512)
    hg.fillStyle = "#888888"
    hg.fillRect(0, 0, 512, 512)
    rg.fillStyle = dark ? "#767676" : "#8e8e8e"
    rg.fillRect(0, 0, 512, 512)

    const tiles = [[0, 0], [256, 0], [0, 256], [256, 256]]
    tiles.forEach(([tx, ty], i) => {
      ag.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.036)" : "rgba(0,0,0,0.045)"
      ag.fillRect(tx, ty, 256, 256)
      rg.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.1)" : "rgba(255,255,255,0.1)"
      rg.fillRect(tx, ty, 256, 256)
    })

    for (let i = 0; i < 4200; i++) {
      const x = rnd() * 512
      const y = rnd() * 512
      const sz = 1.5 + rnd() * 3.5
      const light = rnd() > 0.52
      ag.fillStyle = light
        ? (dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.14)")
        : (dark ? "rgba(0,0,0,0.22)" : "rgba(30,41,59,0.095)")
      ag.fillRect(x, y, sz, sz)
      hg.fillStyle = light ? "rgba(200,200,200,0.12)" : "rgba(45,45,45,0.15)"
      hg.fillRect(x, y, sz, sz)
      rg.fillStyle = light ? "rgba(180,180,180,0.14)" : "rgba(65,65,65,0.12)"
      rg.fillRect(x, y, sz * 1.4, sz * 1.4)
    }

    for (const ctx of [ag, hg]) {
      ctx.strokeStyle = ctx === hg ? "#1a1a1a" : (dark ? "rgba(0,0,0,0.55)" : "rgba(30,41,59,0.36)")
      ctx.lineWidth = ctx === hg ? 5 : 3
      ctx.strokeRect(1.5, 1.5, 509, 509)
      ctx.beginPath()
      ctx.moveTo(256, 0); ctx.lineTo(256, 512)
      ctx.moveTo(0, 256); ctx.lineTo(512, 256)
      ctx.stroke()
    }

    const holes = [48, 208, 304, 464]
    for (const hx of holes) {
      for (const hy of holes) {
        ag.fillStyle = dark ? "rgba(0,0,0,0.52)" : "rgba(30,41,59,0.42)"
        ag.beginPath(); ag.arc(hx, hy, 5, 0, Math.PI * 2); ag.fill()
        hg.fillStyle = "#121212"
        hg.beginPath(); hg.arc(hx, hy, 6, 0, Math.PI * 2); hg.fill()
      }
    }

    return {
      alb: track(toTex(aC, true, 1, 1)),
      norm: track(bakeNormal(hC, 2.2, 1, 1)),
      rough: track(toTex(rC, false, 1, 1)),
    }
  }

  const concL = buildConcreteSet(false)
  const concD = buildConcreteSet(true)

  const concreteLight = track(new THREE.MeshStandardMaterial({
    map: concL.alb,
    normalMap: concL.norm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: concL.rough,
    roughness: 0.8,
    metalness: 0.08,
  }))

  const concreteDark = track(new THREE.MeshStandardMaterial({
    map: concD.alb,
    normalMap: concD.norm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: concD.rough,
    roughness: 0.7,
    metalness: 0.14,
  }))

  // ==================== 5) 工程防弹灰白墙板（带拼缝压线与微灰阶，彻底告别过曝白泡沫感！） ====================
  const [cerA, ca] = makeCanvas(256, 256)
  const [cerH, ch] = makeCanvas(256, 256)
  ca.fillStyle = "#cfd8e2"; ca.fillRect(0, 0, 256, 256)
  ca.fillStyle = "rgba(15,23,42,0.035)"; ca.fillRect(0, 128, 256, 128)
  ca.strokeStyle = "rgba(30,41,59,0.28)"; ca.lineWidth = 3
  ca.strokeRect(1.5, 1.5, 253, 253)
  ca.beginPath(); ca.moveTo(0, 128); ca.lineTo(256, 128); ca.stroke()
  // 工程铆钉点
  ca.fillStyle = "rgba(30,41,59,0.34)"
  for (const [rx, ry] of [[18, 18], [238, 18], [18, 110], [238, 110], [18, 146], [238, 146], [18, 238], [238, 238]]) {
    ca.beginPath(); ca.arc(rx, ry, 3, 0, Math.PI * 2); ca.fill()
  }

  ch.fillStyle = "#d0d0d0"; ch.fillRect(0, 0, 256, 256)
  ch.strokeStyle = "#222222"; ch.lineWidth = 5
  ch.strokeRect(2.5, 2.5, 251, 251)
  ch.beginPath(); ch.moveTo(0, 128); ch.lineTo(256, 128); ch.stroke()
  const cerNorm = track(bakeNormal(cerH, 2.2, 1, 1))
  const cerAlb = track(toTex(cerA, true, 1, 1))

  const ceramicWhite = track(new THREE.MeshPhysicalMaterial({
    map: cerAlb,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
  }))

  const enamelRed = track(new THREE.MeshPhysicalMaterial({
    color: 0xbd1b28,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.28,
    metalness: 0.24,
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
  }))

  // 波纹工业集装箱钢板
  const [stH, sh] = makeCanvas(256, 256)
  const [stA, sa] = makeCanvas(256, 256)
  sa.fillStyle = "#3a4453"; sa.fillRect(0, 0, 256, 256)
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
  const stNorm = track(bakeNormal(stH, 2.6, 1, 1))
  const stAlb = track(toTex(stA, true, 1, 1))
  const steelCorrugated = track(new THREE.MeshStandardMaterial({
    map: stAlb,
    normalMap: stNorm,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.42,
    metalness: 0.68,
  }))

  const crateMetal = track(new THREE.MeshStandardMaterial({
    color: 0xa07542,
    normalMap: cerNorm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.62,
    metalness: 0.24,
  }))

  // 建筑工字钢梁 / 立柱钢骨 / 踢脚钢线：纯滑暗钢（无拉伸法线，横跨 48m 依然干净锐利！）
  const darkSteelTrim = track(new THREE.MeshStandardMaterial({
    color: 0x1d232d,
    roughness: 0.36,
    metalness: 0.78,
  }))

  const skylightGlow = track(new THREE.MeshBasicMaterial({
    color: 0xf4f9ff,
  }))

  // 高爆油桶 PBR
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
    normalMap: track(bakeNormal(barH, 2.6, 1, 1)),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.36,
    metalness: 0.54,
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
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: rough,
      roughness: dark ? 0.56 : 0.66,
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
