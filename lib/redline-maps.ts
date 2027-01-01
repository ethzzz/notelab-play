// 《赤线突击》3 张手工立体 3D 战术竞技场（含二层制高点、弹射跳板、爆破油桶）与程序化建筑/枪械贴图
// 美术基调：镜之边缘 × 控制 风格的明朗粗野主义日光建筑（清水混凝土 / 陶瓷白墙 / 鲜红战术引导线 / 拉丝枪钢）。

import * as THREE from "three"
import type { ArenaMapDef, MapId } from "./redline-types"

export const ARENA_MAPS: Record<MapId, ArenaMapDef> = {
  atrium: {
    id: "atrium",
    code: "01",
    name: "采光中庭",
    subtitle: "日光清水混凝土大厅 · 双侧二层制高点、跳板与爆破油桶",
    halfW: 24,
    halfD: 26,
    wallH: 10.2,
    skyTop: 0x2d5894,
    skyHorizon: 0xd0dce8,
    fogColor: 0xc9d5e2,
    fogDensity: 0.0105,
    sunColor: 0xfff0d0,
    sunPos: [20, 34, 14],
    accentColor: 0xdc2626,
    playerSpawn: [0, 0, 18],
    enemySpawns: [
      [-16, 0, -18],
      [0, 0, -20],
      [16, 0, -18],
      [-18, 0, -2],
      [18, 0, -2],
      [-10, 0, -10],
      [10, 0, -10],
    ],
    blocks: [
      // 中央主纪念碑低台与核心红墩
      { x: 0, y: 0, z: -2, w: 6.5, h: 1.0, d: 6.5, material: "concrete", walkable: true },
      { x: 0, y: 1.0, z: -2, w: 2.2, h: 1.35, d: 2.2, material: "red" },
      // 四根高大粗野主义采光立柱
      { x: -10.5, y: 0, z: -10, w: 2.4, h: 9.8, d: 2.4, material: "pillar" },
      { x: 10.5, y: 0, z: -10, w: 2.4, h: 9.8, d: 2.4, material: "pillar" },
      { x: -10.5, y: 0, z: 7, w: 2.4, h: 9.8, d: 2.4, material: "pillar" },
      { x: 10.5, y: 0, z: 7, w: 2.4, h: 9.8, d: 2.4, material: "pillar" },
      // 东西双侧二层制高点狙击走廊（踩跳板一键登顶！）
      { x: -19.5, y: 0, z: -3, w: 7.5, h: 3.4, d: 13.5, material: "concrete", walkable: true },
      { x: -15.9, y: 3.4, z: -3, w: 0.45, h: 0.95, d: 11.2, material: "red" },
      { x: 19.5, y: 0, z: -3, w: 7.5, h: 3.4, d: 13.5, material: "concrete", walkable: true },
      { x: 15.9, y: 3.4, z: -3, w: 0.45, h: 0.95, d: 11.2, material: "red" },
      // 前场低矮战术护墙（可露头卡位）
      { x: -5.5, y: 0, z: 10.5, w: 4.2, h: 1.25, d: 0.85, material: "white", walkable: true },
      { x: 5.5, y: 0, z: 10.5, w: 4.2, h: 1.25, d: 0.85, material: "white", walkable: true },
      // 侧翼战术箱
      { x: -17.5, y: 0, z: 11, w: 2.6, h: 1.2, d: 2.6, material: "crate", walkable: true },
      { x: 17.5, y: 0, z: 11, w: 2.6, h: 1.2, d: 2.6, material: "crate", walkable: true },
      // 后场红线掩体与高台
      { x: -7.5, y: 0, z: -15.5, w: 5.2, h: 1.3, d: 1.1, material: "red", walkable: true },
      { x: 7.5, y: 0, z: -15.5, w: 5.2, h: 1.3, d: 1.1, material: "red", walkable: true },
      { x: 0, y: 0, z: -18.5, w: 6.0, h: 1.1, d: 3.4, material: "steel", walkable: true },
    ],
    jumpPads: [
      { x: -13.5, y: 0, z: 11.5, vx: -5.2, vy: 14.5, vz: -9.5 },
      { x: 13.5, y: 0, z: 11.5, vx: 5.2, vy: 14.5, vz: -9.5 },
    ],
    barrels: [
      { x: -6.8, y: 0, z: -8.5 },
      { x: 6.8, y: 0, z: -8.5 },
      { x: 0, y: 0, z: -13.2 },
      { x: -12.6, y: 0, z: -1.5 },
      { x: 12.6, y: 0, z: -1.5 },
    ],
  },

  skybridge: {
    id: "skybridge",
    code: "02",
    name: "落日栈桥",
    subtitle: "高空货运甲板 · 双层集装箱高台、长视距与连锁油桶阵",
    halfW: 22,
    halfD: 30,
    wallH: 4.5,
    skyTop: 0x24365b,
    skyHorizon: 0xf29f66,
    fogColor: 0xe2ad84,
    fogDensity: 0.0095,
    sunColor: 0xffc894,
    sunPos: [-24, 22, -28],
    accentColor: 0xea580c,
    playerSpawn: [0, 0, 22],
    enemySpawns: [
      [-14, 0, -22],
      [0, 0, -24],
      [14, 0, -22],
      [-15, 0, -6],
      [15, 0, -6],
      [-14, 0, 6],
      [14, 0, 6],
    ],
    blocks: [
      // 左右双集装箱制高点（顶部可行走！）
      { x: -11, y: 0, z: -12, w: 3.8, h: 3.1, d: 8.6, material: "red", walkable: true },
      { x: 11, y: 0, z: -12, w: 3.8, h: 3.1, d: 8.6, material: "steel", walkable: true },
      // 中路交错掩体箱
      { x: -4.2, y: 0, z: -2, w: 3.2, h: 1.35, d: 2.2, material: "crate", walkable: true },
      { x: 4.2, y: 0, z: 3, w: 3.2, h: 1.35, d: 2.2, material: "crate", walkable: true },
      { x: 0, y: 0, z: -11, w: 5.2, h: 1.25, d: 1.2, material: "white", walkable: true },
      // 近端工业龙门墩
      { x: -12, y: 0, z: 12, w: 3.2, h: 3.1, d: 3.2, material: "pillar", walkable: true },
      { x: 12, y: 0, z: 12, w: 3.2, h: 3.1, d: 3.2, material: "pillar", walkable: true },
      { x: 0, y: 0, z: 14, w: 5.6, h: 1.2, d: 1.0, material: "red", walkable: true },
      // 远端高台
      { x: -14, y: 0, z: -22, w: 4.4, h: 1.2, d: 4.4, material: "steel", walkable: true },
      { x: 14, y: 0, z: -22, w: 4.4, h: 1.2, d: 4.4, material: "steel", walkable: true },
    ],
    jumpPads: [
      { x: -11, y: 0, z: 4, vx: 0, vy: 14.2, vz: -11 },
      { x: 11, y: 0, z: 4, vx: 0, vy: 14.2, vz: -11 },
      { x: 0, y: 0, z: 18, vx: 0, vy: 13.5, vz: -10 },
    ],
    barrels: [
      { x: -6.2, y: 0, z: -12 },
      { x: 6.2, y: 0, z: -12 },
      { x: 0, y: 0, z: -5.5 },
      { x: -7.5, y: 0, z: 6.5 },
      { x: 7.5, y: 0, z: 6.5 },
    ],
  },

  vault: {
    id: "vault",
    code: "03",
    name: "赤核禁室",
    subtitle: "封闭反应炉环廊 · 高压绕柱近战、跳板越顶与密集爆破桶",
    halfW: 23,
    halfD: 23,
    wallH: 10.5,
    skyTop: 0x131822,
    skyHorizon: 0x38282f,
    fogColor: 0x221e26,
    fogDensity: 0.0145,
    sunColor: 0xffd2a8,
    sunPos: [10, 26, 8],
    accentColor: 0xe11d48,
    playerSpawn: [0, 0, 17],
    enemySpawns: [
      [-16, 0, -16],
      [16, 0, -16],
      [0, 0, -18],
      [-18, 0, 0],
      [18, 0, 0],
      [-15, 0, 13],
      [15, 0, 13],
    ],
    blocks: [
      // 中央巨型赤核立柱
      { x: 0, y: 0, z: 0, w: 4.4, h: 10.2, d: 4.4, material: "pillar" },
      { x: 0, y: 0, z: 0, w: 5.6, h: 1.1, d: 5.6, material: "red", walkable: true },
      // 四角环形防爆掩体墙与二层观察台
      { x: -10, y: 0, z: -10, w: 5.5, h: 2.8, d: 3.0, material: "steel", walkable: true },
      { x: 10, y: 0, z: -10, w: 5.5, h: 2.8, d: 3.0, material: "steel", walkable: true },
      { x: -10, y: 0, z: 10, w: 5.5, h: 1.35, d: 1.2, material: "white", walkable: true },
      { x: 10, y: 0, z: 10, w: 5.5, h: 1.35, d: 1.2, material: "white", walkable: true },
      // 东西侧防爆板与箱体
      { x: -13, y: 0, z: 0, w: 1.3, h: 2.6, d: 6.4, material: "red" },
      { x: 13, y: 0, z: 0, w: 1.3, h: 2.6, d: 6.4, material: "red" },
      { x: -5.5, y: 0, z: -14, w: 2.6, h: 1.25, d: 2.6, material: "crate", walkable: true },
      { x: 5.5, y: 0, z: -14, w: 2.6, h: 1.25, d: 2.6, material: "crate", walkable: true },
    ],
    jumpPads: [
      { x: -15.5, y: 0, z: 6, vx: 5.5, vy: 13.8, vz: -10 },
      { x: 15.5, y: 0, z: 6, vx: -5.5, vy: 13.8, vz: -10 },
    ],
    barrels: [
      { x: -6.2, y: 0, z: -5.8 },
      { x: 6.2, y: 0, z: -5.8 },
      { x: -7.5, y: 0, z: 4.5 },
      { x: 7.5, y: 0, z: 4.5 },
      { x: 0, y: 0, z: -14.8 },
    ],
  },
}

