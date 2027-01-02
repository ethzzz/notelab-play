// 《赤线突击》高精度 3D 模型工厂（v2：零方块化、纯工业精工武器与多关节战术战兵）
// - 三把第一人称 3D 武器：倒角 ExtrudeGeometry 流线 CNC 机匣与一体护木、LatheGeometry 多级车削枪管与制退器、
//   EOTech 风格流线全息透光瞄具（彻底告别厚重灰块与悬空圆柱手臂）、侧挂 4 发铜底霰弹与紫铜加速线圈；
// - 五类机械战兵：多关节双腿、倒梯形胸甲、背部能源舱、弧面肩甲、战术面甲头盔与兵种专属长枪/防爆盾/能量刃/首领光环。

import * as THREE from "three"
import type { RedlineMaterials } from "./redline-textures"
import { ENEMY_SPECS, type EnemyKind } from "./redline-types"

/** 将 2D 侧视轮廓（px=前向 -Z，py=高度）拉伸为带精密金属倒角的 3D 零件，居中于 X 轴 */
function extrudedProfile(
  pts: Array<[number, number]>,
  width: number,
  bevel = 0.0055,
  mat: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape()
  pts.forEach(([px, py], i) => {
    if (i === 0) shape.moveTo(px, py)
    else shape.lineTo(px, py)
  })
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.003, width - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 8,
  })
  geo.center()
  geo.rotateY(Math.PI / 2)
  return new THREE.Mesh(geo, mat)
}

/** 用旋转截面 LatheGeometry 生成车削阶梯枪管 / 制退器 / 泵动护木 / 狙击镜筒（+z 沿 -Z 指向前方） */
function latheBarrel(profile: Array<[number, number]>, mat: THREE.Material, segments = 22): THREE.Mesh {
  const pts = profile.map(([r, z]) => new THREE.Vector2(r, z))
  const geo = new THREE.LatheGeometry(pts, segments)
  geo.rotateX(-Math.PI / 2)
  return new THREE.Mesh(geo, mat)
}

/** 构造倾斜战术手枪握把与金属扳机护圈（纯精工枪械组件，无违和圆柱假手） */
function buildPistolGrip(mats: RedlineMaterials, y: number, z: number): THREE.Group {
  const g = new THREE.Group()
  const grip = extrudedProfile(
    [[-0.024, 0], [0.026, 0], [0.006, -0.13], [-0.046, -0.13]],
    0.038, 0.005, mats.polymerKnurl,
  )
  grip.position.set(0, -0.065, 0.015)
  g.add(grip)

  const gripCap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.052), mats.gunmetalSlate)
  gripCap.position.set(0, -0.132, 0.034)
  g.add(gripCap)

  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.007, 0.064), mats.gunmetalDark)
  guardBottom.position.set(0, -0.044, -0.038)
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.042, 0.008), mats.gunmetalDark)
  guardFront.position.set(0, -0.024, -0.068)
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.009), mats.titaniumBarrel)
  trigger.rotation.x = 0.28
  trigger.position.set(0, -0.02, -0.04)
  g.add(guardBottom, guardFront, trigger)

  g.position.set(0, y, z)
  return g
}

export interface RifleViewmodelRig {
  group: THREE.Group
  boltMesh: THREE.Mesh
  ammoLedMat: THREE.MeshBasicMaterial
}

