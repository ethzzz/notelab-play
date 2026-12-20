// 《星港防线》纯逻辑仿真与 Canvas 2D 渲染引擎
// 与 React 解耦：通过 snapshot 回调低频推送 HUD 状态，通过 onFinish 触发结算存档。

import {
  buildPathKeySet,
  buildWaveGroups,
  earlyWaveBonus,
  ENEMY_SPECS,
  expandPathCells,
  GRID_COLS,
  GRID_ROWS,
  SELL_REFUND_RATE,
  TOWER_SPECS,
  towerStats,
  type EnemyType,
  type GamePhase,
  type GridPoint,
  type MapDef,
  type TowerType,
} from "./bastion-types"
import {
  sfxBuild,
  sfxHurt,
  sfxKill,
  sfxLose,
  sfxSell,
  sfxShoot,
  sfxUpgrade,
  sfxWave,
  sfxWin,
} from "./bastion-audio"
import { BastionAssets, ENEMY_ASSET_KEY, TOWER_ASSET_KEY } from "./bastion-assets"

export interface TowerEntity {
  id: number
  type: TowerType
  c: number
  r: number
  level: number
  spent: number
  angle: number
  cooldown: number
  recoil: number
  muzzleFlash: number
}

interface EnemyEntity {
  id: number
  type: EnemyType
  x: number // 格坐标（连续）
  y: number
  angle: number // 朝向角（弧度，随行进方向更新）
  segIdx: number
  segDist: number
  progress: number // 总行进距离（索敌优先打最靠前）
  hp: number
  maxHp: number
  speed: number
  armor: number
  reward: number
  score: number
  damage: number
  radius: number
  slowPct: number
  slowTimer: number
  hitFlash: number
  wobble: number
}

interface ProjectileEntity {
  id: number
  kind: "pulse" | "cannon"
  x: number
  y: number
  targetId: number
  tx: number
  ty: number
  speed: number
  damage: number
  splash: number
  armorPierce: boolean
  color: string
  trail: Array<{ x: number; y: number }>
}

interface BeamFx {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  life: number
  maxLife: number
  width: number
}

interface RingFx {
  x: number
  y: number
  radius: number
  color: string
  life: number
  maxLife: number
}

interface ParticleFx {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
}

interface FloatTextFx {
  x: number
  y: number
  text: string
  color: string
  life: number
  maxLife: number
}

interface SpawnEntry {
  type: EnemyType
  at: number
}

export interface SelectedTowerInfo {
  id: number
  type: TowerType
  c: number
  r: number
  level: number
  damage: number
  fireRate: number
  range: number
  upgradeCost: number | null
  sellValue: number
}

export interface BastionSnapshot {
  phase: GamePhase
  mapId: string
  gold: number
  lives: number
  maxLives: number
  wave: number
  totalWaves: number
  waveActive: boolean
  nextWaveIn: number // 秒，向上取整
  earlyBonus: number
  score: number
  kills: number
  speed: 1 | 2
  selectedBuild: TowerType | null
  selectedTower: SelectedTowerInfo | null
  enemiesAlive: number
}

export interface FinishSummary {
  victory: boolean
  mapId: string
  wave: number
  totalWaves: number
  score: number
  kills: number
  livesLeft: number
}

export class BastionEngine {
  private map: MapDef
  private pathCells: GridPoint[]
  private pathKeys: Set<string>
  private waypoints: Array<{ x: number; y: number }>
  private segLengths: number[]

  private phase: GamePhase = "menu"
  private gold = 200
  private lives = 20
  private maxLives = 20
  private wave = 0
  private waveActive = false
  private waveClock = 0
  private nextWaveTimer = 0
  private score = 0
  private kills = 0
  private speed: 1 | 2 = 1
  private time = 0
  private shake = 0

  private nextId = 1
  private towers: TowerEntity[] = []
  private enemies: EnemyEntity[] = []
  private projectiles: ProjectileEntity[] = []
  private spawnQueue: SpawnEntry[] = []
  private beams: BeamFx[] = []
  private rings: RingFx[] = []
  private particles: ParticleFx[] = []
  private floats: FloatTextFx[] = []

  private selectedBuild: TowerType | null = "pulse"
  private selectedTowerId: number | null = null
  private hoverCell: GridPoint | null = null

  private lastSnapAt = 0
  private dirty = true
  private assets = new BastionAssets()
  private onSnapshot: (s: BastionSnapshot) => void
  private onFinish: (sum: FinishSummary) => void

  constructor(
    initialMap: MapDef,
    onSnapshot: (s: BastionSnapshot) => void,
    onFinish: (sum: FinishSummary) => void,
  ) {
    this.map = initialMap
    this.pathCells = expandPathCells(initialMap.waypoints)
    this.pathKeys = buildPathKeySet(initialMap.waypoints)
    this.waypoints = initialMap.waypoints.map((p) => ({ x: p.c + 0.5, y: p.r + 0.5 }))
    this.segLengths = this.calcSegLengths()
    this.onSnapshot = onSnapshot
    this.onFinish = onFinish
    this.assets.preload()
    this.resetState(initialMap, "menu")
  }

  private calcSegLengths(): number[] {
    const lens: number[] = []
    for (let i = 0; i < this.waypoints.length - 1; i++) {
      const a = this.waypoints[i]
      const b = this.waypoints[i + 1]
      lens.push(Math.hypot(b.x - a.x, b.y - a.y))
    }
    return lens
  }

