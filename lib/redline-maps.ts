// 《赤线突击》3 张手工立体 3D 战术竞技场与程序化建筑材质纹理
// 美术基调：镜之边缘 × 控制 风格的明朗粗野主义日光建筑（清水混凝土 / 陶瓷白墙 / 鲜红战术引导线 / 拉丝钢材）。

import * as THREE from "three"
import type { ArenaMapDef, MapId } from "./redline-types"

export const ARENA_MAPS: Record<MapId, ArenaMapDef> = {
  atrium: {
    id: "atrium",
    code: "01",
    name: "采光中庭",
    subtitle: "日光清水混凝土大厅 · 对称立柱与低掩体交火",
    halfW: 24,
    halfD: 26,
    wallH: 9.5,
    skyTop: 0x3b6ca8,
    skyHorizon: 0xdce6f0,
    fogColor: 0xd5dfe8,
    fogDensity: 0.011,
    sunColor: 0xfff3d8,
    sunPos: [18, 32, 14],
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
      // 中央主纪念碑低台与双侧立柱
      { x: 0, y: 0, z: -2, w: 6.5, h: 1.0, d: 6.5, material: "concrete", walkable: true },
      { x: 0, y: 1.0, z: -2, w: 2.2, h: 1.4, d: 2.2, material: "red" },
      // 四根高大粗野主义采光立柱
      { x: -10.5, y: 0, z: -10, w: 2.4, h: 9.2, d: 2.4, material: "pillar" },
      { x: 10.5, y: 0, z: -10, w: 2.4, h: 9.2, d: 2.4, material: "pillar" },
      { x: -10.5, y: 0, z: 7, w: 2.4, h: 9.2, d: 2.4, material: "pillar" },
      { x: 10.5, y: 0, z: 7, w: 2.4, h: 9.2, d: 2.4, material: "pillar" },
      // 前场低矮战术护墙（可露头卡位）
      { x: -5.5, y: 0, z: 10.5, w: 4.2, h: 1.25, d: 0.85, material: "white", walkable: true },
      { x: 5.5, y: 0, z: 10.5, w: 4.2, h: 1.25, d: 0.85, material: "white", walkable: true },
      // 中场两侧长廊掩体与可攀箱
      { x: -15.5, y: 0, z: -1.5, w: 1.1, h: 2.4, d: 7.5, material: "white" },
      { x: 15.5, y: 0, z: -1.5, w: 1.1, h: 2.4, d: 7.5, material: "white" },
      { x: -18.5, y: 0, z: 9, w: 2.6, h: 1.2, d: 2.6, material: "crate", walkable: true },
      { x: 18.5, y: 0, z: 9, w: 2.6, h: 1.2, d: 2.6, material: "crate", walkable: true },
      // 后场红线高台掩体
      { x: -7.5, y: 0, z: -15.5, w: 5.2, h: 1.3, d: 1.1, material: "red", walkable: true },
      { x: 7.5, y: 0, z: -15.5, w: 5.2, h: 1.3, d: 1.1, material: "red", walkable: true },
      { x: 0, y: 0, z: -18.5, w: 6.0, h: 1.1, d: 3.4, material: "steel", walkable: true },
    ],
  },

  skybridge: {
    id: "skybridge",
    code: "02",
    name: "落日栈桥",
    subtitle: "高空货运甲板 · 集装箱通道与狙击长视距",
    halfW: 22,
    halfD: 30,
    wallH: 4.2,
    skyTop: 0x2b3e66,
    skyHorizon: 0xf4a973,
    fogColor: 0xe6b58f,
    fogDensity: 0.01,
    sunColor: 0xffcfa0,
    sunPos: [-24, 20, -28],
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
      // 左侧双层红色集装箱走廊
      { x: -11, y: 0, z: -12, w: 3.6, h: 3.2, d: 8.4, material: "red" },
      { x: 11, y: 0, z: -12, w: 3.6, h: 3.2, d: 8.4, material: "steel" },
      // 中路交错掩体箱
      { x: -4.2, y: 0, z: -2, w: 3.2, h: 1.35, d: 2.2, material: "crate", walkable: true },
      { x: 4.2, y: 0, z: 3, w: 3.2, h: 1.35, d: 2.2, material: "crate", walkable: true },
      { x: 0, y: 0, z: -11, w: 5.2, h: 1.25, d: 1.2, material: "white", walkable: true },
      // 近端工业龙门墩
      { x: -12, y: 0, z: 12, w: 3.2, h: 3.4, d: 3.2, material: "pillar" },
      { x: 12, y: 0, z: 12, w: 3.2, h: 3.4, d: 3.2, material: "pillar" },
      { x: 0, y: 0, z: 14, w: 5.6, h: 1.2, d: 1.0, material: "red", walkable: true },
      // 远端高台
      { x: -14, y: 0, z: -22, w: 4.4, h: 1.2, d: 4.4, material: "steel", walkable: true },
      { x: 14, y: 0, z: -22, w: 4.4, h: 1.2, d: 4.4, material: "steel", walkable: true },
    ],
  },

  vault: {
    id: "vault",
    code: "03",
    name: "赤核禁室",
    subtitle: "封闭反应炉环廊 · 高压近战与多向包抄",
    halfW: 23,
    halfD: 23,
    wallH: 10.5,
    skyTop: 0x161b26,
    skyHorizon: 0x3b2c32,
    fogColor: 0x262229,
    fogDensity: 0.015,
    sunColor: 0xffd7b0,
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
      // 中央巨型赤核立柱（绕柱游斗）
      { x: 0, y: 0, z: 0, w: 4.4, h: 10.2, d: 4.4, material: "pillar" },
      { x: 0, y: 0, z: 0, w: 5.4, h: 1.1, d: 5.4, material: "red", walkable: true },
      // 四角环形防爆掩体墙
      { x: -10, y: 0, z: -10, w: 5.5, h: 2.5, d: 1.3, material: "steel" },
      { x: 10, y: 0, z: -10, w: 5.5, h: 2.5, d: 1.3, material: "steel" },
      { x: -10, y: 0, z: 10, w: 5.5, h: 1.35, d: 1.2, material: "white", walkable: true },
      { x: 10, y: 0, z: 10, w: 5.5, h: 1.35, d: 1.2, material: "white", walkable: true },
      // 东西侧防爆板与箱体
      { x: -13, y: 0, z: 0, w: 1.3, h: 2.6, d: 6.4, material: "red" },
      { x: 13, y: 0, z: 0, w: 1.3, h: 2.6, d: 6.4, material: "red" },
      { x: -5.5, y: 0, z: -14, w: 2.6, h: 1.25, d: 2.6, material: "crate", walkable: true },
      { x: 5.5, y: 0, z: -14, w: 2.6, h: 1.25, d: 2.6, material: "crate", walkable: true },
    ],
  },
}