/** 武器 1：MK-4 脉冲突击步枪（一体流线倒角机匣 + 镂空 M-LOK 护木 + EOTech 低矮流线全息镜 + 车削三叉消焰器） */
export function buildViewmodelRifle(mats: RedlineMaterials): RifleViewmodelRig {
  const g = new THREE.Group()

  // 1) 一体化 CNC 倒角上机匣与流线前护木（浑然一体的现代军工轮廓）
  const upper = extrudedProfile(
    [[-0.27, 0.008], [0.24, 0.008], [0.27, 0.058], [0.18, 0.072], [-0.24, 0.072], [-0.29, 0.046]],
    0.066, 0.006, mats.gunmetalDark,
  )
  upper.position.set(0, 0.028, -0.1)
  g.add(upper)

  const lower = extrudedProfile(
    [[-0.23, -0.042], [0.13, -0.042], [0.16, 0.012], [-0.24, 0.012]],
    0.058, 0.0045, mats.gunmetalSlate,
  )
  lower.position.set(0, -0.016, -0.06)
  g.add(lower)

  // 后方战术轻量化枪托（流线斜切腮垫 + 红色背带扣环）
  const stock = extrudedProfile(
    [[-0.2, -0.04], [0.02, -0.008], [0.02, 0.052], [-0.2, 0.044]],
    0.048, 0.006, mats.polymerKnurl,
  )
  stock.position.set(0, 0.016, 0.23)
  g.add(stock)
  const stockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 14), mats.gunmetalSlate)
  stockTube.rotation.x = Math.PI / 2
  stockTube.position.set(0, 0.028, 0.21)
  g.add(stockTube)

  // 高光绯红烤漆流线翼片 + 左侧 CNC 凹槽与钛合金销钉
  const trim = extrudedProfile(
    [[-0.14, 0], [0.18, 0], [0.21, 0.015], [-0.11, 0.015]],
    0.07, 0.0025, mats.accentCrimson,
  )
  trim.position.set(0, 0.021, -0.14)
  g.add(trim)

  const leftRecess = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.17), mats.gunmetalRecess)
  leftRecess.position.set(-0.032, 0.044, -0.16)
  g.add(leftRecess)
  for (const pz of [-0.01, -0.21]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.064, 12), mats.titaniumBarrel)
    pin.rotation.z = Math.PI / 2
    pin.position.set(0, -0.012, pz)
    g.add(pin)
  }

  // 2) 可往复回膛的镜面亮钛枪机与左侧战术快拆拉柄
  const boltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.018, 0.086), mats.titaniumBarrel)
  boltMesh.position.set(0, 0.042, -0.12)
  const chargeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0075, 0.03, 12), mats.titaniumBarrel)
  chargeHandle.rotation.z = Math.PI / 2
  chargeHandle.position.set(-0.044, 0.003, -0.012)
  boltMesh.add(chargeHandle)
  g.add(boltMesh)

  // 3) 纤细修长 M-LOK 棱角流线前护木（取代粗圆柱！）+ 4 组左侧镂空散热槽
  const handguard = extrudedProfile(
    [[-0.17, -0.026], [0.16, -0.02], [0.19, 0.028], [-0.17, 0.034]],
    0.056, 0.0055, mats.gunmetalSlate,
  )
  handguard.position.set(0, 0.024, -0.45)
  g.add(handguard)

  // 护木左侧 M-LOK 镂空黑槽与内六角锁紧螺丝
  for (let i = 0; i < 4; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.048), mats.gunmetalRecess)
    slot.position.set(-0.027, 0.026, -0.34 - i * 0.068)
    g.add(slot)
  }
  const railGripPad = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.016, 0.16), mats.polymerKnurl)
  railGripPad.position.set(-0.028, 0.006, -0.45)
  g.add(railGripPad)

  // 顶部纤细精密皮卡汀尼导轨齿
  for (let i = 0; i < 14; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.018), i % 2 === 0 ? mats.gunmetalSlate : mats.gunmetalDark)
    lug.position.set(0, 0.065, 0.06 - i * 0.044)
    g.add(lug)
  }

  // 4) 精密车削阶梯钛合金枪管 + 三级消焰制退器（LatheGeometry 含空心膛口）
  const barrel = latheBarrel(
    [
      [0.013, 0],
      [0.014, 0.13],
      [0.019, 0.14],
      [0.019, 0.17],
      [0.012, 0.18],
      [0.012, 0.21],
      [0.02, 0.22],
      [0.02, 0.25],
      [0.013, 0.26],
      [0.02, 0.27],
      [0.02, 0.31],
      [0.016, 0.32],
      [0.01, 0.32],
      [0.01, 0.26],
    ],
    mats.titaniumBarrel,
    22,
  )
  barrel.position.set(0, 0.028, -0.56)
  g.add(barrel)

  // 纤细折叠前准星（带发光琥珀氚点）
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.026, 0.02), mats.gunmetalDark)
  frontSight.position.set(0, 0.072, -0.59)
  const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
  frontDot.position.set(0, 0.087, -0.59)
  g.add(frontSight, frontDot)

  // 5) 弧形战术弹匣（带猩红快拔底板 + 侧面防滑加强筋）+ 倾斜轻量化前握把
  const mag = extrudedProfile(
    [[-0.026, 0], [0.03, 0], [0.048, -0.165], [-0.01, -0.175]],
    0.042, 0.0045, mats.polymerKnurl,
  )
  mag.position.set(0, -0.122, -0.2)
  g.add(mag)
  const magPlate = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.062), mats.accentCrimson)
  magPlate.rotation.x = 0.14
  magPlate.position.set(0, -0.212, -0.222)
  g.add(magPlate)

  const foregrip = extrudedProfile(
    [[-0.014, 0], [0.016, 0], [0.032, -0.078], [0.004, -0.082]],
    0.028, 0.004, mats.polymerKnurl,
  )
  foregrip.position.set(0, -0.04, -0.44)
  g.add(foregrip)

  // 6) EOTech 风格低矮流线全息反射瞄具（斜切薄壁护耳 + 猩红侧标 + 镀膜蓝镜 + 悬浮琥珀准星环）
  const opticBase = extrudedProfile(
    [[-0.062, 0], [0.062, 0], [0.052, 0.016], [-0.056, 0.016]],
    0.046, 0.003, mats.gunmetalDark,
  )
  opticBase.position.set(0, 0.074, -0.05)
  g.add(opticBase)
  const opticKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 12), mats.titaniumBarrel)
  opticKnob.rotation.z = Math.PI / 2
  opticKnob.position.set(-0.026, 0.074, -0.04)
  g.add(opticKnob)

  // 薄壁斜切左右护耳与纤薄顶弓（告别厚重方框！）
  for (const sx of [-0.022, 0.022]) {
    const ear = extrudedProfile(
      [[-0.034, 0], [0.026, 0], [0.018, 0.044], [-0.024, 0.044]],
      0.005, 0.0012, mats.gunmetalDark,
    )
    ear.position.set(sx, 0.104, -0.05)
    g.add(ear)
  }
  const topHood = extrudedProfile(
    [[-0.024, 0], [0.018, 0], [0.015, 0.006], [-0.021, 0.006]],
    0.05, 0.0012, mats.gunmetalSlate,
  )
  topHood.position.set(0, 0.128, -0.05)
  g.add(topHood)
  const opticAccent = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.006, 0.036), mats.accentCrimson)
  opticAccent.position.set(-0.025, 0.088, -0.05)
  g.add(opticAccent)

  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.039, 0.038), mats.opticGlass)
  lens.position.set(0, 0.106, -0.052)
  g.add(lens)
  const retMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
  const reticleRing = new THREE.Mesh(new THREE.RingGeometry(0.0078, 0.0098, 20), retMat)
  reticleRing.position.set(0, 0.106, -0.05)
  const reticleDot = new THREE.Mesh(new THREE.CircleGeometry(0.002, 10), retMat)
  reticleDot.position.set(0, 0.106, -0.049)
  g.add(reticleRing, reticleDot)

  // 左侧精巧战术激光指示模块 + 机匣尾端余弹状态 LED
  const laserBox = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.072), mats.gunmetalDark)
  laserBox.position.set(-0.036, 0.032, -0.52)
  const laserLens = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }))
  laserLens.position.set(-0.036, 0.032, -0.557)
  g.add(laserBox, laserLens)

  const ammoLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 })
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.007, 0.006), ammoLedMat)
  ledStrip.position.set(0, 0.054, 0.165)
  g.add(ledStrip)

  g.add(buildPistolGrip(mats, -0.024, 0.055))

  return { group: g, boltMesh, ammoLedMat }
}

