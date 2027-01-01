// 《赤线突击》（Redline Breach）Three.js 3D 第一人称单机 FPS 引擎
// - 日光粗野主义 3D 立体建筑竞技场（二层制高点 / 实时方向日光阴影 / 弹射跳板 / 爆破油桶 / 战地补给）；
// - 3 把拉丝枪钢贴图 3D 第一人称手持枪械（含物理抛壳、霰弹泵动拉栓、开镜、后坐力与换弹动画）；
// - 4 类机械战兵 + 赤铁霸主首领、独立爆头判定、受损敌兵投影血条、360° 旋转小地图雷达与多杀播报。

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { redlineAudio } from "./redline-audio"
import {
  RedlineHudCanvas,
  type DamageArc,
  type EnemyBarProjection,
  type ScreenPopup,
  type StreakBanner,
} from "./redline-hud-canvas"
import {
  ARENA_MAPS,
  makeBarrelTexture,
  makeConcreteTexture,
  makeGunmetalTexture,
  makePanelTexture,
} from "./redline-maps"
import {
  ENEMY_SPECS,
  rollPerkOptions,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type ArenaMapDef,
  type BoxBlock,
  type EnemyKind,
  type FpsHudSnapshot,
  type FpsPhase,
  type KillFeedItem,
  type MapId,
  type PerkDef,
  type PerkId,
  type RedlineSave,
  type WeaponId,
} from "./redline-types"

const EYE_H = 1.68
const PLAYER_R = 0.45
const BASE_FOV = 74
const GRAVITY = 23
const JUMP_V = 8.4
const WALK_SPEED = 7.4
const ADS_SPEED = 4.6
const DASH_SPEED = 20.5
const DASH_DUR = 0.21
const TOTAL_WAVES = 4

interface WaveEntry {
  kind: EnemyKind
  delay: number
}

const WAVE_PLANS: WaveEntry[][] = [
  [
    { kind: "striker", delay: 0.4 },
    { kind: "striker", delay: 1.0 },
    { kind: "rusher", delay: 2.0 },
    { kind: "striker", delay: 3.4 },
    { kind: "rusher", delay: 4.8 },
    { kind: "striker", delay: 6.2 },
  ],
  [
    { kind: "striker", delay: 0.4 },
    { kind: "marksman", delay: 1.2 },
    { kind: "rusher", delay: 2.2 },
    { kind: "rusher", delay: 3.4 },
    { kind: "striker", delay: 4.6 },
    { kind: "marksman", delay: 5.8 },
    { kind: "juggernaut", delay: 7.4 },
    { kind: "striker", delay: 8.6 },
  ],
  [
    { kind: "juggernaut", delay: 0.5 },
    { kind: "rusher", delay: 1.4 },
    { kind: "marksman", delay: 2.4 },
    { kind: "striker", delay: 3.5 },
    { kind: "rusher", delay: 4.5 },
    { kind: "juggernaut", delay: 6.2 },
    { kind: "marksman", delay: 7.5 },
    { kind: "striker", delay: 8.8 },
    { kind: "rusher", delay: 9.8 },
  ],
  [
    { kind: "boss", delay: 0.6 },
    { kind: "striker", delay: 2.6 },
    { kind: "rusher", delay: 4.5 },
    { kind: "marksman", delay: 7.2 },
    { kind: "striker", delay: 10.5 },
    { kind: "rusher", delay: 13.0 },
  ],
]

interface EnemyUnit {
  id: number
  kind: EnemyKind
  group: THREE.Group
  legL: THREE.Mesh
  legR: THREE.Mesh
  headMesh: THREE.Mesh
  visorMesh: THREE.Mesh
  flashMats: THREE.MeshStandardMaterial[]
  laserLine: THREE.Line
  x: number
  y: number
  z: number
  vx: number
  vz: number
  yaw: number
  hp: number
  maxHp: number
  fireTimer: number
  strafeDir: number
  strafeTimer: number
  walkPhase: number
  hitFlash: number
  alive: boolean
}

interface BarrelObj {
  id: number
  mesh: THREE.Group
  x: number
  y: number
  z: number
  r: number
  h: number
  alive: boolean
}

interface JumpPadObj {
  mesh: THREE.Group
  ring: THREE.Mesh
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  cooldown: number
}

interface PickupObj {
  mesh: THREE.Group
  x: number
  y: number
  z: number
  life: number
  bobPhase: number
}

interface ShellCasing {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  bounced: boolean
  life: number
}

interface BlastSphere {
  mesh: THREE.Mesh
  life: number
  maxLife: number
  maxRadius: number
}

interface EnemyBullet {
  mesh: THREE.Mesh
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  damage: number
  life: number
  originX: number
  originZ: number
}

interface TracerBeam {
  mesh: THREE.Mesh
  life: number
  maxLife: number
}

interface ShardParticle {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  life: number
  maxLife: number
}

