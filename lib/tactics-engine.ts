// 《星棋弈阵》自动战斗纯逻辑仿真引擎
// 职责：基于玩家摆阵、激活羁绊与遗物加成，按连续坐标在 6×4 棋盘内实时模拟战斗与大招 VFX。

import {
  BOARD_COLS,
  BOARD_ROWS,
  computeTraitCounts,
  FOE_SPECS,
  starMultiplier,
  UNIT_SPECS,
  type EnemyPlacement,
  type FoeKind,
  type OwnedUnit,
  type TraitKey,
  type UnitRole,
} from "./tactics-types"
import { sfxCast, sfxHeal, sfxHit } from "./tactics-audio"

export interface BattleUnit {
  id: string
  team: "ally" | "enemy"
  role?: UnitRole
  foe?: FoeKind
  name: string
  sprite: string
  color: string
  star: 1 | 2 | 3
  x: number // 格中心连续坐标 0.5..5.5
  y: number // 格中心连续坐标 0.5..3.5
  hp: number
  maxHp: number
  shield: number
  atk: number
  atkSpeed: number
  range: number
  mana: number
  maxMana: number
  cooldown: number
  stunTimer: number
  hitFlash: number
  lungeX: number
  lungeY: number
  castFlash: number
}

export interface BattleFx {
  id: number
  kind: "bolt" | "beam" | "ring" | "heal" | "text"
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  text?: string
  life: number
  maxLife: number
}

export interface BattleState {
  units: BattleUnit[]
  fx: BattleFx[]
  traits: Record<TraitKey, { count: number; tier: 0 | 1 | 2 }>
  relics: Set<string>
  healTimer: number
  elapsed: number
  finished: boolean
  won: boolean
  nextFxId: number
  /** 战斗伤害减少系数（铁壁 3） */
  allyDmgReduce: number
  /** 技能伤害倍率（秘法） */
  skillMul: number
  /** 吸血比例（吸血之牙） */
  lifesteal: number
}

export function createBattleState(
  allyBoard: OwnedUnit[],
  enemies: EnemyPlacement[],
  relicIds: string[],
): BattleState {
  const relics = new Set(relicIds)
  const traits = computeTraitCounts(allyBoard)

  const ironTier = traits.iron.tier
  const swiftTier = traits.swift.tier
  const arcaneTier = traits.arcane.tier

  const bonusShield = (ironTier === 2 ? 280 : ironTier === 1 ? 120 : 0) + (relics.has("steel_forge") ? 160 : 0)
  const atkSpdMul = 1 + (swiftTier === 2 ? 0.55 : swiftTier === 1 ? 0.25 : 0) + (relics.has("war_drum") ? 0.2 : 0)
  const startMana = (arcaneTier === 2 ? 50 : arcaneTier === 1 ? 25 : 0) + (relics.has("mana_spring") ? 40 : 0)
  const atkMul = relics.has("flame_sigil") ? 1.22 : 1
  const skillMul = 1 + (arcaneTier === 2 ? 0.65 : arcaneTier === 1 ? 0.3 : 0)
  const allyDmgReduce = ironTier === 2 ? 0.2 : 0
  const lifesteal = relics.has("blood_fang") ? 0.2 : 0

  const units: BattleUnit[] = []
  const fx: BattleFx[] = []
  let nextFxId = 1

  for (const u of allyBoard) {
    const spec = UNIT_SPECS[u.role]
    const mult = starMultiplier(u.star)
    const maxHp = Math.round(spec.hp * mult.hp)
    // 刺客开局直接跃迁至敌方后排同列，并留下紫色瞬闪残影特效
    const origY = u.r + 0.5
    const startY = spec.leap ? 0.65 : origY
    if (spec.leap) {
      fx.push({
        id: nextFxId++,
        kind: "beam",
        x1: u.c + 0.5,
        y1: origY,
        x2: u.c + 0.5,
        y2: startY,
        color: "#e879f9",
        life: 0.45,
        maxLife: 0.45,
      })
      fx.push({
        id: nextFxId++,
        kind: "ring",
        x1: u.c + 0.5,
        y1: startY,
        x2: 0.9,
        y2: 0,
        color: "#c084fc",
        life: 0.4,
        maxLife: 0.4,
      })
    }
    units.push({
      id: u.uid,
      team: "ally",
      role: u.role,
      name: spec.name,
      sprite: spec.sprite,
      color: spec.color,
      star: u.star,
      x: u.c + 0.5,
      y: startY,
      hp: maxHp,
      maxHp,
      shield: bonusShield,
      atk: Math.round(spec.atk * mult.atk * atkMul),
      atkSpeed: Number((spec.atkSpeed * atkSpdMul).toFixed(2)),
      range: spec.range,
      mana: Math.min(spec.maxMana, startMana),
      maxMana: spec.maxMana,
      cooldown: 0.25 + Math.random() * 0.2,
      stunTimer: 0,
      hitFlash: 0,
      lungeX: 0,
      lungeY: 0,
      castFlash: 0,
    })
  }

  enemies.forEach((e, idx) => {
    const spec = FOE_SPECS[e.kind]
    const maxHp = Math.round(spec.hp * e.hpScale)
    units.push({
      id: `foe-${idx}`,
      team: "enemy",
      foe: e.kind,
      name: spec.name,
      sprite: spec.sprite,
      color: spec.color,
      star: e.star,
      x: e.c + 0.5,
      y: e.r + 0.5,
      hp: maxHp,
      maxHp,
      shield: 0,
      atk: Math.round(spec.atk * e.atkScale),
      atkSpeed: spec.atkSpeed,
      range: spec.range,
      mana: 0,
      maxMana: 100,
      cooldown: 0.35 + Math.random() * 0.25,
      stunTimer: 0,
      hitFlash: 0,
      lungeX: 0,
      lungeY: 0,
      castFlash: 0,
    })
  })

  return {
    units,
    fx,
    traits,
    relics,
    healTimer: 0,
    elapsed: 0,
    finished: false,
    won: false,
    nextFxId,
    allyDmgReduce,
    skillMul,
    lifesteal,
  }
}