export interface ShotgunViewmodelRig {
  group: THREE.Group
  pumpGroup: THREE.Group
}

/** 武器 2：BREACH-12 破门战斗霰弹（缎面黑钛机匣、侧挂 4 发镜面黄铜底 12 号弹、穿孔护热套、四齿破门喉缩与车削人体工学泵动护木） */
export function buildViewmodelShotgun(mats: RedlineMaterials): ShotgunViewmodelRig {
  const g = new THREE.Group()

  // 倒角重型 CNC 黑钛机匣
  const rec = extrudedProfile(
    [[-0.22, -0.036], [0.22, -0.036], [0.24, 0.044], [0.16, 0.064], [-0.18, 0.064], [-0.24, 0.032]],
    0.074, 0.007, mats.gunmetalDark,
  )
  rec.position.set(0, 0.012, -0.06)
  g.add(rec)

  // 机匣顶部战术短导轨
  for (let i = 0; i < 6; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.02), mats.gunmetalSlate)
    lug.position.set(0, 0.062, 0.03 - i * 0.04)
    g.add(lug)
  }

  // 后方战术枪托
  const stock = extrudedProfile(
    [[-0.19, -0.048], [0.02, -0.01], [0.02, 0.044], [-0.19, 0.028]],
    0.052, 0.006, mats.polymerKnurl,
  )
  stock.position.set(0, 0.002, 0.22)
  g.add(stock)

  // 鬼环后照门（双夜光绿氚点，ADS 精准对正）
  const ghostMount = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.026), mats.gunmetalDark)
  ghostMount.position.set(0, 0.062, 0.08)
  const ghostRing = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0036, 8, 20), mats.gunmetalSlate)
  ghostRing.position.set(0, 0.08, 0.08)
  g.add(ghostMount, ghostRing)
  const tritMat = new THREE.MeshBasicMaterial({ color: 0x34d399 })
  for (const sx of [-0.0145, 0.0145]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 8), tritMat)
    dot.position.set(sx, 0.08, 0.085)
    g.add(dot)
  }

  // 左侧战术备弹架（4 发高光鲜红壳 + 镜面黄铜底缘 12 号霰弹，面向视角极致质感！）
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.04, 0.164), mats.polymerKnurl)
  saddle.position.set(-0.042, 0.012, -0.055)
  g.add(saddle)
  for (let i = 0; i < 4; i++) {
    const sz = 0.008 - i * 0.037
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.052, 14), mats.accentCrimson)
    hull.position.set(-0.053, 0.018, sz)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.017, 14), mats.brassShell)
    rim.position.set(-0.053, -0.014, sz)
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.014), mats.gunmetalDark)
    clip.position.set(-0.049, 0.014, sz)
    g.add(hull, rim, clip)
  }

  // 上方重型精钢枪管 + 四齿破门喉缩（LatheGeometry 含空心膛口）
  const barrel = latheBarrel(
    [
      [0.018, 0],
      [0.019, 0.44],
      [0.025, 0.45],
      [0.025, 0.51],
      [0.022, 0.52],
      [0.015, 0.52],
      [0.015, 0.46],
    ],
    mats.titaniumBarrel,
    22,
  )
  barrel.position.set(0, 0.042, -0.24)
  g.add(barrel)

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.026), mats.gunmetalSlate)
    prong.position.set(Math.cos(ang) * 0.019, 0.042 + Math.sin(ang) * 0.019, -0.766)
    g.add(prong)
  }

  // 上半弧形黑钛散热护罩 + 箍环
  const heatShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0235, 0.0235, 0.34, 16, 1, true, -Math.PI * 0.58, Math.PI * 1.16),
    mats.gunmetalDark,
  )
  heatShield.rotation.x = Math.PI / 2
  heatShield.position.set(0, 0.043, -0.45)
  g.add(heatShield)
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0034, 6, 16), mats.gunmetalSlate)
    rib.position.set(0, 0.042, -0.31 - i * 0.07)
    g.add(rib)
  }

  // 下方管状弹仓 + 前端钢箍
  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.49, 16), mats.gunmetalSlate)
  magTube.rotation.x = Math.PI / 2
  magTube.position.set(0, -0.004, -0.48)
  g.add(magTube)
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.064, 0.022), mats.gunmetalDark)
  clamp.position.set(0, 0.02, -0.66)
  g.add(clamp)

  // 前准星（发光橙标）
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.02, 0.016), mats.gunmetalDark)
  frontPost.position.set(0, 0.068, -0.69)
  const frontGlow = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf97316 }))
  frontGlow.position.set(0, 0.08, -0.69)
  g.add(frontPost, frontGlow)

  // 人体工学车削收腰泵动护木（LatheGeometry 曲线轮廓 + 6 道防滑暗钢肋环，随射击流畅抽拉！）
  const pumpGroup = new THREE.Group()
  const pumpShell = latheBarrel(
    [
      [0.022, -0.11],
      [0.032, -0.095],
      [0.029, -0.03],
      [0.031, 0.04],
      [0.033, 0.095],
      [0.022, 0.11],
    ],
    mats.accentOrange,
    20,
  )
  pumpGroup.add(pumpShell)
  for (let i = -3; i <= 3; i++) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0032, 6, 16), mats.gunmetalDark)
    groove.position.z = i * 0.026
    pumpGroup.add(groove)
  }
  pumpGroup.position.set(0, -0.006, -0.45)
  g.add(pumpGroup)

  g.add(buildPistolGrip(mats, -0.022, 0.065))

  return { group: g, pumpGroup }
}

