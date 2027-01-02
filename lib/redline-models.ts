// 《赤线突击》高精度 3D 模型工厂（零方块化！）
// - 三把第一人称 3D 武器：倒角 ExtrudeGeometry CNC 机匣、LatheGeometry 阶梯车削枪管与狙击镜、
//   面向视角的左侧机加工镂空槽 / 侧挂 12 号铜底霰弹 / 5 组紫铜加速线圈、透光全息镀膜镜片，
//   以及双手碳纤装甲战术手套握持结构；
// - 五类机械战兵：多关节双腿、倒梯形胸甲、背部能源舱、弧面肩甲、战术面甲头盔与兵种专属长枪/防爆盾/能量刃/首领双肩导弹巢。

import * as THREE from "three"
import type { RedlineMaterials } from "./redline-textures"
import { ENEMY_SPECS, type EnemyKind } from "./redline-types"

/** 将 2D 侧视轮廓（px=前向 -Z，py=高度）拉伸为带精密金属倒角的 3D 零件，居中于 X 轴 */
function extrudedProfile(
  pts: Array<[number, number]>,
  width: number,
  bevel = 0.006,
  mat: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape()
  pts.forEach(([px, py], i) => {
    if (i === 0) shape.moveTo(px, py)
    else shape.lineTo(px, py)
  })
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, width - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 8,
  })
  // 默认沿 +Z 拉伸，绕 Y 旋转 +90° 使 +px 映射到 -Z（向前指向枪口），拉伸深度居中于 X 轴
  geo.center()
  geo.rotateY(Math.PI / 2)
  return new THREE.Mesh(geo, mat)
}

/** 用旋转截面 LatheGeometry 生成车削阶梯枪管 / 制退器 / 狙击镜筒（+z 沿 -Z 指向前方） */
function latheBarrel(profile: Array<[number, number]>, mat: THREE.Material, segments = 20): THREE.Mesh {
  const pts = profile.map(([r, z]) => new THREE.Vector2(r, z))
  const geo = new THREE.LatheGeometry(pts, segments)
  geo.rotateX(-Math.PI / 2)
  return new THREE.Mesh(geo, mat)
}

/** 构造左手碳纤装甲战术手套与小臂（托握护木/泵动护木，消除武器悬空感） */
function buildSupportHand(mats: RedlineMaterials, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group()
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.36, 12), mats.gloveLeather)
  arm.rotation.set(Math.PI * 0.38, 0, -Math.PI * 0.26)
  arm.position.set(-0.13, -0.14, 0.14)
  g.add(arm)

  // 碳纤维小臂护甲环 + 红色战术扣带
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.045, 0.085, 12), mats.gloveCarbon)
  cuff.rotation.copy(arm.rotation)
  cuff.position.set(-0.075, -0.082, 0.075)
  g.add(cuff)
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.016, 12), mats.accentCrimson)
  strap.rotation.copy(arm.rotation)
  strap.position.set(-0.056, -0.062, 0.054)
  g.add(strap)

  // 手掌与碳纤指节护块
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.044, 0.084), mats.gloveLeather)
  palm.position.set(-0.008, -0.022, 0)
  g.add(palm)
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.016, 0.04), mats.gloveCarbon)
  knuckle.position.set(-0.008, 0.004, -0.018)
  g.add(knuckle)

  // 拇指斜压护木左侧 + 四指弯扣护木下缘
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.044, 4, 8), mats.gloveLeather)
  thumb.rotation.set(Math.PI * 0.42, 0, -0.35)
  thumb.position.set(-0.036, 0.012, -0.024)
  g.add(thumb)

  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.034, 4, 6), mats.gloveLeather)
    f.rotation.z = Math.PI / 2
    f.position.set(0.024, -0.012 + i * 0.004, 0.024 - i * 0.018)
    g.add(f)
  }
  g.position.set(x, y, z)
  return g
}