function addFx(state: BattleState, fx: Omit<BattleFx, "id" | "maxLife">): void {
  state.fx.push({ ...fx, id: state.nextFxId++, maxLife: fx.life })
}

function applyDamage(state: BattleState, target: BattleUnit, raw: number, color = "#ffffff", isSkill = false): number {
  if (target.hp <= 0) return 0
  let dmg = Math.max(1, Math.round(raw * (target.team === "ally" ? 1 - state.allyDmgReduce : 1)))
  let rem = dmg
  if (target.shield > 0) {
    const abs = Math.min(target.shield, rem)
    target.shield -= abs
    rem -= abs
  }
  target.hp = Math.max(0, target.hp - rem)
  target.hitFlash = 1
  if (target.hp > 0) {
    target.mana = Math.min(target.maxMana, target.mana + (isSkill ? 6 : 8))
  }
  addFx(state, {
    kind: "text",
    x1: target.x + (Math.random() - 0.5) * 0.28,
    y1: target.y - 0.28,
    x2: target.x,
    y2: target.y - 0.72,
    color: isSkill ? "#fde047" : color,
    text: `-${dmg}`,
    life: 0.65,
  })
  return dmg
}

function applyHeal(state: BattleState, target: BattleUnit, amount: number): void {
  if (target.hp <= 0) return
  const real = Math.min(target.maxHp - target.hp, Math.round(amount))
  if (real <= 0) return
  target.hp += real
  addFx(state, {
    kind: "text",
    x1: target.x,
    y1: target.y - 0.25,
    x2: target.x,
    y2: target.y - 0.65,
    color: "#4ade80",
    text: `+${real}`,
    life: 0.65,
  })
}

