// 《星海巡航》Three.js 3D 追尾空战射击引擎（Star Fox × 雷霆战机风格）
// 核心特色：
// - 自动连射主炮 + 3 种可切换/升星武器（双联脉冲 / 扇形散弹 / 追踪光束，Lv.1–Lv.4）
// - 动态敌机编队（前掠拦截机 V 阵 / 重装双体炮艇）+ 可击毁浮标 + 战略增益星环
// - 关底巨型浮空战舰 BOSS（多阶段弹幕、双侧跟踪炮塔、陀螺弱点核心、三大空域主题）
// - EMP 清屏星爆大招（50 能量一发，满 100 连储 2 发，消弹+全屏重创+短时无敌）
// - 3D 全息瞄准准星 + 智能磁吸辅助瞄准 + 擦弹回能 + 翼尖拉烟 + 零 GC/GPU 泄漏资源管理。

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  CRAFT_SPECS,
  EMP_COST,
  FLIGHT_BOUNDS,
  SKY_BIOMES,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type CraftId,
  type GamePhase,
  type SkyFinishSummary,
  type SkySnapshot,
  type WeaponId,
} from "./skydrift-types"
import {
  createBossMesh,
  createCloudOcean,
  createCrystalMesh,
  createEnemyGunshipMesh,
  createEnemyInterceptorMesh,
  createFloatingIslandMesh,
  createGateMesh,
  createGliderMesh,
  createHazardMesh,
  createPickupMesh,
  createReticleMesh,
  createSkyDome,
  createSkyTextures,
  disposeObjectTree,
  type BossRig,
  type GliderRig,
  type SkyTextures,
} from "./skydrift-meshes"
import {
  sfxBossExplode,
  sfxBossWarning,
  sfxCrash,
  sfxCrystal,
  sfxEmpBomb,
  sfxEnemyExplode,
  sfxEnemyHit,
  sfxGameOver,
  sfxGraze,
  sfxLaser,
  sfxLaunch,
  sfxPowerup,
  sfxRing,
  sfxSmash,
} from "./skydrift-audio"

interface GateItem {
  group: THREE.Group
  innerMat: THREE.MeshStandardMaterial
  chevronGroup: THREE.Group
  portalUniforms: {
    uTime: { value: number }
    uColor: { value: THREE.Color }
    uPassed: { value: number }
  }
  passed: boolean
  passedAnim: number
  z: number
  x: number
  y: number
}

interface CrystalItem {
  group: THREE.Group
  gem: THREE.Group
  ring: THREE.Group
  collected: boolean
  z: number
  x: number
  y: number
  phase: number
}

interface HazardItem {
  group: THREE.Group
  r1: THREE.Group
  r2: THREE.Group
  coreUniforms: { uTime: { value: number } }
  hp: number
  broken: boolean
  hit: boolean
  z: number
  x: number
  y: number
}

interface EnemyItem {
  id: number
  kind: "interceptor" | "gunship"
  group: THREE.Group
  hullMat: THREE.MeshPhysicalMaterial
  turret?: THREE.Group
  x: number
  y: number
  z: number
  targetX: number
  targetY: number
  targetZ: number
  hp: number
  maxHp: number
  age: number
  stayTime: number
  phase: number
  fireCd: number
  flashTimer: number
  radius: number
  scoreValue: number
}

interface BossState {
  rig: BossRig
  name: string
  x: number
  y: number
  z: number
  hp: number
  maxHp: number
  phase: 1 | 2
  age: number
  turretCd: number
  spreadCd: number
  spiralCd: number
  escortCd: number
  spiralAngle: number
  flashTimer: number
}

interface PlayerBullet {
  mesh: THREE.Mesh
  pos: THREE.Vector3
  vel: THREE.Vector3
  dmg: number
  life: number
  homing: boolean
  pierce: number
  hitIds: Set<number>
}

interface EnemyBullet {
  group: THREE.Group
  pos: THREE.Vector3
  vel: THREE.Vector3
  life: number
  grazed: boolean
}

interface PickupItem {
  kind: "power" | "shield" | "weapon"
  weaponId?: WeaponId
  group: THREE.Group
  core: THREE.Mesh
  ring: THREE.Mesh
  ring2: THREE.Mesh
  x: number
  y: number
  z: number
  phase: number
}

interface BurstParticle {
  mesh: THREE.Mesh
  vel: THREE.Vector3
  life: number
  maxLife: number
}

interface IslandItem {
  group: THREE.Group
  beaconCrystal: THREE.Mesh
  satellites: THREE.Mesh[]
  z: number
  baseY: number
  phase: number
}

const STAGE_WAVE_DURATION = 34 // 每空域敌机编队持续时间（秒），随后触发 BOSS 来袭！

/** 动态翼尖涡流拉烟带（AdditiveBlending + 顶点色渐变淡出，零 GC） */
class WingTrail {
  public readonly mesh: THREE.Mesh
  private readonly segs: number
  private readonly history: THREE.Vector3[]
  private readonly positions: Float32Array
  private readonly colors: Float32Array
  private readonly mat: THREE.MeshBasicMaterial
  private readonly cTemp = new THREE.Color()

