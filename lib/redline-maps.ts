// 《赤线突击》3 张手工立体 3D 战术竞技场（含二层制高点、弹射跳板、爆破油桶）
// 美术基调：镜之边缘 × 控制 风格的明朗粗野主义日光建筑（PBR 贴图与材质由 redline-textures.ts 统一烘焙）。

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