export interface RailgunViewmodelRig {
  group: THREE.Group
  coreMat: THREE.MeshBasicMaterial
}

/** 武器 3：RAIL-7 磁轨狙击（流线黑钛无托枪身、双分叉镜面钛轨、5 组抛光紫铜线圈、侧面电离格与车削狙击镜） */
export function buildViewmodelRailgun(mats: RedlineMaterials): RailgunViewmodelRig {
  const g = new THREE.Group()

  // 倒角无托流线枪身
  const chassis = extrudedProfile(
    [[-0.28, -0.044], [0.22, -0.034], [0.28, 0.04], [0.16, 0.07], [-0.22, 0.07], [-0.3, 0.024]],
    0.074, 0.007, mats.gunmetalDark,
  )
  chassis.position.set(0, 0.012, -0.08)
  g.add(chassis)

  // 哑光碳纤托腮护片 + 左侧高压电容充能格
  const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.03, 0.19), mats.polymerKnurl)
  cheek.position.set(0, 0.044, 0.08)
  g.add(cheek)

  const capFrame = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.03, 0.22), mats.gunmetalSlate)
  capFrame.position.set(-0.038, 0.022, -0.14)
  g.add(capFrame)

  const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  for (let i = 0; i < 4; i++) {
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.014, 0.034), coreMat)
    cell.position.set(-0.044, 0.022, -0.075 - i * 0.045)
    g.add(cell)
  }

  // 双并行车削钛合金磁轨（中间留出真实开放电离通道）
  for (const sx of [-0.03, 0.03]) {
    const rail = extrudedProfile(
      [[0, -0.016], [0.64, -0.01], [0.66, 0.016], [0, 0.02]],
      0.015, 0.0028, mats.titaniumBarrel,
    )
    rail.position.set(sx, 0.026, -0.58)
    g.add(rail)

    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.072), mats.gunmetalSlate)
    claw.position.set(sx * 1.15, 0.026, -0.89)
    claw.rotation.y = sx > 0 ? -0.16 : 0.16
    g.add(claw)
  }

  // 5 组抛光紫铜电磁加速线圈环（配暗钢绝缘垫环）
  for (let i = 0; i < 5; i++) {
    const cz = -0.34 - i * 0.115
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.0085, 10, 20), mats.copperCoil)
    coil.position.set(0, 0.026, cz)
    g.add(coil)
  }

  const coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.62, 10), coreMat)
  coreRod.rotation.x = Math.PI / 2
  coreRod.position.set(0, 0.026, -0.58)
  g.add(coreRod)
  const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.42), mats.gunmetalDark)
  underRail.position.set(0, -0.016, -0.46)
  g.add(underRail)

  // 多级车削精密狙击光学瞄准镜（黑钛镜筒 + 紫铜弹道旋钮 + 蓝膜物镜）
  const scope = latheBarrel(
    [
      [0.021, 0],
      [0.023, 0.06],
      [0.016, 0.08],
      [0.016, 0.19],
      [0.026, 0.23],
      [0.027, 0.3],
      [0.023, 0.31],
      [0.019, 0.31],
      [0.019, 0.26],
    ],
    mats.gunmetalDark,
    22,
  )
  scope.position.set(0, 0.106, 0.04)
  g.add(scope)

  for (const sz of [-0.04, -0.14]) {
    const mountRing = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0045, 8, 18), mats.gunmetalSlate)
    mountRing.position.set(0, 0.106, sz)
    const mountStem = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.018), mats.gunmetalDark)
    mountStem.position.set(0, 0.08, sz)
    g.add(mountRing, mountStem)
  }
  const topTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 12), mats.copperCoil)
  topTurret.position.set(0, 0.129, -0.09)
  const sideTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 12), mats.copperCoil)
  sideTurret.rotation.z = Math.PI / 2
  sideTurret.position.set(-0.023, 0.106, -0.09)
  g.add(topTurret, sideTurret)

  const lensRear = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), mats.opticGlass)
  lensRear.position.set(0, 0.106, 0.042)
  g.add(lensRear)

  g.add(buildPistolGrip(mats, -0.026, 0.04))

  return { group: g, coreMat }
}