/** 构造武器后方握把、扳机护圈与右手战术手套 */
function buildPistolGripAndHand(mats: RedlineMaterials, y: number, z: number): THREE.Group {
  const g = new THREE.Group()

  // 倾斜滚花战术手枪握把
  const grip = extrudedProfile(
    [[-0.026, 0], [0.026, 0], [0.008, -0.135], [-0.044, -0.135]],
    0.042, 0.005, mats.polymerKnurl,
  )
  grip.position.set(0, -0.068, 0.015)
  g.add(grip)

  // 扳机护圈与金属扳机
  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.065), mats.gunmetalDark)
  guardBottom.position.set(0, -0.045, -0.04)
  g.add(guardBottom)
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.01), mats.titaniumBarrel)
  trigger.rotation.x = 0.28
  trigger.position.set(0, -0.022, -0.042)
  g.add(trigger)

  // 右手装甲手套与小臂（斜向右下延伸出画面）
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.066, 0.068), mats.gloveLeather)
  rPalm.position.set(0.006, -0.072, 0.022)
  g.add(rPalm)
  const rKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.036, 0.018), mats.gloveCarbon)
  rKnuckle.position.set(0.006, -0.066, -0.014)
  g.add(rKnuckle)
  const rWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.24, 12), mats.gloveCarbon)
  rWrist.rotation.set(Math.PI * 0.42, 0, Math.PI * 0.14)
  rWrist.position.set(0.045, -0.14, 0.13)
  g.add(rWrist)

  g.position.set(0, y, z)
  return g
}

export interface RifleViewmodelRig {
  group: THREE.Group
  boltMesh: THREE.Mesh
  ammoLedMat: THREE.MeshBasicMaterial
}