export interface RedlineCallbacks {
  onHud: (snap: FpsHudSnapshot) => void
  onPerkChoices: (perks: PerkDef[]) => void
  onPersist: (patch: {
    score: number
    kills: number
    headshots: number
    clearedMap: MapId | null
    finished: boolean
    won: boolean
  }) => void
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export class RedlineEngine {
  private webglCanvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private hudCanvas: RedlineHudCanvas
  private cb: RedlineCallbacks

  private arenaGroup = new THREE.Group()
  private dynamicGroup = new THREE.Group()
  private weaponPivot = new THREE.Group()
  private weaponModels: Record<WeaponId, THREE.Group>
  private shotgunPumpMesh: THREE.Mesh | null = null
  private rifleAmmoLedMat: THREE.MeshBasicMaterial | null = null
  private muzzleLight: THREE.PointLight
  private muzzleFlashMesh: THREE.Mesh

  private raf = 0
  private lastTs = 0
  private time = 0
  private mapId: MapId = "atrium"
  private mapDef: ArenaMapDef = ARENA_MAPS.atrium
  private phase: FpsPhase = "title"

  // 玩家状态
  private px = 0
  private py = 0
  private pz = 18
  private pvx = 0
  private pvy = 0
  private pvz = 0
  private grounded = true
  private yaw = 0
  private pitch = 0
  private recoilPitch = 0
  private camRoll = 0
  private camShake = 0
  private landDip = 0
  private walkBob = 0
  private stepAccum = 0
  private weaponKickZ = 0
  private weaponKickRot = 0
  private pumpAnim = 0
  private swapAnim = 0
  private muzzleFlashTime = 0

  private hp = 100
  private maxHp = 100
  private armor = 60
  private maxArmor = 60
  private focus = 45
  private focusActive = false
  private dashCooldown = 0
  private dashTimer = 0
  private dashDirX = 0
  private dashDirZ = -1
  private invulnTimer = 0

  // 武器与改装
  private weapon: WeaponId = "rifle"
  private ammoMap: Record<WeaponId, number> = { rifle: 30, shotgun: 8, railgun: 5 }
  private fireCooldown = 0
  private reloading = false
  private reloadTimer = 0
  private reloadDur = 1.35
  private ads = false
  private triggerDown = false
  private perks: PerkId[] = []

  // 波次与实体
  private wave = 1
  private spawnQueue: WaveEntry[] = []
  private waveElapsed = 0
  private enemies: EnemyUnit[] = []
  private barrels: BarrelObj[] = []
  private jumpPads: JumpPadObj[] = []
  private pickups: PickupObj[] = []
  private shells: ShellCasing[] = []
  private blasts: BlastSphere[] = []
  private enemyBullets: EnemyBullet[] = []
  private tracers: TracerBeam[] = []
  private shards: ShardParticle[] = []
  private nextId = 1

  // 得分与反馈
  private score = 0
  private kills = 0
  private headshots = 0
  private shotsFired = 0
  private shotsHit = 0
  private combo = 0
  private comboTimer = 0
  private killFeed: KillFeedItem[] = []
  private hitStop = 0
  private hitMarkerLife = 0
  private hitMarkerCrit = false
  private headshotBannerLife = 0
  private hurtFlash = 0
  private streakBanner: StreakBanner | null = null
  private damageArcs: DamageArc[] = []
  private popups: ScreenPopup[] = []

  // 输入态
  private keys = new Set<string>()
  private pointerLocked = false
  private sensitivity = 1.0
  private touchMoveX = 0
  private touchMoveY = 0
  private dragLookActive = false
  private lastDragX = 0
  private lastDragY = 0

  // 存档快照
  private savedBestScore = 0
  private savedBestKills = 0
  private savedClearedMaps: MapId[] = []
  private isNewBest = false

  // 共享几何与缓存材质
  private shardGeo = new THREE.BoxGeometry(0.16, 0.12, 0.2)
  private shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 6)
  private shellMatBrass = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.92 })
  private shellMatRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.35 })
  private bulletGeo = new THREE.SphereGeometry(0.13, 8, 8)
  private bulletMatRed = new THREE.MeshBasicMaterial({ color: 0xff4050 })
  private bulletMatAmber = new THREE.MeshBasicMaterial({ color: 0xffb020 })
  private texConcreteLight: THREE.CanvasTexture
  private texConcreteDark: THREE.CanvasTexture
  private texWhitePanel: THREE.CanvasTexture
  private texRedPanel: THREE.CanvasTexture
  private texSteelPanel: THREE.CanvasTexture
  private texCrate: THREE.CanvasTexture
  private texGunRifle: THREE.CanvasTexture
  private texGunShotgun: THREE.CanvasTexture
  private texGunRail: THREE.CanvasTexture
  private texBarrel: THREE.CanvasTexture

  private hudEmitTimer = 0
  private scratchVec = new THREE.Vector3()
  private scratchDir = new THREE.Vector3()
  private scratchRayOrig = new THREE.Vector3()

  constructor(webglCanvas: HTMLCanvasElement, hudCanvasEl: HTMLCanvasElement, cb: RedlineCallbacks) {
    this.webglCanvas = webglCanvas
    this.cb = cb
    this.hudCanvas = new RedlineHudCanvas(hudCanvasEl)

    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      powerPreference: "high-performance",
    })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.94
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, 16 / 9, 0.08, 195)
    this.camera.rotation.order = "YXZ"
    this.scene.add(this.camera)
    this.scene.add(this.arenaGroup)
    this.scene.add(this.dynamicGroup)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environment = envTex
    pmrem.dispose()

    // 预生成建筑、枪钢与油桶程序化贴图
    this.texConcreteLight = makeConcreteTexture(false)
    this.texConcreteDark = makeConcreteTexture(true)
    this.texWhitePanel = makePanelTexture("#edf1f5")
    this.texRedPanel = makePanelTexture("#c82330", "#18181b")
    this.texSteelPanel = makePanelTexture("#475261", "#eab308")
    this.texCrate = makePanelTexture("#b5894f", "#27272a")
    this.texGunRifle = makeGunmetalTexture("#232832", "#dc2626")
    this.texGunShotgun = makeGunmetalTexture("#29231f", "#ea580c")
    this.texGunRail = makeGunmetalTexture("#1b2434", "#38bdf8")
    this.texBarrel = makeBarrelTexture()

    this.camera.add(this.weaponPivot)
    this.weaponModels = {
      rifle: this.buildRifleModel(),
      shotgun: this.buildShotgunModel(),
      railgun: this.buildRailgunModel(),
    }
    for (const id of WEAPON_ORDER) {
      this.weaponPivot.add(this.weaponModels[id])
    }
    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 10)
    this.muzzleLight.position.set(0.24, -0.14, -1.05)
    this.camera.add(this.muzzleLight)

    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff0b3, transparent: true, opacity: 0.92 })
    this.muzzleFlashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat)
    this.muzzleFlashMesh.visible = false
    this.weaponPivot.add(this.muzzleFlashMesh)
    this.syncWeaponVisibility()

    this.loadArena("atrium")
    this.resize()
    this.bindEvents()
    this.emitHud()

    this.lastTs = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
    this.unbindEvents()
    this.exitPointerLock()
    this.clearDynamic()
    this.renderer.dispose()
  }

  resize(): void {
    const rect = this.webglCanvas.getBoundingClientRect()
    const w = Math.max(300, rect.width || window.innerWidth)
    const h = Math.max(240, rect.height || window.innerHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.hudCanvas.resize()
  }

  // ==================== 外部控制 API ====================

  setSavedMeta(s: RedlineSave): void {
    this.savedBestScore = s.bestScore
    this.savedBestKills = s.bestKills
    this.savedClearedMaps = [...s.clearedMaps]
    this.emitHud()
  }

  selectMap(id: MapId): void {
    if (this.mapId === id) return
    redlineAudio.unlock()
    this.loadArena(id)
    this.emitHud()
  }

  setMuted(m: boolean): void {
    redlineAudio.setMuted(m)
    this.emitHud()
  }

  setSensitivity(v: number): void {
    this.sensitivity = clamp(v, 0.35, 2.5)
    this.emitHud()
  }

  requestPointerLock(): void {
    try {
      if (this.webglCanvas.requestPointerLock) {
        const res = this.webglCanvas.requestPointerLock() as unknown as Promise<void> | undefined
        if (res && typeof res.catch === "function") res.catch(() => {})
      }
    } catch {
      /* 忽略受限浏览器 */
    }
  }

  exitPointerLock(): void {
    try {
      if (document.pointerLockElement) document.exitPointerLock()
    } catch {
      /* ignore */
    }
  }

  startMatch(mapOverride?: MapId): void {
    redlineAudio.unlock()
    if (mapOverride && mapOverride !== this.mapId) {
      this.loadArena(mapOverride)
    }
    this.clearDynamic()

    const [sx, sy, sz] = this.mapDef.playerSpawn
    this.px = sx
    this.py = sy
    this.pz = sz
    this.pvx = 0
    this.pvy = 0
    this.pvz = 0
    this.grounded = true
    this.yaw = 0
    this.pitch = 0
    this.recoilPitch = 0
    this.camRoll = 0
    this.camShake = 0
    this.landDip = 0

    this.maxHp = 100
    this.hp = 100
    this.maxArmor = 60
    this.armor = 60
    this.focus = 45
    this.focusActive = false
    this.dashCooldown = 0
    this.dashTimer = 0
    this.invulnTimer = 0

    this.perks = []
    this.weapon = "rifle"
    this.refillAllAmmo()
    this.reloading = false
    this.ads = false
    this.triggerDown = false
    this.syncWeaponVisibility()

    this.score = 0
    this.kills = 0
    this.headshots = 0
    this.shotsFired = 0
    this.shotsHit = 0
    this.combo = 0
    this.comboTimer = 0
    this.killFeed = []
    this.damageArcs = []
    this.popups = []
    this.streakBanner = null
    this.isNewBest = false

    this.spawnArenaBarrels()
    this.beginWave(1)
    this.phase = "playing"
    this.requestPointerLock()
    this.emitHud()
  }

  resumeFromPause(): void {
    if (this.phase !== "paused") return
    redlineAudio.unlock()
    this.phase = "playing"
    this.requestPointerLock()
    this.emitHud()
  }

  pauseMatch(): void {
    if (this.phase !== "playing") return
    this.phase = "paused"
    this.triggerDown = false
    this.ads = false
    this.keys.clear()
    this.exitPointerLock()
    this.emitHud()
  }

  returnToTitle(): void {
    this.clearDynamic()
    this.phase = "title"
    this.triggerDown = false
    this.ads = false
    this.keys.clear()
    this.exitPointerLock()
    this.emitHud()
  }

  applyPerk(id: PerkId): void {
    if (this.phase !== "perk") return
    redlineAudio.unlock()
    redlineAudio.playReloadDone()
    if (!this.perks.includes(id)) this.perks.push(id)

    if (id === "overclock_mag") {
      this.refillAllAmmo()
    } else if (id === "adrenaline_rush") {
      this.maxArmor += 25
      this.hp = this.maxHp
      this.armor = this.maxArmor
    } else {
      this.armor = Math.min(this.maxArmor, this.armor + 22)
      this.hp = Math.min(this.maxHp, this.hp + 18)
    }

    // 每波补充新鲜爆破油桶，保持战场互动爽感
    this.spawnArenaBarrels()
    this.beginWave(this.wave + 1)
    this.phase = "playing"
    this.requestPointerLock()
    this.emitHud()
  }

  switchWeapon(id: WeaponId): void {
    if (this.phase !== "playing" || this.weapon === id) return
    this.weapon = id
    this.reloading = false
    this.reloadTimer = 0
    this.swapAnim = 1.0
    this.syncWeaponVisibility()
    redlineAudio.playSwap()
    this.emitHud()
  }

  cycleWeapon(dir: 1 | -1 = 1): void {
    const idx = WEAPON_ORDER.indexOf(this.weapon)
    const next = WEAPON_ORDER[(idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length]
    this.switchWeapon(next)
  }

  triggerReload(): void {
    if (this.phase !== "playing" || this.reloading) return
    const cap = this.getMagSize(this.weapon)
    if (this.ammoMap[this.weapon] >= cap) return
    this.reloading = true
    const speedMult = this.hasPerk("fast_hands") ? 0.65 : 1.0
    this.reloadDur = WEAPON_SPECS[this.weapon].reloadTime * speedMult
    this.reloadTimer = this.reloadDur
    redlineAudio.playReloadStart()
    this.emitHud()
  }

  triggerDash(): void {
    if (this.phase !== "playing" || this.dashCooldown > 0) return
    const move = this.computeMoveInput()
    if (Math.hypot(move.x, move.z) > 0.05) {
      const len = Math.hypot(move.x, move.z)
      this.dashDirX = move.x / len
      this.dashDirZ = move.z / len
    } else {
      this.dashDirX = -Math.sin(this.yaw)
      this.dashDirZ = -Math.cos(this.yaw)
    }
    this.dashTimer = DASH_DUR
    this.invulnTimer = 0.28
    this.dashCooldown = this.hasPerk("dash_reload") ? 1.15 : 1.65
    if (this.hasPerk("dash_reload")) {
      this.ammoMap[this.weapon] = this.getMagSize(this.weapon)
      this.reloading = false
    }
    redlineAudio.playDash()
    this.emitHud()
  }

  toggleFocus(): void {
    if (this.phase !== "playing") return
    if (this.focusActive) {
      this.focusActive = false
      redlineAudio.playFocus(false)
    } else if (this.focus >= 25) {
      this.focusActive = true
      redlineAudio.playFocus(true)
    }
    this.emitHud()
  }

  setTouchMove(nx: number, ny: number): void {
    this.touchMoveX = clamp(nx, -1, 1)
    this.touchMoveY = clamp(ny, -1, 1)
  }

  addTouchLook(dx: number, dy: number): void {
    if (this.phase !== "playing") return
    const sens = 0.0044 * this.sensitivity * (this.ads ? 0.55 : 1)
    this.yaw -= dx * sens
    this.pitch = clamp(this.pitch - dy * sens, -1.32, 1.32)
  }

  setTouchFire(down: boolean): void {
    redlineAudio.unlock()
    if (this.phase !== "playing") return
    this.triggerDown = down
    if (down) this.tryFire()
  }

  toggleAds(): void {
    if (this.phase !== "playing") return
    this.ads = !this.ads
    this.emitHud()
  }

  triggerJump(): void {
    if (this.phase !== "playing" || !this.grounded) return
    this.pvy = JUMP_V
    this.grounded = false
    redlineAudio.playFootstep(true)
  }

  // ==================== 场景、跳板、油桶与 3D 枪械建模 ====================

  private loadArena(id: MapId): void {
    this.mapId = id
    this.mapDef = ARENA_MAPS[id]
    this.clearGroup(this.arenaGroup)
    this.jumpPads = []

    const m = this.mapDef
    const isDark = id === "vault"

    this.scene.background = new THREE.Color(m.skyHorizon)
    this.scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity)

    const skyGeo = new THREE.SphereGeometry(135, 24, 16)
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topCol: { value: new THREE.Color(m.skyTop) },
        horCol: { value: new THREE.Color(m.skyHorizon) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform vec3 topCol;
        uniform vec3 horCol;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.45, 0.0, 1.0);
          vec3 col = mix(horCol, topCol, pow(h, 0.65));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    this.arenaGroup.add(new THREE.Mesh(skyGeo, skyMat))

    const hemi = new THREE.HemisphereLight(isDark ? 0x64748b : 0xdbeafe, isDark ? 0x16141c : 0x475569, isDark ? 0.65 : 0.62)
    this.arenaGroup.add(hemi)
    const sun = new THREE.DirectionalLight(m.sunColor, isDark ? 1.35 : 1.55)
    sun.position.set(m.sunPos[0], m.sunPos[1], m.sunPos[2])
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 2
    sun.shadow.camera.far = 95
    const sExt = Math.max(m.halfW, m.halfD) + 6
    sun.shadow.camera.left = -sExt
    sun.shadow.camera.right = sExt
    sun.shadow.camera.top = sExt
    sun.shadow.camera.bottom = -sExt
    sun.shadow.bias = -0.0008
    this.arenaGroup.add(sun)

    const floorTex = (isDark ? this.texConcreteDark : this.texConcreteLight).clone()
    floorTex.needsUpdate = true
    floorTex.repeat.set(Math.round(m.halfW * 0.65), Math.round(m.halfD * 0.65))
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: isDark ? 0.56 : 0.68,
      metalness: 0.12,
    })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(m.halfW * 2, m.halfD * 2), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.arenaGroup.add(floor)

    // 鲜红中轴与侧翼战术引导线
    const stripeMat = new THREE.MeshBasicMaterial({ color: m.accentColor })
    const centerStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.42, m.halfD * 1.85), stripeMat)
    centerStripe.rotation.x = -Math.PI / 2
    centerStripe.position.y = 0.015
    this.arenaGroup.add(centerStripe)
    for (const side of [-1, 1]) {
      const sideStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, m.halfD * 1.65), stripeMat)
      sideStripe.rotation.x = -Math.PI / 2
      sideStripe.position.set(side * (m.halfW - 3.5), 0.015, 0)
      this.arenaGroup.add(sideStripe)
    }

    // 围墙 + 内侧腰线
    const wallMat = new THREE.MeshStandardMaterial({
      map: isDark ? this.texConcreteDark : this.texWhitePanel,
      roughness: 0.72,
      metalness: 0.1,
    })
    const trimMat = new THREE.MeshStandardMaterial({ color: m.accentColor, roughness: 0.35, metalness: 0.2 })
    const wallSpecs: Array<[number, number, number, number, number, number]> = [
      [0, m.wallH / 2, -m.halfD - 0.5, m.halfW * 2 + 2, m.wallH, 1],
      [0, m.wallH / 2, m.halfD + 0.5, m.halfW * 2 + 2, m.wallH, 1],
      [-m.halfW - 0.5, m.wallH / 2, 0, 1, m.wallH, m.halfD * 2 + 2],
      [m.halfW + 0.5, m.wallH / 2, 0, 1, m.wallH, m.halfD * 2 + 2],
    ]
    for (const [x, y, z, w, h, d] of wallSpecs) {
      const wm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat)
      wm.position.set(x, y, z)
      wm.receiveShadow = true
      this.arenaGroup.add(wm)
    }

    for (const z of [-m.halfD + 0.06, m.halfD - 0.06]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(m.halfW * 2, 0.24, 0.12), trimMat)
      t.position.set(0, 2.8, z)
      this.arenaGroup.add(t)
    }
    for (const x of [-m.halfW + 0.06, m.halfW - 0.06]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, m.halfD * 2), trimMat)
      t.position.set(x, 2.8, 0)
      this.arenaGroup.add(t)
    }

    // 高空横梁（投射真实日光条纹阴影）
    const beamMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x2a2f3a : 0x333c4a, roughness: 0.45, metalness: 0.65 })
    for (let bz = -m.halfD + 6; bz <= m.halfD - 6; bz += 10) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(m.halfW * 2, 0.48, 0.65), beamMat)
      beam.position.set(0, m.wallH - 0.25, bz)
      beam.castShadow = true
      this.arenaGroup.add(beam)
    }

    // 掩体、立柱与二层制高点
    const matMap: Record<BoxBlock["material"], THREE.MeshStandardMaterial> = {
      concrete: new THREE.MeshStandardMaterial({ map: isDark ? this.texConcreteDark : this.texConcreteLight, roughness: 0.72, metalness: 0.1 }),
      white: new THREE.MeshStandardMaterial({ map: this.texWhitePanel, roughness: 0.55, metalness: 0.08 }),
      steel: new THREE.MeshStandardMaterial({ map: this.texSteelPanel, roughness: 0.36, metalness: 0.68 }),
      red: new THREE.MeshStandardMaterial({ map: this.texRedPanel, roughness: 0.42, metalness: 0.25 }),
      crate: new THREE.MeshStandardMaterial({ map: this.texCrate, roughness: 0.7, metalness: 0.18 }),
      pillar: new THREE.MeshStandardMaterial({ map: isDark ? this.texConcreteDark : this.texConcreteLight, roughness: 0.65, metalness: 0.15 }),
    }
    for (const b of m.blocks) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), matMap[b.material])
      mesh.position.set(b.x, b.y + b.h / 2, b.z)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.arenaGroup.add(mesh)

      if (b.material === "pillar") {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.08, 0.24, b.d + 0.08), trimMat)
        ring.position.set(b.x, 3.1, b.z)
        this.arenaGroup.add(ring)
      }
    }

    // 动能弹射跳板（青色发光环 + 倾斜钢台）
    const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 })
    const padGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 })
    for (const p of m.jumpPads) {
      const pg = new THREE.Group()
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.16, 8), padBaseMat)
      base.position.y = 0.08
      pg.add(base)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.075, 8, 20), padGlowMat)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.22
      pg.add(ring)
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.19, 8), padGlowMat)
      core.position.y = 0.095
      pg.add(core)
      pg.position.set(p.x, p.y, p.z)
      this.arenaGroup.add(pg)
      this.jumpPads.push({ mesh: pg, ring, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, cooldown: 0 })
    }
  }

  private spawnArenaBarrels(): void {
    // 先清理旧油桶，按地图点位刷新全新爆破桶
    for (const b of this.barrels) {
      if (b.alive) this.dynamicGroup.remove(b.mesh)
    }
    this.barrels = []

    const barrelMat = new THREE.MeshStandardMaterial({ map: this.texBarrel, roughness: 0.44, metalness: 0.45 })
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.35, metalness: 0.85 })
    const capGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 })

    for (const def of this.mapDef.barrels) {
      const g = new THREE.Group()
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.24, 14), barrelMat)
      body.position.y = 0.62
      body.castShadow = true
      body.receiveShadow = true
      g.add(body)

      for (const ry of [0.22, 0.62, 1.02]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.025, 6, 16), rimMat)
        hoop.rotation.x = Math.PI / 2
        hoop.position.y = ry
        g.add(hoop)
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), capGlowMat)
      cap.position.set(0.16, 1.26, 0)
      g.add(cap)

      g.position.set(def.x, def.y, def.z)
      this.dynamicGroup.add(g)
      this.barrels.push({ id: this.nextId++, mesh: g, x: def.x, y: def.y, z: def.z, r: 0.48, h: 1.32, alive: true })
    }
  }

  private buildRifleModel(): THREE.Group {
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ map: this.texGunRifle, roughness: 0.36, metalness: 0.78 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.55, metalness: 0.5 })
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.35 })
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.92 })
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x34d399 })
    this.rifleAmmoLedMat = ledMat

    // 机匣主体 + 顶部皮卡汀尼导轨
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.112, 0.56), bodyMat)
    rec.position.set(0, 0, -0.1)
    g.add(rec)

    for (let i = 0; i < 6; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.032), darkMat)
      tooth.position.set(0, 0.062, 0.06 - i * 0.065)
      g.add(tooth)
    }

    // 鲜红侧饰条 + 机匣 LED 弹药光带
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.02, 0.36), accentMat)
    stripe.position.set(0, 0.018, -0.14)
    g.add(stripe)
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.01), ledMat)
    led.position.set(0, 0.048, 0.182)
    g.add(led)

    // 镂空护木 + 枪管 + 消焰器
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.24), darkMat)
    shroud.position.set(0, 0.008, -0.45)
    g.add(shroud)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.34, 10), steelMat)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(0, 0.018, -0.56)
    g.add(barrel)
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.065, 8), darkMat)
    muzzle.rotation.x = Math.PI / 2
    muzzle.position.set(0, 0.018, -0.73)
    g.add(muzzle)

    // 倾斜弹匣 + 前握把
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.19, 0.076), darkMat)
    mag.position.set(0, -0.12, -0.16)
    mag.rotation.x = 0.22
    g.add(mag)
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.09, 0.044), darkMat)
    foregrip.position.set(0, -0.07, -0.42)
    foregrip.rotation.x = -0.18
    g.add(foregrip)

    // 全息瞄具框（带中心发光红点）
    const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.018, 0.11), darkMat)
    opticBase.position.set(0, 0.068, -0.02)
    g.add(opticBase)
    for (const sx of [-0.026, 0.026]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.044, 0.08), darkMat)
      side.position.set(sx, 0.095, -0.02)
      g.add(side)
    }
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.08), darkMat)
    topCap.position.set(0, 0.118, -0.02)
    g.add(topCap)
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.008), new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
    dot.position.set(0, 0.094, -0.02)
    g.add(dot)

    return g
  }

  private buildShotgunModel(): THREE.Group {
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ map: this.texGunShotgun, roughness: 0.42, metalness: 0.7 })
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.25 })
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.9 })
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.2 })

    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.118, 0.48), bodyMat)
    rec.position.set(0, 0, -0.06)
    g.add(rec)

    // 侧面 3 发战术备弹架
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.065, 8), shellMat)
      sh.position.set(-0.056, 0.005, 0.04 - i * 0.042)
      g.add(sh)
    }

    const topBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.48, 10), steelMat)
    topBarrel.rotation.x = Math.PI / 2
    topBarrel.position.set(0, 0.032, -0.47)
    g.add(topBarrel)

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.42, 10), bodyMat)
    tube.rotation.x = Math.PI / 2
    tube.position.set(0, -0.02, -0.44)
    g.add(tube)

    // 可前后滑拉的泵动护木！
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.21), pumpMat)
    pump.position.set(0, -0.024, -0.42)
    g.add(pump)
    this.shotgunPumpMesh = pump

    return g
  }

  private buildRailgunModel(): THREE.Group {
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ map: this.texGunRail, roughness: 0.3, metalness: 0.82 })
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.94 })
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.85 })
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })

    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.118, 0.56), bodyMat)
    rec.position.set(0, 0, -0.08)
    g.add(rec)

    for (const sx of [-0.034, 0.034]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.044, 0.6), railMat)
      rail.position.set(sx, 0.02, -0.6)
      g.add(rail)
    }
    // 三组紫铜加速线圈
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.056, 0.034), coilMat)
      coil.position.set(0, 0.02, -0.42 - i * 0.14)
      g.add(coil)
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.56), glowMat)
    core.position.set(0, 0.02, -0.58)
    g.add(core)

    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.26, 12), bodyMat)
    scope.rotation.x = Math.PI / 2
    scope.position.set(0, 0.092, -0.1)
    g.add(scope)

    return g
  }

  private syncWeaponVisibility(): void {
    for (const id of WEAPON_ORDER) {
      this.weaponModels[id].visible = id === this.weapon
    }
  }

  private spawnEnemy(kind: EnemyKind): void {
    const spec = ENEMY_SPECS[kind]
    const spawns = this.mapDef.enemySpawns
    const sortedSpawns = [...spawns].sort((a, b) => {
      const da = Math.hypot(a[0] - this.px, a[2] - this.pz)
      const db = Math.hypot(b[0] - this.px, b[2] - this.pz)
      return db - da
    })
    const pick = sortedSpawns[Math.floor(Math.random() * Math.min(4, sortedSpawns.length))]
    const sx = pick[0] + (Math.random() - 0.5) * 2.2
    const sz = pick[2] + (Math.random() - 0.5) * 2.2

    const g = new THREE.Group()
    const scale = kind === "boss" ? 1.55 : kind === "juggernaut" ? 1.2 : 1.0
    const armorMat = new THREE.MeshStandardMaterial({ color: spec.armorHex, roughness: 0.42, metalness: 0.68 })
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.48, metalness: 0.22 })
    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    })

    const legGeo = new THREE.BoxGeometry(0.22 * scale, 0.72 * scale, 0.24 * scale)
    const legL = new THREE.Mesh(legGeo, armorMat)
    legL.position.set(-0.18 * scale, 0.36 * scale, 0)
    legL.castShadow = true
    const legR = new THREE.Mesh(legGeo, armorMat)
    legR.position.set(0.18 * scale, 0.36 * scale, 0)
    legR.castShadow = true
    g.add(legL, legR)

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68 * scale, 0.82 * scale, 0.42 * scale), kind === "striker" ? whiteMat : armorMat)
    torso.position.set(0, 1.12 * scale, 0)
    torso.castShadow = true
    g.add(torso)

    const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.2 * scale, 0.46 * scale), accentMat)
    chestCore.position.set(0, 1.2 * scale, 0.02)
    g.add(chestCore)

    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.32 * scale, 0.42 * scale), kind === "boss" ? accentMat : armorMat)
      pauldron.position.set(s * 0.44 * scale, 1.36 * scale, 0)
      pauldron.castShadow = true
      g.add(pauldron)
    }
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.14 * scale, 0.72 * scale), armorMat)
    gun.position.set(0.46 * scale, 1.14 * scale, 0.32 * scale)
    g.add(gun)

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4 * scale, 0.38 * scale, 0.42 * scale), armorMat)
    headMesh.position.set(0, spec.headOffsetY, 0)
    headMesh.castShadow = true
    g.add(headMesh)

    const visorMat = new THREE.MeshBasicMaterial({ color: spec.accentHex })
    const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34 * scale, 0.12 * scale, 0.06 * scale), visorMat)
    visorMesh.position.set(0, spec.headOffsetY + 0.02, 0.21 * scale)
    g.add(visorMesh)

    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)])
    const laserMat = new THREE.LineBasicMaterial({ color: 0xff2a3c, transparent: true, opacity: 0.85 })
    const laserLine = new THREE.Line(laserGeo, laserMat)
    laserLine.visible = false
    this.dynamicGroup.add(laserLine)

    g.position.set(sx, 0, sz)
    this.dynamicGroup.add(g)

    const waveHpScale = 1 + (this.wave - 1) * 0.12
    const maxHp = Math.round(spec.maxHp * waveHpScale)
    this.enemies.push({
      id: this.nextId++,
      kind,
      group: g,
      legL,
      legR,
      headMesh,
      visorMesh,
      flashMats: [armorMat, whiteMat],
      laserLine,
      x: sx,
      y: 0,
      z: sz,
      vx: 0,
      vz: 0,
      yaw: 0,
      hp: maxHp,
      maxHp,
      fireTimer: 0.9 + Math.random() * 0.8,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.5 + Math.random() * 2,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      alive: true,
    })
  }

  private spawnPickup(x: number, z: number): void {
    const g = new THREE.Group()
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 }),
    )
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.46), new THREE.MeshBasicMaterial({ color: 0x10b981 }))
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.46), new THREE.MeshBasicMaterial({ color: 0x10b981 }))
    g.add(box, crossH, crossV)
    g.position.set(x, 0.45, z)
    this.dynamicGroup.add(g)
    this.pickups.push({ mesh: g, x, y: 0.45, z, life: 18, bobPhase: Math.random() * 6 })
  }

  private beginWave(w: number): void {
    this.wave = w
    this.waveElapsed = 0
    const plan = WAVE_PLANS[Math.min(WAVE_PLANS.length - 1, w - 1)]
    this.spawnQueue = plan.map((e) => ({ ...e }))
  }

  // ==================== 主循环与战斗物理 ====================

  private hasPerk(id: PerkId): boolean {
    return this.perks.includes(id)
  }

  private getMagSize(id: WeaponId): number {
    const base = WEAPON_SPECS[id].magSize
    return this.hasPerk("overclock_mag") ? Math.ceil(base * 1.35) : base
  }

  private refillAllAmmo(): void {
    for (const id of WEAPON_ORDER) {
      this.ammoMap[id] = this.getMagSize(id)
    }
  }

  private tick = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000
    this.lastTs = ts
    const dt = clamp(rawDt, 0, 0.05)

    this.update(dt)
    this.render()

    this.raf = requestAnimationFrame(this.tick)
  }

  private update(dt: number): void {
    this.time += dt

    // 跳板发光环常驻呼吸动效
    for (const pad of this.jumpPads) {
      pad.ring.position.y = 0.2 + Math.sin(this.time * 4.5) * 0.06
      pad.ring.rotation.z += dt * 1.4
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt)
    }

    if (this.phase === "title" || this.phase === "victory" || this.phase === "gameover") {
      const r = this.mapDef.halfW * 0.62
      const a = this.time * 0.18
      this.camera.position.set(Math.sin(a) * r, 5.4, Math.cos(a) * r)
      this.camera.lookAt(0, 1.8, -2)
      this.weaponPivot.visible = false
      this.hudCanvas.render({
        active: false, weapon: this.weapon, ads: false, spreadPx: 8, reloading: false, reloadProgress: 0,
        hitMarkerLife: 0, hitMarkerCrit: false, headshotBannerLife: 0, hurtFlash: 0, focusActive: false,
        hpRatio: 1, arcs: [], popups: [], streak: null, enemyBars: [], radar: null,
      })
      return
    }

    this.weaponPivot.visible = true
    if (this.phase === "paused" || this.phase === "perk") {
      this.updateHudOverlayOnly()
      return
    }

    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt)
      this.updateHudOverlayOnly()
      return
    }

    if (this.focusActive) {
      const drain = this.hasPerk("focus_surge") ? 13.5 : 22
      this.focus = Math.max(0, this.focus - drain * dt)
      if (this.focus <= 0) {
        this.focusActive = false
        redlineAudio.playFocus(false)
      }
    } else {
      this.focus = Math.min(100, this.focus + 3.2 * dt)
    }

    const playerDt = this.focusActive ? dt * 0.92 : dt
    const worldDt = this.focusActive ? dt * 0.38 : dt

    this.updatePlayer(playerDt)
    this.updateWeapon(playerDt)
    this.updateWaveSpawner(worldDt)
    this.updateEnemies(worldDt)
    this.updateBullets(worldDt)
    this.updatePickups(dt)
    this.updateEffects(dt)

    if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) this.combo = 0
    }

    if (this.spawnQueue.length === 0 && this.enemies.every((e) => !e.alive)) {
      if (this.wave >= TOTAL_WAVES) {
        redlineAudio.playWaveClear()
        this.phase = "victory"
        this.triggerDown = false
        this.exitPointerLock()
        this.persistRun(true, true)
        this.emitHud()
      } else {
        redlineAudio.playWaveClear()
        this.phase = "perk"
        this.triggerDown = false
        this.ads = false
        this.keys.clear()
        this.exitPointerLock()
        this.cb.onPerkChoices(rollPerkOptions(this.perks))
        this.emitHud()
      }
      return
    }

    this.hudEmitTimer += dt
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0
      this.emitHud()
    }
    this.updateHudOverlayOnly()
  }

  private computeMoveInput(): { x: number; z: number; strafeRaw: number } {
    let f = 0
    let s = 0
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) f += 1
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) f -= 1
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) s += 1
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) s -= 1
    s += this.touchMoveX
    f += this.touchMoveY
    const len = Math.hypot(f, s)
    if (len > 1) { f /= len; s /= len }

    const sinY = Math.sin(this.yaw)
    const cosY = Math.cos(this.yaw)
    return {
      x: -sinY * f + cosY * s,
      z: -cosY * f - sinY * s,
      strafeRaw: s,
    }
  }

  private updatePlayer(dt: number): void {
    this.dashCooldown = Math.max(0, this.dashCooldown - dt)
    this.invulnTimer = Math.max(0, this.invulnTimer - dt)
    this.camShake = Math.max(0, this.camShake - dt * 2.8)
    this.landDip += (0 - this.landDip) * Math.min(1, 14 * dt)

    const wasGrounded = this.grounded
    const prevVy = this.pvy

    const move = this.computeMoveInput()
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt)
      this.pvx = this.dashDirX * DASH_SPEED
      this.pvz = this.dashDirZ * DASH_SPEED
    } else {
      const targetSpd = this.ads ? ADS_SPEED : WALK_SPEED
      const tx = move.x * targetSpd
      const tz = move.z * targetSpd
      const accel = this.grounded ? 16 : 4.2
      this.pvx += (tx - this.pvx) * Math.min(1, accel * dt)
      this.pvz += (tz - this.pvz) * Math.min(1, accel * dt)
    }

    this.pvy -= GRAVITY * dt
    const nextX = this.px + this.pvx * dt
    const nextZ = this.pz + this.pvz * dt
    const nextY = this.py + this.pvy * dt

    const resolved = this.resolvePlayerCollision(nextX, nextY, nextZ)
    this.px = resolved.x
    this.py = resolved.y
    this.pz = resolved.z
    this.grounded = resolved.grounded
    if (this.grounded && this.pvy < 0) this.pvy = 0

    // 落地沉降手感与脚步声
    if (!wasGrounded && this.grounded && prevVy < -5) {
      this.landDip = Math.min(0.22, Math.abs(prevVy) * 0.015)
      redlineAudio.playFootstep(true)
    }

    // 检测踩中动能弹射跳板
    for (const pad of this.jumpPads) {
      if (pad.cooldown > 0) continue
      if (Math.hypot(this.px - pad.x, this.pz - pad.z) < 1.45 && Math.abs(this.py - pad.y) < 0.7) {
        pad.cooldown = 0.6
        this.pvx = pad.vx
        this.pvy = pad.vy
        this.pvz = pad.vz
        this.grounded = false
        redlineAudio.playJumpPad()
        this.showStreak("LAUNCH PAD", "制高点升空！", "#22d3ee", 0.9)
      }
    }

    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, 11 * dt)
    const targetRoll = this.dashTimer > 0 ? -move.strafeRaw * 0.085 : -move.strafeRaw * 0.016
    this.camRoll += (targetRoll - this.camRoll) * Math.min(1, 12 * dt)

    const hSpeed = Math.hypot(this.pvx, this.pvz)
    if (this.grounded && hSpeed > 1.2) {
      this.walkBob += dt * (this.ads ? 6.5 : 10.2)
      this.stepAccum += dt * (this.ads ? 1.8 : 2.9)
      if (this.stepAccum >= 1) {
        this.stepAccum = 0
        redlineAudio.playFootstep(false)
      }
    }
    const bobY = this.grounded && hSpeed > 0.6 ? Math.sin(this.walkBob) * (this.ads ? 0.015 : 0.042) : 0

    const targetFov = this.ads ? WEAPON_SPECS[this.weapon].adsFov : (this.dashTimer > 0 || (!this.grounded && this.pvy > 4) ? BASE_FOV + 8 : BASE_FOV)
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 14 * dt)
      this.camera.updateProjectionMatrix()
    }

    const shX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.14 : 0
    const shY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.14 : 0
    this.camera.position.set(this.px + shX, this.py + EYE_H + bobY - this.landDip + shY, this.pz)
    this.camera.rotation.set(clamp(this.pitch + this.recoilPitch, -1.42, 1.42), this.yaw, this.camRoll)
  }

  private resolvePlayerCollision(nx: number, ny: number, nz: number): { x: number; y: number; z: number; grounded: boolean } {
    const m = this.mapDef
    let x = clamp(nx, -m.halfW + PLAYER_R + 0.1, m.halfW - PLAYER_R - 0.1)
    let z = clamp(nz, -m.halfD + PLAYER_R + 0.1, m.halfD - PLAYER_R - 0.1)
    let y = ny
    let grounded = false
    let supportY = 0

    for (const b of m.blocks) {
      const minX = b.x - b.w / 2 - PLAYER_R
      const maxX = b.x + b.w / 2 + PLAYER_R
      const minZ = b.z - b.d / 2 - PLAYER_R
      const maxZ = b.z + b.d / 2 + PLAYER_R
      const topY = b.y + b.h

      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        if (b.walkable && this.py >= topY - 0.55 && this.pvy <= 1.2) {
          supportY = Math.max(supportY, topY)
          continue
        }
        if (y < topY - 0.05 && y + EYE_H > b.y) {
          const penLeft = Math.abs(x - minX)
          const penRight = Math.abs(maxX - x)
          const penFront = Math.abs(z - minZ)
          const penBack = Math.abs(maxZ - z)
          const minPen = Math.min(penLeft, penRight, penFront, penBack)
          if (minPen === penLeft) x = minX
          else if (minPen === penRight) x = maxX
          else if (minPen === penFront) z = minZ
          else z = maxZ
        }
      }
    }

    if (y <= supportY) {
      y = supportY
      grounded = true
    }
    return { x, y, z, grounded }
  }

  private updateWeapon(dt: number): void {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt)
    this.weaponKickZ += (0 - this.weaponKickZ) * Math.min(1, 15 * dt)
    this.weaponKickRot += (0 - this.weaponKickRot) * Math.min(1, 13 * dt)
    this.swapAnim = Math.max(0, this.swapAnim - dt * 4.5)

    // 霰弹泵动护木滑拉回位动画
    if (this.pumpAnim > 0) {
      this.pumpAnim = Math.max(0, this.pumpAnim - dt * 3.8)
      if (this.shotgunPumpMesh) {
        this.shotgunPumpMesh.position.z = -0.42 + Math.sin(this.pumpAnim * Math.PI) * 0.11
      }
    }

    // 步枪机匣 LED 随余弹变色（绿 → 橙 → 红）
    if (this.rifleAmmoLedMat) {
      const ratio = this.ammoMap.rifle / Math.max(1, this.getMagSize("rifle"))
      this.rifleAmmoLedMat.color.setHex(ratio <= 0.25 ? 0xef4444 : ratio <= 0.5 ? 0xf59e0b : 0x34d399)
    }

    if (this.muzzleFlashTime > 0) {
      this.muzzleFlashTime = Math.max(0, this.muzzleFlashTime - dt)
      this.muzzleLight.intensity = this.muzzleFlashTime > 0 ? 3.8 : 0
      this.muzzleFlashMesh.visible = this.muzzleFlashTime > 0
      this.muzzleFlashMesh.rotation.z += dt * 35
    }

    if (this.reloading) {
      this.reloadTimer -= dt
      if (this.reloadTimer <= 0) {
        this.reloading = false
        this.ammoMap[this.weapon] = this.getMagSize(this.weapon)
        redlineAudio.playReloadDone()
        this.emitHud()
      }
    }

    if (this.triggerDown && WEAPON_SPECS[this.weapon].auto) {
      this.tryFire()
    }

    const targetX = this.ads ? 0 : 0.23
    const targetY = this.ads ? -0.135 : -0.21
    const targetZ = this.ads ? -0.34 : -0.44
    const bobX = Math.cos(this.walkBob * 0.5) * (this.ads ? 0.002 : 0.011)
    const bobY = Math.abs(Math.sin(this.walkBob * 0.5)) * (this.ads ? 0.002 : 0.01)
    const reloadDip = this.reloading ? Math.sin((1 - this.reloadTimer / this.reloadDur) * Math.PI) * 0.16 : 0
    const swapDip = this.swapAnim * 0.22

    this.weaponPivot.position.x += (targetX + bobX - this.weaponPivot.position.x) * Math.min(1, 16 * dt)
    this.weaponPivot.position.y += (targetY - bobY - reloadDip - swapDip - this.weaponPivot.position.y) * Math.min(1, 16 * dt)
    this.weaponPivot.position.z = targetZ + this.weaponKickZ
    this.weaponPivot.rotation.set(this.weaponKickRot - reloadDip * 1.4, 0, this.reloading ? 0.35 : 0)
    this.muzzleFlashMesh.position.set(0, 0.02, -0.78)
  }

  private ejectShellCasing(): void {
    if (this.weapon === "railgun") return
    if (this.shells.length > 32) return
    const isShot = this.weapon === "shotgun"
    const m = new THREE.Mesh(this.shellGeo, isShot ? this.shellMatRed : this.shellMatBrass)
    if (isShot) m.scale.set(1.55, 1.35, 1.55)

    const portLocal = new THREE.Vector3(this.ads ? 0.06 : 0.29, this.ads ? -0.11 : -0.18, -0.42)
    const worldPos = portLocal.applyMatrix4(this.camera.matrixWorld)
    m.position.copy(worldPos)

    // 向玩家右上方抛出弹壳
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion)
    const speedR = 2.6 + Math.random() * 1.4
    const speedU = 1.9 + Math.random() * 1.1
    this.dynamicGroup.add(m)
    this.shells.push({
      mesh: m,
      vx: this.pvx * 0.4 + right.x * speedR + up.x * speedU,
      vy: 2.1 + Math.random() * 0.8,
      vz: this.pvz * 0.4 + right.z * speedR + up.z * speedU,
      rx: 12 + Math.random() * 10,
      ry: 10 + Math.random() * 10,
      bounced: false,
      life: 2.1,
    })
  }

  private tryFire(): void {
    if (this.phase !== "playing" || this.reloading || this.fireCooldown > 0) return
    const spec = WEAPON_SPECS[this.weapon]
    if (this.ammoMap[this.weapon] <= 0) {
      this.triggerReload()
      return
    }

    this.ammoMap[this.weapon] -= 1
    this.shotsFired += 1
    const focusRate = this.focusActive && this.hasPerk("focus_surge") ? 0.8 : 1.0
    this.fireCooldown = spec.fireInterval * focusRate

    this.recoilPitch = Math.min(0.24, this.recoilPitch + spec.recoilKick * (this.ads ? 0.65 : 1))
    this.weaponKickZ = this.weapon === "shotgun" ? 0.11 : this.weapon === "railgun" ? 0.13 : 0.055
    this.weaponKickRot = spec.recoilKick * 2.2
    this.muzzleFlashTime = 0.045
    if (this.weapon === "shotgun") {
      this.pumpAnim = 1.0
      this.camShake = Math.max(this.camShake, 0.35)
    } else if (this.weapon === "railgun") {
      this.camShake = Math.max(this.camShake, 0.45)
    }
    this.ejectShellCasing()

    if (this.weapon === "rifle") redlineAudio.playRifle(this.focusActive)
    else if (this.weapon === "shotgun") redlineAudio.playShotgun(this.focusActive)
    else redlineAudio.playRailgun(this.focusActive)

    const spread = this.ads ? spec.adsSpread : spec.hipSpread
    const dmgScale = (this.hasPerk("tungsten_slug") ? 1.22 : 1.0) * (this.focusActive && this.hasPerk("focus_surge") ? 1.2 : 1.0)
    const headBoost = this.hasPerk("hollow_point") ? 1.35 : 1.0

    let anyHit = false
    let anyHead = false

    const origin = this.scratchRayOrig.copy(this.camera.position)
    const muzzleWorld = new THREE.Vector3(this.ads ? 0 : 0.2, -0.14, -0.9).applyMatrix4(this.camera.matrixWorld)

    for (let p = 0; p < spec.pellets; p++) {
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
      if (spread > 0) {
        dir.x += (Math.random() - 0.5) * spread * 2
        dir.y += (Math.random() - 0.5) * spread * 2
        dir.z += (Math.random() - 0.5) * spread * 2
        dir.normalize()
      }

      const wallDist = this.raycastWorld(origin, dir, spec.range)
      const barrelHit = this.raycastBarrels(origin, dir, wallDist)
      const enemyCapDist = barrelHit ? barrelHit.dist : wallDist
      const hits = this.raycastEnemies(origin, dir, enemyCapDist, spec.pierce)

      let endDist = enemyCapDist
      if (hits.length > 0 && !spec.pierce) {
        endDist = hits[0].dist
      }

      const endPoint = origin.clone().addScaledVector(dir, endDist)
      this.spawnTracer(muzzleWorld, endPoint, spec.tracerColor, this.weapon === "railgun" ? 0.042 : 0.014, this.weapon === "railgun" ? 0.24 : 0.09)

      if (hits.length === 0 && barrelHit) {
        anyHit = true
        this.detonateBarrel(barrelHit.barrel, 0)
      } else if (hits.length === 0 && wallDist < spec.range) {
        this.spawnImpactSparks(endPoint, 0xfef08a, 3)
      }

      for (const h of hits) {
        anyHit = true
        if (h.headshot) anyHead = true
        const dmg = Math.round(spec.damage * dmgScale * (h.headshot ? spec.headMult * headBoost : 1))
        this.damageEnemy(h.enemy, dmg, h.headshot, h.point, false)
      }
    }

    if (anyHit) {
      this.shotsHit += 1
      this.hitMarkerLife = anyHead ? 0.24 : 0.16
      this.hitMarkerCrit = anyHead
      if (anyHead) {
        this.headshotBannerLife = 0.55
        redlineAudio.playHeadshot()
      } else {
        redlineAudio.playHit()
      }
    }

    if (this.ammoMap[this.weapon] <= 0) {
      this.triggerReload()
    }
    this.emitHud()
  }

  private raycastBarrels(orig: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { barrel: BarrelObj; dist: number } | null {
    let best: { barrel: BarrelObj; dist: number } | null = null
    for (const b of this.barrels) {
      if (!b.alive) continue
      const t = this.rayVsAABB(orig, dir, b.x - b.r, b.y, b.z - b.r, b.x + b.r, b.y + b.h, b.z + b.r)
      if (t !== null && t < maxDist && (!best || t < best.dist)) {
        best = { barrel: b, dist: t }
      }
    }
    return best
  }

  private detonateBarrel(b: BarrelObj, chainDepth: number): void {
    if (!b.alive) return
    b.alive = false
    this.dynamicGroup.remove(b.mesh)
    redlineAudio.playExplosion()
    this.camShake = Math.max(this.camShake, 1.15)
    this.hitStop = Math.max(this.hitStop, 0.036)

    const blastR = 7.6
    const center = new THREE.Vector3(b.x, b.y + 0.7, b.z)
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72, wireframe: false })
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), sphereMat)
    sphere.position.copy(center)
    this.dynamicGroup.add(sphere)
    this.blasts.push({ mesh: sphere, life: 0.36, maxLife: 0.36, maxRadius: blastR * 0.78 })

    this.spawnDeathShatter(b.x, b.y + 0.8, b.z, 0xf97316, 18)
    this.projectPopup(center, chainDepth > 0 ? "连锁轰爆!" : "油桶爆破!", "#fb923c", 1.35)

    // 波及范围内所有敌兵
    let killedHere = 0
    for (const e of this.enemies) {
      if (!e.alive) continue
      const d = Math.hypot(e.x - b.x, e.z - b.z)
      if (d <= blastR) {
        const falloff = 1 - (d / blastR) * 0.45
        const dmg = Math.round(155 * falloff)
        const wasAlive = e.alive
        this.damageEnemy(e, dmg, false, new THREE.Vector3(e.x, e.y + 1.2, e.z), true)
        if (wasAlive && !e.alive) killedHere += 1
      }
    }

    if (chainDepth > 0 || killedHere >= 2) {
      this.showStreak("BARREL BLAST", `油桶连爆击毁 ${killedHere} 敌！`, "#fb923c", 1.35)
    }

    // 触发邻近油桶递归连爆
    for (const other of this.barrels) {
      if (!other.alive) continue
      if (Math.hypot(other.x - b.x, other.z - b.z) <= blastR * 1.05) {
        this.detonateBarrel(other, chainDepth + 1)
      }
    }
  }

  private raycastWorld(orig: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number {
    let best = maxDist
    if (dir.y < -0.0001) {
      const t = -orig.y / dir.y
      if (t > 0 && t < best) best = t
    }
    const m = this.mapDef
    if (Math.abs(dir.x) > 0.0001) {
      const tx1 = (-m.halfW - orig.x) / dir.x
      const tx2 = (m.halfW - orig.x) / dir.x
      if (tx1 > 0 && tx1 < best) best = tx1
      if (tx2 > 0 && tx2 < best) best = tx2
    }
    if (Math.abs(dir.z) > 0.0001) {
      const tz1 = (-m.halfD - orig.z) / dir.z
      const tz2 = (m.halfD - orig.z) / dir.z
      if (tz1 > 0 && tz1 < best) best = tz1
      if (tz2 > 0 && tz2 < best) best = tz2
    }
    for (const b of m.blocks) {
      const t = this.rayVsAABB(orig, dir, b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2)
      if (t !== null && t > 0 && t < best) best = t
    }
    return best
  }

  private rayVsAABB(
    orig: THREE.Vector3,
    dir: THREE.Vector3,
    minX: number, minY: number, minZ: number,
    maxX: number, maxY: number, maxZ: number,
  ): number | null {
    let tmin = -Infinity
    let tmax = Infinity
    const axes: Array<[number, number, number, number]> = [
      [orig.x, dir.x, minX, maxX],
      [orig.y, dir.y, minY, maxY],
      [orig.z, dir.z, minZ, maxZ],
    ]
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-6) {
        if (o < lo || o > hi) return null
      } else {
        let t1 = (lo - o) / d
        let t2 = (hi - o) / d
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
        tmin = Math.max(tmin, t1)
        tmax = Math.min(tmax, t2)
        if (tmin > tmax) return null
      }
    }
    return tmin >= 0 ? tmin : (tmax >= 0 ? tmax : null)
  }

  private rayVsSphere(orig: THREE.Vector3, dir: THREE.Vector3, cx: number, cy: number, cz: number, r: number): number | null {
    const ox = orig.x - cx
    const oy = orig.y - cy
    const oz = orig.z - cz
    const b = ox * dir.x + oy * dir.y + oz * dir.z
    const c = ox * ox + oy * oy + oz * oz - r * r
    const disc = b * b - c
    if (disc < 0) return null
    const t = -b - Math.sqrt(disc)
    return t >= 0 ? t : null
  }

  private raycastEnemies(
    orig: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    pierce: boolean,
  ): Array<{ enemy: EnemyUnit; dist: number; headshot: boolean; point: THREE.Vector3 }> {
    const out: Array<{ enemy: EnemyUnit; dist: number; headshot: boolean; point: THREE.Vector3 }> = []

    for (const e of this.enemies) {
      if (!e.alive) continue
      const spec = ENEMY_SPECS[e.kind]
      const ht = this.rayVsSphere(orig, dir, e.x, e.y + spec.headOffsetY, e.z, spec.headRadius + 0.06)
      if (ht !== null && ht < maxDist) {
        out.push({ enemy: e, dist: ht, headshot: true, point: orig.clone().addScaledVector(dir, ht) })
        continue
      }
      const bt = this.rayVsAABB(
        orig, dir,
        e.x - spec.bodyRadius, e.y, e.z - spec.bodyRadius,
        e.x + spec.bodyRadius, e.y + spec.bodyHeight, e.z + spec.bodyRadius,
      )
      if (bt !== null && bt < maxDist) {
        out.push({ enemy: e, dist: bt, headshot: false, point: orig.clone().addScaledVector(dir, bt) })
      }
    }

    out.sort((a, b) => a.dist - b.dist)
    return pierce ? out : out.slice(0, 1)
  }

  private damageEnemy(e: EnemyUnit, dmg: number, headshot: boolean, hitPoint: THREE.Vector3, fromBlast: boolean): void {
    if (!e.alive) return
    e.hp -= dmg
    e.hitFlash = 0.14
    this.spawnImpactSparks(hitPoint, headshot ? 0xff3b3b : fromBlast ? 0xf97316 : 0xfde047, headshot ? 8 : 4)
    this.projectPopup(hitPoint, headshot ? `${dmg} ★` : `${dmg}`, headshot ? "#ff4d5a" : fromBlast ? "#fb923c" : "#ffffff", headshot ? 1.24 : 0.96)

    if (e.hp <= 0) {
      e.alive = false
      e.laserLine.visible = false
      this.dynamicGroup.remove(e.group)
      this.dynamicGroup.remove(e.laserLine)
      this.spawnDeathShatter(e.x, e.y + 1.1, e.z, ENEMY_SPECS[e.kind].accentHex, e.kind === "boss" ? 26 : 12)

      // 战地补给掉落（重装与首领必掉，常规兵 35% 掉落）
      if (e.kind === "juggernaut" || e.kind === "boss" || Math.random() < 0.35) {
        this.spawnPickup(e.x, e.z)
      }

      this.kills += 1
      if (headshot) this.headshots += 1
      this.combo += 1
      this.comboTimer = 4.5
      const airborne = !this.grounded && this.py > 0.65
      const spec = ENEMY_SPECS[e.kind]
      const gain = Math.round(spec.score * (headshot ? 1.4 : 1) * (1 + Math.min(1.5, (this.combo - 1) * 0.15))) + (airborne ? 60 : 0)
      this.score += gain
      if (this.score > this.savedBestScore) this.isNewBest = true
      this.focus = Math.min(100, this.focus + (headshot ? 18 : 11))

      if (this.hasPerk("vamp_armor")) {
        this.armor = Math.min(this.maxArmor, this.armor + 14)
        if (headshot) this.hp = Math.min(this.maxHp, this.hp + 8)
      }

      if (headshot || e.kind === "boss") {
        this.hitStop = e.kind === "boss" ? 0.06 : 0.028
      }
      redlineAudio.playKill(this.combo)

      // 连杀与空中狙杀高燃播报！
      if (this.combo >= 2) {
        const titles: Record<number, [string, string, string]> = {
          2: ["DOUBLE KILL", "双杀连破", "#fde047"],
          3: ["TRIPLE KILL", "三连斩杀", "#fb923c"],
          4: ["QUAD KILL", "四杀清场", "#f43f5e"],
        }
        const [title, sub, col] = titles[this.combo] ?? ["UNSTOPPABLE", `赤线主宰 · ${this.combo} 连杀`, "#ef4444"]
        this.showStreak(title, sub, col, 1.45)
        redlineAudio.playStreak(this.combo)
      } else if (airborne) {
        this.showStreak("AIRBORNE KILL", "空中狙杀 +60", "#38bdf8", 1.2)
      }

      const tag = fromBlast ? "爆破击毁" : headshot ? "爆头击毁" : airborne ? "空杀" : "击毁"
      this.pushKillFeed(`${tag} ${spec.name} +${gain}`, headshot || fromBlast)
    }
  }

  private showStreak(title: string, subtitle: string, color: string, dur: number): void {
    this.streakBanner = { title, subtitle, color, life: dur, maxLife: dur }
  }

  private pushKillFeed(text: string, headshot: boolean): void {
    this.killFeed.unshift({ id: this.nextId++, text, headshot, ts: this.time })
    if (this.killFeed.length > 4) this.killFeed.pop()
  }

  // ==================== 敌人 AI、弹幕与补给 ====================

  private updateWaveSpawner(dt: number): void {
    this.waveElapsed += dt
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= this.waveElapsed) {
      const next = this.spawnQueue.shift()!
      this.spawnEnemy(next.kind)
    }
  }

  private updateEnemies(dt: number): void {
    const m = this.mapDef
    for (const e of this.enemies) {
      if (!e.alive) continue
      const spec = ENEMY_SPECS[e.kind]
      const dx = this.px - e.x
      const dz = this.pz - e.z
      const dist = Math.max(0.01, Math.hypot(dx, dz))
      const dirX = dx / dist
      const dirZ = dz / dist

      e.yaw = Math.atan2(dx, dz)
      e.group.rotation.y = e.yaw

      e.strafeTimer -= dt
      if (e.strafeTimer <= 0) {
        e.strafeTimer = 1.4 + Math.random() * 1.8
        e.strafeDir = -e.strafeDir
      }

      let moveX = 0
      let moveZ = 0
      if (dist > spec.preferredRange + 1.5) {
        moveX += dirX
        moveZ += dirZ
      } else if (dist < spec.preferredRange - 3 && e.kind !== "rusher") {
        moveX -= dirX * 0.7
        moveZ -= dirZ * 0.7
      }
      if (e.kind !== "rusher") {
        moveX += -dirZ * e.strafeDir * 0.65
        moveZ += dirX * e.strafeDir * 0.65
      }
      const ml = Math.hypot(moveX, moveZ)
      if (ml > 0.01) {
        const spd = spec.speed
        const nx = clamp(e.x + (moveX / ml) * spd * dt, -m.halfW + 1, m.halfW - 1)
        const nz = clamp(e.z + (moveZ / ml) * spd * dt, -m.halfD + 1, m.halfD - 1)
        if (!this.pointInsideSolidBlock(nx, nz, spec.bodyRadius)) {
          e.x = nx
          e.z = nz
        } else {
          e.strafeDir = -e.strafeDir
        }
        e.walkPhase += dt * spd * 1.7
        e.legL.rotation.x = Math.sin(e.walkPhase) * 0.52
        e.legR.rotation.x = -Math.sin(e.walkPhase) * 0.52
      }
      e.group.position.set(e.x, e.y, e.z)

      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt)
        const inten = e.hitFlash > 0 ? 0.65 : 0
        for (const fm of e.flashMats) {
          fm.emissive.setHex(0xffffff)
          fm.emissiveIntensity = inten
        }
      }

      const eyeOrig = this.scratchVec.set(e.x, e.y + spec.headOffsetY - 0.15, e.z)
      const toPlayer = this.scratchDir.set(this.px - e.x, (this.py + EYE_H - 0.15) - eyeOrig.y, this.pz - e.z)
      const pDist = toPlayer.length()
      toPlayer.normalize()
      const hasLOS = this.raycastWorld(eyeOrig, toPlayer, pDist) >= pDist - 0.45

      if ((e.kind === "marksman" || e.kind === "boss") && hasLOS && e.fireTimer < 1.05) {
        e.laserLine.visible = true
        const posAttr = e.laserLine.geometry.getAttribute("position") as THREE.BufferAttribute
        posAttr.setXYZ(0, eyeOrig.x, eyeOrig.y, eyeOrig.z)
        posAttr.setXYZ(1, this.px, this.py + 1.25, this.pz)
        posAttr.needsUpdate = true
      } else {
        e.laserLine.visible = false
      }

      e.fireTimer -= dt
      if (e.fireTimer <= 0 && hasLOS) {
        e.fireTimer = spec.fireCooldown * (0.85 + Math.random() * 0.3)
        if (e.kind === "rusher" && dist < 3.0) {
          this.hurtPlayer(spec.damage, e.x, e.z)
        } else if (e.kind === "boss") {
          for (const angOff of [-0.09, 0, 0.09]) {
            this.spawnEnemyBullet(e, eyeOrig, toPlayer, 26, spec.damage, angOff, true)
          }
        } else {
          const speed = e.kind === "marksman" ? 42 : e.kind === "juggernaut" ? 20 : 24
          this.spawnEnemyBullet(e, eyeOrig, toPlayer, speed, spec.damage, (Math.random() - 0.5) * 0.04, e.kind === "marksman")
        }
      }
    }
  }

  private pointInsideSolidBlock(x: number, z: number, r: number): boolean {
    for (const b of this.mapDef.blocks) {
      if (b.h < 0.8) continue
      if (x > b.x - b.w / 2 - r && x < b.x + b.w / 2 + r && z > b.z - b.d / 2 - r && z < b.z + b.d / 2 + r) {
        return true
      }
    }
    return false
  }

  private spawnEnemyBullet(
    e: EnemyUnit,
    orig: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    yawOff: number,
    brightRed: boolean,
  ): void {
    const cos = Math.cos(yawOff)
    const sin = Math.sin(yawOff)
    const vx = (dir.x * cos - dir.z * sin) * speed
    const vz = (dir.x * sin + dir.z * cos) * speed
    const vy = dir.y * speed

    const mesh = new THREE.Mesh(this.bulletGeo, brightRed ? this.bulletMatRed : this.bulletMatAmber)
    mesh.position.copy(orig)
    this.dynamicGroup.add(mesh)

    this.enemyBullets.push({
      mesh,
      x: orig.x,
      y: orig.y,
      z: orig.z,
      vx,
      vy,
      vz,
      damage,
      life: 3.4,
      originX: e.x,
      originZ: e.z,
    })
  }

  private updateBullets(dt: number): void {
    const m = this.mapDef
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i]
      b.life -= dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      b.mesh.position.set(b.x, b.y, b.z)

      let remove = b.life <= 0 || b.y < 0.1 || Math.abs(b.x) > m.halfW || Math.abs(b.z) > m.halfD
      if (!remove && this.pointInsideSolidBlock(b.x, b.z, 0.12) && b.y < 3.4) {
        remove = true
      }
      if (!remove) {
        const horiz = Math.hypot(b.x - this.px, b.z - this.pz)
        if (horiz < 0.65 && b.y >= this.py && b.y <= this.py + EYE_H + 0.25) {
          this.hurtPlayer(b.damage, b.originX, b.originZ)
          remove = true
        }
      }
      if (remove) {
        this.dynamicGroup.remove(b.mesh)
        this.enemyBullets.splice(i, 1)
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]
      pk.life -= dt
      pk.bobPhase += dt * 3.2
      pk.mesh.rotation.y += dt * 2.1
      pk.mesh.position.y = 0.45 + Math.sin(pk.bobPhase) * 0.12

      const d = Math.hypot(this.px - pk.x, this.pz - pk.z)
      if (d < 2.2 && Math.abs(this.py - pk.y) < 1.8) {
        this.hp = Math.min(this.maxHp, this.hp + 22)
        this.armor = Math.min(this.maxArmor, this.armor + 20)
        this.focus = Math.min(100, this.focus + 16)
        redlineAudio.playPickup()
        this.pushKillFeed("拾取战地补给 +22 生命 / +20 甲", false)
        this.dynamicGroup.remove(pk.mesh)
        this.pickups.splice(i, 1)
        this.emitHud()
        continue
      }
      if (pk.life <= 0) {
        this.dynamicGroup.remove(pk.mesh)
        this.pickups.splice(i, 1)
      }
    }
  }

  private hurtPlayer(dmg: number, fromX: number, fromZ: number): void {
    if (this.phase !== "playing" || this.invulnTimer > 0) return
    redlineAudio.playHurt()
    this.hurtFlash = 1.0
    this.camShake = Math.max(this.camShake, 0.42)

    const dx = fromX - this.px
    const dz = fromZ - this.pz
    const fwdX = -Math.sin(this.yaw)
    const fwdZ = -Math.cos(this.yaw)
    const rightX = Math.cos(this.yaw)
    const rightZ = -Math.sin(this.yaw)
    const relAngle = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ)
    this.damageArcs.push({ relAngle, life: 0.75, maxLife: 0.75 })
    if (this.damageArcs.length > 5) this.damageArcs.shift()

    let rem = dmg
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, Math.ceil(dmg * 0.7))
      this.armor -= absorb
      rem -= absorb
    }
    this.hp = Math.max(0, this.hp - rem)
    this.emitHud()

    if (this.hp <= 0) {
      this.phase = "gameover"
      this.triggerDown = false
      this.ads = false
      this.exitPointerLock()
      this.persistRun(true, false)
      this.emitHud()
    }
  }

  // ==================== 视觉特效与粒子 ====================

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, hexStr: string, radius: number, life: number): void {
    const dist = from.distanceTo(to)
    if (dist < 0.2) return
    const geo = new THREE.CylinderGeometry(radius, radius, dist, 6)
    geo.rotateX(Math.PI / 2)
    const mat = new THREE.MeshBasicMaterial({ color: hexStr, transparent: true, opacity: 0.9 })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.copy(from).lerp(to, 0.5)
    mesh.lookAt(to)
    this.dynamicGroup.add(mesh)
    this.tracers.push({ mesh, life, maxLife: life })
  }

  private spawnImpactSparks(pos: THREE.Vector3, hex: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: hex })
    for (let i = 0; i < count; i++) {
      if (this.shards.length > 130) break
      const m = new THREE.Mesh(this.shardGeo, mat)
      m.scale.setScalar(0.45)
      m.position.copy(pos)
      this.dynamicGroup.add(m)
      this.shards.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 9,
        vy: 1.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 9,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      })
    }
  }

  private spawnDeathShatter(x: number, y: number, z: number, accentHex: number, count: number): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.5, metalness: 0.6 })
    const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })
    for (let i = 0; i < count; i++) {
      if (this.shards.length > 140) break
      const m = new THREE.Mesh(this.shardGeo, i % 3 === 0 ? glowMat : darkMat)
      m.scale.setScalar(0.8 + Math.random() * 0.7)
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5)
      this.dynamicGroup.add(m)
      this.shards.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 11,
        vy: 3 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 11,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 0.7 + Math.random() * 0.45,
        maxLife: 1.15,
      })
    }
  }

  private projectPopup(worldPos: THREE.Vector3, text: string, color: string, scale: number): void {
    const v = worldPos.clone().project(this.camera)
    if (v.z > 1) return
    const rect = this.webglCanvas.getBoundingClientRect()
    const sx = (v.x * 0.5 + 0.5) * rect.width
    const sy = (-v.y * 0.5 + 0.5) * rect.height
    this.popups.push({
      sx: sx + (Math.random() - 0.5) * 18,
      sy: sy - 10,
      vy: -56,
      text,
      color,
      scale,
      life: 0.62,
      maxLife: 0.62,
    })
    if (this.popups.length > 16) this.popups.shift()
  }

  private updateEffects(dt: number): void {
    this.hitMarkerLife = Math.max(0, this.hitMarkerLife - dt)
    this.headshotBannerLife = Math.max(0, this.headshotBannerLife - dt)
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.5)
    if (this.streakBanner) {
      this.streakBanner.life -= dt
      if (this.streakBanner.life <= 0) this.streakBanner = null
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i]
      sh.life -= dt
      sh.vy -= 14 * dt
      sh.mesh.position.x += sh.vx * dt
      sh.mesh.position.y += sh.vy * dt
      sh.mesh.position.z += sh.vz * dt
      sh.mesh.rotation.x += sh.rx * dt
      sh.mesh.rotation.y += sh.ry * dt
      if (sh.mesh.position.y <= 0.03) {
        sh.mesh.position.y = 0.03
        if (!sh.bounced) {
          sh.bounced = true
          sh.vy = Math.abs(sh.vy) * 0.35
          sh.vx *= 0.5
          sh.vz *= 0.5
          redlineAudio.playShellClink()
        } else {
          sh.vy = 0
          sh.vx *= 0.8
          sh.vz *= 0.8
        }
      }
      if (sh.life <= 0) {
        this.dynamicGroup.remove(sh.mesh)
        this.shells.splice(i, 1)
      }
    }

    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const bl = this.blasts[i]
      bl.life -= dt
      const t = 1 - bl.life / bl.maxLife
      const sc = 0.4 + bl.maxRadius * (1 - Math.pow(1 - t, 3))
      bl.mesh.scale.setScalar(sc)
      const mat = bl.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, (1 - t) * 0.65)
      if (bl.life <= 0) {
        this.dynamicGroup.remove(bl.mesh)
        bl.mesh.geometry.dispose()
        mat.dispose()
        this.blasts.splice(i, 1)
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i]
      tr.life -= dt
      const mat = tr.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, tr.life / tr.maxLife)
      if (tr.life <= 0) {
        this.dynamicGroup.remove(tr.mesh)
        tr.mesh.geometry.dispose()
        mat.dispose()
        this.tracers.splice(i, 1)
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]
      s.life -= dt
      s.vy -= 18 * dt
      s.mesh.position.x += s.vx * dt
      s.mesh.position.y = Math.max(0.06, s.mesh.position.y + s.vy * dt)
      s.mesh.position.z += s.vz * dt
      s.mesh.rotation.x += s.rx * dt
      s.mesh.rotation.y += s.ry * dt
      if (s.life <= 0) {
        this.dynamicGroup.remove(s.mesh)
        this.shards.splice(i, 1)
      }
    }

    for (let i = this.damageArcs.length - 1; i >= 0; i--) {
      this.damageArcs[i].life -= dt
      if (this.damageArcs[i].life <= 0) this.damageArcs.splice(i, 1)
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i]
      p.life -= dt
      p.sy += p.vy * dt
      p.vy *= 0.92
      if (p.life <= 0) this.popups.splice(i, 1)
    }
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera)
  }

  private updateHudOverlayOnly(): void {
    const spec = WEAPON_SPECS[this.weapon]
    const moveSpd = Math.hypot(this.pvx, this.pvz)
    const spreadRad = (this.ads ? spec.adsSpread : spec.hipSpread) + moveSpd * 0.0014 + this.recoilPitch * 0.16

    // 投影受损敌兵头顶微型血条
    const rect = this.webglCanvas.getBoundingClientRect()
    const enemyBars: EnemyBarProjection[] = []
    for (const e of this.enemies) {
      if (!e.alive || e.hp >= e.maxHp) continue
      const esp = ENEMY_SPECS[e.kind]
      const v = this.scratchVec.set(e.x, e.y + esp.headOffsetY + 0.52, e.z).project(this.camera)
      if (v.z > 1 || v.z < -1) continue
      const sx = (v.x * 0.5 + 0.5) * rect.width
      const sy = (-v.y * 0.5 + 0.5) * rect.height
      if (sx < 20 || sx > rect.width - 20 || sy < 20 || sy > rect.height - 20) continue
      enemyBars.push({ sx, sy, ratio: Math.max(0, e.hp / e.maxHp), isBoss: e.kind === "boss" })
    }

    this.hudCanvas.render({
      active: this.phase === "playing",
      weapon: this.weapon,
      ads: this.ads,
      spreadPx: 6 + spreadRad * 540,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / Math.max(0.01, this.reloadDur) : 0,
      hitMarkerLife: this.hitMarkerLife,
      hitMarkerCrit: this.hitMarkerCrit,
      headshotBannerLife: this.headshotBannerLife,
      hurtFlash: this.hurtFlash,
      focusActive: this.focusActive,
      hpRatio: this.hp / Math.max(1, this.maxHp),
      arcs: this.damageArcs,
      popups: this.popups,
      streak: this.streakBanner,
      enemyBars,
      radar: {
        px: this.px,
        pz: this.pz,
        yaw: this.yaw,
        halfW: this.mapDef.halfW,
        halfD: this.mapDef.halfD,
        blocks: this.mapDef.blocks,
        enemies: this.enemies.filter((e) => e.alive).map((e) => ({ x: e.x, z: e.z, kind: e.kind })),
        barrels: this.barrels.filter((b) => b.alive).map((b) => ({ x: b.x, z: b.z })),
        pads: this.jumpPads.map((p) => ({ x: p.x, z: p.z })),
        pickups: this.pickups.map((p) => ({ x: p.x, z: p.z })),
      },
    })
  }

  private clearDynamic(): void {
    this.clearGroup(this.dynamicGroup)
    this.enemies = []
    this.barrels = []
    this.pickups = []
    this.shells = []
    this.blasts = []
    this.enemyBullets = []
    this.tracers = []
    this.shards = []
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0])
    }
  }

  private persistRun(finished: boolean, won: boolean): void {
    if (this.score > this.savedBestScore) {
      this.savedBestScore = this.score
      this.isNewBest = true
    }
    if (this.kills > this.savedBestKills) this.savedBestKills = this.kills
    if (won && !this.savedClearedMaps.includes(this.mapId)) {
      this.savedClearedMaps.push(this.mapId)
    }
    this.cb.onPersist({
      score: this.score,
      kills: this.kills,
      headshots: this.headshots,
      clearedMap: won ? this.mapId : null,
      finished,
      won,
    })
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.alive && e.kind === "boss")
    const aliveCount = this.enemies.filter((e) => e.alive).length
    this.cb.onHud({
      phase: this.phase,
      pointerLocked: this.pointerLocked,
      mapId: this.mapId,
      mapName: this.mapDef.name,
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      enemiesAlive: aliveCount,
      enemiesRemaining: aliveCount + this.spawnQueue.length,
      score: this.score,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      focus: Math.round(this.focus),
      focusActive: this.focusActive,
      dashReady: clamp(1 - this.dashCooldown / (this.hasPerk("dash_reload") ? 1.15 : 1.65), 0, 1),
      weapon: this.weapon,
      ammo: this.ammoMap[this.weapon],
      magSize: this.getMagSize(this.weapon),
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / Math.max(0.01, this.reloadDur) : 0,
      ads: this.ads,
      combo: this.combo,
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      bossName: boss ? ENEMY_SPECS.boss.name : "",
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      perks: [...this.perks],
      killFeed: [...this.killFeed],
      muted: redlineAudio.muted,
      sensitivity: this.sensitivity,
      savedBestScore: this.savedBestScore,
      savedBestKills: this.savedBestKills,
      savedClearedMaps: [...this.savedClearedMaps],
      isNewBest: this.isNewBest,
    })
  }

  // ==================== 键鼠与 Pointer Lock 事件绑定 ====================

  private onKeyDown = (e: KeyboardEvent) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      if (this.phase === "playing") e.preventDefault()
    }
    this.keys.add(e.code)
    if (e.code === "KeyM") {
      this.setMuted(!redlineAudio.muted)
      return
    }
    if (e.code === "KeyP") {
      if (this.phase === "playing") this.pauseMatch()
      else if (this.phase === "paused") this.resumeFromPause()
      return
    }
    if (this.phase !== "playing") return
    if (e.code === "Space") this.triggerJump()
    else if (e.code === "ShiftLeft" || e.code === "ShiftRight") this.triggerDash()
    else if (e.code === "KeyR") this.triggerReload()
    else if (e.code === "KeyQ" || e.code === "KeyE") this.toggleFocus()
    else if (e.code === "Digit1") this.switchWeapon("rifle")
    else if (e.code === "Digit2") this.switchWeapon("shotgun")
    else if (e.code === "Digit3") this.switchWeapon("railgun")
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
  }

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== "playing") return
    if (this.pointerLocked) {
      const sens = 0.0022 * this.sensitivity * (this.ads ? 0.52 : 1)
      this.yaw -= e.movementX * sens
      this.pitch = clamp(this.pitch - e.movementY * sens, -1.35, 1.35)
    } else if (this.dragLookActive) {
      const dx = e.clientX - this.lastDragX
      const dy = e.clientY - this.lastDragY
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
      this.addTouchLook(dx, dy)
    }
  }

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== "playing") return
    redlineAudio.unlock()
    if (!this.pointerLocked && e.target === this.webglCanvas) {
      this.requestPointerLock()
      this.dragLookActive = true
      this.lastDragX = e.clientX
      this.lastDragY = e.clientY
    }
    if (e.button === 0) {
      this.triggerDown = true
      this.tryFire()
    } else if (e.button === 2) {
      this.ads = true
      this.emitHud()
    }
  }

  private onMouseUp = (e: MouseEvent) => {
    this.dragLookActive = false
    if (e.button === 0) this.triggerDown = false
    else if (e.button === 2) {
      this.ads = false
      this.emitHud()
    }
  }

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== "playing") return
    if (Math.abs(e.deltaY) < 4) return
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1)
  }

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === "playing") e.preventDefault()
  }

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.webglCanvas
    const wasLocked = this.pointerLocked
    this.pointerLocked = locked
    if (wasLocked && !locked && this.phase === "playing") {
      this.pauseMatch()
      return
    }
    this.emitHud()
  }

  private bindEvents(): void {
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)
    window.addEventListener("mousemove", this.onMouseMove)
    this.webglCanvas.addEventListener("mousedown", this.onMouseDown)
    window.addEventListener("mouseup", this.onMouseUp)
    window.addEventListener("wheel", this.onWheel, { passive: true })
    this.webglCanvas.addEventListener("contextmenu", this.onContextMenu)
    document.addEventListener("pointerlockchange", this.onPointerLockChange)
  }

  private unbindEvents(): void {
    window.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("keyup", this.onKeyUp)
    window.removeEventListener("mousemove", this.onMouseMove)
    this.webglCanvas.removeEventListener("mousedown", this.onMouseDown)
    window.removeEventListener("mouseup", this.onMouseUp)
    window.removeEventListener("wheel", this.onWheel)
    this.webglCanvas.removeEventListener("contextmenu", this.onContextMenu)
    document.removeEventListener("pointerlockchange", this.onPointerLockChange)
  }
}