  private resetState(map: MapDef, nextPhase: GamePhase): void {
    this.map = map
    this.pathCells = expandPathCells(map.waypoints)
    this.pathKeys = buildPathKeySet(map.waypoints)
    this.waypoints = map.waypoints.map((p) => ({ x: p.c + 0.5, y: p.r + 0.5 }))
    this.segLengths = this.calcSegLengths()
    this.phase = nextPhase
    this.gold = map.startGold
    this.lives = map.startLives
    this.maxLives = map.startLives
    this.wave = 0
    this.waveActive = false
    this.waveClock = 0
    this.nextWaveTimer = nextPhase === "playing" ? 12 : 0
    this.score = 0
    this.kills = 0
    this.speed = 1
    this.shake = 0
    this.towers = []
    this.enemies = []
    this.projectiles = []
    this.spawnQueue = []
    this.beams = []
    this.rings = []
    this.particles = []
    this.floats = []
    this.selectedBuild = "pulse"
    this.selectedTowerId = null
    this.dirty = true
    this.emitSnapshot(true)
  }

  public previewMap(map: MapDef): void {
    if (this.phase === "menu") {
      this.resetState(map, "menu")
    }
  }

  public startGame(map: MapDef): void {
    this.resetState(map, "playing")
    sfxWave()
  }

  public backToMenu(): void {
    this.resetState(this.map, "menu")
  }

  public togglePause(): void {
    if (this.phase === "playing") {
      this.phase = "paused"
      this.emitSnapshot(true)
    } else if (this.phase === "paused") {
      this.phase = "playing"
      this.emitSnapshot(true)
    }
  }