/** 武器 1：MK-4 脉冲突击步枪（CNC 倒角上下机匣、左侧快拆拉柄与减重槽、透光全息镜、车削三叉消焰器与双手装甲握持） */
export function buildViewmodelRifle(mats: RedlineMaterials): RifleViewmodelRig {
  const g = new THREE.Group()

  // 1) 倒角上机匣与下机匣（ExtrudeGeometry）
  const upper = extrudedProfile(
    [[-0.26, 0.01], [0.23, 0.01], [0.25, 0.066], [0.16, 0.078], [-0.24, 0.078], [-0.28, 0.05]],
    0.072, 0.007, mats.gunmetalDark,
  )
  upper.position.set(0, 0.028, -0.1)
  g.add(upper)

  const lower = extrudedProfile(
    [[-0.23, -0.042], [0.13, -0.042], [0.16, 0.012], [-0.24, 0.012]],
    0.066, 0.005, mats.gunmetalSlate,
  )
  lower.position.set(0, -0.016, -0.06)
  g.add(lower)

  // 后方战术伸缩枪托腮垫（锚定视角后缘）
  const stock = extrudedProfile(
    [[-0.18, -0.036], [0.02, -0.01], [0.02, 0.054], [-0.18, 0.046]],
    0.056, 0.007, mats.polymerKnurl,
  )
  stock.position.set(0, 0.015, 0.23)
  g.add(stock)

  // 鲜红烤漆侧翼装饰板 + 左侧 CNC 镂空凹槽 & 内六角固定销（面向视角核心细节！）
  const trim = extrudedProfile(
    [[-0.13, 0], [0.17, 0], [0.2, 0.018], [-0.1, 0.018]],
    0.077, 0.003, mats.accentCrimson,
  )
  trim.position.set(0, 0.022, -0.14)
  g.add(trim)

  // 左侧机匣减重凹窗 + 双固定销钉
  const leftRecess = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.16), mats.gunmetalRecess)
  leftRecess.position.set(-0.035, 0.046, -0.16)
  g.add(leftRecess)
  for (const pz of [-0.02, -0.22]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.074, 10), mats.titaniumBarrel)
    pin.rotation.z = Math.PI / 2
    pin.position.set(0, -0.012, pz)
    g.add(pin)
  }

  // 2) 可随开火高频往复后坐的银钢枪机拉柄（左右联动：右侧抛壳窗枪机 + 左侧战术快拉柄！）
  const boltGroup = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.02, 0.09), mats.titaniumBarrel)
  boltGroup.position.set(0, 0.042, -0.12)
  const chargeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.036, 10), mats.titaniumBarrel)
  chargeHandle.rotation.z = Math.PI / 2
  chargeHandle.position.set(-0.052, 0.004, -0.015)
  boltGroup.add(chargeHandle)
  g.add(boltGroup)

  // 3) 八边形 M-LOK 镂空散热护木 + 左侧 4 个散热开槽 + 导气箍
  const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 8), mats.gunmetalSlate)
  handguard.rotation.x = Math.PI / 2
  handguard.rotation.z = Math.PI / 8
  handguard.position.set(0, 0.024, -0.44)
  g.add(handguard)

  // 左侧散热开槽与导轨贴片
  for (let i = 0; i < 4; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.013, 0.048), mats.gunmetalRecess)
    slot.position.set(-0.035, 0.025, -0.32 - i * 0.072)
    g.add(slot)
  }
  const railCover = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.16), mats.polymerKnurl)
  railCover.position.set(-0.036, 0.004, -0.44)
  g.add(railCover)

  // 顶部 13 齿皮卡汀尼导轨（横跨机匣与护木，捕获顶部金属高光！）
  for (let i = 0; i < 13; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.011, 0.022), i % 2 === 0 ? mats.gunmetalSlate : mats.gunmetalDark)
    lug.position.set(0, 0.072, 0.06 - i * 0.046)
    g.add(lug)
  }

  // 4) 精密车削钛合金枪管 + 中空三叉制退器（LatheGeometry 含膛口内壁）
  const barrel = latheBarrel(
    [
      [0.015, 0],
      [0.016, 0.15],
      [0.022, 0.16],
      [0.022, 0.2],
      [0.014, 0.21],
      [0.014, 0.24],
      [0.023, 0.25],
      [0.023, 0.31],
      [0.018, 0.32],
      [0.011, 0.32],
      [0.011, 0.27],
    ],
    mats.titaniumBarrel,
    20,
  )
  barrel.position.set(0, 0.026, -0.52)
  g.add(barrel)

  // 折叠前准星（带高亮琥珀氚点）
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.034, 0.024), mats.gunmetalDark)
  frontSight.position.set(0, 0.078, -0.58)
  g.add(frontSight)
  const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
  frontDot.position.set(0, 0.095, -0.58)
  g.add(frontDot)

  // 5) 弧形战术弹匣（带侧面加强筋）+ 倾斜前握把
  const mag = extrudedProfile(
    [[-0.03, 0], [0.034, 0], [0.052, -0.17], [-0.012, -0.18]],
    0.046, 0.005, mats.polymerKnurl,
  )
  mag.position.set(0, -0.125, -0.2)
  g.add(mag)

  const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.095, 10), mats.polymerKnurl)
  foregrip.rotation.x = -0.28
  foregrip.position.set(0, -0.044, -0.44)
  g.add(foregrip)

  // 6) 真实透光反射全息瞄具（CNC 外罩 + 锁紧螺母 + 镀膜玻璃 + 悬浮橙金准星环点）
  const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.019, 0.118), mats.gunmetalDark)
  opticMount.position.set(0, 0.082, -0.05)
  g.add(opticMount)
  const opticKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 10), mats.titaniumBarrel)
  opticKnob.rotation.z = Math.PI / 2
  opticKnob.position.set(-0.033, 0.082, -0.05)
  g.add(opticKnob)

  for (const sx of [-0.025, 0.025]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.048, 0.072), mats.gunmetalSlate)
    pillar.position.set(sx, 0.112, -0.05)
    g.add(pillar)
  }
  const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.008, 0.072), mats.gunmetalDark)
  topArch.position.set(0, 0.136, -0.05)
  g.add(topArch)

  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.042), mats.opticGlass)
  lens.position.set(0, 0.112, -0.052)
  g.add(lens)
  const retMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
  const reticleRing = new THREE.Mesh(new THREE.RingGeometry(0.0085, 0.0108, 18), retMat)
  reticleRing.position.set(0, 0.112, -0.05)
  const reticleDot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 10), retMat)
  reticleDot.position.set(0, 0.112, -0.049)
  g.add(reticleRing, reticleDot)

  // 左侧战术激光模块 + 机匣尾端余弹状态 LED 指示条
  const laserBox = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.086), mats.gunmetalDark)
  laserBox.position.set(-0.046, 0.032, -0.5)
  const laserLens = new THREE.Mesh(new THREE.CircleGeometry(0.005, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }))
  laserLens.position.set(-0.046, 0.032, -0.544)
  g.add(laserBox, laserLens)

  const ammoLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 })
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.008), ammoLedMat)
  ledStrip.position.set(0, 0.056, 0.165)
  g.add(ledStrip)

  // 双手战术装甲手套握持
  g.add(buildSupportHand(mats, -0.018, -0.036, -0.44))
  g.add(buildPistolGripAndHand(mats, -0.024, 0.055))

  return { group: g, boltMesh: boltGroup, ammoLedMat }
}

