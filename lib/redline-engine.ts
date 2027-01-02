// 《赤线突击》（Redline Breach）写实 3D 第一人称单机 FPS 引擎
// - 真实高模 GLB 枪械（AK-47 / M3-12 破门霰弹 / AWP 战术狙击）+ 惯性摆枪 + 交叉火焰枪口焰 + 硝烟 + 物理抛壳；
// - Mixamo 骨骼蒙皮与动作捕捉士兵（AnimationMixer 跑/走/待机 + 右手骨骼挂载真实枪械）；
// - Poly Haven CC0 实拍 1K HDRI 光照反射 + 照片扫描混凝土/波纹钢 PBR + 实扫防撞护栏/爆炸油桶/军用木箱/弹药补给箱；
// - EffectComposer + UnrealBloomPass + OutputPass 现代后处理管线、体积天窗丁达尔光柱、漂浮微尘与真实墙面弹孔贴花。

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { ensureUv2, RedlineAssetBundle, type WeaponRigInstance } from "./redline-assets"
import { redlineAudio } from "./redline-audio"
import { FirstPersonLowerBody } from "./redline-fp-rig"
import {
  RedlineHudCanvas,
  type DamageArc,
  type EnemyBarProjection,
  type ScreenPopup,
  type StreakBanner,
} from "./redline-hud-canvas"
import { ARENA_MAPS } from "./redline-maps"
import {
  buildEnemyRig,
  buildViewmodelRailgun,
  buildViewmodelRifle,
  buildViewmodelShotgun,
} from "./redline-models"
import { createRedlineMaterials, type RedlineMaterials } from "./redline-textures"
import {
  ENEMY_SPECS,
  rollPerkOptions,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type AimMode,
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
const TACTICAL_SPEED = 6.2
const ADS_SPEED = 4.6
const RMB_HOLD_MS = 210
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
  legL: THREE.Group | null
  legR: THREE.Group | null
  mixer: THREE.AnimationMixer | null
  actions: {
    idle: THREE.AnimationAction | null
    walk: THREE.AnimationAction | null
    run: THREE.AnimationAction | null
  } | null
  activeClip: "idle" | "walk" | "run"
  haloRing: THREE.Mesh | null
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

interface SmokePuff {
  sprite: THREE.Sprite
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  baseScale: number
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
  mesh: THREE.Object3D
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
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private hudCanvas: RedlineHudCanvas
  private cb: RedlineCallbacks
  private assets: RedlineAssetBundle
  private assetsReady = false
  private assetsProgress = 0
  private disposed = false

  private arenaGroup = new THREE.Group()
  private dynamicGroup = new THREE.Group()
  private weaponPivot = new THREE.Group()
  private weaponModels: Record<WeaponId, THREE.Group>
  private weaponRigs: Partial<Record<WeaponId, WeaponRigInstance>> = {}
  private fpBody: FirstPersonLowerBody | null = null
  private rifleBoltMesh: THREE.Mesh | null = null
  private rifleAmmoLedMat: THREE.MeshBasicMaterial | null = null
  private shotgunPumpGroup: THREE.Group | null = null
  private railCoreMat: THREE.MeshBasicMaterial | null = null
  private vaultReactorRing: THREE.Mesh | null = null
  private dustPoints: THREE.Points | null = null
  private muzzleLight: THREE.PointLight
  private muzzleFlashMesh: THREE.Group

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
  private weaponSwayX = 0
  private weaponSwayY = 0
  private boltAnim = 0
  private boltCycleAnim = 0
  private boltCycleAudioFired = false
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
  private aimMode: AimMode = "hip"
  private rmbDown = false
  private rmbDownAt = 0
  private rmbWasAdsOnDown = false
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
  private smokePuffs: SmokePuff[] = []
  private bulletHoles: THREE.Mesh[] = []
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

  // 共享几何与 PBR 材质工厂
  private shardGeo = new THREE.BoxGeometry(0.14, 0.1, 0.18)
  private shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 6)
  private bulletCoreGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.72, 6).rotateX(Math.PI / 2)
  private bulletHaloGeo = new THREE.ConeGeometry(0.028, 0.88, 8).rotateX(-Math.PI / 2)
  private bulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  private bulletMatRed = new THREE.MeshBasicMaterial({ color: 0xff2e44, transparent: true, opacity: 0.52 })
  private bulletMatAmber = new THREE.MeshBasicMaterial({ color: 0xff9224, transparent: true, opacity: 0.48 })
  private bulletHoleGeo = new THREE.PlaneGeometry(0.19, 0.19)
  private bulletHoleMat: THREE.MeshBasicMaterial
  private mats: RedlineMaterials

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
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, 16 / 9, 0.02, 195)
    this.camera.rotation.order = "YXZ"
    this.scene.add(this.camera)
    this.scene.add(this.arenaGroup)
    this.scene.add(this.dynamicGroup)

    // 先用 RoomEnvironment 兜底，待 Poly Haven 实拍 1K HDRI 加载完成后自动无缝切换为实景环境反射！
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environment = envTex
    pmrem.dispose()

    // 初始化真实高模 GLB / Poly Haven CC0 资产包 + 兜底 PBR 材质工厂
    this.assets = new RedlineAssetBundle(this.renderer)
    this.mats = createRedlineMaterials()
    this.bulletHoleMat = new THREE.MeshBasicMaterial({
      map: this.assets.bulletHoleTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })

    // 现代 FPS 后处理管线（高阈值 1.65 仅让真实枪口焰/护目镜/爆炸柔和辉光，不泛白枪身与墙体）
    try {
      const comp = new EffectComposer(this.renderer)
      comp.addPass(new RenderPass(this.scene, this.camera))
      const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.17, 0.34, 1.65)
      comp.addPass(bloom)
      comp.addPass(new OutputPass())
      this.composer = comp
      this.bloomPass = bloom
    } catch {
      this.composer = null
    }

    // 精致冷暖近距视角补光（让高模枪械木托、枪钢拉丝与狙击镜在暗角也有立体轮廓光）
    const vmRim = new THREE.PointLight(0xcfe4ff, 0.85, 2.4, 2)
    vmRim.position.set(-0.48, 0.36, -0.22)
    const vmKey = new THREE.PointLight(0xffefd8, 0.78, 2.4, 2)
    vmKey.position.set(0.42, 0.4, -0.14)
    this.camera.add(vmRim, vmKey)

    this.camera.add(this.weaponPivot)
    // 首帧占位武器，待 GLB 预加载完成后自动切换为 1.2w~1.8w 面真实高模 AK-47 / M3-12 / AWP！
    const rifleRig = buildViewmodelRifle(this.mats)
    const shotgunRig = buildViewmodelShotgun(this.mats)
    const railgunRig = buildViewmodelRailgun(this.mats)
    this.rifleBoltMesh = rifleRig.boltMesh
    this.rifleAmmoLedMat = rifleRig.ammoLedMat
    this.shotgunPumpGroup = shotgunRig.pumpGroup
    this.railCoreMat = railgunRig.coreMat
    this.weaponModels = {
      rifle: rifleRig.group,
      shotgun: shotgunRig.group,
      railgun: railgunRig.group,
    }
    for (const id of WEAPON_ORDER) {
      this.weaponPivot.add(this.weaponModels[id])
    }
    this.muzzleLight = new THREE.PointLight(0xffa94d, 0, 12)
    this.muzzleLight.position.set(0.22, -0.14, -1.05)
    this.camera.add(this.muzzleLight)

    // 真实体积交叉火球枪口焰（三面正交柔和火焰贴图 + AdditiveBlending）
    const flashGroup = new THREE.Group()
    const flashMat = new THREE.MeshBasicMaterial({
      map: this.assets.muzzleFlashTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    for (const rot of [[0, 0, 0], [0, Math.PI / 2, 0], [Math.PI / 2, 0, 0]] as const) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), flashMat)
      plane.rotation.set(rot[0], rot[1], rot[2])
      flashGroup.add(plane)
    }
    flashGroup.visible = false
    this.muzzleFlashMesh = flashGroup
    this.weaponPivot.add(this.muzzleFlashMesh)
    this.syncWeaponVisibility()

    this.loadArena("atrium")
    this.resize()
    this.bindEvents()
    this.emitHud()

    // 异步流式加载全部高模 GLB、骨骼士兵、实拍 HDRI 与照片扫描贴图/道具
    this.assets
      .preloadCore((ratio) => {
        if (this.disposed) return
        this.assetsProgress = ratio
        this.emitHud()
      })
      .then(() => {
        if (this.disposed) return
        this.mountRealisticWeapons()
        this.assetsReady = true
        this.assetsProgress = 1
        this.loadArena(this.mapId)
        this.emitHud()
      })
      .catch(() => {
        if (this.disposed) return
        this.assetsReady = true
        this.assetsProgress = 1
        this.emitHud()
      })

    this.lastTs = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private mountRealisticWeapons(): void {
    for (const id of WEAPON_ORDER) {
      const rig = this.assets.buildFirstPersonWeapon(id)
      if (!rig) continue
      this.weaponPivot.remove(this.weaponModels[id])
      this.weaponModels[id] = rig.group
      this.weaponRigs[id] = rig
      this.weaponPivot.add(rig.group)
    }
    this.rifleBoltMesh = null
    this.rifleAmmoLedMat = null
    this.shotgunPumpGroup = null
    this.railCoreMat = null

    // 世界空间玩家自身下身双腿与战靴（低头可见装甲战靴步态并投射地面阴影；第一人称手臂已由专职 FP GLB 自带）
    const soldierGltf = this.assets.getSoldierGltf()
    if (soldierGltf && !this.fpBody) {
      this.fpBody = new FirstPersonLowerBody(soldierGltf)
      this.scene.add(this.fpBody.bodyGroup)
      this.fpBody.bodyGroup.visible = false
    }

    this.syncWeaponVisibility()
  }

  destroy(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.unbindEvents()
    this.exitPointerLock()
    this.clearDynamic()
    this.composer?.dispose()
    this.assets.dispose()
    this.mats.dispose()
    this.bulletHoleMat.dispose()
    this.renderer.dispose()
  }

  resize(): void {
    const rect = this.webglCanvas.getBoundingClientRect()
    const w = Math.max(300, rect.width || window.innerWidth)
    const h = Math.max(240, rect.height || window.innerHeight)
    this.renderer.setSize(w, h, false)
    this.composer?.setSize(w, h)
    this.bloomPass?.resolution.set(w, h)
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
    this.aimMode = "hip"
    this.rmbDown = false
    this.boltCycleAnim = 0
    this.pumpAnim = 0
    this.triggerDown = false
    for (const id of WEAPON_ORDER) {
      this.weaponRigs[id]?.controller?.resetPose()
    }
    const initRig = this.weaponRigs[this.weapon]
    if (initRig) {
      this.weaponPivot.position.set(initRig.hipPos[0], initRig.hipPos[1], initRig.hipPos[2])
      this.weaponPivot.rotation.set(initRig.hipRot[0], initRig.hipRot[1], initRig.hipRot[2])
    }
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
    this.aimMode = "hip"
    this.rmbDown = false
    this.keys.clear()
    this.exitPointerLock()
    this.emitHud()
  }

  returnToTitle(): void {
    this.clearDynamic()
    this.phase = "title"
    this.triggerDown = false
    this.aimMode = "hip"
    this.rmbDown = false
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
    this.weaponRigs[this.weapon]?.controller?.resetPose()
    this.weapon = id
    this.reloading = false
    this.reloadTimer = 0
    this.boltCycleAnim = 0
    this.pumpAnim = 0
    if (this.aimMode === "ads") this.aimMode = "hip"
    this.swapAnim = 1.0
    this.weaponRigs[id]?.controller?.resetPose()
    const nextRig = this.weaponRigs[id]
    if (nextRig) {
      this.weaponPivot.position.set(nextRig.hipPos[0], nextRig.hipPos[1] - 0.22, nextRig.hipPos[2])
      this.weaponPivot.rotation.set(nextRig.hipRot[0], nextRig.hipRot[1], nextRig.hipRot[2])
    }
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
    this.aimMode = "hip"
    this.rmbDown = false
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
    if (this.aimMode === "ads") this.aimMode = "hip"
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
    const aimMul = this.aimMode === "ads" ? 0.52 : this.aimMode === "tactical" ? 0.78 : 1
    const sens = 0.0044 * this.sensitivity * aimMul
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
    if (this.phase !== "playing" || this.reloading) return
    this.aimMode = this.aimMode === "hip" ? "tactical" : this.aimMode === "tactical" ? "ads" : "hip"
    this.emitHud()
  }

  triggerJump(): void {
    if (this.phase !== "playing" || !this.grounded) return
    this.pvy = JUMP_V
    this.grounded = false
    redlineAudio.playFootstep(true)
  }

  // ==================== 场景、跳板、油桶与 3D 枪械建模 ====================

  private applyMapHdri(id: MapId): void {
    void this.assets.loadMapHdri(id).then((hdri) => {
      if (this.disposed || !hdri || this.mapId !== id) return
      this.scene.environment = hdri.env
      if (id === "skybridge") {
        this.scene.background = hdri.bg
        this.scene.backgroundBlurriness = 0.02
        this.scene.backgroundIntensity = 0.95
      } else if (id === "vault") {
        this.scene.background = hdri.bg
        this.scene.backgroundBlurriness = 0.35
        this.scene.backgroundIntensity = 0.28
      } else {
        this.scene.background = hdri.bg
        this.scene.backgroundBlurriness = 0.18
        this.scene.backgroundIntensity = 0.72
      }
    })
  }

  private loadArena(id: MapId): void {
    this.mapId = id
    this.mapDef = ARENA_MAPS[id]
    this.clearGroup(this.arenaGroup)
    this.jumpPads = []
    this.vaultReactorRing = null
    this.dustPoints = null

    const m = this.mapDef
    const isDark = id === "vault"
    const isSunset = id === "skybridge"

    this.scene.background = new THREE.Color(m.skyHorizon)
    this.scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity)
    this.applyMapHdri(id)

    // 真实写实光照：克制低饱和半球天光 + 强定向低角度暖阳（投射 2048px 清晰建筑斜长投影！）
    const hemi = new THREE.HemisphereLight(
      isDark ? 0x475569 : isSunset ? 0xffcaa0 : 0xcad6e4,
      isDark ? 0x0f1116 : 0x3b3a38,
      isDark ? 0.38 : 0.45,
    )
    this.arenaGroup.add(hemi)
    const sun = new THREE.DirectionalLight(m.sunColor, isDark ? 1.45 : isSunset ? 2.15 : 1.95)
    sun.position.set(m.sunPos[0], m.sunPos[1], m.sunPos[2])
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 2
    sun.shadow.camera.far = 105
    const sExt = Math.max(m.halfW, m.halfD) + 8
    sun.shadow.camera.left = -sExt
    sun.shadow.camera.right = sExt
    sun.shadow.camera.top = sExt
    sun.shadow.camera.bottom = -sExt
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.025
    this.arenaGroup.add(sun)

    // Poly Haven 1K 实扫磨损工业混凝土地面（含真实 AO + Normal + Roughness）
    const floorTint = isDark ? 0x5c626c : isSunset ? 0xc8beb5 : 0xbac0c6
    const floorMat = this.assets.ready
      ? this.assets.createFloorMaterial(Math.round(m.halfW * 0.55), Math.round(m.halfD * 0.55), floorTint)
      : this.mats.makeFloorMaterial(isDark, Math.round(m.halfW * 0.65), Math.round(m.halfD * 0.65))
    const floorGeo = ensureUv2(new THREE.PlaneGeometry(m.halfW * 2, m.halfD * 2))
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.arenaGroup.add(floor)

    // 淡化旧化工业黄灰战术通道标线（彻底替代廉价高饱和纯红大色条！）
    const paintMat = new THREE.MeshStandardMaterial({
      color: isSunset ? 0x9a6338 : 0x7a6946,
      roughness: 0.88,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
    })
    for (const side of [-1, 1]) {
      const laneLine = new THREE.Mesh(new THREE.PlaneGeometry(0.14, m.halfD * 1.7), paintMat)
      laneLine.rotation.x = -Math.PI / 2
      laneLine.position.set(side * 4.4, 0.012, 0)
      laneLine.receiveShadow = true
      this.arenaGroup.add(laneLine)
    }

    // 围墙：Poly Haven 1K 实扫浇筑混凝土墙板（大跨度单片比例，告别细碎砖格重复感！）
    const wallTint = isDark ? 0x565c66 : isSunset ? 0xc2b8af : 0xb2b9c0
    const steelAccent = new THREE.MeshStandardMaterial({
      color: 0x22272f,
      roughness: 0.48,
      metalness: 0.78,
    })
    const rustStripeMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x6e232b : 0x7c342b,
      roughness: 0.65,
      metalness: 0.35,
    })
    const wallSpecs: Array<[number, number, number, number, number, number]> = [
      [0, m.wallH / 2, -m.halfD - 0.5, m.halfW * 2 + 2, m.wallH, 1],
      [0, m.wallH / 2, m.halfD + 0.5, m.halfW * 2 + 2, m.wallH, 1],
      [-m.halfW - 0.5, m.wallH / 2, 0, 1, m.wallH, m.halfD * 2 + 2],
      [m.halfW + 0.5, m.wallH / 2, 0, 1, m.wallH, m.halfD * 2 + 2],
    ]
    for (const [x, y, z, w, h, d] of wallSpecs) {
      const span = Math.max(w, d)
      const wmMat = this.assets.ready
        ? this.assets.createWallMaterial(Math.max(2, Math.round(span / 8)), Math.max(1, Math.round(h / 6)), wallTint)
        : (isDark ? this.mats.concreteDark : this.mats.concreteLight)
      const wm = new THREE.Mesh(ensureUv2(new THREE.BoxGeometry(w, h, d)), wmMat)
      wm.position.set(x, y, z)
      wm.receiveShadow = true
      this.arenaGroup.add(wm)
    }

    // 封闭式机库/地下禁室实心重钢顶棚（彻底消除上方过曝白斑，呈现真实厂房天窗结构！）
    if (m.wallH >= 8) {
      const roofMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x15181e : 0x262c35,
        roughness: 0.78,
        metalness: 0.45,
      })
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(m.halfW * 2 + 2, m.halfD * 2 + 2), roofMat)
      roof.rotation.x = Math.PI / 2
      roof.position.y = m.wallH + 0.04
      this.arenaGroup.add(roof)
    }

    // 墙脚防撞钢护裙与深工业锈红腰线（克制低饱和，写实厂房质感）
    for (const z of [-m.halfD + 0.08, m.halfD - 0.08]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(m.halfW * 2, 0.42, 0.22), steelAccent)
      base.position.set(0, 0.21, z)
      const trim = new THREE.Mesh(new THREE.BoxGeometry(m.halfW * 2, 0.16, 0.12), rustStripeMat)
      trim.position.set(0, 2.85, z)
      this.arenaGroup.add(base, trim)
    }
    for (const x of [-m.halfW + 0.08, m.halfW - 0.08]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, m.halfD * 2), steelAccent)
      base.position.set(x, 0.21, 0)
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, m.halfD * 2), rustStripeMat)
      trim.position.set(x, 2.85, 0)
      this.arenaGroup.add(base, trim)
    }

    // 高空重型钢梁 + 工业灯罩 + 四周柔羽化体积丁达尔阳光光柱（Atrium / Vault）
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: isDark ? 0xffdfb0 : 0xf4ece0 })
    const godRayMat = new THREE.MeshBasicMaterial({
      map: this.assets.godRayTex,
      transparent: true,
      opacity: isDark ? 0.14 : 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    for (let bz = -m.halfD + 6; bz <= m.halfD - 6; bz += 10) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(m.halfW * 2, 0.56, 0.72), steelAccent)
      beam.position.set(0, m.wallH - 0.28, bz)
      beam.castShadow = true
      this.arenaGroup.add(beam)

      if (m.wallH >= 8) {
        for (const lx of [-8.5, 0, 8.5]) {
          const hood = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.72), steelAccent)
          hood.position.set(lx, m.wallH - 0.18, bz + 5)
          const tube = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.44), lampGlowMat)
          tube.rotation.x = Math.PI / 2
          tube.position.set(lx, m.wallH - 0.27, bz + 5)
          this.arenaGroup.add(hood, tube)
        }
        // 斜向丁达尔天窗光束（制造空气纵深与大气透视！）
        if (Math.abs(bz) <= 14) {
          const shaft = new THREE.Mesh(new THREE.PlaneGeometry(7.5, m.wallH * 1.12), godRayMat)
          shaft.position.set(-2.2, m.wallH * 0.48, bz + 4)
          shaft.rotation.z = -0.26
          shaft.rotation.y = 0.18
          this.arenaGroup.add(shaft)
        }
      }
    }

    // 漂浮空气微尘粒子（在阳光与 HDRI 照射下带来真实电影级空气感）
    const dustCount = 160
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * m.halfW * 1.8
      dustPos[i * 3 + 1] = 0.6 + Math.random() * (m.wallH - 1.2)
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * m.halfD * 1.8
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3))
    const dustMat = new THREE.PointsMaterial({
      color: isSunset ? 0xffd7b0 : 0xe2e8f0,
      size: 0.085,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
    this.dustPoints = new THREE.Points(dustGeo, dustMat)
    this.arenaGroup.add(this.dustPoints)

    // 掩体、立柱与二层制高点：优先使用 Poly Haven 实扫 3D 护栏 / 军用木箱与实扫 PBR 混凝土/波纹钢板！
    const blockConcreteMat = this.assets.ready
      ? this.assets.createWallMaterial(1, 1, isDark ? 0x5c636e : 0xb5bcc4)
      : (isDark ? this.mats.concreteDark : this.mats.concreteLight)
    const blockSteelMat = this.assets.ready
      ? this.assets.createSteelMaterial(2, 1, isDark ? 0x5a6470 : 0x7a8592)
      : this.mats.steelCorrugated
    const blockRedSteelMat = this.assets.ready
      ? this.assets.createSteelMaterial(2, 1, 0x8f3a36)
      : this.mats.enamelRed

    for (const b of m.blocks) {
      // 1) 低矮防弹掩体（white）→ 替换为真实照片扫描混凝土公路防撞护栏（Concrete Road Barrier 02）！
      if (this.assets.ready && b.material === "white" && b.h <= 1.6) {
        const barrier = this.assets.cloneBarrier(b.w, b.h, b.d)
        if (barrier) {
          barrier.position.set(b.x, b.y, b.z)
          this.arenaGroup.add(barrier)
          continue
        }
      }

      // 2) 战术补给箱掩体（crate）→ 替换为真实照片扫描旧化军用木箱堆叠（Old Military Crate）！
      if (this.assets.ready && b.material === "crate") {
        const crateStack = this.assets.cloneCrateStack(b.w, b.h, b.d)
        if (crateStack) {
          crateStack.position.set(b.x, b.y, b.z)
          this.arenaGroup.add(crateStack)
          continue
        }
      }

      // 3) 建筑立柱、二层制高点、防爆钢板与集装箱 → 按实际尺寸等比平铺照片扫描 PBR 贴图
      let chosenMat: THREE.Material
      if (b.material === "steel") {
        chosenMat = blockSteelMat
      } else if (b.material === "red") {
        chosenMat = blockRedSteelMat
      } else if (b.material === "pillar" && this.assets.ready) {
        chosenMat = this.assets.createWallMaterial(1, Math.max(1, Math.round(b.h / 4.2)), isDark ? 0x5d646f : 0xb2b9c2)
      } else {
        chosenMat = blockConcreteMat
      }

      const mesh = new THREE.Mesh(ensureUv2(new THREE.BoxGeometry(b.w, b.h, b.d)), chosenMat)
      mesh.position.set(b.x, b.y + b.h / 2, b.z)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.arenaGroup.add(mesh)

      if (b.material === "pillar") {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.28, 0.42, b.d + 0.28), steelAccent)
        plinth.position.set(b.x, b.y + 0.21, b.z)
        const collar = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.14, 0.18, b.d + 0.14), rustStripeMat)
        collar.position.set(b.x, 3.1, b.z)
        this.arenaGroup.add(plinth, collar)
        for (const cx of [-1, 1]) {
          for (const cz of [-1, 1]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, b.h, 0.18), steelAccent)
            rib.position.set(b.x + cx * (b.w / 2 - 0.02), b.y + b.h / 2, b.z + cz * (b.d / 2 - 0.02))
            this.arenaGroup.add(rib)
          }
        }
      } else if (b.walkable && b.h >= 2.5) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.14, 0.18, b.d + 0.14), steelAccent)
        lip.position.set(b.x, b.y + b.h - 0.07, b.z)
        this.arenaGroup.add(lip)
      }
    }

    // 地下禁室中央悬空旋转反应炉光环
    if (id === "vault") {
      const reactorMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xe11d48,
        emissiveIntensity: 2.1,
        roughness: 0.2,
        metalness: 0.6,
      })
      const reactor = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.12, 10, 36), reactorMat)
      reactor.rotation.x = Math.PI / 2
      reactor.position.set(0, 4.8, 0)
      this.arenaGroup.add(reactor)
      this.vaultReactorRing = reactor
    }

    // 动能弹射跳板（重型钢制发射盘 + 高能青色发光环）
    const padGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.88 })
    for (const p of m.jumpPads) {
      const pg = new THREE.Group()
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.16, 12), steelAccent)
      base.position.y = 0.08
      base.receiveShadow = true
      pg.add(base)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 8, 24), padGlowMat)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.22
      pg.add(ring)
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.18, 12), padGlowMat)
      core.position.y = 0.095
      pg.add(core)
      pg.position.set(p.x, p.y, p.z)
      this.arenaGroup.add(pg)
      this.jumpPads.push({ mesh: pg, ring, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, cooldown: 0 })
    }
  }

  private spawnArenaBarrels(): void {
    for (const b of this.barrels) {
      if (b.alive) this.dynamicGroup.remove(b.mesh)
    }
    this.barrels = []

    const barrelMat = this.mats.barrelPbr
    const rimMat = this.mats.darkSteelTrim
    const capGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 })

    for (const def of this.mapDef.barrels) {
      let g: THREE.Group | null = this.assets.ready ? this.assets.cloneBarrel(1.22) : null
      if (!g) {
        g = new THREE.Group()
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.24, 16), barrelMat)
        body.position.y = 0.62
        body.castShadow = true
        body.receiveShadow = true
        g.add(body)
        for (const ry of [0.22, 0.62, 1.02]) {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.025, 6, 18), rimMat)
          hoop.rotation.x = Math.PI / 2
          hoop.position.y = ry
          g.add(hoop)
        }
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), capGlowMat)
        cap.position.set(0.16, 1.26, 0)
        g.add(cap)
      }

      g.position.set(def.x, def.y, def.z)
      g.rotation.y = (def.x * 1.7 + def.z * 0.9) % (Math.PI * 2)
      this.dynamicGroup.add(g)
      this.barrels.push({ id: this.nextId++, mesh: g, x: def.x, y: def.y, z: def.z, r: 0.48, h: 1.32, alive: true })
    }
  }

  private syncWeaponVisibility(): void {
    for (const id of WEAPON_ORDER) {
      this.weaponModels[id].visible = id === this.weapon
    }
  }

  /** 安全刷怪点查找：严格校验墙界、全部实心掩体/立柱/平台以及在场敌兵，杜绝刷进墙体！ */
  private findSafeSpawnPoint(prefX: number, prefZ: number, radius: number): [number, number] {
    const m = this.mapDef
    const margin = radius + 0.45
    const isClear = (x: number, z: number) => {
      if (Math.abs(x) > m.halfW - margin - 0.5 || Math.abs(z) > m.halfD - margin - 0.5) return false
      if (this.pointInsideSolidBlock(x, z, margin)) return false
      for (const e of this.enemies) {
        if (e.alive && Math.hypot(e.x - x, e.z - z) < radius + 0.85) return false
      }
      return true
    }

    // 先在目标点周围小幅随机尝试
    for (let attempt = 0; attempt < 10; attempt++) {
      const jitter = attempt === 0 ? 0 : 1.1
      const cx = prefX + (Math.random() - 0.5) * jitter * 2
      const cz = prefZ + (Math.random() - 0.5) * jitter * 2
      if (isClear(cx, cz)) return [cx, cz]
    }
    // 若附近拥挤或贴墙，按同心圆向外螺旋搜寻绝对安全空地
    for (let dist = 1.6; dist <= 10; dist += 1.4) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2
        const cx = prefX + Math.cos(ang) * dist
        const cz = prefZ + Math.sin(ang) * dist
        if (isClear(cx, cz)) return [cx, cz]
      }
    }
    return [prefX, prefZ]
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
    const [sx, sz] = this.findSafeSpawnPoint(pick[0], pick[2], spec.bodyRadius)

    // 优先使用 Mixamo 高精骨骼蒙皮士兵（带 Run/Walk/Idle 动作捕捉 + 右手真枪挂载！）
    const soldier = this.assets.ready ? this.assets.createSoldierInstance(kind) : null
    const fallback = soldier ? null : buildEnemyRig(kind, this.mats)
    const group = soldier ? soldier.group : fallback!.group
    group.position.set(sx, 0, sz)
    this.dynamicGroup.add(group)

    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)])
    const laserMat = new THREE.LineBasicMaterial({ color: 0xff2a3c, transparent: true, opacity: 0.85 })
    const laserLine = new THREE.Line(laserGeo, laserMat)
    laserLine.visible = false
    this.dynamicGroup.add(laserLine)

    const waveHpScale = 1 + (this.wave - 1) * 0.12
    const maxHp = Math.round(spec.maxHp * waveHpScale)
    this.enemies.push({
      id: this.nextId++,
      kind,
      group,
      legL: fallback ? fallback.legL : null,
      legR: fallback ? fallback.legR : null,
      mixer: soldier ? soldier.mixer : null,
      actions: soldier ? soldier.actions : null,
      activeClip: soldier ? soldier.activeClip : "walk",
      haloRing: soldier ? soldier.haloRing : fallback!.haloRing,
      flashMats: soldier ? soldier.flashMats : fallback!.flashMats,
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
    const ammoBox = this.assets.ready ? this.assets.cloneAmmoBox() : null
    if (ammoBox) {
      g.add(ammoBox)
      const beacon = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.025, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72 }),
      )
      beacon.rotation.x = Math.PI / 2
      beacon.position.y = 0.05
      g.add(beacon)
    } else {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.42, 0.42),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 }),
      )
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.46), new THREE.MeshBasicMaterial({ color: 0x10b981 }))
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.46), new THREE.MeshBasicMaterial({ color: 0x10b981 }))
      g.add(box, crossH, crossV)
    }
    g.position.set(x, 0.28, z)
    this.dynamicGroup.add(g)
    this.pickups.push({ mesh: g, x, y: 0.28, z, life: 18, bobPhase: Math.random() * 6 })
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

    // 跳板发光环常驻呼吸动效 + 禁室反应炉光环旋转
    for (const pad of this.jumpPads) {
      pad.ring.position.y = 0.2 + Math.sin(this.time * 4.5) * 0.06
      pad.ring.rotation.z += dt * 1.4
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt)
    }
    if (this.vaultReactorRing) {
      this.vaultReactorRing.rotation.z += dt * 0.72
      this.vaultReactorRing.position.y = 4.8 + Math.sin(this.time * 2.1) * 0.22
    }
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.014
      this.dustPoints.position.y = Math.sin(this.time * 0.35) * 0.25
    }

    if (this.phase === "title" || this.phase === "victory" || this.phase === "gameover") {
      const r = this.mapDef.halfW * 0.62
      const a = this.time * 0.18
      this.camera.position.set(Math.sin(a) * r, 5.4, Math.cos(a) * r)
      this.camera.lookAt(0, 1.8, -2)
      this.weaponPivot.visible = false
      if (this.fpBody) {
        this.fpBody.bodyGroup.visible = false
      }
      this.hudCanvas.render({
        active: false, weapon: this.weapon, ads: false, aimMode: "hip", spreadPx: 8, reloading: false, reloadProgress: 0,
        hitMarkerLife: 0, hitMarkerCrit: false, headshotBannerLife: 0, hurtFlash: 0, focusActive: false,
        hpRatio: 1, arcs: [], popups: [], streak: null, enemyBars: [], radar: null,
      })
      return
    }

    // AWP 开镜进入光学黑圈狙击镜时隐藏枪身与手臂避免挡镜
    const showFpWeapon = !(this.weapon === "railgun" && this.aimMode === "ads")
    this.weaponPivot.visible = showFpWeapon
    if (this.phase === "paused" || this.phase === "perk") {
      this.updateHudOverlayOnly()
      return
    }

    // 右键长按判定：按住超过 RMB_HOLD_MS 自动切入「战术腰射」，松开恢复常规腰射！
    if (this.rmbDown && !this.reloading && performance.now() - this.rmbDownAt >= RMB_HOLD_MS) {
      if (this.aimMode !== "tactical") {
        this.aimMode = "tactical"
        this.emitHud()
      }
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
        this.aimMode = "hip"
        this.rmbDown = false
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
      const targetSpd = this.aimMode === "ads" ? ADS_SPEED : this.aimMode === "tactical" ? TACTICAL_SPEED : WALK_SPEED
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
      this.walkBob += dt * (this.aimMode === "ads" ? 6.5 : this.aimMode === "tactical" ? 8.2 : 10.2)
      this.stepAccum += dt * (this.aimMode === "ads" ? 1.8 : 2.9)
      if (this.stepAccum >= 1) {
        this.stepAccum = 0
        redlineAudio.playFootstep(false)
      }
    }
    const bobY = this.grounded && hSpeed > 0.6 ? Math.sin(this.walkBob) * (this.aimMode === "ads" ? 0.015 : this.aimMode === "tactical" ? 0.025 : 0.042) : 0

    const targetFov =
      this.aimMode === "ads"
        ? WEAPON_SPECS[this.weapon].adsFov
        : this.aimMode === "tactical"
          ? 63
          : (this.dashTimer > 0 || (!this.grounded && this.pvy > 4) ? BASE_FOV + 8 : BASE_FOV)
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 14 * dt)
      this.camera.updateProjectionMatrix()
    }

    const shX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.14 : 0
    const shY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.14 : 0
    this.camera.position.set(this.px + shX, this.py + EYE_H + bobY - this.landDip + shY, this.pz)
    this.camera.rotation.set(clamp(this.pitch + this.recoilPitch, -1.42, 1.42), this.yaw, this.camRoll)

    // 同步玩家自身下身双腿与战靴（低头可见装甲战靴步态并向地面投射真实阴影）
    this.fpBody?.update(dt, this.px, this.py, this.pz, this.yaw, hSpeed, true)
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
    this.weaponSwayX += (0 - this.weaponSwayX) * Math.min(1, 10 * dt)
    this.weaponSwayY += (0 - this.weaponSwayY) * Math.min(1, 10 * dt)
    this.swapAnim = Math.max(0, this.swapAnim - dt * 4.5)

    // 兜底模型可动部件动画
    if (this.boltAnim > 0) {
      this.boltAnim = Math.max(0, this.boltAnim - dt * 11.5)
      if (this.rifleBoltMesh) {
        this.rifleBoltMesh.position.z = -0.12 + Math.sin(this.boltAnim * Math.PI) * 0.085
      }
    }
    if (this.pumpAnim > 0) {
      this.pumpAnim = Math.max(0, this.pumpAnim - dt * 2.1)
      if (this.shotgunPumpGroup) {
        this.shotgunPumpGroup.position.z = -0.45 + Math.sin(this.pumpAnim * Math.PI) * 0.12
      }
    }
    if (this.boltCycleAnim > 0) {
      this.boltCycleAnim = Math.max(0, this.boltCycleAnim - dt * 1.45)
      if (!this.boltCycleAudioFired && this.boltCycleAnim < 0.68) {
        this.boltCycleAudioFired = true
        redlineAudio.playBoltRack()
      }
    }

    if (this.muzzleFlashTime > 0) {
      this.muzzleFlashTime = Math.max(0, this.muzzleFlashTime - dt)
      this.muzzleLight.intensity = this.muzzleFlashTime > 0 ? 4.4 : 0
      this.muzzleFlashMesh.visible = this.muzzleFlashTime > 0
      const fScale = 0.72 + Math.random() * 0.55
      this.muzzleFlashMesh.scale.setScalar(this.weapon === "shotgun" ? fScale * 1.45 : fScale)
      this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2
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

    const rig = this.weaponRigs[this.weapon]
    const controller = rig?.controller ?? null
    const isAds = this.aimMode === "ads"
    const isTac = this.aimMode === "tactical"

    // 三态持枪位姿：常规腰射 / 战术腰射（内收微倾压枪） / 精准瞄准（铁瞄中轴对齐或狙击镜）
    const basePos: [number, number, number] = rig
      ? isAds
        ? rig.adsPos
        : isTac
          ? rig.tacticalPos
          : rig.hipPos
      : isAds
        ? [0, -0.146, -0.29]
        : isTac
          ? [0.118, -0.168, -0.335]
          : [0.21, -0.2, -0.37]
    const baseRot: [number, number, number] = rig
      ? isAds
        ? rig.adsRot
        : isTac
          ? rig.tacticalRot
          : rig.hipRot
      : [0, isAds ? 0 : isTac ? 0.025 : 0.055, isTac ? 0.25 : 0]

    const targetX = basePos[0]
    const targetY = basePos[1]
    const targetZ = basePos[2]
    const targetRotX = baseRot[0]
    const targetRotY = baseRot[1]
    const targetRotZ = this.reloading ? 0 : baseRot[2]

    // 计算换弹多阶段编排 / 泵动 / AWM 拉栓姿态偏移，并触发精准机械节点音效
    const reloadProgress = this.reloading ? clamp(1 - this.reloadTimer / Math.max(0.01, this.reloadDur), 0, 1) : 0
    const actionPose = controller
      ? controller.computeActionPose(this.reloading, reloadProgress, this.pumpAnim, this.boltCycleAnim)
      : null
    if (actionPose?.audioCue === "magOut") redlineAudio.playMagOut()
    else if (actionPose?.audioCue === "magIn") redlineAudio.playMagIn()
    else if (actionPose?.audioCue === "shellInsert") redlineAudio.playShellInsert()
    else if (actionPose?.audioCue === "boltRack") redlineAudio.playBoltRack()

    const breathY = Math.sin(this.time * 1.8) * (isAds ? 0.0006 : isTac ? 0.0016 : 0.0028)
    const bobX = Math.cos(this.walkBob * 0.5) * (isAds ? 0.0012 : isTac ? 0.0045 : 0.0085)
    const bobY = Math.abs(Math.sin(this.walkBob * 0.5)) * (isAds ? 0.0012 : isTac ? 0.004 : 0.0075)
    const fallbackReloadDip = !controller && this.reloading ? Math.sin(reloadProgress * Math.PI) * 0.18 : 0
    const swapDip = this.swapAnim * 0.22
    const swayMul = isAds ? 0.18 : isTac ? 0.52 : 1.0

    const exPosX = actionPose ? actionPose.extraPos.x : 0
    const exPosY = actionPose ? actionPose.extraPos.y : 0
    const exPosZ = actionPose ? actionPose.extraPos.z : 0
    const exRotX = actionPose ? actionPose.extraRot.x : 0
    const exRotY = actionPose ? actionPose.extraRot.y : 0
    const exRotZ = actionPose ? actionPose.extraRot.z : 0

    this.weaponPivot.position.x += (targetX + exPosX + bobX + this.weaponSwayX * swayMul - this.weaponPivot.position.x) * Math.min(1, 16 * dt)
    this.weaponPivot.position.y += (targetY + exPosY + breathY - bobY + this.weaponSwayY * swayMul - fallbackReloadDip - swapDip - this.weaponPivot.position.y) * Math.min(1, 16 * dt)
    this.weaponPivot.position.z += (targetZ + exPosZ + this.weaponKickZ - this.weaponPivot.position.z) * Math.min(1, 22 * dt)
    this.weaponPivot.rotation.x += (targetRotX + this.weaponKickRot + exRotX - fallbackReloadDip * 1.35 + this.weaponSwayY * 1.2 - this.weaponPivot.rotation.x) * Math.min(1, 20 * dt)
    this.weaponPivot.rotation.y += (targetRotY + exRotY - this.weaponSwayX * 1.5 - this.weaponPivot.rotation.y) * Math.min(1, 16 * dt)
    this.weaponPivot.rotation.z += (targetRotZ + exRotZ + (!controller && this.reloading ? 0.42 : 0) - this.weaponSwayX * 1.0 - this.weaponPivot.rotation.z) * Math.min(1, 16 * dt)

    // 更新相机与枪械世界矩阵后，驱动专职 FPRig 的真实弹匣/拉机柄/泵动护木与左手解析 IK
    if (controller) {
      this.camera.updateMatrixWorld(true)
      this.weaponPivot.updateMatrixWorld(true)
      controller.applyRigPose(
        this.camera,
        this.reloading,
        reloadProgress,
        this.pumpAnim,
        this.boltCycleAnim,
        this.boltAnim,
      )
    }

    if (rig) {
      this.muzzleFlashMesh.position.copy(rig.muzzlePos)
    } else {
      this.muzzleFlashMesh.position.set(0, this.weapon === "shotgun" ? 0.042 : 0.026, this.weapon === "railgun" ? -0.92 : -0.82)
    }
  }

  private ejectShellCasing(): void {
    if (this.shells.length > 32) return
    const isShot = this.weapon === "shotgun"
    const m = new THREE.Mesh(this.shellGeo, isShot ? this.mats.accentCrimson : this.mats.brassShell)
    if (isShot) m.scale.set(1.55, 1.35, 1.55)

    const rig = this.weaponRigs[this.weapon]
    let worldPos: THREE.Vector3
    if (rig) {
      this.weaponPivot.updateMatrixWorld(true)
      worldPos = rig.ejectPos.clone().applyMatrix4(this.weaponPivot.matrixWorld)
    } else {
      const isAds = this.aimMode === "ads"
      worldPos = new THREE.Vector3(isAds ? 0.06 : 0.27, isAds ? -0.11 : -0.18, -0.38).applyMatrix4(this.camera.matrixWorld)
    }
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

    const recoilMul = this.aimMode === "ads" ? 0.62 : this.aimMode === "tactical" ? 0.78 : 1.0
    this.recoilPitch = Math.min(0.24, this.recoilPitch + spec.recoilKick * recoilMul)
    this.weaponKickZ = this.weapon === "shotgun" ? 0.105 : this.weapon === "railgun" ? 0.12 : 0.052
    this.weaponKickRot = spec.recoilKick * 2.1
    this.muzzleFlashTime = 0.045
    if (this.weapon === "rifle") {
      this.boltAnim = 1.0
    } else if (this.weapon === "shotgun") {
      this.pumpAnim = 1.0
      this.camShake = Math.max(this.camShake, 0.35)
    } else if (this.weapon === "railgun") {
      this.boltCycleAnim = 1.0
      this.boltCycleAudioFired = false
      this.camShake = Math.max(this.camShake, 0.45)
    }
    this.ejectShellCasing()

    if (this.weapon === "rifle") redlineAudio.playRifle(this.focusActive)
    else if (this.weapon === "shotgun") redlineAudio.playShotgun(this.focusActive)
    else redlineAudio.playRailgun(this.focusActive)

    const spread =
      this.aimMode === "ads"
        ? spec.adsSpread
        : this.aimMode === "tactical"
          ? spec.hipSpread * 0.45
          : spec.hipSpread
    const dmgScale = (this.hasPerk("tungsten_slug") ? 1.22 : 1.0) * (this.focusActive && this.hasPerk("focus_surge") ? 1.2 : 1.0)
    const headBoost = this.hasPerk("hollow_point") ? 1.35 : 1.0

    let anyHit = false
    let anyHead = false

    const origin = this.scratchRayOrig.copy(this.camera.position)
    const activeRig = this.weaponRigs[this.weapon]
    this.weaponPivot.updateMatrixWorld(true)
    const muzzleWorld = activeRig
      ? activeRig.muzzlePos.clone().applyMatrix4(this.weaponPivot.matrixWorld)
      : new THREE.Vector3(this.aimMode === "ads" ? 0 : 0.2, -0.14, -0.92).applyMatrix4(this.camera.matrixWorld)
    // 真实枪口硝烟升腾
    this.spawnSmokePuff(muzzleWorld, 0.34, 0.55)

    for (let p = 0; p < spec.pellets; p++) {
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
      if (spread > 0) {
        dir.x += (Math.random() - 0.5) * spread * 2
        dir.y += (Math.random() - 0.5) * spread * 2
        dir.z += (Math.random() - 0.5) * spread * 2
        dir.normalize()
      }

      const worldHit = this.raycastWorldWithNormal(origin, dir, spec.range)
      const wallDist = worldHit.dist
      const barrelHit = this.raycastBarrels(origin, dir, wallDist)
      const enemyCapDist = barrelHit ? barrelHit.dist : wallDist
      const hits = this.raycastEnemies(origin, dir, enemyCapDist, spec.pierce)

      let endDist = enemyCapDist
      if (hits.length > 0 && !spec.pierce) {
        endDist = hits[0].dist
      }

      const endPoint = origin.clone().addScaledVector(dir, endDist)
      this.spawnTracer(muzzleWorld, endPoint, spec.tracerColor, this.weapon === "railgun" ? 0.024 : 0.011, this.weapon === "railgun" ? 0.22 : 0.08)

      if (hits.length === 0 && barrelHit) {
        anyHit = true
        this.detonateBarrel(barrelHit.barrel, 0)
      } else if (hits.length === 0 && wallDist < spec.range) {
        this.spawnImpactSparks(endPoint, 0xfef08a, 3)
        this.spawnBulletHole(endPoint, worldHit.normal)
        this.spawnSmokePuff(endPoint, 0.28, 0.45)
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
    return this.raycastWorldWithNormal(orig, dir, maxDist).dist
  }

  private raycastWorldWithNormal(orig: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { dist: number; normal: THREE.Vector3 } {
    let best = maxDist
    const normal = new THREE.Vector3(0, 1, 0)

    if (dir.y < -0.0001) {
      const t = -orig.y / dir.y
      if (t > 0 && t < best) { best = t; normal.set(0, 1, 0) }
    }
    const m = this.mapDef
    if (Math.abs(dir.x) > 0.0001) {
      const tx1 = (-m.halfW - orig.x) / dir.x
      const tx2 = (m.halfW - orig.x) / dir.x
      if (tx1 > 0 && tx1 < best) { best = tx1; normal.set(1, 0, 0) }
      if (tx2 > 0 && tx2 < best) { best = tx2; normal.set(-1, 0, 0) }
    }
    if (Math.abs(dir.z) > 0.0001) {
      const tz1 = (-m.halfD - orig.z) / dir.z
      const tz2 = (m.halfD - orig.z) / dir.z
      if (tz1 > 0 && tz1 < best) { best = tz1; normal.set(0, 0, 1) }
      if (tz2 > 0 && tz2 < best) { best = tz2; normal.set(0, 0, -1) }
    }
    for (const b of m.blocks) {
      const minX = b.x - b.w / 2
      const maxX = b.x + b.w / 2
      const minY = b.y
      const maxY = b.y + b.h
      const minZ = b.z - b.d / 2
      const maxZ = b.z + b.d / 2
      const t = this.rayVsAABB(orig, dir, minX, minY, minZ, maxX, maxY, maxZ)
      if (t !== null && t > 0 && t < best) {
        best = t
        const hx = orig.x + dir.x * t
        const hy = orig.y + dir.y * t
        const hz = orig.z + dir.z * t
        const eps = 0.04
        if (Math.abs(hx - minX) < eps) normal.set(-1, 0, 0)
        else if (Math.abs(hx - maxX) < eps) normal.set(1, 0, 0)
        else if (Math.abs(hy - maxY) < eps) normal.set(0, 1, 0)
        else if (Math.abs(hy - minY) < eps) normal.set(0, -1, 0)
        else if (Math.abs(hz - minZ) < eps) normal.set(0, 0, -1)
        else normal.set(0, 0, 1)
      }
    }
    return { dist: best, normal }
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
      let moved = false
      if (ml > 0.01) {
        const spd = spec.speed
        const rawX = e.x + (moveX / ml) * spd * dt
        const rawZ = e.z + (moveZ / ml) * spd * dt
        // 敌兵防重叠软分离力（避免士兵叠成一团）
        let sepX = 0
        let sepZ = 0
        for (const other of this.enemies) {
          if (!other.alive || other.id === e.id) continue
          const odx = e.x - other.x
          const odz = e.z - other.z
          const od = Math.hypot(odx, odz)
          const minD = spec.bodyRadius + ENEMY_SPECS[other.kind].bodyRadius + 0.35
          if (od > 0.001 && od < minD) {
            const push = ((minD - od) / minD) * 2.4 * dt
            sepX += (odx / od) * push
            sepZ += (odz / od) * push
          }
        }
        const resolved = this.resolveEnemyXZ(rawX + sepX, rawZ + sepZ, spec.bodyRadius + 0.14)
        const stepMoved = Math.hypot(resolved.x - e.x, resolved.z - e.z)
        if (stepMoved > 0.003) {
          e.x = resolved.x
          e.z = resolved.z
          moved = true
        }
        if (resolved.blocked) {
          e.strafeDir = -e.strafeDir
        }
        e.walkPhase += dt * spd * 1.7
        if (e.legL && e.legR) {
          e.legL.rotation.x = Math.sin(e.walkPhase) * 0.52
          e.legR.rotation.x = -Math.sin(e.walkPhase) * 0.52
        }
      }

      // 驱动 Mixamo 骨骼动画平滑切换（Run / Walk / Idle）
      if (e.mixer && e.actions) {
        const desired: "idle" | "walk" | "run" = !moved
          ? "idle"
          : (e.kind === "rusher" || dist > spec.preferredRange + 4) ? "run" : "walk"
        if (desired !== e.activeClip) {
          const prevAct = e.actions[e.activeClip]
          const nextAct = e.actions[desired] ?? e.actions.walk ?? e.actions.idle
          if (nextAct && nextAct !== prevAct) {
            nextAct.reset().fadeIn(0.18).play()
            prevAct?.fadeOut(0.18)
            e.activeClip = desired
          }
        }
        e.mixer.update(dt * (e.kind === "rusher" ? 1.25 : 1.0))
      }

      e.group.position.set(e.x, e.y, e.z)
      if (e.haloRing) {
        e.haloRing.rotation.z += dt * 1.45
      }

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

  /** 敌兵 AABB 最小穿透推离 + 墙面滑动碰撞（严禁任何敌兵卡进或穿入墙/柱/台体！） */
  private resolveEnemyXZ(nx: number, nz: number, r: number): { x: number; z: number; blocked: boolean } {
    const m = this.mapDef
    let x = clamp(nx, -m.halfW + r + 0.15, m.halfW - r - 0.15)
    let z = clamp(nz, -m.halfD + r + 0.15, m.halfD - r - 0.15)
    let blocked = x !== nx || z !== nz

    for (const b of m.blocks) {
      if (b.h < 0.4) continue
      const minX = b.x - b.w / 2 - r
      const maxX = b.x + b.w / 2 + r
      const minZ = b.z - b.d / 2 - r
      const maxZ = b.z + b.d / 2 + r
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        blocked = true
        const penL = Math.abs(x - minX)
        const penR = Math.abs(maxX - x)
        const penF = Math.abs(z - minZ)
        const penB = Math.abs(maxZ - z)
        const minP = Math.min(penL, penR, penF, penB)
        if (minP === penL) x = minX
        else if (minP === penR) x = maxX
        else if (minP === penF) z = minZ
        else z = maxZ
      }
    }
    return { x, z, blocked }
  }

  private pointInsideSolidBlock(x: number, z: number, r: number): boolean {
    for (const b of this.mapDef.blocks) {
      if (b.h < 0.4) continue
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

    const bolt = new THREE.Group()
    bolt.add(
      new THREE.Mesh(this.bulletCoreGeo, this.bulletCoreMat),
      new THREE.Mesh(this.bulletHaloGeo, brightRed ? this.bulletMatRed : this.bulletMatAmber),
    )
    bolt.position.copy(orig)
    bolt.lookAt(orig.x + vx, orig.y + vy, orig.z + vz)
    this.dynamicGroup.add(bolt)

    this.enemyBullets.push({
      mesh: bolt,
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
      this.aimMode = "hip"
      this.rmbDown = false
      this.exitPointerLock()
      this.persistRun(true, false)
      this.emitHud()
    }
  }

  // ==================== 视觉特效与粒子 ====================

  private spawnBulletHole(pos: THREE.Vector3, normal: THREE.Vector3): void {
    const hole = new THREE.Mesh(this.bulletHoleGeo, this.bulletHoleMat)
    hole.position.copy(pos).addScaledVector(normal, 0.014)
    hole.lookAt(pos.clone().add(normal))
    hole.rotateZ(Math.random() * Math.PI * 2)
    this.dynamicGroup.add(hole)
    this.bulletHoles.push(hole)
    if (this.bulletHoles.length > 48) {
      const oldest = this.bulletHoles.shift()!
      this.dynamicGroup.remove(oldest)
    }
  }

  private spawnSmokePuff(pos: THREE.Vector3, scale: number, life: number): void {
    if (this.smokePuffs.length > 36) return
    const mat = new THREE.SpriteMaterial({
      map: this.assets.smokeTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(mat)
    sp.position.copy(pos)
    sp.scale.setScalar(scale)
    this.dynamicGroup.add(sp)
    this.smokePuffs.push({
      sprite: sp,
      vx: (Math.random() - 0.5) * 0.5,
      vy: 0.55 + Math.random() * 0.45,
      vz: (Math.random() - 0.5) * 0.5,
      life,
      maxLife: life,
      baseScale: scale,
    })
  }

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

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sm = this.smokePuffs[i]
      sm.life -= dt
      const t = 1 - Math.max(0, sm.life / sm.maxLife)
      sm.sprite.position.x += sm.vx * dt
      sm.sprite.position.y += sm.vy * dt
      sm.sprite.position.z += sm.vz * dt
      sm.sprite.scale.setScalar(sm.baseScale * (1 + t * 2.2))
      sm.sprite.material.opacity = Math.max(0, (1 - t) * 0.42)
      if (sm.life <= 0) {
        this.dynamicGroup.remove(sm.sprite)
        sm.sprite.material.dispose()
        this.smokePuffs.splice(i, 1)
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
    if (this.composer) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  private updateHudOverlayOnly(): void {
    const spec = WEAPON_SPECS[this.weapon]
    const moveSpd = Math.hypot(this.pvx, this.pvz)
    const baseSpread =
      this.aimMode === "ads"
        ? spec.adsSpread
        : this.aimMode === "tactical"
          ? spec.hipSpread * 0.45
          : spec.hipSpread
    const spreadRad = baseSpread + moveSpd * 0.0014 + this.recoilPitch * 0.16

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
      ads: this.aimMode === "ads",
      aimMode: this.aimMode,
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
    this.smokePuffs = []
    this.bulletHoles = []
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
      ads: this.aimMode === "ads",
      aimMode: this.aimMode,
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
      assetsReady: this.assetsReady,
      assetsProgress: this.assetsProgress,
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
      const aimMul = this.aimMode === "ads" ? 0.5 : this.aimMode === "tactical" ? 0.78 : 1
      const sens = 0.0022 * this.sensitivity * aimMul
      this.yaw -= e.movementX * sens
      this.pitch = clamp(this.pitch - e.movementY * sens, -1.35, 1.35)
      this.weaponSwayX = clamp(this.weaponSwayX - e.movementX * 0.00028, -0.028, 0.028)
      this.weaponSwayY = clamp(this.weaponSwayY + e.movementY * 0.00028, -0.022, 0.022)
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
      if (this.reloading) return
      this.rmbDown = true
      this.rmbDownAt = performance.now()
      this.rmbWasAdsOnDown = this.aimMode === "ads"
    }
  }

  private onMouseUp = (e: MouseEvent) => {
    this.dragLookActive = false
    if (e.button === 0) {
      this.triggerDown = false
    } else if (e.button === 2 && this.rmbDown) {
      const heldMs = performance.now() - this.rmbDownAt
      this.rmbDown = false
      if (this.phase !== "playing" || this.reloading) return
      if (heldMs < RMB_HOLD_MS) {
        // 单击右键：切换锁定「精准瞄准 (ADS)」，无需持续按住！
        this.aimMode = this.rmbWasAdsOnDown ? "hip" : "ads"
      } else {
        // 长按右键松开：从「战术腰射」平滑回归常规腰射
        this.aimMode = "hip"
      }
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
