// 《黄铜落珠》8 关手工几何钉盘与 3 套实体木柜/台呢配色
// 所有相邻钉中心距 >= 58px（弹珠直径 22px + 钉直径 21px = 43px，预留 >=15px 安全通道，杜绝卡死）。

import { BOARD_W, type CabinetThemeId, type PegKind, type StageDef } from "./brassdrop-types"

export interface CabinetTheme {
  id: CabinetThemeId
  label: string
  woodDark: string
  woodMid: string
  woodLight: string
  woodGrain: string
  feltTop: string
  feltMid: string
  feltBot: string
  feltGrid: string
  brassLight: string
  brassMid: string
  brassDark: string
  inlayStroke: string
  oakLight: string
  oakDark: string
}

export const CABINET_THEMES: Record<CabinetThemeId, CabinetTheme> = {
  walnut: {
    id: "walnut",
    label: "胡桃工坊",
    woodDark: "#24160f",
    woodMid: "#3b2417",
    woodLight: "#5a3824",
    woodGrain: "rgba(18, 9, 4, 0.28)",
    feltTop: "#e6dac2",
    feltMid: "#d9c9ab",
    feltBot: "#c5b291",
    feltGrid: "rgba(92, 62, 34, 0.08)",
    brassLight: "#f4dc9d",
    brassMid: "#c79a42",
    brassDark: "#7a581c",
    inlayStroke: "rgba(122, 88, 28, 0.28)",
    oakLight: "#d49a6a",
    oakDark: "#7f4f2b",
  },
  baize: {
    id: "baize",
    label: "墨绿台呢",
    woodDark: "#261210",
    woodMid: "#431f1a",
    woodLight: "#653028",
    woodGrain: "rgba(22, 6, 4, 0.28)",
    feltTop: "#1f4d3b",
    feltMid: "#193f31",
    feltBot: "#122e24",
    feltGrid: "rgba(228, 200, 130, 0.06)",
    brassLight: "#f6df9f",
    brassMid: "#cb9b42",
    brassDark: "#7c5718",
    inlayStroke: "rgba(232, 198, 118, 0.24)",
    oakLight: "#e5d5b5",
    oakDark: "#8c744e",
  },
  brassclock: {
    id: "brassclock",
    label: "紫铜钟楼",
    woodDark: "#1b1416",
    woodMid: "#2c1e22",
    woodLight: "#493136",
    woodGrain: "rgba(10, 6, 8, 0.34)",
    feltTop: "#1e2736",
    feltMid: "#17202d",
    feltBot: "#111824",
    feltGrid: "rgba(222, 178, 102, 0.075)",
    brassLight: "#f8d8a2",
    brassMid: "#d18f4b",
    brassDark: "#7d4a1e",
    inlayStroke: "rgba(226, 170, 96, 0.26)",
    oakLight: "#d9b489",
    oakDark: "#795638",
  },
}

const CX = BOARD_W / 2 // 280

function addRow(
  out: StageDef["pegs"],
  y: number,
  count: number,
  span: number,
  kindFn: (i: number) => PegKind,
): void {
  if (count <= 1) {
    out.push({ x: CX, y, kind: kindFn(0) })
    return
  }
  const step = span / (count - 1)
  const start = CX - span / 2
  for (let i = 0; i < count; i++) {
    out.push({ x: Math.round(start + i * step), y, kind: kindFn(i) })
  }
}