export interface ShotgunViewmodelRig {
  group: THREE.Group
  pumpGroup: THREE.Group
}

/** 武器 2：BREACH-12 破门战斗霰弹（侧挂 4 发黄铜底 12 号弹、穿孔散热枪管套、四齿破门喉缩、鬼环氚点照门与可抽拉泵动护木） */
export function buildViewmodelShotgun(mats: RedlineMaterials): ShotgunViewmodelRig {
  const g = new THREE.Group()

  // 倒角重型 CNC 钢制机匣
  const rec = extrudedProfile(
    [[-0.22, -0.038], [0.22, -0.038], [0.24, 0.046], [0.16, 0.068], [-0.18, 0.068], [-0.24, 0.034]],
    0.082, 0.008, mats.gunmetalDark,
  )
  rec.position.set(0, 0.012, -0.06)
  g.add(rec)

  // 机匣顶部战术短导轨
  for (let i = 0; i < 6; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.009, 0.022), mats.gunmetalSlate)
    lug.position.set(0, 0.066, 0.03 - i * 0.04)
    g.add(lug)
  }

  // 后方战术枪托
  const stock = extrudedProfile(
    [[-0.18, -0.05], [0.02, -0.01], [0.02, 0.045], [-0.18, 0.03]],
    0.058, 0.007, mats.polymerKnurl,
  )
  stock.position.set(0, 0.002, 0.22)
  g.add(stock)

  // 鬼环后照门（带两颗夜光绿氚点，ADS 对正中心！）
  const ghostMount = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.03), mats.gunmetalDark)
  ghostMount.position.set(0, 0.064, 0.08)
  const ghostRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 8, 18), mats.gunmetalSlate)
  ghostRing.position.set(0, 0.082, 0.08)
  g.add(ghostMount, ghostRing)
  const tritMat = new THREE.MeshBasicMaterial({ color: 0x34d399 })
  for (const sx of [-0.016, 0.016]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), tritMat)
    dot.position.set(sx, 0.082, 0.085)
    g.add(dot)
  }

  // 左侧战术备弹架（4 发精细 12 号霰弹：鲜红漆壳 + 抛光黄铜底缘 + 弹架卡扣，直接面向玩家！）
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.168), mats.polymerKnurl)
  saddle.position.set(-0.047, 0.012, -0.055)
  g.add(saddle)
  for (let i = 0; i < 4; i++) {
    const sz = 0.008 - i * 0.038
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.052, 12), mats.accentCrimson)
    hull.position.set(-0.058, 0.018, sz)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0124, 0.0124, 0.017, 12), mats.brassShell)
    rim.position.set(-0.058, -0.014, sz)
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.016), mats.gunmetalDark)
    clip.position.set(-0.054, 0.014, sz)
    g.add(hull, rim, clip)
  }

  // 上方重型霰弹枪管 + 锯齿破门喉缩（LatheGeometry 含空心膛口）
  const barrel = latheBarrel(
    [
      [0.02, 0],
      [0.021, 0.44],
      [0.028, 0.45],
      [0.028, 0.51],
      [0.024, 0.52],
      [0.016, 0.52],
      [0.016, 0.46],
    ],
    mats.titaniumBarrel,
    20,
  )
  barrel.position.set(0, 0.042, -0.24)
  g.add(barrel)

  // 四向锯齿破门枪口突刺
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.007, 0.028), mats.gunmetalSlate)
    prong.position.set(Math.cos(ang) * 0.021, 0.042 + Math.sin(ang) * 0.021, -0.768)
    g.add(prong)
  }

  // 上半弧形散热护罩 + 箍环
  const heatShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0255, 0.0255, 0.34, 14, 1, true, -Math.PI * 0.58, Math.PI * 1.16),
    mats.gunmetalDark,
  )
  heatShield.rotation.x = Math.PI / 2
  heatShield.position.set(0, 0.043, -0.45)
  g.add(heatShield)
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0038, 6, 14), mats.gunmetalSlate)
    rib.position.set(0, 0.042, -0.31 - i * 0.07)
    g.add(rib)
  }

  // 下方管状弹仓 + 前端管箍
  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.49, 14), mats.gunmetalSlate)
  magTube.rotation.x = Math.PI / 2
  magTube.position.set(0, -0.004, -0.48)
  g.add(magTube)
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.068, 0.024), mats.gunmetalDark)
  clamp.position.set(0, 0.02, -0.66)
  g.add(clamp)

  // 前准星（发光橙标）
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.018), mats.gunmetalDark)
  frontPost.position.set(0, 0.07, -0.69)
  g.add(frontPost)
  const frontGlow = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }))
  frontGlow.position.set(0, 0.082, -0.69)
  g.add(frontGlow)

  // 可抽拉泵动护木组（护木 + 托握左手整体随开火前后滑拉！）
  const pumpGroup = new THREE.Group()
  const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.22, 14), mats.accentOrange)
  pumpBody.rotation.x = Math.PI / 2
  pumpGroup.add(pumpBody)
  for (let i = -3; i <= 3; i++) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0036, 6, 14), mats.gunmetalDark)
    groove.position.z = i * 0.028
    pumpGroup.add(groove)
  }
  pumpGroup.add(buildSupportHand(mats, -0.024, -0.034, 0.01))
  pumpGroup.position.set(0, -0.006, -0.45)
  g.add(pumpGroup)

  g.add(buildPistolGripAndHand(mats, -0.022, 0.065))

  return { group: g, pumpGroup }
}