  public toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : 1
    this.emitSnapshot(true)
  }

  public selectBuild(type: TowerType | null): void {
    this.selectedBuild = type
    if (type !== null) this.selectedTowerId = null
    this.emitSnapshot(true)
  }

  public clearSelection(): void {
    this.selectedBuild = null
    this.selectedTowerId = null
    this.emitSnapshot(true)
  }

  public setHoverCell(cell: GridPoint | null): void {
    this.hoverCell = cell
  }

  public callNextWave(): void {
    if (this.phase !== "playing" || this.waveActive) return
    if (this.wave >= this.map.waves) return
    const bonus = this.wave > 0 ? earlyWaveBonus(this.nextWaveTimer) : 0
    if (bonus > 0) {
      this.gold += bonus
      const spawnPt = this.waypoints[0]
      this.floats.push({
        x: spawnPt.x,
        y: Math.max(0.45, spawnPt.y - 0.35),
        text: `提前 +${bonus}`,
        color: "#fde047",
        life: 1.1,
        maxLife: 1.1,
      })
    }
    this.startNextWave()
  }

  private startNextWave(): void {
    this.wave += 1
    this.waveActive = true
    this.waveClock = 0
    this.nextWaveTimer = 0
    this.spawnQueue = []

    const groups = buildWaveGroups(this.wave, this.map.waves)
    let cursor = 0.25
    for (const g of groups) {
      if (g.delay) cursor += g.delay
      for (let i = 0; i < g.count; i++) {
        this.spawnQueue.push({ type: g.type, at: cursor })
        cursor += g.interval
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at)
    sfxWave()
    this.emitSnapshot(true)
  }

  public handleCellClick(c: number, r: number): void {
    if (this.phase !== "playing" && this.phase !== "paused") return
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return

    // 先检查是否点了已建的塔 → 选中管理升级/出售
    const existing = this.towers.find((t) => t.c === c && t.r === r)
    if (existing) {
      this.selectedTowerId = this.selectedTowerId === existing.id ? null : existing.id
      this.emitSnapshot(true)
      return
    }

    // 点空地且当前选了建塔类型 → 尝试建造
    if (this.selectedBuild) {
      if (this.canBuildAt(c, r)) {
        const spec = TOWER_SPECS[this.selectedBuild]
        if (this.gold >= spec.cost) {
          this.gold -= spec.cost
          const tower: TowerEntity = {
            id: this.nextId++,
            type: spec.type,
            c,
            r,
            level: 1,
            spent: spec.cost,
            angle: 0,
            cooldown: 0.1,
            recoil: 0,
            muzzleFlash: 0,
          }
          this.towers.push(tower)
          this.selectedTowerId = tower.id
          this.spawnBurst(c + 0.5, r + 0.5, spec.colorLight, 9, 1.8)
          sfxBuild()
          this.emitSnapshot(true)
          return
        }
      }
    }

    this.selectedTowerId = null
    this.emitSnapshot(true)
  }

  public upgradeSelectedTower(): boolean {
    const tower = this.towers.find((t) => t.id === this.selectedTowerId)
    if (!tower || tower.level >= 3) return false
    const spec = TOWER_SPECS[tower.type]
    const cost = spec.upgradeCosts[tower.level - 1]
    if (this.gold < cost) return false
    this.gold -= cost
    tower.spent += cost
    tower.level += 1
    this.rings.push({ x: tower.c + 0.5, y: tower.r + 0.5, radius: 0.9, color: spec.colorLight, life: 0.35, maxLife: 0.35 })
    this.spawnBurst(tower.c + 0.5, tower.r + 0.5, "#fde047", 12, 2.2)
    sfxUpgrade()
    this.emitSnapshot(true)
    return true
  }

  public sellSelectedTower(): boolean {
    const idx = this.towers.findIndex((t) => t.id === this.selectedTowerId)
    if (idx < 0) return false
    const tower = this.towers[idx]
    const refund = Math.round(tower.spent * SELL_REFUND_RATE)
    this.gold += refund
    this.towers.splice(idx, 1)
    this.selectedTowerId = null
    this.floats.push({
      x: tower.c + 0.5,
      y: tower.r + 0.4,
      text: `+${refund}`,
      color: "#fde047",
      life: 0.9,
      maxLife: 0.9,
    })
    this.spawnBurst(tower.c + 0.5, tower.r + 0.5, "#94a3b8", 8, 1.6)
    sfxSell()
    this.emitSnapshot(true)
    return true
  }

  private canBuildAt(c: number, r: number): boolean {
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return false
    if (this.pathKeys.has(`${c},${r}`)) return false
    return !this.towers.some((t) => t.c === c && t.r === r)
  }

  public step(rawDt: number): void {
    const clamped = Math.min(0.05, Math.max(0, rawDt))
    this.time += clamped
    this.shake = Math.max(0, this.shake - clamped * 28)

    if (this.phase !== "playing") {
      this.stepFx(clamped * 0.6)
      return
    }

    const dt = clamped * this.speed
    this.stepWave(dt)
    this.stepEnemies(dt)
    this.stepTowers(dt)
    this.stepProjectiles(dt)
    this.stepFx(dt)

    if (this.dirty || this.time - this.lastSnapAt > 0.25) {
      this.emitSnapshot(false)
    }
  }

  private stepWave(dt: number): void {
    if (this.waveActive) {
      this.waveClock += dt
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].at <= this.waveClock) {
        const entry = this.spawnQueue.shift()!
        this.spawnEnemy(entry.type)
      }
      if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveActive = false
        // 波次通关奖励
        const waveBonus = 20 + this.wave * 6
        this.gold += waveBonus
        this.score += 100 + this.wave * 25
        this.dirty = true
        if (this.wave >= this.map.waves) {
          this.phase = "victory"
          sfxWin()
          this.emitSnapshot(true)
          this.onFinish({
            victory: true,
            mapId: this.map.id,
            wave: this.wave,
            totalWaves: this.map.waves,
            score: this.score,
            kills: this.kills,
            livesLeft: this.lives,
          })
        } else {
          this.nextWaveTimer = 9.5
          this.floats.push({
            x: GRID_COLS / 2,
            y: 1.2,
            text: `第 ${this.wave} 波击退 · +${waveBonus} 金`,
            color: "#34d399",
            life: 1.4,
            maxLife: 1.4,
          })
        }
      }
    } else if (this.wave > 0 && this.wave < this.map.waves) {
      this.nextWaveTimer -= dt
      if (this.nextWaveTimer <= 0) {
        this.startNextWave()
      }
    }
  }

  private spawnEnemy(type: EnemyType): void {
    const spec = ENEMY_SPECS[type]
    const waveMul = Math.pow(1.19, this.wave - 1) * this.map.hpScale
    const maxHp = Math.round(spec.maxHp * waveMul)
    const start = this.waypoints[0]
    const nextPt = this.waypoints[1] ?? start
    this.enemies.push({
      id: this.nextId++,
      type,
      x: start.x,
      y: start.y,
      angle: Math.atan2(nextPt.y - start.y, nextPt.x - start.x),
      segIdx: 0,
      segDist: 0,
      progress: 0,
      hp: maxHp,
      maxHp,
      speed: spec.speed,
      armor: spec.armor + Math.floor(this.wave / 6),
      reward: spec.reward + Math.floor(this.wave / 4),
      score: spec.score,
      damage: spec.damage,
      radius: spec.radius,
      slowPct: 0,
      slowTimer: 0,
      hitFlash: 0,
      wobble: Math.random() * Math.PI * 2,
    })
  }

  private stepEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5)
      if (e.slowTimer > 0) {
        e.slowTimer -= dt
        if (e.slowTimer <= 0) e.slowPct = 0
      }

      const spd = e.speed * (1 - e.slowPct)
      let move = spd * dt
      e.progress += move
      e.wobble += dt * (4 + spd * 2)

      while (move > 0 && e.segIdx < this.segLengths.length) {
        const segLen = this.segLengths[e.segIdx]
        const left = segLen - e.segDist
        if (move < left) {
          e.segDist += move
          move = 0
        } else {
          move -= left
          e.segIdx += 1
          e.segDist = 0
        }
      }

      if (e.segIdx >= this.segLengths.length) {
        // 抵达基地
        const end = this.waypoints[this.waypoints.length - 1]
        this.lives = Math.max(0, this.lives - e.damage)
        this.shake = Math.min(10, this.shake + (e.type === "boss" ? 9 : 4.5))
        this.spawnBurst(end.x, end.y, "#f43f5e", 14, 2.8)
        this.floats.push({ x: end.x, y: end.y - 0.35, text: `-${e.damage}`, color: "#fb7185", life: 1.0, maxLife: 1.0 })
        this.enemies.splice(i, 1)
        sfxHurt()
        this.dirty = true
        if (this.lives <= 0) {
          this.phase = "defeat"
          sfxLose()
          this.emitSnapshot(true)
          this.onFinish({
            victory: false,
            mapId: this.map.id,
            wave: this.wave,
            totalWaves: this.map.waves,
            score: this.score,
            kills: this.kills,
            livesLeft: 0,
          })
          return
        }
        continue
      }

      const a = this.waypoints[e.segIdx]
      const b = this.waypoints[e.segIdx + 1]
      const t = this.segLengths[e.segIdx] > 0 ? e.segDist / this.segLengths[e.segIdx] : 0
      e.x = a.x + (b.x - a.x) * t
      e.y = a.y + (b.y - a.y) * t
      const targetAngle = Math.atan2(b.y - a.y, b.x - a.x)
      // 平滑转向，拐弯不生硬
      let diff = targetAngle - e.angle
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      e.angle += diff * Math.min(1, dt * 10)
    }
  }

  private stepTowers(dt: number): void {
    for (const t of this.towers) {
      t.recoil = Math.max(0, t.recoil - dt * 6)
      t.muzzleFlash = Math.max(0, t.muzzleFlash - dt * 9)
      t.cooldown = Math.max(0, t.cooldown - dt)
      const spec = TOWER_SPECS[t.type]
      const st = towerStats(spec, t.level)
      const tx = t.c + 0.5
      const ty = t.r + 0.5

      // 索敌：射程内行进最靠前的敌人
      let target: EnemyEntity | null = null
      for (const e of this.enemies) {
        if (Math.hypot(e.x - tx, e.y - ty) <= st.range + 0.08) {
          if (!target || e.progress > target.progress) target = e
        }
      }

      if (!target) continue
      t.angle = Math.atan2(target.y - ty, target.x - tx)

      if (t.cooldown > 0) continue
      t.cooldown = 1 / st.fireRate
      t.recoil = 1
      t.muzzleFlash = 1

      if (t.type === "frost") {
        // 范围冰霜脉冲
        this.rings.push({ x: tx, y: ty, radius: st.range, color: spec.colorLight, life: 0.38, maxLife: 0.38 })
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - tx, e.y - ty) <= st.range + 0.1) {
            if (st.slowPct >= e.slowPct || e.slowTimer < st.slowSec * 0.5) {
              e.slowPct = Math.max(e.slowPct, st.slowPct)
              e.slowTimer = Math.max(e.slowTimer, st.slowSec)
            }
            this.damageEnemy(e, st.damage, false)
          }
        }
        sfxShoot("frost")
      } else if (t.type === "rail") {
        // 瞬发破甲激光
        this.beams.push({
          x1: tx + Math.cos(t.angle) * 0.32,
          y1: ty + Math.sin(t.angle) * 0.32,
          x2: target.x,
          y2: target.y,
          color: spec.colorLight,
          life: 0.24,
          maxLife: 0.24,
          width: 2.2 + t.level * 0.8,
        })
        this.spawnBurst(target.x, target.y, spec.colorLight, 8, 2.1)
        this.damageEnemy(target, st.damage, true)
        sfxShoot("rail")
      } else {
        // 实体弹体（脉冲 / 聚能炮）
        this.projectiles.push({
          id: this.nextId++,
          kind: t.type === "cannon" ? "cannon" : "pulse",
          x: tx + Math.cos(t.angle) * 0.3,
          y: ty + Math.sin(t.angle) * 0.3,
          targetId: target.id,
          tx: target.x,
          ty: target.y,
          speed: spec.projSpeed,
          damage: st.damage,
          splash: st.splash,
          armorPierce: !!spec.armorPierce,
          color: spec.colorLight,
          trail: [],
        })
        sfxShoot(t.type)
      }
    }
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      const target = this.enemies.find((e) => e.id === p.targetId)
      if (target) {
        p.tx = target.x
        p.ty = target.y
      }
      p.trail.push({ x: p.x, y: p.y })
      if (p.trail.length > (p.kind === "cannon" ? 7 : 5)) p.trail.shift()

      const dx = p.tx - p.x
      const dy = p.ty - p.y
      const dist = Math.hypot(dx, dy)
      const step = p.speed * dt

      if (dist <= step + 0.08) {
        // 命中结算
        if (p.splash > 0) {
          this.rings.push({ x: p.tx, y: p.ty, radius: p.splash, color: "#fbbf24", life: 0.3, maxLife: 0.3 })
          this.spawnBurst(p.tx, p.ty, "#fbbf24", 11, 2.4)
          for (const e of [...this.enemies]) {
            const d = Math.hypot(e.x - p.tx, e.y - p.ty)
            if (d <= p.splash) {
              const falloff = d < 0.45 ? 1 : 0.72
              this.damageEnemy(e, Math.round(p.damage * falloff), p.armorPierce)
            }
          }
        } else if (target) {
          this.spawnBurst(p.tx, p.ty, p.color, 4, 1.3)
          this.damageEnemy(target, p.damage, p.armorPierce)
        }
        this.projectiles.splice(i, 1)
      } else {
        p.x += (dx / dist) * step
        p.y += (dy / dist) * step
      }
    }
  }

  private damageEnemy(e: EnemyEntity, rawDmg: number, pierce: boolean): void {
    const idx = this.enemies.indexOf(e)
    if (idx < 0) return
    const actual = pierce ? rawDmg : Math.max(2, rawDmg - e.armor)
    e.hp -= actual
    e.hitFlash = 1
    if (e.hp <= 0) {
      this.enemies.splice(idx, 1)
      this.gold += e.reward
      this.score += e.score
      this.kills += 1
      this.dirty = true
      const spec = ENEMY_SPECS[e.type]
      this.spawnBurst(e.x, e.y, spec.color, e.type === "boss" ? 26 : 10, e.type === "boss" ? 3.5 : 2.1)
      if (e.type === "boss" || e.type === "tank") {
        this.floats.push({ x: e.x, y: e.y - 0.15, text: `+${e.reward}`, color: "#fde047", life: 0.95, maxLife: 0.95 })
      }
      sfxKill()
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (0.35 + Math.random() * 0.65) * speed
      const life = 0.25 + Math.random() * 0.3
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: 0.045 + Math.random() * 0.055,
        color,
        life,
        maxLife: life,
      })
    }
  }

  private stepFx(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt
      if (this.beams[i].life <= 0) this.beams.splice(i, 1)
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt
      if (this.rings[i].life <= 0) this.rings.splice(i, 1)
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.94
      p.vy *= 0.94
      if (p.life <= 0) this.particles.splice(i, 1)
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]
      f.life -= dt
      f.y -= dt * 0.65
      if (f.life <= 0) this.floats.splice(i, 1)
    }
  }

  public getSnapshot(): BastionSnapshot {
    const t = this.towers.find((x) => x.id === this.selectedTowerId) ?? null
    let selectedTower: SelectedTowerInfo | null = null
    if (t) {
      const spec = TOWER_SPECS[t.type]
      const st = towerStats(spec, t.level)
      selectedTower = {
        id: t.id,
        type: t.type,
        c: t.c,
        r: t.r,
        level: t.level,
        damage: st.damage,
        fireRate: st.fireRate,
        range: st.range,
        upgradeCost: t.level < 3 ? spec.upgradeCosts[t.level - 1] : null,
        sellValue: Math.round(t.spent * SELL_REFUND_RATE),
      }
    }
    return {
      phase: this.phase,
      mapId: this.map.id,
      gold: this.gold,
      lives: this.lives,
      maxLives: this.maxLives,
      wave: this.wave,
      totalWaves: this.map.waves,
      waveActive: this.waveActive,
      nextWaveIn: Math.max(0, Math.ceil(this.nextWaveTimer)),
      earlyBonus: this.wave > 0 && !this.waveActive ? earlyWaveBonus(this.nextWaveTimer) : 0,
      score: this.score,
      kills: this.kills,
      speed: this.speed,
      selectedBuild: this.selectedBuild,
      selectedTower,
      enemiesAlive: this.enemies.length + this.spawnQueue.length,
    }
  }

  private emitSnapshot(force: boolean): void {
    if (!force && this.time - this.lastSnapAt < 0.12) return
    this.lastSnapAt = this.time
    this.dirty = false
    this.onSnapshot(this.getSnapshot())
  }

  // ==================== Canvas 2D 高清渲染 ====================

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const cell = Math.min(width / GRID_COLS, height / GRID_ROWS)
    const offX = (width - cell * GRID_COLS) / 2
    const offY = (height - cell * GRID_ROWS) / 2

    // 背景星空金属甲板底板
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, "#0a0f1d")
    bg.addColorStop(1, "#0f172a")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const deck = this.assets.get("bgDeck")
    if (deck) {
      const iw = deck.naturalWidth
      const ih = deck.naturalHeight
      const scale = Math.max(width / iw, height / ih)
      const dw = iw * scale
      const dh = ih * scale
      ctx.save()
      ctx.globalAlpha = 0.78
      ctx.drawImage(deck, (width - dw) / 2, (height - dh) / 2, dw, dh)
      ctx.restore()

      // 柔和暗角增强棋盘聚焦感
      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72,
      )
      vig.addColorStop(0, "rgba(6, 10, 20, 0.08)")
      vig.addColorStop(1, "rgba(5, 8, 16, 0.68)")
      ctx.fillStyle = vig
      ctx.fillRect(0, 0, width, height)
    }

    ctx.save()
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake)
    }
    ctx.translate(offX, offY)

    // 1. 棋盘格与金属可建平台
    const boardW = GRID_COLS * cell
    const boardH = GRID_ROWS * cell
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)"
    ctx.lineWidth = 1.5
    ctx.strokeRect(-2, -2, boardW + 4, boardH + 4)

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const isPath = this.pathKeys.has(`${c},${r}`)
        const x = c * cell
        const y = r * cell
        if (!isPath) {
          ctx.fillStyle = (c + r) % 2 === 0 ? "rgba(18, 28, 44, 0.44)" : "rgba(12, 20, 34, 0.44)"
          ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4)
          ctx.strokeStyle = "rgba(148, 163, 184, 0.16)"
          ctx.lineWidth = 1
          ctx.strokeRect(x + 2.5, y + 2.5, cell - 5, cell - 5)
          // 细微四角战术标记
          const arm = Math.max(3, cell * 0.09)
          ctx.strokeStyle = "rgba(125, 211, 252, 0.18)"
          ctx.beginPath()
          ctx.moveTo(x + 3, y + 3 + arm); ctx.lineTo(x + 3, y + 3); ctx.lineTo(x + 3 + arm, y + 3)
          ctx.moveTo(x + cell - 3 - arm, y + cell - 3); ctx.lineTo(x + cell - 3, y + cell - 3); ctx.lineTo(x + cell - 3, y + cell - 3 - arm)
          ctx.stroke()
        }
      }
    }

    // 2. 敌方行进路径立体凹槽装甲道
    if (this.waypoints.length > 1) {
      ctx.lineCap = "round"
      ctx.lineJoin = "round"

      // 外缘金属护边
      ctx.strokeStyle = "rgba(56, 189, 248, 0.16)"
      ctx.lineWidth = cell * 0.84
      this.tracePath(ctx, cell)
      ctx.stroke()

      // 外槽深邃阴影
      ctx.strokeStyle = "rgba(3, 7, 18, 0.92)"
      ctx.lineWidth = cell * 0.78
      this.tracePath(ctx, cell)
      ctx.stroke()

      // 内槽金属导轨面
      ctx.strokeStyle = "rgba(26, 44, 72, 0.78)"
      ctx.lineWidth = cell * 0.6
      this.tracePath(ctx, cell)
      ctx.stroke()

      // 中心动态虚线引导
      ctx.save()
      ctx.setLineDash([cell * 0.16, cell * 0.24])
      ctx.lineDashOffset = -this.time * cell * 0.95
      ctx.strokeStyle = this.map.accent + "88"
      ctx.lineWidth = Math.max(2, cell * 0.052)
      this.tracePath(ctx, cell)
      ctx.stroke()
      ctx.restore()
    }

    // 3. 敌方入口传送门 & 我方星港核心基地
    this.drawPortal(ctx, this.waypoints[0], cell)
    this.drawBase(ctx, this.waypoints[this.waypoints.length - 1], cell)

    // 4. 建造/选中射程圈预览
    const selTower = this.towers.find((t) => t.id === this.selectedTowerId)
    if (selTower) {
      const spec = TOWER_SPECS[selTower.type]
      const st = towerStats(spec, selTower.level)
      ctx.beginPath()
      ctx.arc((selTower.c + 0.5) * cell, (selTower.r + 0.5) * cell, st.range * cell, 0, Math.PI * 2)
      ctx.fillStyle = spec.color + "1c"
      ctx.fill()
      ctx.strokeStyle = spec.color + "99"
      ctx.lineWidth = 1.5
      ctx.stroke()
    }

    if (this.phase === "playing" && this.hoverCell && this.selectedBuild) {
      const { c, r } = this.hoverCell
      if (c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS) {
        const spec = TOWER_SPECS[this.selectedBuild]
        const can = this.canBuildAt(c, r) && this.gold >= spec.cost
        ctx.fillStyle = can ? "rgba(16, 185, 129, 0.2)" : "rgba(244, 63, 94, 0.24)"
        ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4)
        ctx.strokeStyle = can ? "rgba(52, 211, 153, 0.88)" : "rgba(251, 113, 133, 0.88)"
        ctx.lineWidth = 2
        ctx.strokeRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4)
        if (can) {
          ctx.beginPath()
          ctx.arc((c + 0.5) * cell, (r + 0.5) * cell, spec.range * cell, 0, Math.PI * 2)
          ctx.fillStyle = spec.color + "18"
          ctx.fill()
          ctx.strokeStyle = spec.color + "88"
          ctx.lineWidth = 1.25
          ctx.stroke()
          // 预览炮塔虚影
          const previewImg = this.assets.get(TOWER_ASSET_KEY[spec.type])
          if (previewImg) {
            const s = cell * 0.86
            ctx.save()
            ctx.globalAlpha = 0.55
            ctx.drawImage(previewImg, (c + 0.5) * cell - s / 2, (r + 0.5) * cell - s / 2, s, s)
            ctx.restore()
          }
        }
      }
    }

    // 5. 扩散环（冰霜/爆炸/升级）
    for (const ring of this.rings) {
      const p = 1 - ring.life / ring.maxLife
      ctx.beginPath()
      ctx.arc(ring.x * cell, ring.y * cell, ring.radius * cell * (0.25 + p * 0.75), 0, Math.PI * 2)
      ctx.strokeStyle = ring.color
      ctx.globalAlpha = Math.max(0, (1 - p) * 0.72)
      ctx.lineWidth = Math.max(1.5, cell * 0.06 * (1 - p * 0.5))
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    // 6. 防御塔
    for (const t of this.towers) {
      this.drawTower(ctx, t, cell, t.id === this.selectedTowerId)
    }

    // 7. 敌人
    for (const e of this.enemies) {
      this.drawEnemy(ctx, e, cell)
    }

    // 8. 激光束
    for (const b of this.beams) {
      const a = Math.max(0, b.life / b.maxLife)
      ctx.save()
      ctx.strokeStyle = b.color
      ctx.globalAlpha = a * 0.38
      ctx.lineWidth = b.width * 2.8
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.moveTo(b.x1 * cell, b.y1 * cell)
      ctx.lineTo(b.x2 * cell, b.y2 * cell)
      ctx.stroke()
      ctx.globalAlpha = a
      ctx.strokeStyle = "#ffffff"
      ctx.lineWidth = b.width * 0.75
      ctx.beginPath()
      ctx.moveTo(b.x1 * cell, b.y1 * cell)
      ctx.lineTo(b.x2 * cell, b.y2 * cell)
      ctx.stroke()
      ctx.restore()
    }

    // 9. 弹体与尾迹
    for (const p of this.projectiles) {
      if (p.trail.length > 1) {
        ctx.beginPath()
        ctx.moveTo(p.trail[0].x * cell, p.trail[0].y * cell)
        for (let i = 1; i < p.trail.length; i++) ctx.lineTo(p.trail[i].x * cell, p.trail[i].y * cell)
        ctx.strokeStyle = p.color + "88"
        ctx.lineWidth = p.kind === "cannon" ? cell * 0.1 : cell * 0.055
        ctx.lineCap = "round"
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(p.x * cell, p.y * cell, cell * (p.kind === "cannon" ? 0.1 : 0.065), 0, Math.PI * 2)
      ctx.fillStyle = "#ffffff"
      ctx.fill()
      ctx.strokeStyle = p.color
      ctx.lineWidth = 2
      ctx.stroke()
    }

    // 10. 粒子
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x * cell, p.y * cell, p.size * cell, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // 11. 飘字
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.font = `700 ${Math.max(11, Math.round(cell * 0.24))}px ui-monospace, SFMono-Regular, monospace`
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4)
      ctx.fillStyle = "rgba(2, 6, 23, 0.75)"
      ctx.fillText(f.text, f.x * cell + 1, f.y * cell + 1)
      ctx.fillStyle = f.color
      ctx.fillText(f.text, f.x * cell, f.y * cell)
    }
    ctx.globalAlpha = 1

    ctx.restore()
  }

  /** 将 Canvas 局部像素坐标转换为格子索引 */
  public pixelToCell(px: number, py: number, width: number, height: number): GridPoint | null {
    const cell = Math.min(width / GRID_COLS, height / GRID_ROWS)
    const offX = (width - cell * GRID_COLS) / 2
    const offY = (height - cell * GRID_ROWS) / 2
    const c = Math.floor((px - offX) / cell)
    const r = Math.floor((py - offY) / cell)
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return null
    return { c, r }
  }

  private tracePath(ctx: CanvasRenderingContext2D, cell: number): void {
    ctx.beginPath()
    ctx.moveTo(this.waypoints[0].x * cell, this.waypoints[0].y * cell)
    for (let i = 1; i < this.waypoints.length; i++) {
      ctx.lineTo(this.waypoints[i].x * cell, this.waypoints[i].y * cell)
    }
  }

  private drawPortal(ctx: CanvasRenderingContext2D, pt: { x: number; y: number }, cell: number): void {
    const x = pt.x * cell
    const y = pt.y * cell
    ctx.save()
    ctx.translate(x, y)
    const pulse = 0.88 + Math.sin(this.time * 4.5) * 0.12
    const grad = ctx.createRadialGradient(0, 0, cell * 0.05, 0, 0, cell * 0.42 * pulse)
    grad.addColorStop(0, "rgba(251, 113, 133, 0.95)")
    grad.addColorStop(0.55, "rgba(225, 29, 72, 0.45)")
    grad.addColorStop(1, "rgba(225, 29, 72, 0)")
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(0, 0, cell * 0.44 * pulse, 0, Math.PI * 2)
    ctx.fill()

    ctx.rotate(this.time * 1.8)
    ctx.strokeStyle = "#fda4af"
    ctx.lineWidth = 2
    ctx.setLineDash([cell * 0.12, cell * 0.1])
    ctx.beginPath()
    ctx.arc(0, 0, cell * 0.25, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  private drawBase(ctx: CanvasRenderingContext2D, pt: { x: number; y: number }, cell: number): void {
    const x = pt.x * cell
    const y = pt.y * cell
    const hpRatio = this.maxLives > 0 ? this.lives / this.maxLives : 1
    const coreColor = hpRatio > 0.5 ? "#38bdf8" : hpRatio > 0.25 ? "#fbbf24" : "#fb7185"

    ctx.save()
    ctx.translate(x, y)
    const pulse = 0.92 + Math.sin(this.time * 3.2) * 0.08
    const grad = ctx.createRadialGradient(0, 0, cell * 0.1, 0, 0, cell * 0.56 * pulse)
    grad.addColorStop(0, coreColor + "b0")
    grad.addColorStop(0.55, coreColor + "2b")
    grad.addColorStop(1, coreColor + "00")
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(0, 0, cell * 0.56 * pulse, 0, Math.PI * 2)
    ctx.fill()

    // 接触阴影
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)"
    ctx.beginPath()
    ctx.ellipse(0, cell * 0.08, cell * 0.42, cell * 0.36, 0, 0, Math.PI * 2)
    ctx.fill()

    const sprite = this.assets.get("baseCore")
    if (sprite) {
      const s = cell * 0.94
      ctx.drawImage(sprite, -s / 2, -s / 2, s, s)
      // 血量警戒脉冲环
      if (hpRatio <= 0.5) {
        ctx.strokeStyle = coreColor
        ctx.lineWidth = 2.2
        ctx.globalAlpha = 0.5 + Math.sin(this.time * 6) * 0.35
        ctx.beginPath()
        ctx.arc(0, 0, cell * 0.44, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
      return
    }

    // 兜底矢量绘制
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6
      const px = Math.cos(a) * cell * 0.3
      const py = Math.sin(a) * cell * 0.3
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fillStyle = "#0f172a"
    ctx.fill()
    ctx.strokeStyle = coreColor
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.fillStyle = coreColor
    ctx.beginPath()
    ctx.arc(0, 0, cell * 0.12 * pulse, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private drawTower(ctx: CanvasRenderingContext2D, t: TowerEntity, cell: number, selected: boolean): void {
    const spec = TOWER_SPECS[t.type]
    const cx = (t.c + 0.5) * cell
    const cy = (t.r + 0.5) * cell
    const baseR = cell * 0.4

    ctx.save()
    ctx.translate(cx, cy)

    // 选中 / 升级光环
    if (selected) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)"
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, cell * 0.46, 0, Math.PI * 2)
      ctx.stroke()
    } else if (t.level >= 2) {
      ctx.strokeStyle = t.level === 3 ? "#fde047aa" : spec.color + "88"
      ctx.lineWidth = t.level === 3 ? 2.2 : 1.5
      ctx.beginPath()
      ctx.arc(0, 0, cell * 0.44, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 立体接触阴影
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)"
    ctx.beginPath()
    ctx.ellipse(0, cell * 0.08, cell * 0.39, cell * 0.34, 0, 0, Math.PI * 2)
    ctx.fill()

    const sprite = this.assets.get(TOWER_ASSET_KEY[t.type])
    if (sprite) {
      ctx.save()
      if (t.type === "frost") ctx.rotate(this.time * 0.45)
      else ctx.rotate(t.angle)
      const kick = t.recoil * cell * 0.06
      ctx.translate(-kick, 0)
      const size = cell * (t.level === 3 ? 0.98 : t.level === 2 ? 0.93 : 0.89)
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size)

      // 枪口发射火光
      if (t.muzzleFlash > 0.15 && t.type !== "frost") {
        ctx.globalAlpha = t.muzzleFlash * 0.9
        const mx = cell * (t.type === "rail" ? 0.44 : 0.38)
        const mr = cell * (t.type === "cannon" ? 0.2 : 0.14) * t.muzzleFlash
        const mg = ctx.createRadialGradient(mx, 0, 1, mx, 0, mr)
        mg.addColorStop(0, "#ffffff")
        mg.addColorStop(0.5, spec.colorLight)
        mg.addColorStop(1, "rgba(255,255,255,0)")
        ctx.fillStyle = mg
        ctx.beginPath()
        ctx.arc(mx, 0, mr, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    } else {
      // 兜底矢量绘制
      ctx.beginPath()
      ctx.roundRect(-baseR, -baseR, baseR * 2, baseR * 2, cell * 0.12)
      ctx.fillStyle = "#111827"
      ctx.fill()
      ctx.strokeStyle = selected ? "#ffffff" : spec.color + "bb"
      ctx.lineWidth = selected ? 2.4 : 1.6
      ctx.stroke()

      ctx.save()
      if (t.type !== "frost") ctx.rotate(t.angle)
      const kick = t.recoil * cell * 0.06
      ctx.translate(-kick, 0)
      ctx.fillStyle = spec.color
      ctx.fillRect(0, -cell * 0.06, cell * 0.3, cell * 0.12)
      ctx.beginPath()
      ctx.arc(0, 0, cell * 0.18, 0, Math.PI * 2)
      ctx.fillStyle = spec.colorLight
      ctx.fill()
      ctx.restore()
    }

    // 等级星徽（底部居中小圆点 + 暗边）
    for (let i = 0; i < t.level; i++) {
      const dx = (i - (t.level - 1) / 2) * cell * 0.17
      ctx.beginPath()
      ctx.arc(dx, baseR - cell * 0.04, cell * 0.058, 0, Math.PI * 2)
      ctx.fillStyle = "#fde047"
      ctx.fill()
      ctx.strokeStyle = "#090d14"
      ctx.lineWidth = 1.4
      ctx.stroke()
    }

    ctx.restore()
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, cell: number): void {
    const spec = ENEMY_SPECS[e.type]
    const x = e.x * cell
    const y = e.y * cell + Math.sin(e.wobble) * cell * 0.02
    const r = e.radius * cell

    ctx.save()
    ctx.translate(x, y)

    // 地面投影
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)"
    ctx.beginPath()
    ctx.ellipse(0, r * 0.3, r * 0.9, r * 0.65, 0, 0, Math.PI * 2)
    ctx.fill()

    // 减速冰环
    if (e.slowTimer > 0) {
      ctx.strokeStyle = "rgba(125, 211, 252, 0.88)"
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(0, 0, r + cell * 0.06, 0, Math.PI * 2)
      ctx.stroke()
    }

    // Boss 威胁脉冲光环
    if (e.type === "boss") {
      ctx.save()
      ctx.globalAlpha = 0.25 + Math.sin(this.time * 5) * 0.12
      ctx.strokeStyle = "#f43f5e"
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    const sprite = this.assets.get(ENEMY_ASSET_KEY[e.type])
    if (sprite) {
      ctx.save()
      if (e.type === "boss") ctx.rotate(this.time * 0.65)
      else ctx.rotate(e.angle)
      const scale = e.type === "boss" ? 2.15 : e.type === "tank" ? 2.1 : 2.25
      const sz = r * scale
      ctx.drawImage(sprite, -sz / 2, -sz / 2, sz, sz)
      ctx.restore()

      // 受击瞬间高亮白闪
      if (e.hitFlash > 0.25) {
        ctx.save()
        ctx.globalAlpha = Math.min(0.65, e.hitFlash * 0.65)
        ctx.fillStyle = "#ffffff"
        ctx.beginPath()
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    } else {
      ctx.fillStyle = e.hitFlash > 0.25 ? "#ffffff" : spec.color
      ctx.strokeStyle = "rgba(2, 6, 23, 0.8)"
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    // 圆角血条（受伤或 Boss 常驻显示）
    if (e.hp < e.maxHp || e.type === "boss") {
      const bw = Math.max(r * 2.1, cell * 0.44)
      const bh = Math.max(3.5, cell * 0.068)
      const bx = -bw / 2
      const by = -r - bh - cell * 0.08
      ctx.fillStyle = "rgba(2, 6, 23, 0.86)"
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2)
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp))
      ctx.fillStyle = ratio > 0.5 ? "#34d399" : ratio > 0.25 ? "#fbbf24" : "#f43f5e"
      ctx.fillRect(bx, by, bw * ratio, bh)
    }

    ctx.restore()
  }
}