export const MAP_ORDER: MapId[] = ["atrium", "skybridge", "vault"]

/** 生成精细清水混凝土瓷砖纹理（带骨料颗粒、伸缩缝与模板螺栓孔） */
export function makeConcreteTexture(dark = false): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 512
  c.height = 512
  const g = c.getContext("2d")!

  g.fillStyle = dark ? "#2a2f38" : "#c5cdd6"
  g.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 3600; i++) {
    const x = (i * 97) % 512
    const y = ((i * 193) + Math.floor(i / 5) * 13) % 512
    const v = i % 3 === 0 ? (dark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.2)") : (dark ? "rgba(0,0,0,0.2)" : "rgba(30,41,59,0.07)")
    g.fillStyle = v
    g.fillRect(x, y, 2 + (i % 3), 2 + (i % 2))
  }

  g.strokeStyle = dark ? "rgba(0,0,0,0.48)" : "rgba(51,65,85,0.26)"
  g.lineWidth = 3
  g.strokeRect(1.5, 1.5, 509, 509)
  g.beginPath()
  g.moveTo(256, 0); g.lineTo(256, 512)
  g.moveTo(0, 256); g.lineTo(512, 256)
  g.stroke()

  g.fillStyle = dark ? "rgba(0,0,0,0.44)" : "rgba(51,65,85,0.32)"
  const holes = [48, 208, 304, 464]
  for (const hx of holes) {
    for (const hy of holes) {
      g.beginPath()
      g.arc(hx, hy, 4.2, 0, Math.PI * 2)
      g.fill()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 生成工业金属/警戒纹材质纹理 */
export function makePanelTexture(baseHex: string, stripeHex?: string): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!

  g.fillStyle = baseHex
  g.fillRect(0, 0, 256, 256)

  g.fillStyle = "rgba(255,255,255,0.045)"
  for (let y = 0; y < 256; y += 6) {
    g.fillRect(0, y, 256, 2)
  }

  g.strokeStyle = "rgba(0,0,0,0.28)"
  g.lineWidth = 4
  g.strokeRect(2, 2, 252, 252)

  if (stripeHex) {
    g.fillStyle = stripeHex
    g.fillRect(0, 206, 256, 22)
    g.fillStyle = "rgba(0,0,0,0.22)"
    for (let x = -256; x < 512; x += 28) {
      g.beginPath()
      g.moveTo(x, 206)
      g.lineTo(x + 14, 206)
      g.lineTo(x + 4, 228)
      g.lineTo(x - 10, 228)
      g.closePath()
      g.fill()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 程序化拉丝枪钢 + 战术散热槽贴图（让第一人称武器告别纯色塑料感） */
export function makeGunmetalTexture(baseHex = "#242933", accentHex = "#dc2626"): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!

  g.fillStyle = baseHex
  g.fillRect(0, 0, 256, 256)

  // 水平拉丝金属纹理
  for (let i = 0; i < 650; i++) {
    const y = (i * 41) % 256
    const x = (i * 73) % 220
    const len = 18 + (i % 48)
    g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.16)"
    g.fillRect(x, y, len, 1.5)
  }

  // 机匣机加工拼缝与螺栓
  g.strokeStyle = "rgba(0,0,0,0.52)"
  g.lineWidth = 2.5
  g.strokeRect(8, 8, 240, 240)
  g.beginPath()
  g.moveTo(8, 128); g.lineTo(248, 128)
  g.stroke()

  // 战术色标微带
  g.fillStyle = accentHex
  g.fillRect(14, 118, 92, 7)

  // 散热孔阵列
  g.fillStyle = "rgba(8, 10, 14, 0.78)"
  for (let i = 0; i < 5; i++) {
    g.fillRect(128 + i * 22, 42, 13, 32)
  }

  // 棱角高光磨白
  g.strokeStyle = "rgba(226, 232, 240, 0.16)"
  g.lineWidth = 1.5
  g.strokeRect(10, 10, 236, 236)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 爆破油桶红黑高危警戒贴图 */
export function makeBarrelTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!

  g.fillStyle = "#b91c1c"
  g.fillRect(0, 0, 256, 256)

  // 上下暗钢箍带
  g.fillStyle = "#27272a"
  g.fillRect(0, 18, 256, 22)
  g.fillRect(0, 216, 256, 22)

  // 中央黄黑斜纹高爆警示带
  g.fillStyle = "#facc15"
  g.fillRect(0, 102, 256, 52)
  g.fillStyle = "#18181b"
  for (let x = -256; x < 512; x += 36) {
    g.beginPath()
    g.moveTo(x, 102)
    g.lineTo(x + 18, 102)
    g.lineTo(x + 4, 154)
    g.lineTo(x - 14, 154)
    g.closePath()
    g.fill()
  }

  // 轻微工业划痕
  g.fillStyle = "rgba(255,255,255,0.08)"
  for (let i = 0; i < 180; i++) {
    g.fillRect((i * 53) % 256, (i * 89) % 256, 12, 1.5)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