export interface RailgunViewmodelRig {
  group: THREE.Group
  coreMat: THREE.MeshBasicMaterial
}

/** 武器 3：RAIL-7 磁轨狙击（双分叉钛合金导轨、5 组紫铜加速线圈、侧面电容充能格、开放电离芯与多级狙击镜） */
export function buildViewmodelRailgun(mats: RedlineMaterials): RailgunViewmodelRig {
  const g = new THREE.Group()

  // 倒角无托流线枪身
  const chassis = extrudedProfile(
    [[-0.28, -0.045], [0.22, -0.035], [0.28, 0.042], [0.16, 0.074], [-0.22, 0.074], [-0.3, 0.025]],
    0.082, 0.008, mats.gunmetalDark,
  )
  chassis.position.set(0, 0.012, -0.08)
  g.add(chassis)

  // 碳纤托腮护片 + 左侧高压电容充能格（面向视角核心科幻工业细节！）
  const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.034, 0.2), mats.polymerKnurl)
  cheek.position.set(0, 0.046, 0.08)
  g.add(cheek)

  const capFrame = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.034, 0.22), mats.gunmetalSlate)
  capFrame.position.set(-0.042, 0.022, -0.14)
  g.add(capFrame)

  const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  for (let i = 0; i < 4; i++) {
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.034), coreMat)
    cell.position.set(-0.048, 0.022, -0.075 - i * 0.045)
    g.add(cell)
  }

  // 双并行钛合金磁轨（中间留出真实开放电离通道！）
  for (const sx of [-0.032, 0.032]) {
    const rail = extrudedProfile(
      [[0, -0.018], [0.64, -0.012], [0.66, 0.018], [0, 0.022]],
      0.018, 0.003, mats.titaniumBarrel,
    )
    rail.position.set(sx, 0.026, -0.58)
    g.add(rail)

    // 导轨前端斜向稳流爪
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.075), mats.gunmetalSlate)
    claw.position.set(sx * 1.15, 0.026, -0.89)
    claw.rotation.y = sx > 0 ? -0.16 : 0.16
    g.add(claw)
  }

  // 5 组紫铜电磁加速线圈环（中间镂空可见高亮脉冲电离芯！）
  for (let i = 0; i < 5; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0095, 8, 18), mats.copperCoil)
    coil.position.set(0, 0.026, -0.34 - i * 0.115)
    g.add(coil)
  }

  // 中央脉冲电离能源芯 + 底部散热棱排
  const coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.62, 10), coreMat)
  coreRod.rotation.x = Math.PI / 2
  coreRod.position.set(0, 0.026, -0.58)
  g.add(coreRod)
  const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.42), mats.gunmetalDark)
  underRail.position.set(0, -0.016, -0.46)
  g.add(underRail)

  // 多级车削狙击光学瞄准镜（LatheGeometry 含物镜遮光筒凹深 + 紫铜弹道旋钮）
  const scope = latheBarrel(
    [
      [0.022, 0],
      [0.024, 0.06],
      [0.017, 0.08],
      [0.017, 0.19],
      [0.027, 0.23],
      [0.028, 0.3],
      [0.024, 0.31],
      [0.02, 0.31],
      [0.02, 0.26],
    ],
    mats.gunmetalSlate,
    20,
  )
  scope.position.set(0, 0.108, 0.04)
  g.add(scope)

  for (const sz of [-0.04, -0.14]) {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.022), mats.gunmetalDark)
    mount.position.set(0, 0.082, sz)
    g.add(mount)
  }
  const topTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 10), mats.copperCoil)
  topTurret.position.set(0, 0.132, -0.09)
  const sideTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 10), mats.copperCoil)
  sideTurret.rotation.z = Math.PI / 2
  sideTurret.position.set(-0.024, 0.108, -0.09)
  g.add(topTurret, sideTurret)

  const lensRear = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), mats.opticGlass)
  lensRear.position.set(0, 0.108, 0.042)
  g.add(lensRear)

  g.add(buildSupportHand(mats, -0.022, -0.032, -0.4))
  g.add(buildPistolGripAndHand(mats, -0.026, 0.04))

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
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: mats.enemyArmorRough,
    roughness: 0.62,
    metalness: 0.68,
    envMapIntensity: 1.25,
  })
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: kind === "striker" ? 0xe8edf3 : kind === "rusher" ? 0x422d24 : kind === "boss" ? 0x2c303c : 0x474f5e,
    normalMap: mats.enemyArmorNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.38,
    metalness: 0.32,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  })
  const jointMat = mats.darkSteelTrim

  // —— 1) 多关节双腿（大腿甲 + 球形膝盖 + 发光膝灯 + 胫甲 + 战靴） ——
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

  // 胸前护板与发光能源核心
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.28 * s, 0.12 * s), armorMat)
  chestPlate.position.set(0, 1.34 * s, 0.2 * s)
  g.add(chestPlate)
  const sternum = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.08 * s, 0.08 * s, 6), glowMat)
  sternum.rotation.x = Math.PI / 2
  sternum.position.set(0, 1.35 * s, 0.26 * s)
  g.add(sternum)

  // 背部能源反应舱
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.44 * s, 0.22 * s), armorMat)
  pack.position.set(0, 1.34 * s, -0.24 * s)
  pack.castShadow = true
  g.add(pack)
  const packVent = new THREE.Mesh(new THREE.BoxGeometry(0.26 * s, 0.12 * s, 0.04 * s), glowMat)
  packVent.position.set(0, 1.38 * s, -0.36 * s)
  g.add(packVent)

  // —— 3) 弧面肩甲 + 发光肩标 + 关节双臂 + 兵种专属枪械/防爆盾 ——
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

  // 右手精细战术步枪/重型磁轨炮轮廓（机匣 + 枪管 + 弹匣 + 发光枪口）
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

  // 战术头盔眉檐与下颚呼吸面罩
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

  // 兵种头部特征装饰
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