function castAllySkill(state: BattleState, caster: BattleUnit, target: BattleUnit): void {
  caster.mana = 0
  caster.castFlash = 1
  sfxCast()
  const mul = state.skillMul
  const enemies = state.units.filter((u) => u.team === "enemy" && u.hp > 0)
  const allies = state.units.filter((u) => u.team === "ally" && u.hp > 0)

  if (caster.role === "vanguard") {
    caster.shield += Math.round(140 * starMultiplier(caster.star).hp * 0.8)
    addFx(state, { kind: "ring", x1: caster.x, y1: caster.y, x2: 1.5, y2: 0, color: "#60a5fa", life: 0.42 })
    for (const e of enemies) {
      if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 1.85) {
        applyDamage(state, e, caster.atk * 1.8 * mul, "#93c5fd", true)
      }
    }
  } else if (caster.role === "ranger") {
    for (let i = 0; i < 3; i++) {
      addFx(state, {
        kind: "bolt",
        x1: caster.x,
        y1: caster.y + (i - 1) * 0.1,
        x2: target.x,
        y2: target.y + (i - 1) * 0.08,
        color: "#6ee7b7",
        life: 0.24,
      })
    }
    applyDamage(state, target, caster.atk * 2.4 * mul, "#6ee7b7", true)
  } else if (caster.role === "cleric") {
    const lowest = [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (lowest) {
      applyHeal(state, lowest, 175 * starMultiplier(caster.star).hp * 0.85 * mul)
      lowest.shield += 60
      addFx(state, { kind: "heal", x1: lowest.x, y1: lowest.y, x2: 0.75, y2: 0, color: "#4ade80", life: 0.5 })
      sfxHeal()
    }
  } else if (caster.role === "mage") {
    addFx(state, { kind: "ring", x1: target.x, y1: target.y, x2: 1.55, y2: 0, color: "#fb923c", life: 0.45 })
    for (const e of enemies) {
      if (Math.hypot(e.x - target.x, e.y - target.y) <= 1.6) {
        applyDamage(state, e, caster.atk * 1.55 * mul, "#fdba74", true)
      }
    }
  } else if (caster.role === "assassin") {
    addFx(state, { kind: "beam", x1: caster.x, y1: caster.y, x2: target.x, y2: target.y, color: "#e879f9", life: 0.28 })
    applyDamage(state, target, caster.atk * 2.6 * mul, "#e879f9", true)
  } else if (caster.role === "paladin") {
    const shieldAmt = Math.round(135 * starMultiplier(caster.star).hp * 0.75)
    for (const a of allies) {
      a.shield += shieldAmt
      applyHeal(state, a, 45 * mul)
      addFx(state, { kind: "heal", x1: a.x, y1: a.y, x2: 0.6, y2: 0, color: "#fde047", life: 0.45 })
    }
    sfxHeal()
  } else if (caster.role === "storm") {
    const picks = [...enemies].sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y)).slice(0, 3)
    let px = caster.x
    let py = caster.y
    for (const e of picks) {
      addFx(state, { kind: "beam", x1: px, y1: py, x2: e.x, y2: e.y, color: "#7dd3fc", life: 0.34 })
      applyDamage(state, e, caster.atk * 1.75 * mul, "#7dd3fc", true)
      px = e.x
      py = e.y
    }
  } else if (caster.role === "knight") {
    addFx(state, { kind: "ring", x1: target.x, y1: target.y, x2: 1.75, y2: 0, color: "#e879f9", life: 0.5 })
    for (const e of enemies) {
      if (Math.hypot(e.x - target.x, e.y - target.y) <= 1.75) {
        applyDamage(state, e, caster.atk * 2.1 * mul, "#f0abfc", true)
        e.stunTimer = Math.max(e.stunTimer, 1.4)
      }
    }
  }
}