export interface EnemyRig {
  group: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  headMesh: THREE.Mesh
  visorMesh: THREE.Mesh
  haloRing: THREE.Mesh | null
  flashMats: THREE.MeshStandardMaterial[]
}

/** 构建高精度多关节机械战兵（告别方块火柴人！） */
export function buildEnemyRig(kind: EnemyKind, mats: RedlineMaterials): EnemyRig {
  const spec = ENEMY_SPECS[kind]
  const s = kind === "boss" ? 1.56 : kind === "juggernaut" ? 1.2 : 1.0
  const g = new THREE.Group()

  const armorMat = new THREE.MeshStandardMaterial({
    color: spec.armorHex,
    normalMap: mats.enemyArmorNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughnessMap: mats.enemyArmorRough,
    roughness: 0.8,
    metalness: 0.72,
    envMapIntensity: 1.2,
  })
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: kind === "striker" ? 0xdce4ee : kind === "rusher" ? 0x422d24 : kind === "boss" ? 0x282c38 : 0x474f5e,
    roughness: 0.38,
    metalness: 0.34,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  })
  const jointMat = mats.darkSteelTrim

  // —— 1) 多关节双腿（大腿甲 + 球形膝盖 + 胫甲 + 战靴） ——
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group()
    leg.position.set(side * 0.19 * s, 0.78 * s, 0)

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.112 * s, 0.088 * s, 0.38 * s, 8), ceramicMat)
    thigh.position.y = -0.19 * s
    thigh.castShadow = true
    leg.add(thigh)

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.095 * s, 10, 8), jointMat)
    knee.position.set(0, -0.39 * s, 0.03 * s)
    leg.add(knee)

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * s, 0.072 * s, 0.38 * s, 8), armorMat)
    shin.position.set(0, -0.58 * s, -0.02 * s)
    shin.castShadow = true
    leg.add(shin)

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17 * s, 0.11 * s, 0.31 * s), jointMat)
    boot.position.set(0, -0.73 * s, 0.05 * s)
    leg.add(boot)
    return leg
  }
  const legL = makeLeg(-1)
  const legR = makeLeg(1)
  g.add(legL, legR)

  // —— 2) 盆骨 + 战术侧裙甲 + 收腰 + V 形倒梯形胸甲 + 背部能源舱 ——
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.18 * s, 0.2 * s, 8), jointMat)
  pelvis.position.y = 0.84 * s
  g.add(pelvis)
  for (const side of [-1, 1]) {
    const hipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.22 * s, 0.28 * s), armorMat)
    hipPlate.position.set(side * 0.27 * s, 0.82 * s, 0)
    hipPlate.rotation.z = -side * 0.16
    g.add(hipPlate)
  }

  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.21 * s, 0.18 * s, 0.24 * s, 8), jointMat)
  abdomen.position.y = 1.02 * s
  g.add(abdomen)

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.37 * s, 0.24 * s, 0.48 * s, 6), ceramicMat)
  chest.scale.set(1.12, 1, 0.72)
  chest.position.y = 1.32 * s
  chest.castShadow = true
  g.add(chest)

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.28 * s, 0.12 * s), armorMat)
  chestPlate.position.set(0, 1.34 * s, 0.2 * s)
  g.add(chestPlate)
  const sternum = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.08 * s, 0.08 * s, 6), glowMat)
  sternum.rotation.x = Math.PI / 2
  sternum.position.set(0, 1.35 * s, 0.26 * s)
  g.add(sternum)

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.44 * s, 0.22 * s), armorMat)
  pack.position.set(0, 1.34 * s, -0.24 * s)
  pack.castShadow = true
  g.add(pack)
  const packVent = new THREE.Mesh(new THREE.BoxGeometry(0.26 * s, 0.12 * s, 0.04 * s), glowMat)
  packVent.position.set(0, 1.38 * s, -0.36 * s)
  g.add(packVent)

  // —— 3) 弧面肩甲 + 关节双臂 + 兵种专属枪械/防爆盾 ——
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.195 * s, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
      kind === "boss" ? glowMat : armorMat,
    )
    pauldron.position.set(side * 0.43 * s, 1.48 * s, 0)
    pauldron.rotation.z = -side * 0.45
    pauldron.castShadow = true
    g.add(pauldron)

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.072 * s, 0.34 * s, 8), jointMat)
    upperArm.position.set(side * 0.45 * s, 1.28 * s, 0.05 * s)
    upperArm.rotation.x = -0.35
    g.add(upperArm)

    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * s, 0.068 * s, 0.32 * s, 8), armorMat)
    foreArm.position.set(side * 0.42 * s, 1.14 * s, 0.25 * s)
    foreArm.rotation.x = Math.PI * 0.42
    g.add(foreArm)
  }

  const wepLen = kind === "marksman" ? 1.18 * s : kind === "boss" ? 1.05 * s : 0.78 * s
  const wepRec = new THREE.Mesh(new THREE.BoxGeometry(0.11 * s, 0.14 * s, wepLen * 0.56), jointMat)
  wepRec.position.set(0.42 * s, 1.15 * s, 0.4 * s)
  const wepBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * s, 0.044 * s, wepLen * 0.55, 8), mats.gunmetalSlate)
  wepBarrel.rotation.x = Math.PI / 2
  wepBarrel.position.set(0.42 * s, 1.17 * s, 0.4 * s + wepLen * 0.46)
  const wepMag = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.22 * s, 0.09 * s), armorMat)
  wepMag.position.set(0.42 * s, 1.02 * s, 0.44 * s)
  const wepTip = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.12 * s, 8), glowMat)
  wepTip.rotation.x = Math.PI / 2
  wepTip.position.set(0.42 * s, 1.17 * s, 0.4 * s + wepLen * 0.75)
  g.add(wepRec, wepBarrel, wepMag, wepTip)

  if (kind === "rusher") {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.075 * s, 0.76 * s, 4), glowMat)
    blade.rotation.x = Math.PI / 2
    blade.position.set(-0.44 * s, 1.14 * s, 0.64 * s)
    g.add(blade)
  } else if (kind === "juggernaut") {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 1.3 * s, 0.09 * s), armorMat)
    shield.position.set(-0.46 * s, 1.05 * s, 0.42 * s)
    shield.rotation.y = 0.25
    shield.castShadow = true
    g.add(shield)
    const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.84 * s, 0.09 * s, 0.11 * s), glowMat)
    shieldRim.position.set(-0.46 * s, 1.66 * s, 0.42 * s)
    shieldRim.rotation.y = 0.25
    g.add(shieldRim)
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.16 * s, 0.11 * s), mats.opticGlass)
    slit.position.set(-0.46 * s, 1.44 * s, 0.42 * s)
    slit.rotation.y = 0.25
    g.add(slit)
  }

  // —— 4) 雕刻战术头盔（眉檐 + 下颚护甲 + 弧面高辨识发光护目镜） ——
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.11 * s, 0.14 * s, 8), jointMat)
  neck.position.y = spec.headOffsetY - 0.18 * s
  g.add(neck)

  const headGeo = kind === "boss"
    ? new THREE.OctahedronGeometry(0.26 * s, 1)
    : new THREE.DodecahedronGeometry(0.22 * s, 0)
  const headMesh = new THREE.Mesh(headGeo, armorMat)
  headMesh.scale.set(0.95, 1.04, 1.15)
  headMesh.position.set(0, spec.headOffsetY, 0.02 * s)
  headMesh.castShadow = true
  g.add(headMesh)

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.06 * s, 0.2 * s), ceramicMat)
  brow.position.set(0, spec.headOffsetY + 0.1 * s, 0.16 * s)
  brow.rotation.x = 0.18
  g.add(brow)
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.26 * s, 0.09 * s, 0.16 * s), jointMat)
  chin.position.set(0, spec.headOffsetY - 0.1 * s, 0.14 * s)
  g.add(chin)

  const visorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.218 * s, 0.218 * s, 0.088 * s, 14, 1, true, -0.95, 1.9),
    new THREE.MeshBasicMaterial({ color: spec.accentHex, side: THREE.DoubleSide }),
  )
  visorMesh.position.set(0, spec.headOffsetY + 0.015 * s, 0.04 * s)
  g.add(visorMesh)

  let haloRing: THREE.Mesh | null = null
  if (kind === "striker" || kind === "marksman") {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.016 * s, 0.28 * s, 6), jointMat)
    ant.position.set(0.18 * s, spec.headOffsetY + 0.18 * s, -0.04 * s)
    ant.rotation.z = -0.2
    g.add(ant)
  } else if (kind === "boss") {
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.26 * s, 0.36 * s), armorMat)
      pod.position.set(side * 0.56 * s, 1.72 * s, -0.08 * s)
      g.add(pod)
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06 * s, 0.34 * s, 6), glowMat)
      horn.position.set(side * 0.16 * s, spec.headOffsetY + 0.26 * s, 0.02 * s)
      horn.rotation.z = -side * 0.38
      g.add(horn)
    }
    haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.88 * s, 0.045 * s, 8, 28), glowMat)
    haloRing.position.set(0, 1.56 * s, -0.45 * s)
    g.add(haloRing)
  }

  return {
    group: g,
    legL,
    legR,
    headMesh,
    visorMesh,
    haloRing,
    flashMats: [armorMat, ceramicMat],
  }
}