function stage1Pyramid(): StageDef {
  const pegs: StageDef["pegs"] = []
  addRow(pegs, 200, 4, 210, (i) => (i === 1 || i === 2 ? "brass" : "oak"))
  addRow(pegs, 258, 5, 280, (i) => (i === 2 ? "amber" : i === 0 || i === 4 ? "oak" : "brass"))
  addRow(pegs, 316, 6, 345, (i) => (i === 1 || i === 4 ? "jade" : "oak"))
  addRow(pegs, 376, 5, 285, (i) => (i === 2 ? "cobalt" : i === 1 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 434, 6, 355, (i) => (i === 2 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 494, 7, 415, (i) => (i === 0 || i === 6 ? "oak" : i === 3 ? "amber" : "oak"))
  addRow(pegs, 554, 6, 360, (i) => (i === 2 || i === 3 ? "brass" : i === 1 || i === 4 ? "jade" : "oak"))
  pegs.push({ x: 112, y: 318, kind: "bumper" })
  pegs.push({ x: 448, y: 318, kind: "bumper" })
  return {
    index: 1,
    name: "初探木榫",
    subtitle: "点亮黄铜核心钉或击破目标分",
    theme: "walnut",
    targetScore: 520,
    baseBalls: 8,
    pegs,
  }
}

function stage2TwinArch(): StageDef {
  const pegs: StageDef["pegs"] = []
  // 左右双拱门
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (Math.PI * i) / 5
    pegs.push({ x: Math.round(168 + Math.cos(a) * 86), y: Math.round(290 + Math.sin(a) * 76), kind: i === 2 || i === 3 ? "brass" : "oak" })
    pegs.push({ x: Math.round(392 + Math.cos(a) * 86), y: Math.round(290 + Math.sin(a) * 76), kind: i === 2 || i === 3 ? "brass" : "oak" })
  }
  pegs.push({ x: CX, y: 215, kind: "jade" })
  pegs.push({ x: 168, y: 288, kind: "amber" })
  pegs.push({ x: 392, y: 288, kind: "amber" })
  pegs.push({ x: CX, y: 332, kind: "bumper" })
  addRow(pegs, 404, 6, 350, (i) => (i === 1 || i === 4 ? "brass" : i === 2 || i === 3 ? "oak" : "oak"))
  addRow(pegs, 466, 7, 405, (i) => (i === 3 ? "cobalt" : i === 0 || i === 6 ? "oak" : "brass"))
  addRow(pegs, 530, 6, 345, (i) => (i === 2 || i === 3 ? "jade" : "oak"))
  addRow(pegs, 588, 5, 290, (i) => (i === 2 ? "brass" : "oak"))
  return {
    index: 2,
    name: "双拱工坊",
    subtitle: "善用中路缓冲鼓弹入左右拱洞",
    theme: "walnut",
    targetScore: 860,
    baseBalls: 8,
    pegs,
  }
}

function stage3Fan(): StageDef {
  const pegs: StageDef["pegs"] = []
  // 扇形放射弧
  const arcs = [
    { r: 120, n: 5, yOff: 195, kinds: ["oak", "brass", "cobalt", "brass", "oak"] as PegKind[] },
    { r: 192, n: 7, yOff: 195, kinds: ["oak", "jade", "oak", "amber", "oak", "jade", "oak"] as PegKind[] },
    { r: 266, n: 9, yOff: 195, kinds: ["oak", "brass", "oak", "brass", "oak", "brass", "oak", "brass", "oak"] as PegKind[] },
  ]
  for (const arc of arcs) {
    const start = Math.PI * 0.2
    const end = Math.PI * 0.8
    for (let i = 0; i < arc.n; i++) {
      const a = start + ((end - start) * i) / (arc.n - 1)
      pegs.push({
        x: Math.round(CX + Math.cos(a) * arc.r),
        y: Math.round(arc.yOff + Math.sin(a) * arc.r),
        kind: arc.kinds[i] ?? "oak",
      })
    }
  }
  pegs.push({ x: CX, y: 245, kind: "bumper" })
  addRow(pegs, 535, 6, 360, (i) => (i === 1 || i === 4 ? "amber" : i === 2 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 594, 5, 290, (i) => (i === 0 || i === 4 ? "jade" : "oak"))
  return {
    index: 3,
    name: "折扇回廊",
    subtitle: "三道弧线聚拢弹道，直击爆裂核心",
    theme: "walnut",
    targetScore: 1280,
    baseBalls: 8,
    pegs,
  }
}

function stage4DiamondVault(): StageDef {
  const pegs: StageDef["pegs"] = []
  addRow(pegs, 186, 1, 0, () => "jade")
  addRow(pegs, 244, 3, 142, (i) => (i === 1 ? "brass" : "oak"))
  addRow(pegs, 302, 5, 286, (i) => (i === 2 ? "amber" : i === 1 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 360, 7, 418, (i) => (i === 0 || i === 6 ? "oak" : i === 3 ? "bumper" : i === 1 || i === 5 ? "cobalt" : "brass"))
  addRow(pegs, 422, 5, 292, (i) => (i === 1 || i === 3 ? "brass" : i === 2 ? "jade" : "oak"))
  addRow(pegs, 482, 4, 224, (i) => (i === 1 || i === 2 ? "amber" : "oak"))
  addRow(pegs, 540, 6, 368, (i) => (i === 2 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 596, 3, 160, () => "oak")
  pegs.push({ x: 96, y: 244, kind: "oak" })
  pegs.push({ x: 464, y: 244, kind: "oak" })
  pegs.push({ x: 108, y: 486, kind: "bumper" })
  pegs.push({ x: 452, y: 486, kind: "bumper" })
  return {
    index: 4,
    name: "菱格金库",
    subtitle: "墨绿台呢开场，巧借两侧缓冲鼓滞空",
    theme: "baize",
    targetScore: 1750,
    baseBalls: 8,
    pegs,
  }
}

function stage5BumperCradle(): StageDef {
  const pegs: StageDef["pegs"] = []
  pegs.push({ x: 146, y: 312, kind: "bumper" })
  pegs.push({ x: CX, y: 392, kind: "bumper" })
  pegs.push({ x: 414, y: 312, kind: "bumper" })

  addRow(pegs, 198, 6, 344, (i) => (i === 2 || i === 3 ? "brass" : i === 0 || i === 5 ? "jade" : "oak"))
  addRow(pegs, 256, 5, 290, (i) => (i === 1 || i === 3 ? "amber" : "oak"))
  // 中央避开三鼓，补齐环绕高价值钉
  pegs.push({ x: 78, y: 368, kind: "oak" })
  pegs.push({ x: 214, y: 332, kind: "brass" })
  pegs.push({ x: 346, y: 332, kind: "brass" })
  pegs.push({ x: 482, y: 368, kind: "oak" })
  pegs.push({ x: CX, y: 294, kind: "cobalt" })

  addRow(pegs, 466, 6, 356, (i) => (i === 1 || i === 4 ? "brass" : i === 2 || i === 3 ? "oak" : "jade"))
  addRow(pegs, 526, 7, 412, (i) => (i === 3 ? "amber" : i === 1 || i === 5 ? "brass" : "oak"))
  addRow(pegs, 586, 5, 286, (i) => (i === 2 ? "cobalt" : "oak"))
  return {
    index: 5,
    name: "三鼓摇篮",
    subtitle: "三角缓冲鼓群，弹珠多次跃起狂攒连击",
    theme: "baize",
    targetScore: 2350,
    baseBalls: 8,
    pegs,
  }
}

function stage6Bridge(): StageDef {
  const pegs: StageDef["pegs"] = []
  addRow(pegs, 188, 7, 414, (i) => (i === 3 ? "cobalt" : i === 1 || i === 5 ? "brass" : "oak"))
  // 旋转吊桥核心小环（公转黄铜钉）
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6
    pegs.push({
      x: Math.round(CX + Math.cos(a) * 68),
      y: Math.round(326 + Math.sin(a) * 68),
      orbitPivotX: CX,
      orbitPivotY: 326,
      orbitRadius: 68,
      orbitSpeed: 0.72,
      kind: i % 2 === 0 ? "brass" : "oak",
    })
  }
  pegs.push({ x: CX, y: 326, kind: "amber" })
  pegs.push({ x: 96, y: 294, kind: "jade" })
  pegs.push({ x: 464, y: 294, kind: "jade" })
  pegs.push({ x: 92, y: 392, kind: "oak" })
  pegs.push({ x: 468, y: 392, kind: "oak" })
  addRow(pegs, 456, 6, 354, (i) => (i === 1 || i === 4 ? "brass" : i === 2 || i === 3 ? "amber" : "oak"))
  addRow(pegs, 518, 7, 412, (i) => (i === 0 || i === 6 ? "oak" : i === 3 ? "bumper" : "oak"))
  addRow(pegs, 582, 5, 304, (i) => (i === 1 || i === 3 ? "jade" : "brass"))
  return {
    index: 6,
    name: "摆锤吊桥",
    subtitle: "公转擒纵环守护中央爆裂钉，抓准节拍落球",
    theme: "baize",
    targetScore: 3100,
    baseBalls: 8,
    pegs,
  }
}

function stage7Gearwheel(): StageDef {
  const pegs: StageDef["pegs"] = []
  // 大齿轮外环
  const nOuter = 12
  for (let i = 0; i < nOuter; i++) {
    const a = (Math.PI * 2 * i) / nOuter
    pegs.push({
      x: Math.round(CX + Math.cos(a) * 144),
      y: Math.round(350 + Math.sin(a) * 144),
      orbitPivotX: CX,
      orbitPivotY: 350,
      orbitRadius: 144,
      orbitSpeed: 0.34,
      kind: i % 3 === 0 ? "brass" : i % 3 === 1 ? "oak" : i % 6 === 2 ? "jade" : "oak",
    })
  }
  // 反向内齿环
  const nInner = 6
  for (let i = 0; i < nInner; i++) {
    const a = (Math.PI * 2 * i) / nInner
    pegs.push({
      x: Math.round(CX + Math.cos(a) * 76),
      y: Math.round(350 + Math.sin(a) * 76),
      orbitPivotX: CX,
      orbitPivotY: 350,
      orbitRadius: 76,
      orbitSpeed: -0.68,
      kind: i % 2 === 0 ? "brass" : "cobalt",
    })
  }
  pegs.push({ x: CX, y: 350, kind: "amber" })
  pegs.push({ x: 84, y: 204, kind: "jade" })
  pegs.push({ x: 476, y: 204, kind: "jade" })
  pegs.push({ x: 84, y: 506, kind: "bumper" })
  pegs.push({ x: 476, y: 506, kind: "bumper" })
  addRow(pegs, 576, 6, 368, (i) => (i === 1 || i === 4 ? "amber" : i === 2 || i === 3 ? "brass" : "oak"))
  return {
    index: 7,
    name: "双齿星盘",
    subtitle: "紫铜钟楼内外双环反向运转",
    theme: "brassclock",
    targetScore: 4100,
    baseBalls: 8,
    pegs,
  }
}

function stage8Escapement(): StageDef {
  const pegs: StageDef["pegs"] = []
  // 终幕首领关：对称双发条盘 + 顶部拱冠 + 底部重鼓
  addRow(pegs, 186, 6, 356, (i) => (i === 2 || i === 3 ? "jade" : i === 0 || i === 5 ? "brass" : "oak"))
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6
    pegs.push({
      x: Math.round(166 + Math.cos(a) * 70),
      y: Math.round(332 + Math.sin(a) * 70),
      orbitPivotX: 166,
      orbitPivotY: 332,
      orbitRadius: 70,
      orbitSpeed: 0.56,
      kind: i === 0 ? "amber" : i % 2 === 1 ? "brass" : "oak",
    })
    pegs.push({
      x: Math.round(394 + Math.cos(a) * 70),
      y: Math.round(332 + Math.sin(a) * 70),
      orbitPivotX: 394,
      orbitPivotY: 332,
      orbitRadius: 70,
      orbitSpeed: -0.56,
      kind: i === 0 ? "amber" : i % 2 === 1 ? "brass" : "oak",
    })
  }
  pegs.push({ x: CX, y: 266, kind: "cobalt" })
  pegs.push({ x: CX, y: 396, kind: "bumper" })
  pegs.push({ x: 166, y: 332, kind: "brass" })
  pegs.push({ x: 394, y: 332, kind: "brass" })
  addRow(pegs, 466, 6, 368, (i) => (i === 0 || i === 5 ? "jade" : i === 2 || i === 3 ? "brass" : "oak"))
  addRow(pegs, 526, 7, 420, (i) => (i === 3 ? "cobalt" : i === 1 || i === 5 ? "amber" : "oak"))
  addRow(pegs, 588, 6, 356, (i) => (i === 2 || i === 3 ? "brass" : i === 1 || i === 4 ? "jade" : "oak"))
  return {
    index: 8,
    name: "终幕擒纵",
    subtitle: "首领机关盘：击破双发条达成终极爆分",
    theme: "brassclock",
    targetScore: 5400,
    baseBalls: 9,
    isBoss: true,
    pegs,
  }
}

export const STAGES: StageDef[] = [
  stage1Pyramid(),
  stage2TwinArch(),
  stage3Fan(),
  stage4DiamondVault(),
  stage5BumperCradle(),
  stage6Bridge(),
  stage7Gearwheel(),
  stage8Escapement(),
]