export const MAP_ORDER: MapId[] = ["atrium", "skybridge", "vault"]

/** 生成精细清水混凝土瓷砖纹理（防塑料纯色感） */
export function makeConcreteTexture(dark = false): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 512
  c.height = 512
  const g = c.getContext("2d")!

  g.fillStyle = dark ? "#2a2f38" : "#cfd5dc"
  g.fillRect(0, 0, 512, 512)

  // 细微骨料颗粒噪点
  for (let i = 0; i < 3200; i++) {
    const x = (i * 97) % 512
    const y = ((i * 193) + Math.floor(i / 5) * 13) % 512
    const v = i % 3 === 0 ? (dark ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.22)") : (dark ? "rgba(0,0,0,0.16)" : "rgba(30,41,59,0.055)")
    g.fillStyle = v
    g.fillRect(x, y, 2 + (i % 3), 2 + (i % 2))
  }

  // 建筑伸缩缝（2×2 板块）
  g.strokeStyle = dark ? "rgba(0,0,0,0.45)" : "rgba(51,65,85,0.22)"
  g.lineWidth = 3
  g.strokeRect(1.5, 1.5, 509, 509)
  g.beginPath()
  g.moveTo(256, 0); g.lineTo(256, 512)
  g.moveTo(0, 256); g.lineTo(512, 256)
  g.stroke()

  // 模板对拉螺栓孔（经典粗野主义建筑细节）
  g.fillStyle = dark ? "rgba(0,0,0,0.4)" : "rgba(71,85,105,0.26)"
  const holes = [48, 208, 304, 464]
  for (const hx of holes) {
    for (const hy of holes) {
      g.beginPath()
      g.arc(hx, hy, 4, 0, Math.PI * 2)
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

  // 拉丝斜纹
  g.fillStyle = "rgba(255,255,255,0.04)"
  for (let y = 0; y < 256; y += 6) {
    g.fillRect(0, y, 256, 2)
  }

  // 外框接缝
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