export function stepBattle(state: BattleState, rawDt: number): void {
  const dt = Math.min(0.05, Math.max(0, rawDt))
  state.elapsed += dt

  // 更新 VFX 衰减
  for (let i = state.fx.length - 1; i >= 0; i--) {
    state.fx[i].life -= dt
    if (state.fx[i].life <= 0) state.fx.splice(i, 1)
  }

  if (state.finished) return

  // 圣光羁绊定时全队回复
  const lightTier = state.traits.light.tier
  if (lightTier > 0) {
    state.healTimer += dt
    if (state.healTimer >= 1.0) {
      state.healTimer -= 1.0
      const heal = lightTier === 2 ? 34 : 14
      for (const a of state.units) {
        if (a.team === "ally" && a.hp > 0) applyHeal(state, a, heal)
      }
    }
  }

  const alliesAlive = state.units.filter((u) => u.team === "ally" && u.hp > 0)
  const enemiesAlive = state.units.filter((u) => u.team === "enemy" && u.hp > 0)

  if (enemiesAlive.length === 0) {
    state.finished = true
    state.won = true
    return
  }
  if (alliesAlive.length === 0) {
    state.finished = true
    state.won = false
    return
  }

  for (const u of state.units) {
    if (u.hp <= 0) continue
    u.hitFlash = Math.max(0, u.hitFlash - dt * 4.5)
    u.castFlash = Math.max(0, u.castFlash - dt * 3.2)
    u.lungeX *= 0.82
    u.lungeY *= 0.82

    if (u.stunTimer > 0) {
      u.stunTimer = Math.max(0, u.stunTimer - dt)
      continue
    }

    const foes = u.team === "ally" ? enemiesAlive : alliesAlive
    let target = foes[0]
    let bestD = Infinity
    for (const f of foes) {
      const d = Math.hypot(f.x - u.x, f.y - u.y)
      if (d < bestD) { bestD = d; target = f }
    }
    if (!target) continue

    if (bestD > u.range) {
      // 向目标移动，并带轻微排斥避免叠成一点
      const spd = 1.45
      let vx = (target.x - u.x) / Math.max(0.001, bestD)
      let vy = (target.y - u.y) / Math.max(0.001, bestD)
      for (const o of state.units) {
        if (o === u || o.hp <= 0) continue
        const dx = u.x - o.x
        const dy = u.y - o.y
        const d = Math.hypot(dx, dy)
        if (d > 0.001 && d < 0.72) {
          vx += (dx / d) * 0.65
          vy += (dy / d) * 0.65
        }
      }
      const norm = Math.hypot(vx, vy) || 1
      u.x = Math.max(0.45, Math.min(BOARD_COLS - 0.45, u.x + (vx / norm) * spd * dt))
      u.y = Math.max(0.45, Math.min(BOARD_ROWS - 0.45, u.y + (vy / norm) * spd * dt))
      continue
    }

    u.cooldown -= dt
    if (u.cooldown > 0) continue
    u.cooldown = 1 / u.atkSpeed

    // 蓝满优先释放主动大招
    if (u.team === "ally" && u.mana >= u.maxMana) {
      castAllySkill(state, u, target)
      continue
    }
    // 深渊领主周期性暗影震爆
    if (u.team === "enemy" && u.foe === "boss" && u.mana >= u.maxMana) {
      u.mana = 0
      u.castFlash = 1
      addFx(state, { kind: "ring", x1: u.x, y1: u.y, x2: 2.2, y2: 0, color: "#f43f5e", life: 0.45 })
      for (const a of alliesAlive) {
        if (Math.hypot(a.x - u.x, a.y - u.y) <= 2.25) applyDamage(state, a, u.atk * 1.4, "#fb7185", true)
      }
      continue
    }

    // 普攻
    const dx = target.x - u.x
    const dy = target.y - u.y
    const d = Math.max(0.001, Math.hypot(dx, dy))
    u.lungeX = (dx / d) * 0.16
    u.lungeY = (dy / d) * 0.16
    if (u.range > 2) {
      addFx(state, { kind: "bolt", x1: u.x, y1: u.y, x2: target.x, y2: target.y, color: u.color, life: 0.22 })
    }
    const dealt = applyDamage(state, target, u.atk, u.team === "ally" ? "#f8fafc" : "#fda4af", false)
    u.mana = Math.min(u.maxMana, u.mana + 18)
    if (u.team === "ally" && state.lifesteal > 0 && dealt > 0) {
      u.hp = Math.min(u.maxHp, u.hp + dealt * state.lifesteal)
    }
    sfxHit()
  }
}