  constructor(segs: number, colorHex: string) {
    this.segs = segs
    this.history = Array.from({ length: segs }, () => new THREE.Vector3())
    this.positions = new Float32Array(segs * 2 * 3)
    this.colors = new Float32Array(segs * 2 * 3)

    const indices: number[] = []
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices.push(a, c, b, b, c, d)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3))
    geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 3))
    geo.setIndex(indices)

    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.cTemp.set(colorHex)
    this.mesh = new THREE.Mesh(geo, this.mat)
    this.mesh.frustumCulled = false
  }

  public setColor(colorHex: string): void {
    this.cTemp.set(colorHex)
  }

  public reset(pos: THREE.Vector3): void {
    for (const p of this.history) p.copy(pos)
  }

  public update(anchorPos: THREE.Vector3, flowSpeedZ: number, dt: number, intensity: number, halfWidth: number): void {
    for (let i = this.segs - 1; i > 0; i--) {
      this.history[i].copy(this.history[i - 1])
      this.history[i].z += flowSpeedZ * dt
    }
    this.history[0].copy(anchorPos)

    for (let i = 0; i < this.segs; i++) {
      const t = i / (this.segs - 1)
      const fade = (1 - t) * (1 - t) * intensity
      const w = halfWidth * (1 - t * 0.85)
      const p = this.history[i]
      const vi = i * 6

      this.positions[vi] = p.x - w
      this.positions[vi + 1] = p.y
      this.positions[vi + 2] = p.z
      this.positions[vi + 3] = p.x + w
      this.positions[vi + 4] = p.y
      this.positions[vi + 5] = p.z

      const r = this.cTemp.r * fade
      const g = this.cTemp.g * fade
      const b = this.cTemp.b * fade
      this.colors[vi] = r
      this.colors[vi + 1] = g
      this.colors[vi + 2] = b
      this.colors[vi + 3] = r
      this.colors[vi + 4] = g
      this.colors[vi + 5] = b
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.color.needsUpdate = true
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}

export class SkyDriftEngine {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private fog: THREE.FogExp2
  private hemiLight: THREE.HemisphereLight
  private keyLight: THREE.DirectionalLight
  private rimLight: THREE.DirectionalLight
  private pmrem: THREE.PMREMGenerator
  private envRT: THREE.WebGLRenderTarget
  private textures: SkyTextures

  private skyDome: ReturnType<typeof createSkyDome>
  private cloudOcean: ReturnType<typeof createCloudOcean>
  private glider: GliderRig
  private reticle: ReturnType<typeof createReticleMesh>
  private trailL: WingTrail
  private trailR: WingTrail
  private tipWorldL = new THREE.Vector3()
  private tipWorldR = new THREE.Vector3()

  // 共享子弹几何与材质（零 Shader 重编译、零 GC 抖动）
  private boltGeo: THREE.CapsuleGeometry
  private railGeo: THREE.CapsuleGeometry
  private bulletMats: Record<WeaponId, THREE.MeshBasicMaterial>
  private enemyBulletCoreGeo: THREE.SphereGeometry
  private enemyBulletCoreMat: THREE.MeshBasicMaterial
  private enemyBulletShellGeo: THREE.SphereGeometry
  private enemyBulletShellMat: THREE.MeshBasicMaterial

  private gates: GateItem[] = []
  private crystals: CrystalItem[] = []
  private hazards: HazardItem[] = []
  private enemies: EnemyItem[] = []
  private boss: BossState | null = null
  private playerBullets: PlayerBullet[] = []
  private enemyBullets: EnemyBullet[] = []
  private pickups: PickupItem[] = []
  private islands: IslandItem[] = []
  private particles: BurstParticle[] = []
  private nextBulletId = 1
  private nextEnemyId = 1

  private windLines: THREE.LineSegments
  private windSpeeds: Float32Array
  private windLengths: Float32Array
  private burstGeo = new THREE.SphereGeometry(0.22, 8, 8)
  private shockwaveRing: THREE.Mesh
  private empDome: THREE.Mesh

  private rafId = 0
  private lastNow = 0
  private time = 0
  private disposed = false

  // 游戏状态
  private phase: GamePhase = "menu"
  private craftId: CraftId = "zephyr"
  private px = 0
  private py = 5.4
  private vx = 0
  private vy = 0
  private bank = 0
  private pitch = 0
  private speed = 34
  private speedOffset = 0
  private distance = 0
  private score = 0
  private combo = 0
  private bestCombo = 0
  private rings = 0
  private kills = 0
  private bosses = 0
  private stage = 1
  private shield = 4
  private maxShield = 4
  private weapon: WeaponId = "pulse"
  private weaponLevel = 1
  private overdrive = 60 // 开局自带 1 发 EMP 清屏大招！
  private empTimer = 0
  private rapidTimer = 0
  private invulnTimer = 0
  private shake = 0
  private waveTimer = 0
  private fireCd = 0

  // 波次导演器
  private stageWaveTime = 0
  private squadCd = 1.6
  private gunshipCd = 7.5
  private bossWarningTimer = 0
  private ringZCursor = -85
  private lastSnapAt = 0

  // 输入状态
  private keys = new Set<string>()
  private pointerTarget: { x: number; y: number } | null = null
  private pointerActive = false

  private onSnapshot: (s: SkySnapshot) => void
  private onFinish: (sum: SkyFinishSummary) => void
  private ro: ResizeObserver

  // 天色插值缓存
  private currentBiomeBlend = 0
  private cZenith = new THREE.Color()
  private cHorizon = new THREE.Color()
  private cSun = new THREE.Color()
  private cFog = new THREE.Color()
  private cCloudTop = new THREE.Color()
  private cCloudBot = new THREE.Color()
  private cCloudRim = new THREE.Color()
  private cAmbient = new THREE.Color()
  private cKey = new THREE.Color()
  private vTemp = new THREE.Vector3()

  constructor(
    container: HTMLElement,
    initialCraft: CraftId,
    onSnapshot: (s: SkySnapshot) => void,
    onFinish: (sum: SkyFinishSummary) => void,
  ) {
    this.container = container
    this.craftId = initialCraft
    this.onSnapshot = onSnapshot
    this.onFinish = onFinish

    // 1. 高清渲染器 + 电影级色调映射
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.98
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(this.renderer.domElement)

    // 2. 场景与大气指数雾
    this.scene = new THREE.Scene()
    this.fog = new THREE.FogExp2(SKY_BIOMES[0].fogColor, 0.0046)
    this.scene.fog = this.fog

    // 3. 相机
    const w = Math.max(240, container.clientWidth)
    const h = Math.max(180, container.clientHeight)
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.4, 420)
    this.renderer.setSize(w, h)

    // 4. PMREM 环境反射
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04)
    this.scene.environment = this.envRT.texture

    // 5. 未来感冷调三点布光（压暗环境基底，突出青蓝/银白金属轮廓边缘光）
    this.hemiLight = new THREE.HemisphereLight(SKY_BIOMES[0].ambientColor, "#0f1e36", 0.62)
    this.scene.add(this.hemiLight)

    this.keyLight = new THREE.DirectionalLight(SKY_BIOMES[0].keyLightColor, 1.95)
    this.keyLight.position.set(18, 32, -16)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(1024, 1024)
    this.keyLight.shadow.camera.near = 2
    this.keyLight.shadow.camera.far = 90
    this.keyLight.shadow.camera.left = -22
    this.keyLight.shadow.camera.right = 22
    this.keyLight.shadow.camera.top = 20
    this.keyLight.shadow.camera.bottom = -20
    this.scene.add(this.keyLight)

    this.rimLight = new THREE.DirectionalLight("#38bdf8", 1.75)
    this.rimLight.position.set(-14, 10, 26)
    this.scene.add(this.rimLight)

    // 6. 天空穹顶 + 翻涌云海 + 程序化 PBR 贴图库 + 高精飞艇 + 翼尖拉烟 + 准星
    this.skyDome = createSkyDome()
    this.scene.add(this.skyDome.mesh)

    this.cloudOcean = createCloudOcean()
    this.scene.add(this.cloudOcean.mesh)

    this.textures = createSkyTextures()
    const spec = CRAFT_SPECS[this.craftId]
    this.weapon = spec.startWeapon
    this.glider = createGliderMesh(spec, this.textures)
    this.glider.root.position.set(0, this.py, 0)
    this.glider.root.updateMatrixWorld(true)
    this.scene.add(this.glider.root)

    this.reticle = createReticleMesh()
    this.reticle.group.visible = false
    this.scene.add(this.reticle.group)

    this.trailL = new WingTrail(26, spec.glowColor)
    this.trailR = new WingTrail(26, spec.glowColor)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    this.trailL.reset(this.tipWorldL)
    this.trailR.reset(this.tipWorldR)
    this.scene.add(this.trailL.mesh, this.trailR.mesh)

    // 共享弹幕几何与材质
    this.boltGeo = new THREE.CapsuleGeometry(0.14, 1.45, 4, 8)
    this.boltGeo.rotateX(Math.PI / 2)
    this.railGeo = new THREE.CapsuleGeometry(0.16, 2.35, 4, 8)
    this.railGeo.rotateX(Math.PI / 2)
    this.bulletMats = {
      pulse: new THREE.MeshBasicMaterial({ color: "#7dd3fc" }),
      spread: new THREE.MeshBasicMaterial({ color: "#fde047" }),
      rail: new THREE.MeshBasicMaterial({ color: "#e879f9" }),
    }
    this.enemyBulletCoreGeo = new THREE.SphereGeometry(0.32, 10, 8)
    this.enemyBulletCoreMat = new THREE.MeshBasicMaterial({ color: "#fff5f5" })
    this.enemyBulletShellGeo = new THREE.SphereGeometry(0.56, 10, 8)
    this.enemyBulletShellMat = new THREE.MeshBasicMaterial({
      color: "#fb7185",
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    // 7. 音爆扩散环 + EMP 全屏半球冲击波
    this.shockwaveRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.12, 10, 44),
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.scene.add(this.shockwaveRing)

    this.empDome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.MeshBasicMaterial({
        color: "#7dd3fc",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        wireframe: true,
      }),
    )
    this.scene.add(this.empDome)

    // 8. 高空疾风流光线
    const windCount = 96
    const windPos = new Float32Array(windCount * 2 * 3)
    this.windSpeeds = new Float32Array(windCount)
    this.windLengths = new Float32Array(windCount)
    for (let i = 0; i < windCount; i++) {
      const wx = (Math.random() - 0.5) * 46
      const wy = 0.6 + Math.random() * 17.5
      const wz = -Math.random() * 145
      const len = 1.8 + Math.random() * 3.4
      this.windSpeeds[i] = 0.85 + Math.random() * 0.75
      this.windLengths[i] = len
      const vi = i * 6
      windPos[vi] = wx
      windPos[vi + 1] = wy
      windPos[vi + 2] = wz
      windPos[vi + 3] = wx
      windPos[vi + 4] = wy
      windPos[vi + 5] = wz + len
    }
    const windGeo = new THREE.BufferGeometry()
    windGeo.setAttribute("position", new THREE.BufferAttribute(windPos, 3))
    this.windLines = new THREE.LineSegments(
      windGeo,
      new THREE.LineBasicMaterial({
        color: "#f8fafc",
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.scene.add(this.windLines)

    // 9. 初始化远景雕塑感浮空群岛
    this.initIslands()

    // 10. 绑定事件与自适应尺寸
    this.ro = new ResizeObserver(() => this.handleResize())
    this.ro.observe(container)
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)

    this.applyBiomeImmediate(0)
    this.emitSnapshot(true)

    this.lastNow = performance.now()
    this.loop(this.lastNow)
  }

  private initIslands(): void {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const scale = 0.92 + Math.random() * 1.35
      const built = createFloatingIslandMesh(this.textures, scale, i + 1)
      const x = side * (22 + Math.random() * 34)
      const y = -4.5 + Math.random() * 13.5
      const z = -26 - i * 32
      built.group.position.set(x, y, z)
      this.scene.add(built.group)
      this.islands.push({
        group: built.group,
        beaconCrystal: built.beaconCrystal,
        satellites: built.satellites,
        z,
        baseY: y,
        phase: Math.random() * Math.PI * 2,
      })
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault()
    }
    this.keys.add(k)
    if (k === " " || k === "shift") {
      if (this.phase === "playing") this.triggerEmp()
    } else if (k === "p" || k === "escape") {
      if (this.phase === "playing" || this.phase === "paused") this.togglePause()
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase())
  }

  public setPointerNormalized(nx: number, ny: number, active: boolean): void {
    this.pointerActive = active
    if (active) {
      this.pointerTarget = {
        x: THREE.MathUtils.clamp(nx * FLIGHT_BOUNDS.halfW * 1.05, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW),
        y: THREE.MathUtils.clamp(
          ((ny + 1) * 0.5) * (FLIGHT_BOUNDS.maxY - FLIGHT_BOUNDS.minY) + FLIGHT_BOUNDS.minY,
          FLIGHT_BOUNDS.minY,
          FLIGHT_BOUNDS.maxY,
        ),
      }
    } else {
      this.pointerTarget = null
    }
  }

  public setCraft(id: CraftId): void {
    if (this.craftId === id) return
    this.craftId = id
    this.scene.remove(this.glider.root)
    disposeObjectTree(this.glider.root)

    const spec = CRAFT_SPECS[id]
    this.weapon = spec.startWeapon
    this.glider = createGliderMesh(spec, this.textures)
    this.glider.root.position.set(this.px, this.py, 0)
    this.glider.root.updateMatrixWorld(true)
    this.scene.add(this.glider.root)

    this.trailL.setColor(spec.glowColor)
    this.trailR.setColor(spec.glowColor)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    this.trailL.reset(this.tipWorldL)
    this.trailR.reset(this.tipWorldR)
    this.emitSnapshot(true)
  }

  /** 兼容旧按钮调用：释放 EMP 清屏星爆大招 */
  public triggerBoost(): void {
    this.triggerEmp()
  }

  /** 释放 EMP 清屏星爆（耗能 50，清屏敌弹 + 全场重创 + 1.8s 无敌） */
  public triggerEmp(): void {
    if (this.phase !== "playing" || this.empTimer > 0.35) return
    if (this.overdrive < EMP_COST) return
    this.overdrive = Math.max(0, this.overdrive - EMP_COST)
    this.empTimer = 1.05
    this.waveTimer = 0.45
    this.invulnTimer = Math.max(this.invulnTimer, 1.8)
    this.shake = Math.max(this.shake, 1.15)

    // 1. 清空全屏敌方弹幕并转化为得分火花！
    let clearedBullets = 0
    for (const eb of this.enemyBullets) {
      clearedBullets++
      if (clearedBullets <= 18) {
        this.spawnBurst(eb.pos, "#7dd3fc", 3, 7)
      }
      this.scene.remove(eb.group)
    }
    this.enemyBullets = []
    this.score += clearedBullets * 25

    // 2. 重创所有敌机与浮标
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.hp -= 120
      e.flashTimer = 0.2
      if (e.hp <= 0) {
        this.killEnemy(i)
      }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]
      if (!h.broken) {
        h.broken = true
        this.score += 180
        this.spawnBurst(new THREE.Vector3(h.x, h.y, h.z), "#fb923c", 14, 15)
        this.scene.remove(h.group)
        disposeObjectTree(h.group)
        this.hazards.splice(i, 1)
      }
    }

    // 3. 重创 BOSS
    if (this.boss) {
      this.damageBoss(165 + this.stage * 25)
    }

    sfxEmpBomb()
    this.emitSnapshot(true)
  }

  public togglePause(): void {
    if (this.phase === "playing") {
      this.phase = "paused"
      this.emitSnapshot(true)
    } else if (this.phase === "paused") {
      this.phase = "playing"
      this.lastNow = performance.now()
      this.emitSnapshot(true)
    }
  }

  public startRun(): void {
    this.clearDynamicEntities()
    const spec = CRAFT_SPECS[this.craftId]
    this.px = 0
    this.py = 5.4
    this.vx = 0
    this.vy = 0
    this.bank = 0
    this.pitch = 0
    this.speed = 34
    this.distance = 0
    this.score = 0
    this.combo = 0
    this.bestCombo = 0
    this.rings = 0
    this.kills = 0
    this.bosses = 0
    this.stage = 1
    this.maxShield = spec.maxShield
    this.shield = spec.maxShield
    this.weapon = spec.startWeapon
    this.weaponLevel = 1
    this.overdrive = 60
    this.empTimer = 0
    this.rapidTimer = 0
    this.invulnTimer = 0
    this.shake = 0
    this.waveTimer = 0
    this.fireCd = 0.2
    this.stageWaveTime = 0
    this.squadCd = 1.2
    this.gunshipCd = 8.0
    this.bossWarningTimer = 0
    this.ringZCursor = -75
    this.currentBiomeBlend = 0
    this.phase = "playing"

    this.glider.root.position.set(0, this.py, 0)
    this.glider.root.rotation.set(0, 0, 0)
    this.glider.root.updateMatrixWorld(true)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    this.trailL.reset(this.tipWorldL)
    this.trailR.reset(this.tipWorldR)
    this.reticle.group.visible = true

    this.applyBiomeImmediate(0)

    // 开局直接送上 1 组引导星环 + 第一波前掠拦截机编队！
    this.spawnRingAndCrystals(-76, true)
    this.spawnInterceptorSquad(3, 0, 6.2)

    sfxLaunch()
    this.emitSnapshot(true)
  }

  public backToMenu(): void {
    this.clearDynamicEntities()
    this.phase = "menu"
    this.px = 0
    this.py = 5.4
    this.bank = 0
    this.pitch = 0
    this.empTimer = 0
    this.rapidTimer = 0
    this.reticle.group.visible = false
    this.applyBiomeImmediate(0)
    this.emitSnapshot(true)
  }

  private clearDynamicEntities(): void {
    for (const g of this.gates) { this.scene.remove(g.group); disposeObjectTree(g.group) }
    for (const c of this.crystals) { this.scene.remove(c.group); disposeObjectTree(c.group) }
    for (const h of this.hazards) { this.scene.remove(h.group); disposeObjectTree(h.group) }
    for (const e of this.enemies) { this.scene.remove(e.group); disposeObjectTree(e.group) }
    for (const pk of this.pickups) { this.scene.remove(pk.group); disposeObjectTree(pk.group) }
    for (const b of this.playerBullets) this.scene.remove(b.mesh)
    for (const eb of this.enemyBullets) this.scene.remove(eb.group)
    for (const p of this.particles) {
      this.scene.remove(p.mesh)
      ;(p.mesh.material as THREE.Material).dispose()
    }
    if (this.boss) {
      this.scene.remove(this.boss.rig.group)
      disposeObjectTree(this.boss.rig.group)
      this.boss = null
    }
    this.gates = []
    this.crystals = []
    this.hazards = []
    this.enemies = []
    this.pickups = []
    this.playerBullets = []
    this.enemyBullets = []
    this.particles = []
  }

  /** 生成战术星环（穿过获得连击、超能与 3.5s 射速激增！）+ 引路光晶 */
  private spawnRingAndCrystals(z: number, isStarter = false): void {
    const gateX = isStarter ? 0 : (Math.random() - 0.5) * 14
    const gateY = isStarter ? 5.6 : 4.0 + Math.random() * 4.8

    const gm = createGateMesh(this.textures)
    gm.group.position.set(gateX, gateY, z)
    this.scene.add(gm.group)
    this.gates.push({ ...gm, passed: false, passedAnim: 0, z, x: gateX, y: gateY })

    for (let i = 0; i < 3; i++) {
      const cm = createCrystalMesh(this.textures)
      const cx = gateX + Math.sin(i * 0.9) * (isStarter ? 0 : 0.4)
      const cy = gateY + (i - 1) * 0.15
      const cz = z + 9 + i * 4.5
      cm.group.position.set(cx, cy, cz)
      this.scene.add(cm.group)
      this.crystals.push({ ...cm, collected: false, z: cz, x: cx, y: cy, phase: Math.random() * 6.28 })
    }

    if (isStarter) return
    const hm = createHazardMesh(this.textures)
    let hx = gateX > 0 ? gateX - 6.6 : gateX + 6.6
    hx = THREE.MathUtils.clamp(hx + (Math.random() - 0.5) * 3, -FLIGHT_BOUNDS.halfW + 1.2, FLIGHT_BOUNDS.halfW - 1.2)
    const hy = THREE.MathUtils.clamp(gateY + (Math.random() - 0.5) * 2.5, FLIGHT_BOUNDS.minY + 1, FLIGHT_BOUNDS.maxY - 1)
    const hz = z - 12
    hm.group.position.set(hx, hy, hz)
    this.scene.add(hm.group)
    this.hazards.push({ ...hm, hp: 38 + this.stage * 10, broken: false, hit: false, z: hz, x: hx, y: hy })
  }

  /** 生成敌方轻型拦截机 V 型编队 */
  private spawnInterceptorSquad(count: number, centerX: number, centerY: number): void {
    const baseHp = 34 + (this.stage - 1) * 16
    for (let i = 0; i < count; i++) {
      const offsetIdx = i - (count - 1) * 0.5
      const tx = THREE.MathUtils.clamp(centerX + offsetIdx * 3.8, -FLIGHT_BOUNDS.halfW + 1.8, FLIGHT_BOUNDS.halfW - 1.8)
      const ty = THREE.MathUtils.clamp(centerY + Math.abs(offsetIdx) * 1.15 - 0.6, FLIGHT_BOUNDS.minY + 1.2, FLIGHT_BOUNDS.maxY - 1.0)
      const tz = -26 - Math.abs(offsetIdx) * 4.5 - Math.random() * 4

      const built = createEnemyInterceptorMesh(this.textures)
      built.group.position.set(tx * 1.4, ty + 4.5, -88 - i * 6)
      this.scene.add(built.group)
      this.enemies.push({
        id: this.nextEnemyId++,
        kind: "interceptor",
        group: built.group,
        hullMat: built.hullMat,
        x: built.group.position.x,
        y: built.group.position.y,
        z: built.group.position.z,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        hp: baseHp,
        maxHp: baseHp,
        age: 0,
        stayTime: 10 + Math.random() * 3,
        phase: Math.random() * Math.PI * 2,
        fireCd: 1.5 + i * 0.35 + Math.random() * 0.6,
        flashTimer: 0,
        radius: 2.05,
        scoreValue: 180,
      })
    }
  }

  /** 生成敌方重装双体炮艇（击破稳定掉落强化球！） */
  private spawnGunship(): void {
    const side = Math.random() < 0.5 ? -1 : 1
    const tx = side * (2.5 + Math.random() * 4.8)
    const ty = 4.6 + Math.random() * 3.8
    const built = createEnemyGunshipMesh(this.textures)
    built.group.position.set(tx * 1.5, ty + 2, -96)
    this.scene.add(built.group)
    const maxHp = 135 + (this.stage - 1) * 55
    this.enemies.push({
      id: this.nextEnemyId++,
      kind: "gunship",
      group: built.group,
      hullMat: built.hullMat,
      turret: built.turret,
      x: built.group.position.x,
      y: built.group.position.y,
      z: built.group.position.z,
      targetX: tx,
      targetY: ty,
      targetZ: -29 - Math.random() * 5,
      hp: maxHp,
      maxHp,
      age: 0,
      stayTime: 16,
      phase: Math.random() * Math.PI * 2,
      fireCd: 1.8,
      flashTimer: 0,
      radius: 2.85,
      scoreValue: 520,
    })
  }

  /** 召唤关底巨型浮空战舰 BOSS */
  private spawnBoss(): void {
    const bIdx = (this.stage - 1) % SKY_BIOMES.length
    const biome = SKY_BIOMES[bIdx]
    const rig = createBossMesh(this.textures, biome.bossHull, biome.bossAccent, biome.bossGlow)
    rig.group.position.set(0, 12, -108)
    this.scene.add(rig.group)
    const maxHp = 780 + (this.stage - 1) * 540
    this.boss = {
      rig,
      name: this.stage > 3 ? `${biome.bossName} Mk.${Math.ceil(this.stage / 3)}` : biome.bossName,
      x: 0,
      y: 12,
      z: -108,
      hp: maxHp,
      maxHp,
      phase: 1,
      age: 0,
      turretCd: 2.2,
      spreadCd: 3.1,
      spiralCd: 1.2,
      escortCd: 9.0,
      spiralAngle: 0,
      flashTimer: 0,
    }
    this.emitSnapshot(true)
  }

  /** 生成战场补给核（火力 / 护盾 / 武器切换） */
  private spawnPickup(x: number, y: number, z: number, forceKind?: "power" | "shield" | "weapon"): void {
    let kind: "power" | "shield" | "weapon" = forceKind ?? "power"
    if (!forceKind) {
      const r = Math.random()
      if (this.shield < this.maxShield && r < 0.24) kind = "shield"
      else if (r < 0.56) kind = "weapon"
      else kind = "power"
    }
    let weaponId: WeaponId | undefined
    let colorHex = "#fde047"
    if (kind === "shield") {
      colorHex = "#34d399"
    } else if (kind === "weapon") {
      const others = WEAPON_ORDER.filter((w) => w !== this.weapon)
      weaponId = others[Math.floor(Math.random() * others.length)]
      colorHex = WEAPON_SPECS[weaponId].color
    }

    const built = createPickupMesh(this.textures, colorHex, kind)
    built.group.position.set(x, y, z)
    this.scene.add(built.group)
    this.pickups.push({
      kind,
      weaponId,
      group: built.group,
      core: built.core,
      ring: built.ring,
      ring2: built.ring2,
      x,
      y,
      z,
      phase: Math.random() * 6.28,
    })
  }

  /** 发射玩家主炮（3 种武器 × Lv.1–Lv.4 弹道成长） */
  private firePlayerWeapon(): void {
    const target = this.findBestAimTarget()
    const baseSpeed = 108
    const lvl = this.weaponLevel

    const spawnShot = (ox: number, oy: number, angleX: number, angleY: number, dmg: number, homing = false, pierce = 0) => {
      const isRail = this.weapon === "rail"
      const mesh = new THREE.Mesh(isRail ? this.railGeo : this.boltGeo, this.bulletMats[this.weapon])
      const pos = new THREE.Vector3(this.px + ox, this.py + oy, -1.6)
      mesh.position.copy(pos)
      const dir = new THREE.Vector3(Math.sin(angleX), Math.sin(angleY), -Math.cos(angleX)).normalize()

      // 智能辅助瞄准微偏（在追尾 3D 视角中极大提升射击命中爽感！）
      if (target && !homing) {
        const toT = this.vTemp.set(target.x - pos.x, target.y - pos.y, target.z - pos.z).normalize()
        if (toT.z < -0.55) {
          dir.lerp(toT, 0.52).normalize()
        }
      }
      mesh.lookAt(pos.x + dir.x * 10, pos.y + dir.y * 10, pos.z + dir.z * 10)
      this.scene.add(mesh)
      this.playerBullets.push({
        mesh,
        pos,
        vel: dir.multiplyScalar(isRail ? baseSpeed * 1.24 : baseSpeed),
        dmg,
        life: 1.35,
        homing,
        pierce,
        hitIds: new Set<number>(),
      })
    }

    if (this.weapon === "pulse") {
      const dmg = 11 + lvl * 2.2
      spawnShot(-0.62, -0.05, 0, 0, dmg)
      spawnShot(0.62, -0.05, 0, 0, dmg)
      if (lvl >= 2) spawnShot(0, 0.12, 0, 0, dmg * 0.95)
      if (lvl >= 3) {
        spawnShot(-1.45, -0.05, -0.035, 0, dmg * 0.85)
        spawnShot(1.45, -0.05, 0.035, 0, dmg * 0.85)
      }
      if (lvl >= 4) {
        spawnShot(-2.25, -0.02, -0.065, 0.015, dmg * 0.8)
        spawnShot(2.25, -0.02, 0.065, 0.015, dmg * 0.8)
      }
      this.fireCd = this.rapidTimer > 0 ? 0.08 : 0.115
    } else if (this.weapon === "spread") {
      const dmg = 10 + lvl * 1.8
      const count = lvl === 1 ? 3 : lvl === 2 ? 5 : lvl === 3 ? 7 : 9
      const maxAngle = 0.08 + lvl * 0.045
      for (let i = 0; i < count; i++) {
        const f = (i / (count - 1)) * 2 - 1
        spawnShot(f * 0.65, -0.04, f * maxAngle, Math.abs(f) * 0.01, dmg)
      }
      this.fireCd = this.rapidTimer > 0 ? 0.13 : 0.185
    } else {
      // 追踪光束：自动制导穿甲光矛
      const dmg = 15 + lvl * 3.2
      const pairs = lvl === 1 ? 1 : lvl === 2 ? 1.5 : 2
      if (pairs === 1) {
        spawnShot(-0.75, 0, -0.04, 0.01, dmg, true, 1)
        spawnShot(0.75, 0, 0.04, 0.01, dmg, true, 1)
      } else if (pairs === 1.5) {
        spawnShot(0, 0.15, 0, 0, dmg * 1.05, true, 1)
        spawnShot(-1.2, -0.05, -0.08, 0.02, dmg * 0.9, true, 1)
        spawnShot(1.2, -0.05, 0.08, 0.02, dmg * 0.9, true, 1)
      } else {
        spawnShot(-0.65, 0.1, -0.03, 0, dmg, true, 2)
        spawnShot(0.65, 0.1, 0.03, 0, dmg, true, 2)
        spawnShot(-1.7, -0.06, -0.1, 0.02, dmg * 0.85, true, 1)
        spawnShot(1.7, -0.06, 0.1, 0.02, dmg * 0.85, true, 1)
        if (lvl >= 4) spawnShot(0, 0.2, 0, 0.02, dmg * 1.15, true, 2)
      }
      this.fireCd = this.rapidTimer > 0 ? 0.11 : 0.155
    }

    sfxLaser(this.weapon)
  }

  /** 发射高对比度敌方能量弹（朝向目标向量） */
  private spawnEnemyBullet(origin: THREE.Vector3, dir: THREE.Vector3, speed: number): void {
    const g = new THREE.Group()
    g.position.copy(origin)
    g.add(new THREE.Mesh(this.enemyBulletCoreGeo, this.enemyBulletCoreMat))
    g.add(new THREE.Mesh(this.enemyBulletShellGeo, this.enemyBulletShellMat))
    this.scene.add(g)
    this.enemyBullets.push({
      group: g,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(speed),
      life: 4.5,
      grazed: false,
    })
  }

  /** 查找前方准星内最佳目标（优先近距/正对的敌机，其次 BOSS 核心） */
  private findBestAimTarget(): { x: number; y: number; z: number } | null {
    let best: { x: number; y: number; z: number } | null = null
    let bestScore = Infinity

    for (const e of this.enemies) {
      if (e.z > -3 || e.z < -78) continue
      const lateral = Math.hypot(e.x - this.px, e.y - this.py)
      if (lateral > 7.5) continue
      const sc = lateral * 2.2 + Math.abs(e.z) * 0.18
      if (sc < bestScore) {
        bestScore = sc
        best = { x: e.x, y: e.y, z: e.z }
      }
    }
    if (this.boss && this.boss.z > -52) {
      const bx = this.boss.x
      const by = this.boss.y - 0.1
      const bz = this.boss.z + 4.35
      const lateral = Math.hypot(bx - this.px, by - this.py)
      if (lateral < 9.5 && lateral * 1.9 + Math.abs(bz) * 0.15 < bestScore) {
        best = { x: bx, y: by, z: bz }
      }
    }
    return best
  }

  /** 击毁敌机结算 + 爆裂粒子 + 补给掉落 */
  private killEnemy(idx: number): void {
    const e = this.enemies[idx]
    const heavy = e.kind === "gunship"
    this.kills += 1
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.score += e.scoreValue * Math.min(8, Math.max(1, Math.floor(1 + this.combo * 0.25)))
    const spec = CRAFT_SPECS[this.craftId]
    this.overdrive = Math.min(100, this.overdrive + (heavy ? 14 : 6.5) * spec.boostRate)
    this.shake = Math.max(this.shake, heavy ? 0.55 : 0.22)
    this.spawnBurst(new THREE.Vector3(e.x, e.y, e.z), heavy ? "#fb923c" : "#fb7185", heavy ? 26 : 16, heavy ? 17 : 13)
    sfxEnemyExplode(heavy)

    if (heavy) {
      this.spawnPickup(e.x, e.y, e.z)
    } else if (Math.random() < 0.22) {
      this.spawnPickup(e.x, e.y, e.z)
    }

    this.scene.remove(e.group)
    disposeObjectTree(e.group)
    this.enemies.splice(idx, 1)
  }

  /** 对 BOSS 造成伤害并处理阶段切换 / 爆破胜利 */
  private damageBoss(dmg: number): void {
    if (!this.boss) return
    this.boss.hp = Math.max(0, this.boss.hp - dmg)
    this.boss.flashTimer = 0.08
    if (this.boss.phase === 1 && this.boss.hp <= this.boss.maxHp * 0.5) {
      this.boss.phase = 2
      this.shake = Math.max(this.shake, 0.85)
      this.spawnBurst(new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z + 3), "#fbbf24", 30, 18)
      sfxBossWarning()
    }
    if (this.boss.hp <= 0) {
      const bp = new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z)
      // 巨型连锁爆破！
      this.spawnBurst(bp, "#fde047", 40, 22)
      this.spawnBurst(bp.clone().add(new THREE.Vector3(-4, 0, 2)), "#fb923c", 24, 18)
      this.spawnBurst(bp.clone().add(new THREE.Vector3(4, 1, 2)), "#fb7185", 24, 18)
      // 清屏残留敌弹
      for (const eb of this.enemyBullets) this.scene.remove(eb.group)
      this.enemyBullets = []

      this.scene.remove(this.boss.rig.group)
      disposeObjectTree(this.boss.rig.group)
      this.boss = null

      this.bosses += 1
      this.score += 2500 * this.stage
      this.shield = Math.min(this.maxShield, this.shield + 1)
      if (this.weaponLevel < 4) this.weaponLevel += 1
      else this.overdrive = Math.min(100, this.overdrive + 30)
      this.overdrive = Math.min(100, this.overdrive + 25)
      this.waveTimer = 0.5
      this.shake = 1.35

      // 迈入下一空域！
      this.stage += 1
      this.stageWaveTime = 0
      this.squadCd = 2.8
      this.gunshipCd = 9.0
      sfxBossExplode()
      this.emitSnapshot(true)
    }
  }

  /** 玩家护盾受击处理 */
  private hitPlayer(biomeName: string): boolean {
    if (this.invulnTimer > 0) return false
    this.shield = Math.max(0, this.shield - 1)
    this.combo = 0
    this.invulnTimer = 1.7
    this.shake = 1.15
    this.spawnBurst(new THREE.Vector3(this.px, this.py, 0), "#f43f5e", 26, 16)
    sfxCrash()
    if (this.shield <= 0) {
      this.phase = "gameover"
      this.reticle.group.visible = false
      sfxGameOver()
      this.emitSnapshot(true, biomeName)
      this.onFinish({
        craftId: this.craftId,
        score: Math.round(this.score),
        distance: Math.round(this.distance),
        stage: this.stage,
        bestCombo: this.bestCombo,
        rings: this.rings,
        kills: this.kills,
        bosses: this.bosses,
      })
      return true
    }
    this.emitSnapshot(true, biomeName)
    return false
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: string, count = 16, speed = 12): void {
    const baseMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.burstGeo, baseMat.clone())
      m.position.copy(pos)
      const theta = Math.random() * Math.PI * 2
      const phi = Math.random() * Math.PI
      const spd = (0.4 + Math.random() * 0.75) * speed
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd + this.speed * 0.12,
      )
      this.scene.add(m)
      this.particles.push({ mesh: m, vel, life: 0.42 + Math.random() * 0.25, maxLife: 0.65 })
    }
    baseMat.dispose()
  }

  private applyBiomeImmediate(biomeIdx: number): void {
    const a = SKY_BIOMES[biomeIdx % SKY_BIOMES.length]
    this.cZenith.set(a.zenith)
    this.cHorizon.set(a.horizon)
    this.cSun.set(a.sunColor)
    this.cFog.set(a.fogColor)
    this.cCloudTop.set(a.cloudTop)
    this.cCloudBot.set(a.cloudBot)
    this.cCloudRim.set(a.cloudRim)
    this.cAmbient.set(a.ambientColor)
    this.cKey.set(a.keyLightColor)
    this.pushBiomeUniforms(0.92 - (biomeIdx % SKY_BIOMES.length) * 0.12)
  }

  private applyBiomeSmooth(dt: number): string {
    const targetIdx = (this.stage - 1) % SKY_BIOMES.length
    // 平滑趋近当前空域色系
    this.currentBiomeBlend = THREE.MathUtils.lerp(this.currentBiomeBlend, targetIdx, dt * 0.45)
    const a = SKY_BIOMES[targetIdx]
    const k = Math.min(1, dt * 1.4)

    this.cZenith.lerp(new THREE.Color(a.zenith), k)
    this.cHorizon.lerp(new THREE.Color(a.horizon), k)
    this.cSun.lerp(new THREE.Color(a.sunColor), k)
    this.cFog.lerp(new THREE.Color(a.fogColor), k)
    this.cCloudTop.lerp(new THREE.Color(a.cloudTop), k)
    this.cCloudBot.lerp(new THREE.Color(a.cloudBot), k)
    this.cCloudRim.lerp(new THREE.Color(a.cloudRim), k)
    this.cAmbient.lerp(new THREE.Color(a.ambientColor), k)
    this.cKey.lerp(new THREE.Color(a.keyLightColor), k)
    this.pushBiomeUniforms(0.92 - targetIdx * 0.12)
    return a.name
  }

  private pushBiomeUniforms(targetStar: number): void {
    this.skyDome.uniforms.uZenith.value.copy(this.cZenith)
    this.skyDome.uniforms.uHorizon.value.copy(this.cHorizon)
    this.skyDome.uniforms.uSunColor.value.copy(this.cSun)
    this.skyDome.uniforms.uStarAlpha.value = THREE.MathUtils.lerp(this.skyDome.uniforms.uStarAlpha.value, targetStar, 0.04)

    this.cloudOcean.uniforms.uCloudTop.value.copy(this.cCloudTop)
    this.cloudOcean.uniforms.uCloudBot.value.copy(this.cCloudBot)
    this.cloudOcean.uniforms.uCloudRim.value.copy(this.cCloudRim)
    this.cloudOcean.uniforms.uFogColor.value.copy(this.cFog)

    this.fog.color.copy(this.cFog)
    this.hemiLight.color.copy(this.cAmbient)
    this.keyLight.color.copy(this.cKey)
  }

  private stepGliderDetails(dt: number, flowSpeed: number, boostFactor: number): void {
    const spinRate = 18 + boostFactor * 26
    for (const fan of this.glider.turbines) {
      fan.rotation.z += dt * spinRate
    }
    if (this.glider.tailHalo) {
      this.glider.tailHalo.rotation.z = Math.PI * 0.02 + Math.sin(this.time * 2.2) * 0.045
    }

    const pulse = 0.65 + 0.35 * Math.sin(this.time * 8.5)
    for (let i = 0; i < this.glider.strobes.length; i++) {
      const s = this.glider.strobes[i]
      const sz = i === 0 ? 0.32 + pulse * 0.18 : 0.4 + pulse * 0.12
      s.scale.set(sz, sz, 1)
      ;(s.material as THREE.SpriteMaterial).opacity = 0.65 + pulse * 0.35
    }

    const flLen = (0.88 + boostFactor * 1.45) + Math.sin(this.time * 36) * 0.14
    const flRad = 1.0 + boostFactor * 0.35
    this.glider.flameL.scale.set(flRad, flRad, flLen)
    this.glider.flameR.scale.set(flRad, flRad, flLen)
    this.glider.flameCenter.scale.set(flRad * 1.05, flRad * 1.05, flLen * 1.08)

    this.glider.root.updateMatrixWorld(true)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    const trailIntensity = Math.min(1, 0.32 + boostFactor * 0.68 + Math.abs(this.bank) * 0.7)
    const trailWidth = 0.048 + boostFactor * 0.055
    this.trailL.update(this.tipWorldL, flowSpeed, dt, trailIntensity, trailWidth)
    this.trailR.update(this.tipWorldR, flowSpeed, dt, trailIntensity, trailWidth)
  }

  private handleResize(): void {
    if (this.disposed) return
    const w = Math.max(240, this.container.clientWidth)
    const h = Math.max(180, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private loop = (now: number) => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.loop)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000))
    this.lastNow = now

    if (this.phase !== "paused") {
      this.time += dt
      this.step(dt)
    }

    this.renderer.render(this.scene, this.camera)
  }

  private step(dt: number): void {
    const spec = CRAFT_SPECS[this.craftId]
    this.skyDome.uniforms.uTime.value = this.time
    this.cloudOcean.uniforms.uTime.value = this.time

    // 菜单展示态：近距离电影级环绕巡航
    if (this.phase === "menu" || this.phase === "gameover") {
      this.speedOffset += dt * 16
      this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
      const hoverY = 5.55 + Math.sin(this.time * 1.25) * 0.35
      this.glider.root.position.set(Math.sin(this.time * 0.6) * 0.35, hoverY, 0)
      this.glider.root.rotation.set(
        Math.sin(this.time * 0.95) * 0.04,
        Math.sin(this.time * 0.36) * 0.52,
        Math.cos(this.time * 0.6) * 0.14,
      )
      const camAngle = Math.sin(this.time * 0.28) * 0.58
      const camDist = 8.4
      const camX = Math.sin(camAngle) * camDist
      const camZ = Math.cos(camAngle) * camDist
      this.camera.position.lerp(new THREE.Vector3(camX, hoverY + 2.25, camZ), 0.05)
      this.camera.lookAt(0, hoverY + 0.05, -0.8)
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50, 0.05)
      this.camera.updateProjectionMatrix()

      this.stepGliderDetails(dt, 18, 0.08)
      this.stepIslands(dt, 12)
      this.stepWind(dt, 20)
      this.stepParticles(dt)
      return
    }

    // ==================== 正式空战飞行态 ====================
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt)
    if (this.waveTimer > 0) this.waveTimer = Math.max(0, this.waveTimer - dt)
    if (this.empTimer > 0) this.empTimer = Math.max(0, this.empTimer - dt)
    if (this.rapidTimer > 0) this.rapidTimer = Math.max(0, this.rapidTimer - dt)
    this.shake = Math.max(0, this.shake - dt * 2.8)

    this.overdrive = Math.min(100, this.overdrive + dt * 2.6 * spec.boostRate)
    const targetSpeed = this.empTimer > 0 ? 54 : Math.min(48, 34 + (this.stage - 1) * 3)
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, dt * 3.8)
    const moveZ = this.speed * dt
    this.speedOffset += moveZ
    this.distance += moveZ * 0.65
    this.score += moveZ * 0.14

    this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
    const biomeName = this.applyBiomeSmooth(dt)

    // 操控输入
    let ix = 0
    let iy = 0
    if (this.keys.has("arrowleft") || this.keys.has("a")) ix -= 1
    if (this.keys.has("arrowright") || this.keys.has("d")) ix += 1
    if (this.keys.has("arrowup") || this.keys.has("w")) iy += 1
    if (this.keys.has("arrowdown") || this.keys.has("s")) iy -= 1

    const maxSpd = 19.5 * spec.handling
    if (this.pointerActive && this.pointerTarget && ix === 0 && iy === 0) {
      const dx = this.pointerTarget.x - this.px
      const dy = this.pointerTarget.y - this.py
      this.vx = THREE.MathUtils.lerp(this.vx, THREE.MathUtils.clamp(dx * 5.8, -maxSpd, maxSpd), dt * 12)
      this.vy = THREE.MathUtils.lerp(this.vy, THREE.MathUtils.clamp(dy * 5.8, -maxSpd * 0.88, maxSpd * 0.88), dt * 12)
    } else {
      this.vx = THREE.MathUtils.lerp(this.vx, ix * maxSpd, dt * 9.5)
      this.vy = THREE.MathUtils.lerp(this.vy, iy * maxSpd * 0.88, dt * 9.5)
    }

    this.px = THREE.MathUtils.clamp(this.px + this.vx * dt, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW)
    this.py = THREE.MathUtils.clamp(this.py + this.vy * dt, FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.maxY)

    this.bank = THREE.MathUtils.lerp(this.bank, -this.vx * 0.036, dt * 9.5)
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.vy * 0.026, dt * 9.5)
    this.glider.root.position.set(this.px, this.py, 0)
    this.glider.root.rotation.set(this.pitch, -this.vx * 0.012, this.bank)

    const boostGlow = this.empTimer > 0 ? 1.0 : this.rapidTimer > 0 ? 0.55 : 0.0
    this.stepGliderDetails(dt, this.speed, boostGlow)

    // 护盾闪光
    const sm = this.glider.shieldMesh.material as THREE.MeshBasicMaterial
    if (this.empTimer > 0) sm.opacity = 0.28 + Math.sin(this.time * 24) * 0.08
    else if (this.invulnTimer > 0) sm.opacity = Math.sin(this.time * 32) > 0 ? 0.38 : 0.06
    else sm.opacity = 0

    // 音爆扩散环
    const wm = this.shockwaveRing.material as THREE.MeshBasicMaterial
    if (this.waveTimer > 0) {
      const p = 1 - this.waveTimer / 0.45
      this.shockwaveRing.position.set(this.px, this.py, -0.5)
      this.shockwaveRing.scale.setScalar(1 + p * 7.5)
      wm.opacity = (1 - p) * 0.78
    } else {
      wm.opacity = 0
    }

    // EMP 全屏扩散球
    const em = this.empDome.material as THREE.MeshBasicMaterial
    if (this.empTimer > 0) {
      const p = 1 - this.empTimer / 1.05
      this.empDome.position.set(this.px, this.py, -6)
      this.empDome.scale.setScalar(2 + p * 68)
      this.empDome.rotation.y += dt * 1.4
      em.opacity = (1 - p) * 0.52
    } else {
      em.opacity = 0
    }

    // 动态全息瞄准准星（有锁定目标时自动吸附并染成炽红！）
    const aimTarget = this.findBestAimTarget()
    if (aimTarget) {
      this.reticle.group.position.lerp(new THREE.Vector3(aimTarget.x, aimTarget.y, aimTarget.z + 1.2), dt * 14)
      this.reticle.group.rotation.z += dt * 2.2
      this.reticle.mat.color.set("#fb7185")
      this.reticle.mat.opacity = 0.85
      this.reticle.group.scale.setScalar(1.0 + Math.sin(this.time * 14) * 0.08)
    } else {
      this.reticle.group.position.lerp(new THREE.Vector3(this.px, this.py, -32), dt * 10)
      this.reticle.group.rotation.z += dt * 0.6
      this.reticle.mat.color.set("#7dd3fc")
      this.reticle.mat.opacity = 0.45
      this.reticle.group.scale.setScalar(0.95)
    }

    // 自动主炮连射
    this.fireCd -= dt
    if (this.fireCd <= 0) {
      this.firePlayerWeapon()
    }

    // 追尾动态相机
    const targetFov = this.empTimer > 0 ? 72 : 58 + (this.speed - 34) * 0.16
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 4.5)
    this.camera.updateProjectionMatrix()
    const shX = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    const shY = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    this.camera.position.lerp(new THREE.Vector3(this.px * 0.48 + shX, this.py + 2.85 + shY, 10.6), dt * 7.0)
    this.camera.lookAt(this.px * 0.25, this.py + 0.4, -24)

    // ==================== 波次导演器（编队 → BOSS 警报 → 战舰决战） ====================
    if (!this.boss) {
      if (this.bossWarningTimer > 0) {
        this.bossWarningTimer -= dt
        if (this.bossWarningTimer <= 0) {
          this.spawnBoss()
        }
      } else {
        this.stageWaveTime += dt
        if (this.stageWaveTime >= STAGE_WAVE_DURATION) {
          this.bossWarningTimer = 3.0
          sfxBossWarning()
          this.emitSnapshot(true, biomeName)
        } else {
          this.squadCd -= dt
          if (this.squadCd <= 0 && this.enemies.length < 7) {
            const count = Math.min(5, 3 + Math.floor(Math.random() * 2 + (this.stage > 1 ? 0.6 : 0)))
            this.spawnInterceptorSquad(count, (Math.random() - 0.5) * 9, 4.6 + Math.random() * 3.8)
            this.squadCd = Math.max(3.6, 5.4 - this.stage * 0.35)
          }
          this.gunshipCd -= dt
          if (this.gunshipCd <= 0 && this.enemies.filter((e) => e.kind === "gunship").length < 2) {
            this.spawnGunship()
            this.gunshipCd = Math.max(7.5, 11.0 - this.stage * 0.6)
          }
        }
      }
    }

    // 定期刷新战略星环（BOSS 战期间降低频率以免遮挡弹幕视线）
    this.ringZCursor += moveZ
    if (this.ringZCursor > -125 && !this.boss) {
      this.ringZCursor -= 56
      this.spawnRingAndCrystals(this.ringZCursor)
    }

    // 1. 玩家子弹推进与命中判定
    this.stepPlayerBullets(dt)

    // 2. 敌方编队与炮艇 AI
    this.stepEnemies(dt, biomeName)

    // 3. 巨型战舰 BOSS 多阶段弹幕 AI
    this.stepBoss(dt)

    // 4. 敌方弹幕推进、擦弹回能与受击
    if (this.stepEnemyBullets(dt, biomeName)) return

    // 5. 补给核磁吸与拾取
    this.stepPickups(dt, moveZ)

    // 6. 星环 / 光晶 / 可击毁浮标
    if (this.stepWorldObjects(dt, moveZ, biomeName)) return

    this.stepIslands(dt, this.speed * 0.55)
    this.stepWind(dt, this.speed)
    this.stepParticles(dt)

    if (this.time - this.lastSnapAt > 0.08) {
      this.emitSnapshot(false, biomeName)
    }
  }

  private stepPlayerBullets(dt: number): void {
    const spec = CRAFT_SPECS[this.craftId]
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i]
      b.life -= dt

      // 追踪光束自动制导转向
      if (b.homing && b.life > 0) {
        let tgt: { x: number; y: number; z: number } | null = null
        let bestD = 36
        for (const e of this.enemies) {
          if (e.z >= b.pos.z - 2) continue
          const d = b.pos.distanceTo(this.vTemp.set(e.x, e.y, e.z))
          if (d < bestD) { bestD = d; tgt = { x: e.x, y: e.y, z: e.z } }
        }
        if (!tgt && this.boss) {
          tgt = { x: this.boss.x, y: this.boss.y - 0.1, z: this.boss.z + 4.35 }
        }
        if (tgt) {
          const spd = b.vel.length()
          const desired = this.vTemp.set(tgt.x - b.pos.x, tgt.y - b.pos.y, tgt.z - b.pos.z).normalize().multiplyScalar(spd)
          b.vel.lerp(desired, dt * 7.5).normalize().multiplyScalar(spd)
          b.mesh.lookAt(b.pos.x + b.vel.x, b.pos.y + b.vel.y, b.pos.z + b.vel.z)
        }
      }

      b.pos.addScaledVector(b.vel, dt)
      b.mesh.position.copy(b.pos)

      let remove = b.life <= 0 || b.pos.z < -118

      // 命中敌机
      if (!remove) {
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei]
          if (Math.abs(b.pos.z - e.z) > 3.2) continue
          const d = Math.hypot(b.pos.x - e.x, b.pos.y - e.y)
          if (d < e.radius + 0.55) {
            if (b.hitIds.has(e.id)) continue
            b.hitIds.add(e.id)
            e.hp -= b.dmg
            e.flashTimer = 0.08
            this.spawnBurst(b.pos, "#fde047", 4, 8)
            sfxEnemyHit()
            if (e.hp <= 0) this.killEnemy(ei)
            if (b.pierce > 0) b.pierce--
            else { remove = true; break }
          }
        }
      }

      // 命中可击毁磁能浮标
      if (!remove) {
        for (let hi = this.hazards.length - 1; hi >= 0; hi--) {
          const h = this.hazards[hi]
          if (h.broken || Math.abs(b.pos.z - h.z) > 2.8) continue
          if (Math.hypot(b.pos.x - h.x, b.pos.y - h.y) < 2.2) {
            h.hp -= b.dmg
            this.spawnBurst(b.pos, "#fb923c", 3, 6)
            if (h.hp <= 0) {
              h.broken = true
              this.score += 140
              this.overdrive = Math.min(100, this.overdrive + 5 * spec.boostRate)
              this.spawnBurst(new THREE.Vector3(h.x, h.y, h.z), "#fb923c", 16, 15)
              sfxEnemyExplode(false)
              this.scene.remove(h.group)
              disposeObjectTree(h.group)
              this.hazards.splice(hi, 1)
            }
            if (b.pierce > 0) b.pierce--
            else { remove = true; break }
          }
        }
      }

      // 命中 BOSS 巨型舰体与中央核心
      if (!remove && this.boss) {
        const bp = this.boss
        if (Math.abs(b.pos.z - (bp.z + 3.0)) < 5.5) {
          const inCore = Math.hypot(b.pos.x - bp.x, b.pos.y - bp.y) < 3.6
          const inHull = Math.abs(b.pos.x - bp.x) < 10.6 && Math.abs(b.pos.y - bp.y) < 3.0
          if (inCore || inHull) {
            const bid = this.nextBulletId++
            if (!b.hitIds.has(bid)) {
              b.hitIds.add(bid)
              this.damageBoss(inCore ? b.dmg * 1.25 : b.dmg * 0.85)
              this.spawnBurst(b.pos, inCore ? "#fffbeb" : "#fb923c", 3, 8)
              sfxEnemyHit()
            }
            remove = true
          }
        }
      }

      if (remove) {
        this.scene.remove(b.mesh)
        this.playerBullets.splice(i, 1)
      }
    }
  }

  private stepEnemies(dt: number, biomeName: string): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.age += dt

      // 白光受击闪烁衰减
      if (e.flashTimer > 0) {
        e.flashTimer -= dt
        e.hullMat.emissive.set("#ffffff")
        e.hullMat.emissiveIntensity = 1.4
      } else {
        e.hullMat.emissiveIntensity = 0
      }

      if (e.age < e.stayTime) {
        const swayX = e.targetX + Math.sin(e.age * (e.kind === "gunship" ? 0.9 : 1.7) + e.phase) * (e.kind === "gunship" ? 2.2 : 3.2)
        const swayY = e.targetY + Math.cos(e.age * 1.2 + e.phase) * 0.85
        e.x = THREE.MathUtils.lerp(e.x, swayX, dt * 2.4)
        e.y = THREE.MathUtils.lerp(e.y, swayY, dt * 2.4)
        e.z = THREE.MathUtils.lerp(e.z, e.targetZ, dt * 2.1)
      } else {
        // 撤离突刺冲过玩家身侧
        e.z += dt * 44
        e.x += (e.targetX >= 0 ? 1 : -1) * dt * 8
      }
      e.group.position.set(e.x, e.y, e.z)
      e.group.rotation.z = Math.sin(e.age * 1.5 + e.phase) * 0.22

      if (e.turret) {
        e.turret.rotation.y = Math.atan2(this.px - e.x, 0 - e.z) * 0.5
      }

      // 敌机开火逻辑
      e.fireCd -= dt
      if (e.fireCd <= 0 && e.z > -48 && e.z < -12 && e.age < e.stayTime) {
        const origin = new THREE.Vector3(e.x, e.y, e.z + 1.4)
        const toPlayer = new THREE.Vector3(this.px - e.x, this.py - e.y, 0 - e.z).normalize()
        if (e.kind === "gunship") {
          // 重装炮艇 3 发扇形弹
          for (const ang of [-0.16, 0, 0.16]) {
            const d = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang)
            this.spawnEnemyBullet(origin, d, 25 + this.stage * 1.8)
          }
          e.fireCd = Math.max(1.85, 2.7 - this.stage * 0.15)
        } else {
          this.spawnEnemyBullet(origin, toPlayer, 26 + this.stage * 1.8)
          e.fireCd = Math.max(1.65, 2.5 - this.stage * 0.14)
        }
      }

      // 与玩家机体相撞检测
      if (Math.abs(e.z) < 2.2 && Math.hypot(e.x - this.px, e.y - this.py) < e.radius + 1.1) {
        this.killEnemy(i)
        if (this.hitPlayer(biomeName)) return
        continue
      }

      if (e.z > 20) {
        this.scene.remove(e.group)
        disposeObjectTree(e.group)
        this.enemies.splice(i, 1)
      }
    }
  }

  private stepBoss(dt: number): void {
    const b = this.boss
    if (!b) return
    b.age += dt

    // 进场滑入战斗位置 z = -31
    b.z = THREE.MathUtils.lerp(b.z, -31, dt * 1.2)
    const weaveSpeed = b.phase === 2 ? 0.95 : 0.62
    const tx = Math.sin(b.age * weaveSpeed) * 5.6
    const ty = 6.4 + Math.cos(b.age * 0.72) * 1.35
    b.x = THREE.MathUtils.lerp(b.x, tx, dt * 2.2)
    b.y = THREE.MathUtils.lerp(b.y, ty, dt * 2.2)

    b.rig.group.position.set(b.x, b.y, b.z)
    b.rig.group.rotation.z = Math.cos(b.age * weaveSpeed) * 0.08
    b.rig.coreRing1.rotation.z += dt * (b.phase === 2 ? 3.2 : 1.6)
    b.rig.coreRing2.rotation.y -= dt * (b.phase === 2 ? 2.8 : 1.4)
    b.rig.turretL.lookAt(this.px, this.py, 0)
    b.rig.turretR.lookAt(this.px, this.py, 0)

    // 脉冲光晕 & 受击白闪
    const coreScale = 6.2 + Math.sin(this.time * 6) * 0.8 + (b.phase === 2 ? 1.4 : 0)
    b.rig.coreHalo.scale.set(coreScale, coreScale, 1)
    if (b.flashTimer > 0) {
      b.flashTimer -= dt
      for (const m of b.rig.hitFlashMats) {
        m.emissive.set("#fff7ed")
        m.emissiveIntensity = 1.15
      }
    } else {
      for (const m of b.rig.hitFlashMats) m.emissiveIntensity = 0
    }

    if (b.z > -42) {
      // 1. 双侧副炮点射瞄准弹
      b.turretCd -= dt
      if (b.turretCd <= 0) {
        for (const side of [-5.6, 5.6]) {
          const orig = new THREE.Vector3(b.x + side, b.y - 0.15, b.z + 3.2)
          const dir = new THREE.Vector3(this.px - orig.x, this.py - orig.y, 0 - orig.z).normalize()
          this.spawnEnemyBullet(orig, dir, 27 + this.stage * 2)
        }
        b.turretCd = b.phase === 2 ? 1.05 : 1.55
      }

      // 2. 中央扇形弹幕墙
      b.spreadCd -= dt
      if (b.spreadCd <= 0) {
        const orig = new THREE.Vector3(b.x, b.y - 0.1, b.z + 4.4)
        const base = new THREE.Vector3(this.px - orig.x, this.py - orig.y, 0 - orig.z).normalize()
        const count = b.phase === 2 ? 7 : 5
        for (let i = 0; i < count; i++) {
          const f = (i / (count - 1)) * 2 - 1
          const d = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), f * 0.42)
          this.spawnEnemyBullet(orig, d, 24 + this.stage * 1.5)
        }
        b.spreadCd = b.phase === 2 ? 2.15 : 2.85
      }

      // 3. 第二阶段追加螺旋能量弹 + 护卫机
      if (b.phase === 2) {
        b.spiralCd -= dt
        if (b.spiralCd <= 0) {
          const orig = new THREE.Vector3(b.x, b.y - 0.1, b.z + 4.6)
          for (let k = 0; k < 2; k++) {
            const ang = b.spiralAngle + k * Math.PI
            const d = new THREE.Vector3(Math.cos(ang) * 0.34, Math.sin(ang) * 0.24, 1).normalize()
            this.spawnEnemyBullet(orig, d, 25 + this.stage * 1.6)
          }
          b.spiralAngle += 0.52
          b.spiralCd = 0.32
        }

        b.escortCd -= dt
        if (b.escortCd <= 0 && this.enemies.length < 3) {
          this.spawnInterceptorSquad(2, (Math.random() - 0.5) * 8, 5.2)
          b.escortCd = 11.5
        }
      }
    }
  }

  private stepEnemyBullets(dt: number, biomeName: string): boolean {
    const spec = CRAFT_SPECS[this.craftId]
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i]
      eb.life -= dt
      eb.pos.addScaledVector(eb.vel, dt)
      eb.group.position.copy(eb.pos)

      if (Math.abs(eb.pos.z) < 1.65) {
        const d = Math.hypot(eb.pos.x - this.px, eb.pos.y - this.py)
        if (d < 1.18) {
          this.scene.remove(eb.group)
          this.enemyBullets.splice(i, 1)
          if (this.hitPlayer(biomeName)) return true
          continue
        } else if (!eb.grazed && d < 2.35) {
          eb.grazed = true
          this.score += 45
          this.overdrive = Math.min(100, this.overdrive + 4.5 * spec.boostRate)
          sfxGraze()
        }
      }

      if (eb.life <= 0 || eb.pos.z > 14) {
        this.scene.remove(eb.group)
        this.enemyBullets.splice(i, 1)
      }
    }
    return false
  }

  private stepPickups(dt: number, moveZ: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]
      pk.z += moveZ * 0.48
      pk.core.rotation.y += dt * 2.6
      pk.ring.rotation.x += dt * 2.0
      pk.ring2.rotation.y -= dt * 2.4

      // 靠近玩家自动强磁吸飞来！
      const d3 = Math.hypot(pk.x - this.px, pk.y - this.py, pk.z)
      if (d3 < 10.5) {
        pk.x = THREE.MathUtils.lerp(pk.x, this.px, dt * 7.2)
        pk.y = THREE.MathUtils.lerp(pk.y, this.py, dt * 7.2)
        pk.z = THREE.MathUtils.lerp(pk.z, 0, dt * 7.2)
      }
      pk.group.position.set(pk.x, pk.y + Math.sin(this.time * 4 + pk.phase) * 0.25, pk.z)

      if (Math.abs(pk.z) < 2.3 && Math.hypot(pk.x - this.px, pk.y - this.py) < 2.8) {
        if (pk.kind === "power") {
          if (this.weaponLevel < 4) this.weaponLevel += 1
          else this.score += 450
          this.overdrive = Math.min(100, this.overdrive + 12)
        } else if (pk.kind === "shield") {
          if (this.shield < this.maxShield) this.shield += 1
          else this.score += 400
        } else if (pk.kind === "weapon" && pk.weaponId) {
          this.weapon = pk.weaponId
          this.weaponLevel = Math.min(4, Math.max(this.weaponLevel, 2))
          this.score += 200
        }
        this.spawnBurst(new THREE.Vector3(this.px, this.py, 0), "#fde047", 12, 10)
        sfxPowerup()
        this.scene.remove(pk.group)
        disposeObjectTree(pk.group)
        this.pickups.splice(i, 1)
        this.emitSnapshot(true)
        continue
      }

      if (pk.z > 16) {
        this.scene.remove(pk.group)
        disposeObjectTree(pk.group)
        this.pickups.splice(i, 1)
      }
    }
  }

  private stepWorldObjects(dt: number, moveZ: number, biomeName: string): boolean {
    const spec = CRAFT_SPECS[this.craftId]

    // 战术星环
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]
      g.z += moveZ
      g.group.position.z = g.z
      g.group.rotation.z += dt * 0.36
      g.chevronGroup.rotation.z -= dt * 1.4
      g.portalUniforms.uTime.value = this.time
      if (g.passed && g.passedAnim < 1) {
        g.passedAnim = Math.min(1, g.passedAnim + dt * 3.5)
        g.portalUniforms.uPassed.value = g.passedAnim
      }
      if (!g.passed && Math.abs(g.z) < 2.2 && Math.hypot(g.x - this.px, g.y - this.py) < 3.65) {
        g.passed = true
        this.rings += 1
        this.combo += 1
        this.bestCombo = Math.max(this.bestCombo, this.combo)
        this.rapidTimer = 3.5
        this.overdrive = Math.min(100, this.overdrive + 15 * spec.boostRate)
        this.score += 180 * Math.min(8, this.combo)
        this.waveTimer = 0.36
        g.innerMat.emissive.set("#34d399")
        g.innerMat.color.set("#a7f3d0")
        g.portalUniforms.uColor.value.set("#34d399")
        this.spawnBurst(new THREE.Vector3(g.x, g.y, 0), "#7dd3fc", 16, 14)
        sfxRing(this.combo)
      }
      if (g.z > 18) {
        this.scene.remove(g.group)
        disposeObjectTree(g.group)
        this.gates.splice(i, 1)
      }
    }

    // 光晶
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i]
      c.z += moveZ
      c.group.position.z = c.z
      c.group.position.y = c.y + Math.sin(this.time * 3.5 + c.phase) * 0.35
      c.gem.rotation.y += dt * 2.5
      c.ring.rotation.y -= dt * 1.9
      c.ring.rotation.z += dt * 1.2
      if (!c.collected && Math.abs(c.z) < 2.1 && Math.hypot(c.x - this.px, c.y - this.py) < 2.6) {
        c.collected = true
        c.group.visible = false
        this.score += 75 * Math.max(1, Math.min(8, this.combo))
        this.overdrive = Math.min(100, this.overdrive + 6 * spec.boostRate)
        this.spawnBurst(new THREE.Vector3(c.x, c.y, 0), "#fde047", 10, 10)
        sfxCrystal()
      }
      if (c.z > 16) {
        this.scene.remove(c.group)
        disposeObjectTree(c.group)
        this.crystals.splice(i, 1)
      }
    }

    // 浮标
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]
      h.z += moveZ
      h.group.position.z = h.z
      h.coreUniforms.uTime.value = this.time
      h.r1.rotation.y += dt * 1.8
      h.r1.rotation.x += dt * 0.65
      h.r2.rotation.z -= dt * 2.4
      if (!h.broken && !h.hit && Math.abs(h.z) < 2.25 && Math.hypot(h.x - this.px, h.y - this.py) < 2.3) {
        if (this.empTimer > 0) {
          h.broken = true
          h.group.visible = false
          this.score += 200
          this.spawnBurst(new THREE.Vector3(h.x, h.y, 0), "#fb923c", 20, 16)
          sfxSmash()
        } else {
          h.hit = true
          h.group.visible = false
          if (this.hitPlayer(biomeName)) return true
        }
      }
      if (h.z > 16) {
        this.scene.remove(h.group)
        disposeObjectTree(h.group)
        this.hazards.splice(i, 1)
      }
    }
    return false
  }

  private stepIslands(dt: number, spd: number): void {
    for (const isl of this.islands) {
      isl.z += spd * dt
      if (isl.z > 34) {
        isl.z -= 260
        const side = Math.random() < 0.5 ? -1 : 1
        isl.group.position.x = side * (22 + Math.random() * 34)
        isl.baseY = -4.5 + Math.random() * 13.5
      }
      isl.group.position.z = isl.z
      isl.group.position.y = isl.baseY + Math.sin(this.time * 0.7 + isl.phase) * 0.9
      isl.beaconCrystal.rotation.y += dt * 1.8
      for (let i = 0; i < isl.satellites.length; i++) {
        isl.satellites[i].rotation.y += dt * (0.4 + i * 0.15)
        isl.satellites[i].position.y += Math.sin(this.time * 1.3 + isl.phase + i * 2) * dt * 0.25
      }
    }
  }

  private stepWind(dt: number, spd: number): void {
    const attr = this.windLines.geometry.getAttribute("position") as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const streakBoost = this.empTimer > 0 ? 2.2 : 1.0
    const mat = this.windLines.material as THREE.LineBasicMaterial
    mat.opacity = this.empTimer > 0 ? 0.58 : 0.28

    for (let i = 0; i < this.windSpeeds.length; i++) {
      const vi = i * 6
      const dz = spd * this.windSpeeds[i] * dt * 1.6
      arr[vi + 2] += dz
      arr[vi + 5] = arr[vi + 2] + this.windLengths[i] * streakBoost
      if (arr[vi + 2] > 20) {
        const wx = (Math.random() - 0.5) * 46
        const wy = 0.6 + Math.random() * 17.5
        const wz = -130 - Math.random() * 30
        arr[vi] = wx
        arr[vi + 1] = wy
        arr[vi + 2] = wz
        arr[vi + 3] = wx
        arr[vi + 4] = wy
        arr[vi + 5] = wz + this.windLengths[i] * streakBoost
      }
    }
    attr.needsUpdate = true
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      if (p.life <= 0) {
        this.scene.remove(p.mesh)
        ;(p.mesh.material as THREE.Material).dispose()
        this.particles.splice(i, 1)
        continue
      }
      p.mesh.position.addScaledVector(p.vel, dt)
      p.vel.multiplyScalar(0.95)
      const a = p.life / p.maxLife
      p.mesh.scale.setScalar(0.4 + a * 0.9)
      ;(p.mesh.material as THREE.MeshBasicMaterial).opacity = a
    }
  }

  private emitSnapshot(force: boolean, biomeName = SKY_BIOMES[(this.stage - 1) % SKY_BIOMES.length].name): void {
    if (!force && this.time - this.lastSnapAt < 0.08) return
    this.lastSnapAt = this.time
    this.onSnapshot({
      phase: this.phase,
      craftId: this.craftId,
      biomeName,
      stage: this.stage,
      score: Math.round(this.score),
      distance: Math.round(this.distance),
      speedKmh: Math.round(this.speed * 11.5),
      combo: this.combo,
      bestCombo: this.bestCombo,
      rings: this.rings,
      kills: this.kills,
      bosses: this.bosses,
      shield: this.shield,
      maxShield: this.maxShield,
      weapon: this.weapon,
      weaponLevel: this.weaponLevel,
      overdrive: Math.round(this.overdrive),
      empActive: this.empTimer > 0,
      waveProgress: this.boss ? 1 : Math.min(1, this.stageWaveTime / STAGE_WAVE_DURATION),
      bossActive: Boolean(this.boss),
      bossWarning: this.bossWarningTimer > 0,
      bossName: this.boss?.name ?? "",
      bossHp: this.boss ? Math.round(this.boss.hp) : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 0,
      bossPhase: this.boss?.phase ?? 1,
    })
  }

  public dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    this.ro.disconnect()
    window.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("keyup", this.onKeyUp)
    this.clearDynamicEntities()
    for (const isl of this.islands) {
      this.scene.remove(isl.group)
      disposeObjectTree(isl.group)
    }
    this.islands = []
    disposeObjectTree(this.glider.root)
    disposeObjectTree(this.reticle.group)
    disposeObjectTree(this.skyDome.mesh)
    disposeObjectTree(this.cloudOcean.mesh)
    disposeObjectTree(this.shockwaveRing)
    disposeObjectTree(this.empDome)
    this.boltGeo.dispose()
    this.railGeo.dispose()
    Object.values(this.bulletMats).forEach((m) => m.dispose())
    this.enemyBulletCoreGeo.dispose()
    this.enemyBulletCoreMat.dispose()
    this.enemyBulletShellGeo.dispose()
    this.enemyBulletShellMat.dispose()
    this.windLines.geometry.dispose()
    ;(this.windLines.material as THREE.Material).dispose()
    this.trailL.dispose()
    this.trailR.dispose()
    this.envRT.dispose()
    this.pmrem.dispose()
    this.textures.dispose()
    this.burstGeo.dispose()
    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
