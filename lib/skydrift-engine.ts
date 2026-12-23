// 《星海巡航》Three.js 3D 追尾空战射击引擎（5 大场景 / 无网格有机地表 / 6 类敌机 / 5 种弹幕 / 5 艘独立 BOSS）
// - 架构解耦：场景、关卡波次、敌机与弹幕配置统一由 ./skydrift-scenes.ts 声明式驱动；
// - PBR 贴图由 ./skydrift-textures.ts 烘焙（Sobel NormalMap + EmissiveMap）；
// - 3D 模型由 ./skydrift-meshes.ts 统一工厂构建，零方块、零底部网格、零 GPU 泄漏。

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import {
  blankUpgrades,
  calcUpgradeBonuses,
  type UpgradeLevels,
} from "./skydrift-meta"
import {
  CRAFT_SPECS,
  EMP_COST,
  FLIGHT_BOUNDS,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type CraftId,
  type GamePhase,
  type SkyFinishSummary,
  type SkySnapshot,
  type WeaponId,
} from "./skydrift-types"
import {
  ENEMY_ARCHETYPES,
  pickSceneProp,
  resolveStageConfig,
  SCENES,
  type BossArchetype,
  type BulletStyle,
  type EnemyKind,
  type SceneConfig,
  type SceneId,
} from "./skydrift-scenes"
import {
  createBossMeshByArchetype,
  createCloudOcean,
  createCrystalMesh,
  createEnemyMeshByKind,
  createGateMesh,
  createGliderMesh,
  createHazardMesh,
  createOrbitalPlanet,
  createPickupMesh,
  createReticleMesh,
  createScenePropMesh,
  createSkyDome,
  createSkyTextures,
  disposeObjectTree,
  type BossRig,
  type GliderRig,
  type ScenePropRig,
  type SkyTextures,
} from "./skydrift-meshes"
import {
  setSkyBgmBoss,
  sfxBossExplode,
  sfxBossWarning,
  sfxCrash,
  sfxCritHit,
  sfxCrystal,
  sfxEmpBomb,
  sfxEmpReady,
  sfxEnemyExplode,
  sfxEnemyHit,
  sfxGameOver,
  sfxGraze,
  sfxLaser,
  sfxLaunch,
  sfxLockOn,
  sfxPowerup,
  sfxRing,
  sfxSmash,
  startSkyBgm,
  stopSkyBgm,
} from "./skydrift-audio"
import {
  SkyDriftHudCanvas,
  type FloatingCallout,
  type HudHitMarker,
  type HudLockInfo,
} from "./skydrift-hud-canvas"

interface GateItem {
  group: THREE.Group
  innerMat: THREE.MeshStandardMaterial
  chevronGroup: THREE.Group
  portalUniforms: { uTime: { value: number }; uColor: { value: THREE.Color }; uPassed: { value: number } }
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
  kind: EnemyKind
  group: THREE.Group
  hullMat: THREE.MeshPhysicalMaterial
  turret?: THREE.Group
  spinner?: THREE.Object3D
  hpBarGroup?: THREE.Group
  hpBarFill?: THREE.Mesh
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
  archetype: BossArchetype
  bulletStyle: BulletStyle
  baseGlowHex: string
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
  style: BulletStyle
  pos: THREE.Vector3
  vel: THREE.Vector3
  life: number
  grazed: boolean
  splitPending: boolean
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

interface PropItem {
  rig: ScenePropRig
  sceneId: SceneId
  z: number
  baseY: number
  phase: number
  seed: number
  scale: number
}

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
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3
      indices.push(a, c, b, b, c, d)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3))
    geo.setAttribute("color", new THREE.BufferAttribute(this.colors, 3))
    geo.setIndex(indices)
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
    this.cTemp.set(colorHex)
    this.mesh = new THREE.Mesh(geo, this.mat)
    this.mesh.frustumCulled = false
  }

  public setColor(colorHex: string): void { this.cTemp.set(colorHex) }
  public reset(pos: THREE.Vector3): void { for (const p of this.history) p.copy(pos) }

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
      this.positions[vi] = p.x - w; this.positions[vi + 1] = p.y; this.positions[vi + 2] = p.z
      this.positions[vi + 3] = p.x + w; this.positions[vi + 4] = p.y; this.positions[vi + 5] = p.z
      const r = this.cTemp.r * fade, g = this.cTemp.g * fade, b = this.cTemp.b * fade
      this.colors[vi] = r; this.colors[vi + 1] = g; this.colors[vi + 2] = b
      this.colors[vi + 3] = r; this.colors[vi + 4] = g; this.colors[vi + 5] = b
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
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null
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
  private orbitalPlanet: ReturnType<typeof createOrbitalPlanet>
  private cloudOcean: ReturnType<typeof createCloudOcean>
  private glider: GliderRig
  private reticle: ReturnType<typeof createReticleMesh>
  private trailL: WingTrail
  private trailR: WingTrail
  private tipWorldL = new THREE.Vector3()
  private tipWorldR = new THREE.Vector3()

  // 共享玩家弹幕池
  private boltGeo: THREE.CapsuleGeometry
  private railGeo: THREE.CapsuleGeometry
  private bulletMats: Record<WeaponId, THREE.MeshBasicMaterial>

  // 共享 5 种敌方关卡弹幕池
  private ebCoreGeo: THREE.SphereGeometry
  private ebCoreMat: THREE.MeshBasicMaterial
  private ebShellGeo: THREE.SphereGeometry
  private ebNeedleGeo: THREE.CapsuleGeometry
  private ebArcGeo: THREE.OctahedronGeometry
  private ebSolarRingGeo: THREE.TorusGeometry
  private ebMats: Record<BulletStyle, THREE.MeshBasicMaterial>

  private gates: GateItem[] = []
  private crystals: CrystalItem[] = []
  private hazards: HazardItem[] = []
  private enemies: EnemyItem[] = []
  private boss: BossState | null = null
  private playerBullets: PlayerBullet[] = []
  private enemyBullets: EnemyBullet[] = []
  private pickups: PickupItem[] = []
  private props: PropItem[] = []
  private particles: BurstParticle[] = []
  private blastRingGeo = new THREE.TorusGeometry(1, 0.08, 8, 36)
  private blastRings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; maxScale: number }> = []
  private debrisGeo = new THREE.BoxGeometry(0.72, 0.14, 0.56)
  private debris: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; rotVel: THREE.Vector3; life: number; maxLife: number }> = []
  private nextBulletId = 1
  private nextEnemyId = 1

  private windLines: THREE.LineSegments
  private windSpeeds: Float32Array
  private windLengths: Float32Array
  private motes: THREE.Points
  private moteVel: Float32Array
  private moteMat: THREE.PointsMaterial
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
  private upgrades: UpgradeLevels = blankUpgrades()
  private selectedStartStage = 1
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
  private grazes = 0
  private crits = 0
  private stage = 1
  private shield = 4
  private maxShield = 4
  private weapon: WeaponId = "pulse"
  private weaponLevel = 1
  private overdrive = 60
  private empTimer = 0
  private rapidTimer = 0
  private invulnTimer = 0
  private shake = 0
  private waveTimer = 0
  private fireCd = 0

  // 波次导演器
  private stageWaveTime = 0
  private squadCd = 1.4
  private heavyCd = 7.8
  private bossWarningTimer = 0
  private sectorBannerTimer = 0
  private sectorBannerText = ""
  private toastTimer = 0
  private toastText = ""
  private slowMoTimer = 0
  private hitStopTimer = 0
  private craftSwitchTimer = 0
  private fireRecoil = 0
  private lastEmpCharges = 1
  private squadPatternIdx = 0
  private bossSparkCd = 0
  private critPopupCd = 0
  private grazeFlash = 0
  private hitFlash = 0
  private empFlash = 0
  private lastLockKey = ""
  private menuParallaxX = 0
  private menuParallaxY = 0
  private hudOverlay: SkyDriftHudCanvas | null = null
  private callouts: FloatingCallout[] = []
  private activeLock: HudLockInfo | null = null
  private hitMarker: HudHitMarker | null = null
  private vLockWorld = new THREE.Vector3()
  private vPlayerWorld = new THREE.Vector3()
  private vHitWorld = new THREE.Vector3()
  private ringZCursor = -85
  private lastSnapAt = 0

  private keys = new Set<string>()
  private pointerTarget: { x: number; y: number } | null = null
  private dragOrigin: { nx: number; ny: number; px: number; py: number } | null = null
  private pointerActive = false

  private onSnapshot: (s: SkySnapshot) => void
  private onFinish: (sum: SkyFinishSummary) => void
  private onBossClear?: (sectorIdx: number) => void
  private runClearedStages = new Set<number>()
  private ro: ResizeObserver

  // 场景色插值缓存
  private cZenith = new THREE.Color()
  private cHorizon = new THREE.Color()
  private cSun = new THREE.Color()
  private cFog = new THREE.Color()
  private cCloudTop = new THREE.Color()
  private cCloudBot = new THREE.Color()
  private cCloudRim = new THREE.Color()
  private cAccent = new THREE.Color()
  private cAmbient = new THREE.Color()
  private cKey = new THREE.Color()
  private cRim = new THREE.Color()
  private cPlanet = new THREE.Color()
  private cPlanetRing = new THREE.Color()
  private cPlanetGlow = new THREE.Color()
  private cMote = new THREE.Color()
  private cTarget = new THREE.Color()
  private vPlanetPos = new THREE.Vector3(-56, 35, -198)
  private vCamTarget = new THREE.Vector3()
  private vReticleTarget = new THREE.Vector3()
  private vTemp = new THREE.Vector3()

  constructor(
    container: HTMLElement,
    initialCraft: CraftId,
    onSnapshot: (s: SkySnapshot) => void,
    onFinish: (sum: SkyFinishSummary) => void,
    onBossClear?: (sectorIdx: number) => void,
  ) {
    this.container = container
    this.craftId = initialCraft
    this.onSnapshot = onSnapshot
    this.onFinish = onFinish
    this.onBossClear = onBossClear

    const isNarrow = window.innerWidth < 768
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
    this.renderer.setPixelRatio(Math.min(isNarrow ? 1.5 : 2, window.devicePixelRatio || 1))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.96
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    const firstScene = SCENES.orbital
    this.fog = new THREE.FogExp2(firstScene.fogColor, firstScene.fogDensity)
    this.scene.fog = this.fog

    const w = Math.max(240, container.clientWidth)
    const h = Math.max(180, container.clientHeight)
    const initAspect = w / h
    this.camera = new THREE.PerspectiveCamera(48, initAspect, 0.4, 480)
    this.camera.fov = this.calcAspectFov(48)
    this.camera.updateProjectionMatrix()
    const initDist = initAspect < 0.85 ? 11.4 : 9.2
    const initY = initAspect < 0.85 ? 7.95 : 7.55
    this.camera.position.set(0, initY, initDist)
    this.camera.lookAt(0, 5.45, -0.5)
    this.renderer.setSize(w, h)

    try {
      const comp = new EffectComposer(this.renderer)
      comp.addPass(new RenderPass(this.scene, this.camera))
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.max(120, Math.floor(w * 0.5)), Math.max(90, Math.floor(h * 0.5))),
        firstScene.bloomStrength,
        0.32,
        0.98,
      )
      comp.addPass(bloom)
      comp.addPass(new OutputPass())
      this.composer = comp
      this.bloomPass = bloom
    } catch {
      this.composer = null
      this.bloomPass = null
    }

    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04)
    this.scene.environment = this.envRT.texture

    this.hemiLight = new THREE.HemisphereLight(firstScene.ambientColor, "#0a1628", firstScene.ambientIntensity)
    this.scene.add(this.hemiLight)

    this.keyLight = new THREE.DirectionalLight(firstScene.keyLightColor, firstScene.keyLightIntensity)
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

    this.rimLight = new THREE.DirectionalLight(firstScene.rimLightColor, firstScene.rimLightIntensity)
    this.rimLight.position.set(-14, 10, 26)
    this.scene.add(this.rimLight)

    this.textures = createSkyTextures()
    this.skyDome = createSkyDome()
    this.scene.add(this.skyDome.mesh)

    this.orbitalPlanet = createOrbitalPlanet(this.textures)
    this.scene.add(this.orbitalPlanet.group)

    this.cloudOcean = createCloudOcean()
    this.scene.add(this.cloudOcean.mesh)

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

    // 共享玩家弹幕
    this.boltGeo = new THREE.CapsuleGeometry(0.14, 1.45, 4, 8)
    this.boltGeo.rotateX(Math.PI / 2)
    this.railGeo = new THREE.CapsuleGeometry(0.16, 2.35, 4, 8)
    this.railGeo.rotateX(Math.PI / 2)
    this.bulletMats = {
      pulse: new THREE.MeshBasicMaterial({ color: new THREE.Color("#7dd3fc").multiplyScalar(1.42) }),
      spread: new THREE.MeshBasicMaterial({ color: new THREE.Color("#fde047").multiplyScalar(1.38) }),
      rail: new THREE.MeshBasicMaterial({ color: new THREE.Color("#e879f9").multiplyScalar(1.42) }),
    }

    // 共享 5 种敌方弹幕造型与材质（HDR 提亮配合高阈值 Bloom 形成锐利霓虹光晕）
    this.ebCoreGeo = new THREE.SphereGeometry(0.32, 10, 8)
    this.ebCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff8f8").multiplyScalar(1.32) })
    this.ebShellGeo = new THREE.SphereGeometry(0.58, 10, 8)
    this.ebNeedleGeo = new THREE.CapsuleGeometry(0.16, 1.35, 4, 8)
    this.ebNeedleGeo.rotateX(Math.PI / 2)
    this.ebArcGeo = new THREE.OctahedronGeometry(0.46, 0)
    this.ebSolarRingGeo = new THREE.TorusGeometry(0.58, 0.08, 6, 18)
    this.ebMats = {
      plasma: new THREE.MeshBasicMaterial({ color: new THREE.Color("#fb7185").multiplyScalar(1.32), transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }),
      needle: new THREE.MeshBasicMaterial({ color: new THREE.Color("#e879f9").multiplyScalar(1.36), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      ember: new THREE.MeshBasicMaterial({ color: new THREE.Color("#f97316").multiplyScalar(1.38), transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }),
      arc: new THREE.MeshBasicMaterial({ color: new THREE.Color("#2dd4bf").multiplyScalar(1.35), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      solar: new THREE.MeshBasicMaterial({ color: new THREE.Color("#fde047").multiplyScalar(1.36), transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
    }

    this.shockwaveRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.12, 10, 44),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    this.scene.add(this.shockwaveRing)

    this.empDome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }),
    )
    this.scene.add(this.empDome)

    // 高速速度丝线
    const windCount = 96
    const windPos = new Float32Array(windCount * 2 * 3)
    this.windSpeeds = new Float32Array(windCount)
    this.windLengths = new Float32Array(windCount)
    for (let i = 0; i < windCount; i++) {
      const wx = (Math.random() - 0.5) * 46, wy = 0.6 + Math.random() * 17.5, wz = -Math.random() * 145
      const len = 1.8 + Math.random() * 3.4
      this.windSpeeds[i] = 0.85 + Math.random() * 0.75
      this.windLengths[i] = len
      const vi = i * 6
      windPos[vi] = wx; windPos[vi + 1] = wy; windPos[vi + 2] = wz
      windPos[vi + 3] = wx; windPos[vi + 4] = wy; windPos[vi + 5] = wz + len
    }
    const windGeo = new THREE.BufferGeometry()
    windGeo.setAttribute("position", new THREE.BufferAttribute(windPos, 3))
    this.windLines = new THREE.LineSegments(
      windGeo,
      new THREE.LineBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    this.scene.add(this.windLines)

    // 场景氛围漂浮微粒（星尘 / 霓虹粒子 / 熔火灰烬 / 磁暴孢子 / 日冕金芒）
    const moteCount = 110
    const motePos = new Float32Array(moteCount * 3)
    this.moteVel = new Float32Array(moteCount)
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 58
      motePos[i * 3 + 1] = -2 + Math.random() * 22
      motePos[i * 3 + 2] = -Math.random() * 120
      this.moteVel[i] = 0.4 + Math.random() * 0.9
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3))
    this.moteMat = new THREE.PointsMaterial({
      map: this.textures.glowSprite,
      color: firstScene.ambientMoteColor,
      size: 0.85,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.motes = new THREE.Points(moteGeo, this.moteMat)
    this.scene.add(this.motes)

    this.initProps(firstScene)

    this.ro = new ResizeObserver(() => this.handleResize())
    this.ro.observe(container)
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)

    this.applySceneImmediate(firstScene)
    this.emitSnapshot(true)

    this.lastNow = performance.now()
    this.loop(this.lastNow)
  }

  private initProps(sceneCfg: SceneConfig): void {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const scale = 0.88 + Math.random() * 1.25
      const seed = i + 1
      const kind = pickSceneProp(sceneCfg)
      const rig = createScenePropMesh(kind, this.textures, scale, seed, sceneCfg.accentGlow)
      const x = side * (28 + Math.random() * 32)
      const y = -4.0 + Math.random() * 13.0
      const z = -42 - i * 32
      rig.group.position.set(x, y, z)
      this.scene.add(rig.group)
      this.props.push({ rig, sceneId: sceneCfg.id, z, baseY: y, phase: Math.random() * Math.PI * 2, seed, scale })
    }
  }

  private rebuildAllProps(sceneCfg: SceneConfig): void {
    for (const pr of this.props) {
      const prevX = pr.rig.group.position.x
      this.scene.remove(pr.rig.group)
      disposeObjectTree(pr.rig.group)
      const kind = pickSceneProp(sceneCfg)
      pr.rig = createScenePropMesh(kind, this.textures, pr.scale, pr.seed, sceneCfg.accentGlow)
      pr.sceneId = sceneCfg.id
      pr.rig.group.position.set(prevX, pr.baseY, pr.z)
      this.scene.add(pr.rig.group)
    }
  }

  /** 在机库实时切换预览不同战区地图（并作为下次出击起点） */
  public previewStage(stageNum: number): void {
    const safe = Math.max(1, Math.min(5, Math.floor(stageNum)))
    this.selectedStartStage = safe
    this.stage = safe
    const { scene } = resolveStageConfig(safe)
    this.applySceneImmediate(scene)
    this.rebuildAllProps(scene)
    this.emitSnapshot(true, scene.name)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault()
    this.keys.add(k)
    if (k === " " || k === "shift") { if (this.phase === "playing") this.triggerEmp() }
    else if (k === "p" || k === "escape") { if (this.phase === "playing" || this.phase === "paused") this.togglePause() }
  }

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()) }

  public setPointerNormalized(nx: number, ny: number, active: boolean): void {
    this.pointerActive = active
    if (active) {
      this.pointerTarget = {
        x: THREE.MathUtils.clamp(nx * FLIGHT_BOUNDS.halfW * 1.05, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW),
        y: THREE.MathUtils.clamp(((ny + 1) * 0.5) * (FLIGHT_BOUNDS.maxY - FLIGHT_BOUNDS.minY) + FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.maxY),
      }
    } else {
      this.pointerTarget = null
      this.dragOrigin = null
    }
  }

  /** 相对拖拽操控（手机单指/鼠标按住任意处拖动，不遮挡战机且避免瞬移） */
  public beginTouchDrag(nx: number, ny: number): void {
    this.dragOrigin = { nx, ny, px: this.px, py: this.py }
    this.pointerTarget = { x: this.px, y: this.py }
    this.pointerActive = true
  }

  public moveTouchDrag(nx: number, ny: number): void {
    if (!this.dragOrigin) { this.beginTouchDrag(nx, ny); return }
    const dx = (nx - this.dragOrigin.nx) * FLIGHT_BOUNDS.halfW * 1.75
    const dy = (ny - this.dragOrigin.ny) * (FLIGHT_BOUNDS.maxY - FLIGHT_BOUNDS.minY) * 0.92
    this.pointerTarget = {
      x: THREE.MathUtils.clamp(this.dragOrigin.px + dx, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW),
      y: THREE.MathUtils.clamp(this.dragOrigin.py + dy, FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.maxY),
    }
    this.pointerActive = true
  }

  public endTouchDrag(): void {
    this.dragOrigin = null
    this.pointerTarget = null
    this.pointerActive = false
  }

  /** 绑定零 React 重渲染的 2D 矢量战术 HUD 叠加画布 */
  public attachHudCanvas(canvas: HTMLCanvasElement | null): void {
    if (!canvas) {
      this.hudOverlay = null
      return
    }
    this.hudOverlay = new SkyDriftHudCanvas(canvas)
    this.hudOverlay.resize(this.container.clientWidth || 1, this.container.clientHeight || 1)
    this.reticle.group.visible = false
  }

  /** 机库鼠标悬停微视差（仿 War Thunder / Armored Core 自由端详战机） */
  public setMenuParallax(nx: number, ny: number): void {
    this.menuParallaxX = THREE.MathUtils.clamp(nx, -1, 1)
    this.menuParallaxY = THREE.MathUtils.clamp(ny, -1, 1)
  }

  private pushCallout(world: THREE.Vector3, text: string, color: string, scale = 1, maxLife = 0.85): void {
    if (this.callouts.length >= 18) this.callouts.shift()
    const pos = world.clone()
    // 轻微横向/纵向抖动，避免同帧连杀文字叠字
    pos.x += (Math.random() - 0.5) * 1.4
    pos.y += (Math.random() - 0.5) * 0.6
    this.callouts.push({ world: pos, text, color, life: maxLife, maxLife, scale })
  }

  private triggerHitMarker(world: THREE.Vector3, isCrit: boolean): void {
    this.vHitWorld.copy(world)
    this.hitMarker = { world: this.vHitWorld, life: isCrit ? 0.2 : 0.13, maxLife: isCrit ? 0.2 : 0.13, isCrit }
  }

  /** 根据画布宽高比自适应 FOV，确保竖屏手机不会裁切机翼与两侧弹幕航道 */
  private calcAspectFov(baseFov: number): number {
    const aspect = this.camera.aspect || 1.6
    if (aspect >= 1.15) return baseFov
    const baseHFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5)) * 1.15)
    const neededVFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(baseHFov * 0.5) / Math.max(0.45, aspect)))
    return THREE.MathUtils.clamp(neededVFov, baseFov, 84)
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
    this.craftSwitchTimer = 0.85
    if (this.phase === "menu" || this.phase === "gameover") {
      this.spawnBurst(new THREE.Vector3(0, this.py, 0.4), spec.glowColor, 18, 10)
      this.spawnBlastRing(new THREE.Vector3(0, this.py, 0.2), spec.glowColor, 5.2, 0.52)
    }
    this.emitSnapshot(true)
  }

  public triggerBoost(): void { this.triggerEmp() }

  /** 统一超能充能入口：让击毁/擦弹/穿环/拾取/障碍全链路吃满「超能电容」改装加成 */
  private gainOverdrive(raw: number): void {
    const spec = CRAFT_SPECS[this.craftId]
    this.overdrive = Math.min(100, this.overdrive + raw * spec.boostRate * calcUpgradeBonuses(this.upgrades).boostMult)
  }

  public triggerEmp(): void {
    if (this.phase !== "playing" || this.empTimer > 0.35 || this.overdrive < EMP_COST) return
    this.overdrive = Math.max(0, this.overdrive - EMP_COST)
    this.lastEmpCharges = Math.floor(this.overdrive / EMP_COST)
    this.empTimer = 1.05
    this.empFlash = 1.0
    this.waveTimer = 0.45
    this.invulnTimer = Math.max(this.invulnTimer, 1.8)
    this.shake = Math.max(this.shake, 1.15)

    let clearedBullets = 0
    for (const eb of this.enemyBullets) {
      clearedBullets++
      if (clearedBullets <= 18) this.spawnBurst(eb.pos, "#7dd3fc", 3, 7)
      this.scene.remove(eb.group)
    }
    this.enemyBullets = []
    this.score += clearedBullets * 25
    if (clearedBullets > 0) {
      this.pushCallout(new THREE.Vector3(this.px, this.py + 2.2, -10), `EMP WIPE ×${clearedBullets}`, "#7dd3fc", 1.2, 1.05)
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      e.hp -= 125
      e.flashTimer = 0.2
      if (e.hp <= 0) this.killEnemy(i)
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]
      if (!h.broken) {
        h.broken = true
        this.score += 180
        const hp = new THREE.Vector3(h.x, h.y, h.z)
        this.spawnBurst(hp, "#fb923c", 14, 15)
        this.spawnArmorShards(hp, "#1e293b", "#fb7185", 5)
        this.spawnBlastRing(hp, "#fb923c", 5.2, 0.38)
        this.scene.remove(h.group)
        disposeObjectTree(h.group)
        this.hazards.splice(i, 1)
      }
    }
    if (this.boss) this.damageBoss(165 + this.stage * 28)

    sfxEmpBomb()
    this.emitSnapshot(true)
  }

  public togglePause(): void {
    if (this.phase === "playing") {
      this.phase = "paused"
      stopSkyBgm()
      this.emitSnapshot(true)
    } else if (this.phase === "paused") {
      this.phase = "playing"
      this.lastNow = performance.now()
      startSkyBgm(Boolean(this.boss))
      this.emitSnapshot(true)
    }
  }

  /** 页面切后台或失焦时自动暂停，防止玩家后台阵亡 */
  public pauseIfPlaying(): void {
    if (this.phase === "playing") {
      this.endTouchDrag()
      this.keys.clear()
      this.phase = "paused"
      stopSkyBgm()
      this.emitSnapshot(true)
    }
  }

  public setUpgrades(u: UpgradeLevels): void {
    this.upgrades = { ...u }
  }

  public startRun(stageOverride?: number): void {
    this.clearDynamicEntities()
    this.runClearedStages.clear()
    const spec = CRAFT_SPECS[this.craftId]
    const bonus = calcUpgradeBonuses(this.upgrades)
    const startStage = stageOverride ?? this.selectedStartStage
    this.stage = Math.max(1, startStage)
    this.selectedStartStage = this.stage

    this.px = 0; this.py = 5.4; this.vx = 0; this.vy = 0; this.bank = 0; this.pitch = 0
    this.speed = 34; this.distance = 0; this.score = 0; this.combo = 0; this.bestCombo = 0
    this.rings = 0; this.kills = 0; this.bosses = 0; this.grazes = 0; this.crits = 0
    this.callouts = []; this.activeLock = null; this.hitMarker = null; this.lastLockKey = ""
    this.grazeFlash = 0; this.hitFlash = 0; this.empFlash = 0; this.hitStopTimer = 0; this.critPopupCd = 0
    this.maxShield = spec.maxShield + bonus.extraShield; this.shield = this.maxShield
    this.weapon = spec.startWeapon
    this.weaponLevel = Math.min(3, Math.max(1, Math.ceil(this.stage / 2)))
    this.overdrive = Math.min(100, 60 + bonus.startOverdriveBonus); this.empTimer = 0; this.rapidTimer = 0; this.invulnTimer = 0
    this.lastEmpCharges = Math.floor(this.overdrive / EMP_COST)
    this.shake = 0; this.waveTimer = 0; this.fireCd = 0.2; this.fireRecoil = 0
    this.stageWaveTime = 0; this.squadCd = 1.2; this.heavyCd = 7.4; this.bossWarningTimer = 0; this.bossSparkCd = 0
    this.slowMoTimer = 0; this.toastTimer = 0; this.craftSwitchTimer = 0; this.squadPatternIdx = 0
    this.ringZCursor = -75
    this.phase = "playing"

    const { cfg, scene, displayTitle } = resolveStageConfig(this.stage)
    this.sectorBannerText = displayTitle
    this.sectorBannerTimer = 2.8
    this.applySceneImmediate(scene)
    this.rebuildAllProps(scene)

    this.glider.root.position.set(0, this.py, 0)
    this.glider.root.rotation.set(0, 0, 0)
    this.glider.root.updateMatrixWorld(true)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    this.trailL.reset(this.tipWorldL)
    this.trailR.reset(this.tipWorldR)
    this.reticle.group.visible = !this.hudOverlay

    this.spawnRingAndCrystals(-76, true)
    const starterKind = cfg.lightPool[0]
    this.spawnLightSquad(starterKind, 3, 0, 6.2)

    sfxLaunch()
    startSkyBgm(false)
    this.emitSnapshot(true)
  }

  public backToMenu(): void {
    this.clearDynamicEntities()
    stopSkyBgm()
    this.phase = "menu"
    this.px = 0; this.py = 5.4; this.bank = 0; this.pitch = 0
    this.empTimer = 0; this.rapidTimer = 0; this.sectorBannerTimer = 0; this.toastTimer = 0; this.slowMoTimer = 0
    this.reticle.group.visible = false
    this.stage = this.selectedStartStage
    const { scene } = resolveStageConfig(this.stage)
    this.applySceneImmediate(scene)
    this.rebuildAllProps(scene)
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
    for (const p of this.particles) { this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose() }
    for (const r of this.blastRings) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose() }
    for (const d of this.debris) { this.scene.remove(d.mesh); (d.mesh.material as THREE.Material).dispose() }
    if (this.boss) { this.scene.remove(this.boss.rig.group); disposeObjectTree(this.boss.rig.group); this.boss = null }
    this.gates = []; this.crystals = []; this.hazards = []; this.enemies = []
    this.pickups = []; this.playerBullets = []; this.enemyBullets = []; this.particles = []; this.blastRings = []; this.debris = []
    this.callouts = []; this.activeLock = null
  }

  private spawnRingAndCrystals(z: number, isStarter = false): void {
    const { scene } = resolveStageConfig(this.stage)
    const gateX = isStarter ? 0 : (Math.random() - 0.5) * 14
    const gateY = isStarter ? 5.6 : 4.0 + Math.random() * 4.8
    const gm = createGateMesh(this.textures, scene.accentGlow)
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

  private spawnLightSquad(kind: EnemyKind, count: number, centerX: number, centerY: number): void {
    const arch = ENEMY_ARCHETYPES[kind]
    const { scene } = resolveStageConfig(this.stage)
    const maxHp = arch.baseHp + (this.stage - 1) * arch.hpPerStage
    const pattern = this.squadPatternIdx % 3
    this.squadPatternIdx += 1
    const slopeDir = this.squadPatternIdx % 2 === 0 ? 1 : -1
    for (let i = 0; i < count; i++) {
      const offsetIdx = i - (count - 1) * 0.5
      // 3 种编队阵型：0=V 型楔队 1=斜向梯队 2=一字横排弹幕阵
      const spacingX = pattern === 2 ? 4.3 : 3.8
      const dyOffset = pattern === 0 ? Math.abs(offsetIdx) * 1.15 - 0.6 : pattern === 1 ? offsetIdx * 0.92 * slopeDir : 0
      const dzOffset = pattern === 0 ? -Math.abs(offsetIdx) * 4.5 : pattern === 1 ? -i * 3.8 : 0
      const tx = THREE.MathUtils.clamp(centerX + offsetIdx * spacingX, -FLIGHT_BOUNDS.halfW + 1.8, FLIGHT_BOUNDS.halfW - 1.8)
      const ty = THREE.MathUtils.clamp(centerY + dyOffset, FLIGHT_BOUNDS.minY + 1.2, FLIGHT_BOUNDS.maxY - 1.0)
      const tz = -26 + dzOffset - Math.random() * 3.5

      const rig = createEnemyMeshByKind(kind, this.textures, scene.enemyHullTint, scene.enemyAccentTint)
      rig.group.position.set(tx * 1.35, ty + 4.2, -88 - i * 6)
      this.scene.add(rig.group)
      this.enemies.push({
        id: this.nextEnemyId++, kind, group: rig.group, hullMat: rig.hullMat,
        turret: rig.turret, spinner: rig.spinner, hpBarGroup: rig.hpBarGroup, hpBarFill: rig.hpBarFill,
        x: rig.group.position.x, y: rig.group.position.y, z: rig.group.position.z,
        targetX: tx, targetY: ty, targetZ: tz,
        hp: maxHp, maxHp, age: 0, stayTime: arch.stayTime + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2, fireCd: 1.4 + i * 0.3 + Math.random() * 0.5,
        flashTimer: 0, radius: arch.radius, scoreValue: arch.scoreValue,
      })
    }
  }

  private spawnHeavyEnemy(kind: EnemyKind): void {
    const arch = ENEMY_ARCHETYPES[kind]
    const { scene } = resolveStageConfig(this.stage)
    const side = Math.random() < 0.5 ? -1 : 1
    const tx = side * (2.6 + Math.random() * 4.8)
    const ty = 4.6 + Math.random() * 3.8
    const rig = createEnemyMeshByKind(kind, this.textures, scene.enemyHullTint, scene.enemyAccentTint)
    rig.group.position.set(tx * 1.45, ty + 2, -96)
    this.scene.add(rig.group)
    const maxHp = arch.baseHp + (this.stage - 1) * arch.hpPerStage
    this.enemies.push({
      id: this.nextEnemyId++, kind, group: rig.group, hullMat: rig.hullMat,
      turret: rig.turret, spinner: rig.spinner, hpBarGroup: rig.hpBarGroup, hpBarFill: rig.hpBarFill,
      x: rig.group.position.x, y: rig.group.position.y, z: rig.group.position.z,
      targetX: tx, targetY: ty, targetZ: -28.5 - Math.random() * 5,
      hp: maxHp, maxHp, age: 0, stayTime: arch.stayTime,
      phase: Math.random() * Math.PI * 2, fireCd: 1.7,
      flashTimer: 0, radius: arch.radius, scoreValue: arch.scoreValue,
    })
  }

  private spawnBoss(): void {
    const { cfg, scene } = resolveStageConfig(this.stage)
    const rig = createBossMeshByArchetype(scene.bossArchetype, this.textures, scene.bossHull, scene.bossAccent, scene.bossGlow)
    rig.group.position.set(0, 18, -124)
    this.scene.add(rig.group)
    const maxHp = Math.round(780 * cfg.bossHpScale)
    this.boss = {
      rig, archetype: scene.bossArchetype, bulletStyle: scene.bossBulletStyle, baseGlowHex: scene.bossGlow,
      name: scene.bossName, x: 0, y: 18, z: -124,
      hp: maxHp, maxHp, phase: 1, age: 0,
      turretCd: 2.1, spreadCd: 3.0, spiralCd: 1.2, escortCd: 9.0, spiralAngle: 0, flashTimer: 0,
    }
    this.spawnBlastRing(new THREE.Vector3(0, 14, -108), scene.bossGlow, 22, 0.9)
    this.showToast(`${scene.bossName} 降临空域！`, 2.4)
    setSkyBgmBoss(true)
    this.emitSnapshot(true)
  }

  private spawnPickup(x: number, y: number, z: number): void {
    let kind: "power" | "shield" | "weapon" = "power"
    const r = Math.random()
    if (this.shield < this.maxShield && r < 0.24) kind = "shield"
    else if (r < 0.56) kind = "weapon"
    let weaponId: WeaponId | undefined
    let colorHex = "#fde047"
    if (kind === "shield") colorHex = "#34d399"
    else if (kind === "weapon") {
      const others = WEAPON_ORDER.filter((w) => w !== this.weapon)
      weaponId = others[Math.floor(Math.random() * others.length)]
      colorHex = WEAPON_SPECS[weaponId].color
    }
    const built = createPickupMesh(this.textures, colorHex, kind)
    built.group.position.set(x, y, z)
    this.scene.add(built.group)
    this.pickups.push({ kind, weaponId, group: built.group, core: built.core, ring: built.ring, ring2: built.ring2, x, y, z, phase: Math.random() * 6.28 })
  }

  private firePlayerWeapon(): void {
    const target = this.findBestAimTarget()
    const baseSpeed = 110
    const lvl = this.weaponLevel
    const dmgMult = calcUpgradeBonuses(this.upgrades).dmgMult
    const spawnShot = (ox: number, oy: number, angleX: number, angleY: number, dmg: number, homing = false, pierce = 0) => {
      const isRail = this.weapon === "rail"
      const mesh = new THREE.Mesh(isRail ? this.railGeo : this.boltGeo, this.bulletMats[this.weapon])
      const pos = new THREE.Vector3(this.px + ox, this.py + oy, -1.6)
      mesh.position.copy(pos)
      const dir = new THREE.Vector3(Math.sin(angleX), Math.sin(angleY), -Math.cos(angleX)).normalize()
      if (target && !homing) {
        const toT = this.vTemp.set(target.x - pos.x, target.y - pos.y, target.z - pos.z).normalize()
        if (toT.z < -0.55) dir.lerp(toT, 0.52).normalize()
      }
      mesh.lookAt(pos.x + dir.x * 10, pos.y + dir.y * 10, pos.z + dir.z * 10)
      this.scene.add(mesh)
      this.playerBullets.push({ mesh, pos, vel: dir.multiplyScalar(isRail ? baseSpeed * 1.24 : baseSpeed), dmg: dmg * dmgMult, life: 1.35, homing, pierce, hitIds: new Set<number>() })
    }

    if (this.weapon === "pulse") {
      const dmg = 11 + lvl * 2.2
      spawnShot(-0.62, -0.05, 0, 0, dmg); spawnShot(0.62, -0.05, 0, 0, dmg)
      if (lvl >= 2) spawnShot(0, 0.12, 0, 0, dmg * 0.95)
      if (lvl >= 3) { spawnShot(-1.45, -0.05, -0.035, 0, dmg * 0.85); spawnShot(1.45, -0.05, 0.035, 0, dmg * 0.85) }
      if (lvl >= 4) { spawnShot(-2.25, -0.02, -0.065, 0.015, dmg * 0.8); spawnShot(2.25, -0.02, 0.065, 0.015, dmg * 0.8) }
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
      const dmg = 15 + lvl * 3.2
      if (lvl === 1) {
        spawnShot(-0.75, 0, -0.04, 0.01, dmg, true, 1); spawnShot(0.75, 0, 0.04, 0.01, dmg, true, 1)
      } else if (lvl === 2) {
        spawnShot(0, 0.15, 0, 0, dmg * 1.05, true, 1)
        spawnShot(-1.2, -0.05, -0.08, 0.02, dmg * 0.9, true, 1); spawnShot(1.2, -0.05, 0.08, 0.02, dmg * 0.9, true, 1)
      } else {
        spawnShot(-0.65, 0.1, -0.03, 0, dmg, true, 2); spawnShot(0.65, 0.1, 0.03, 0, dmg, true, 2)
        spawnShot(-1.7, -0.06, -0.1, 0.02, dmg * 0.85, true, 1); spawnShot(1.7, -0.06, 0.1, 0.02, dmg * 0.85, true, 1)
        if (lvl >= 4) spawnShot(0, 0.2, 0, 0.02, dmg * 1.15, true, 2)
      }
      this.fireCd = this.rapidTimer > 0 ? 0.11 : 0.155
    }
    this.fireRecoil = Math.min(0.16, this.fireRecoil + (this.weapon === "spread" ? 0.1 : 0.05))
    sfxLaser(this.weapon)
  }

  /** 按子弹样式生成对应几何形态的关卡特色弹幕（plasma / needle / ember / arc / solar） */
  private spawnEnemyBullet(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, style: BulletStyle, splitPending = false): void {
    const g = new THREE.Group()
    g.position.copy(origin)
    const mat = this.ebMats[style]
    if (style === "needle") {
      g.add(new THREE.Mesh(this.ebNeedleGeo, mat))
      g.lookAt(origin.x + dir.x * 10, origin.y + dir.y * 10, origin.z + dir.z * 10)
    } else if (style === "arc") {
      g.add(new THREE.Mesh(this.ebArcGeo, mat))
      const core = new THREE.Mesh(this.ebCoreGeo, this.ebCoreMat)
      core.scale.setScalar(0.65)
      g.add(core)
    } else if (style === "solar") {
      g.add(new THREE.Mesh(this.ebCoreGeo, this.ebCoreMat))
      g.add(new THREE.Mesh(this.ebShellGeo, mat))
      g.add(new THREE.Mesh(this.ebSolarRingGeo, mat))
    } else if (style === "ember") {
      const shell = new THREE.Mesh(this.ebShellGeo, mat)
      shell.scale.setScalar(splitPending ? 1.48 : 1.05)
      g.add(shell)
      const core = new THREE.Mesh(this.ebCoreGeo, this.ebCoreMat)
      core.scale.setScalar(splitPending ? 1.3 : 0.9)
      g.add(core)
    } else {
      g.add(new THREE.Mesh(this.ebCoreGeo, this.ebCoreMat))
      g.add(new THREE.Mesh(this.ebShellGeo, mat))
    }
    this.scene.add(g)
    this.enemyBullets.push({
      group: g, style, pos: origin.clone(), vel: dir.clone().normalize().multiplyScalar(speed), life: 4.8, grazed: false, splitPending,
    })
  }

  private findBestAimTarget(): { x: number; y: number; z: number; key?: string; label?: string; hpRatio?: number; isBoss?: boolean } | null {
    let best: { x: number; y: number; z: number; key?: string; label?: string; hpRatio?: number; isBoss?: boolean } | null = null
    let bestScore = Infinity
    for (const e of this.enemies) {
      if (e.z > -3 || e.z < -78) continue
      const lateral = Math.hypot(e.x - this.px, e.y - this.py)
      if (lateral > 7.5) continue
      const sc = lateral * 2.2 + Math.abs(e.z) * 0.18
      if (sc < bestScore) {
        bestScore = sc
        best = {
          x: e.x, y: e.y, z: e.z,
          key: `e-${e.id}`,
          label: ENEMY_ARCHETYPES[e.kind].name.slice(0, 4),
          hpRatio: e.maxHp > 0 ? e.hp / e.maxHp : 1,
          isBoss: false,
        }
      }
    }
    if (this.boss && this.boss.z > -52) {
      const lateral = Math.hypot(this.boss.x - this.px, this.boss.y - 0.1 - this.py)
      if (lateral < 9.5 && lateral * 1.9 + Math.abs(this.boss.z + 4.35) * 0.15 < bestScore) {
        best = {
          x: this.boss.x, y: this.boss.y - 0.1, z: this.boss.z + 4.35,
          key: "boss",
          label: "CORE LOCK",
          hpRatio: this.boss.maxHp > 0 ? this.boss.hp / this.boss.maxHp : 1,
          isBoss: true,
        }
      }
    }
    return best
  }

  private killEnemy(idx: number): void {
    const e = this.enemies[idx]
    const arch = ENEMY_ARCHETYPES[e.kind]
    const heavy = e.kind === "gunship" || e.kind === "weaver" || e.kind === "bomber"
    this.kills += 1
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    const gained = e.scoreValue * Math.min(8, Math.max(1, Math.floor(1 + this.combo * 0.25)))
    this.score += gained
    this.gainOverdrive(arch.overdriveGain)
    this.shake = Math.max(this.shake, heavy ? 0.58 : 0.22)
    if (heavy) this.hitStopTimer = Math.max(this.hitStopTimer, 0.032)
    const burstColor = e.kind === "bomber" ? "#f97316" : e.kind === "lancer" || e.kind === "weaver" ? "#2dd4bf" : e.kind === "viper" ? "#e879f9" : "#fb7185"
    this.pushCallout(new THREE.Vector3(e.x, e.y + 1.0, e.z), `+${gained}`, heavy ? "#fde047" : "#f8fafc", heavy ? 1.25 : 0.96, heavy ? 1.0 : 0.72)
    this.spawnBurst(new THREE.Vector3(e.x, e.y, e.z), burstColor, heavy ? 26 : 16, heavy ? 17 : 13)
    if (heavy) {
      this.spawnBlastRing(new THREE.Vector3(e.x, e.y, e.z), burstColor, 7.8, 0.45)
      this.spawnArmorShards(new THREE.Vector3(e.x, e.y, e.z), "#1f2937", burstColor, 6)
    }
    sfxEnemyExplode(heavy)
    if (Math.random() < arch.dropChance) this.spawnPickup(e.x, e.y, e.z)
    this.scene.remove(e.group)
    disposeObjectTree(e.group)
    this.enemies.splice(idx, 1)
  }

  private damageBoss(dmg: number): void {
    if (!this.boss) return
    this.boss.hp = Math.max(0, this.boss.hp - dmg)
    this.boss.flashTimer = 0.08
    if (this.boss.phase === 1 && this.boss.hp <= this.boss.maxHp * 0.5) {
      this.boss.phase = 2
      this.shake = Math.max(this.shake, 0.95)
      this.hitStopTimer = 0.045
      this.slowMoTimer = 0.22
      this.pushCallout(new THREE.Vector3(this.boss.x, this.boss.y + 3.2, this.boss.z + 2), "ARMOR BREAK!", "#fbbf24", 1.5, 1.35)
      this.showToast("战舰破甲 · 进入狂暴阶段！")
      this.spawnBurst(new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z + 3), "#fbbf24", 30, 18)
      this.spawnBlastRing(new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z + 3.5), "#fbbf24", 16, 0.65)
      this.spawnBlastRing(new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z + 1.5), "#f43f5e", 22, 0.85)
      this.spawnArmorShards(
        new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z + 2.2),
        this.boss.rig.hullMat.color.getStyle(),
        this.boss.rig.hitFlashMats[1].color.getStyle(),
        18,
      )
      sfxBossWarning()
    }
    if (this.boss.hp <= 0) {
      const bp = new THREE.Vector3(this.boss.x, this.boss.y, this.boss.z)
      this.spawnBurst(bp, "#fde047", 42, 24)
      this.spawnBurst(bp.clone().add(new THREE.Vector3(-4.5, 0.5, 2)), "#fb923c", 28, 19)
      this.spawnBurst(bp.clone().add(new THREE.Vector3(4.5, 1.2, 2)), "#fb7185", 28, 19)
      this.spawnArmorShards(bp, this.boss.rig.hullMat.color.getStyle(), "#f97316", 28)
      this.spawnBlastRing(bp, "#fde047", 28, 0.85)
      this.spawnBlastRing(bp.clone().add(new THREE.Vector3(0, 0, 2)), "#38bdf8", 20, 0.68)
      for (const eb of this.enemyBullets) this.scene.remove(eb.group)
      this.enemyBullets = []
      this.scene.remove(this.boss.rig.group)
      disposeObjectTree(this.boss.rig.group)
      this.boss = null

      const bonus = 2500 * this.stage
      const clearedSector = ((this.stage - 1) % 5) + 1
      this.runClearedStages.add(clearedSector)
      this.onBossClear?.(clearedSector)
      this.bosses += 1
      this.score += bonus
      this.shield = Math.min(this.maxShield, this.shield + 1)
      if (this.weaponLevel < 4) this.weaponLevel += 1
      else this.overdrive = Math.min(100, this.overdrive + 30)
      this.overdrive = Math.min(100, this.overdrive + 25)
      this.waveTimer = 0.5
      this.shake = 1.45
      this.slowMoTimer = 0.58
      this.showToast(`战舰击沉！+${bonus.toLocaleString("en-US")}`)

      this.stage += 1
      this.stageWaveTime = 0
      this.squadCd = 2.6
      this.heavyCd = 8.4
      const next = resolveStageConfig(this.stage)
      this.sectorBannerText = next.displayTitle
      this.sectorBannerTimer = 3.2
      setSkyBgmBoss(false)
      sfxBossExplode()
      this.emitSnapshot(true)
    }
  }

  private hitPlayer(sceneName: string): boolean {
    if (this.invulnTimer > 0) return false
    this.shield = Math.max(0, this.shield - 1)
    this.combo = 0
    this.invulnTimer = 1.7 + calcUpgradeBonuses(this.upgrades).extraInvuln
    this.shake = 1.15
    this.hitFlash = 1.0
    this.hitStopTimer = 0.045
    this.spawnBurst(new THREE.Vector3(this.px, this.py, 0), "#f43f5e", 26, 16)
    sfxCrash()
    if (this.shield <= 0) {
      this.phase = "gameover"
      stopSkyBgm()
      this.reticle.group.visible = false
      sfxGameOver()
      this.emitSnapshot(true, sceneName)
      this.onFinish({
        craftId: this.craftId, score: Math.round(this.score), distance: Math.round(this.distance),
        stage: this.stage, startStage: this.selectedStartStage,
        clearedStages: Array.from(this.runClearedStages).sort((a, b) => a - b),
        bestCombo: this.bestCombo, rings: this.rings, kills: this.kills, bosses: this.bosses,
        grazes: this.grazes, crits: this.crits,
      })
      return true
    }
    this.emitSnapshot(true, sceneName)
    return false
  }

  private showToast(msg: string, dur = 1.75): void {
    this.toastText = msg
    this.toastTimer = dur
    this.emitSnapshot(true)
  }

  private spawnBlastRing(pos: THREE.Vector3, colorHex: string, maxScale: number, maxLife = 0.5): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    const mesh = new THREE.Mesh(this.blastRingGeo, mat)
    mesh.position.copy(pos)
    mesh.scale.setScalar(0.6)
    this.scene.add(mesh)
    this.blastRings.push({ mesh, life: maxLife, maxLife, maxScale })
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: string, count = 16, speed = 12): void {
    const budget = 220 - this.particles.length
    if (budget <= 0) return
    const n = Math.min(count, budget)
    const baseMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.burstGeo, baseMat.clone())
      m.position.copy(pos)
      const theta = Math.random() * Math.PI * 2, phi = Math.random() * Math.PI
      const spd = (0.4 + Math.random() * 0.75) * speed
      const vel = new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd, Math.sin(phi) * Math.sin(theta) * spd + this.speed * 0.12)
      this.scene.add(m)
      this.particles.push({ mesh: m, vel, life: 0.42 + Math.random() * 0.25, maxLife: 0.65 })
    }
    baseMat.dispose()
  }

  /** 破甲与击沉时飞散的翻滚金属碎甲（带灼热橙边发光与重力下坠） */
  private spawnArmorShards(pos: THREE.Vector3, hullHex: string, accentHex: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const isEmber = i % 3 === 0
      const mat = new THREE.MeshStandardMaterial({
        color: isEmber ? accentHex : hullHex,
        emissive: isEmber ? "#f97316" : "#000000",
        emissiveIntensity: isEmber ? 1.05 : 0,
        metalness: 0.82,
        roughness: 0.3,
        transparent: true,
        opacity: 1,
      })
      const m = new THREE.Mesh(this.debrisGeo, mat)
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.4))
      const sc = 0.6 + Math.random() * 1.15
      m.scale.set(sc, sc * (0.7 + Math.random() * 0.6), sc * (0.8 + Math.random() * 0.9))
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
      const vel = new THREE.Vector3((Math.random() - 0.5) * 20, 4 + Math.random() * 12, 6 + Math.random() * 16)
      const rotVel = new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9)
      const maxLife = 1.05 + Math.random() * 0.65
      this.scene.add(m)
      this.debris.push({ mesh: m, vel, rotVel, life: maxLife, maxLife })
    }
  }

  private applySceneImmediate(sc: SceneConfig): void {
    this.cZenith.set(sc.zenith); this.cHorizon.set(sc.horizon); this.cSun.set(sc.sunColor)
    this.cFog.set(sc.fogColor); this.cCloudTop.set(sc.cloudTop); this.cCloudBot.set(sc.cloudBot)
    this.cCloudRim.set(sc.cloudRim); this.cAccent.set(sc.accentGlow)
    this.cAmbient.set(sc.ambientColor); this.cKey.set(sc.keyLightColor); this.cRim.set(sc.rimLightColor)
    this.cPlanet.set(sc.planetColor); this.cPlanetRing.set(sc.planetRingColor); this.cPlanetGlow.set(sc.planetGlowColor)
    this.cMote.set(sc.ambientMoteColor)
    this.vPlanetPos.set(sc.planetPos[0], sc.planetPos[1], sc.planetPos[2])
    this.orbitalPlanet.group.position.copy(this.vPlanetPos)
    this.orbitalPlanet.ring.rotation.x = Math.PI * sc.planetRingTilt
    this.cloudOcean.uniforms.uTerrainMode.value = sc.terrainMode
    this.pushSceneUniforms(sc, 1.0)
  }

  private applySceneSmooth(sc: SceneConfig, dt: number): void {
    const k = Math.min(1, dt * 1.4)
    this.cZenith.lerp(this.cTarget.set(sc.zenith), k)
    this.cHorizon.lerp(this.cTarget.set(sc.horizon), k)
    this.cSun.lerp(this.cTarget.set(sc.sunColor), k)
    this.cFog.lerp(this.cTarget.set(sc.fogColor), k)
    this.cCloudTop.lerp(this.cTarget.set(sc.cloudTop), k)
    this.cCloudBot.lerp(this.cTarget.set(sc.cloudBot), k)
    this.cCloudRim.lerp(this.cTarget.set(sc.cloudRim), k)
    this.cAccent.lerp(this.cTarget.set(sc.accentGlow), k)
    this.cAmbient.lerp(this.cTarget.set(sc.ambientColor), k)
    this.cKey.lerp(this.cTarget.set(sc.keyLightColor), k)
    this.cRim.lerp(this.cTarget.set(sc.rimLightColor), k)
    this.cPlanet.lerp(this.cTarget.set(sc.planetColor), k)
    this.cPlanetRing.lerp(this.cTarget.set(sc.planetRingColor), k)
    this.cPlanetGlow.lerp(this.cTarget.set(sc.planetGlowColor), k)
    this.cMote.lerp(this.cTarget.set(sc.ambientMoteColor), k)
    this.vPlanetPos.set(sc.planetPos[0], sc.planetPos[1], sc.planetPos[2])
    this.orbitalPlanet.group.position.lerp(this.vPlanetPos, k * 0.6)
    this.orbitalPlanet.ring.rotation.x = THREE.MathUtils.lerp(this.orbitalPlanet.ring.rotation.x, Math.PI * sc.planetRingTilt, k)
    this.cloudOcean.uniforms.uTerrainMode.value = sc.terrainMode
    this.pushSceneUniforms(sc, 0.05)
  }

  private pushSceneUniforms(sc: SceneConfig, lerpRate: number): void {
    this.skyDome.uniforms.uZenith.value.copy(this.cZenith)
    this.skyDome.uniforms.uHorizon.value.copy(this.cHorizon)
    this.skyDome.uniforms.uSunColor.value.copy(this.cSun)
    this.skyDome.uniforms.uStarAlpha.value = THREE.MathUtils.lerp(this.skyDome.uniforms.uStarAlpha.value, sc.starAlpha, lerpRate)

    this.cloudOcean.uniforms.uCloudTop.value.copy(this.cCloudTop)
    this.cloudOcean.uniforms.uCloudBot.value.copy(this.cCloudBot)
    this.cloudOcean.uniforms.uCloudRim.value.copy(this.cCloudRim)
    this.cloudOcean.uniforms.uAccentGlow.value.copy(this.cAccent)
    this.cloudOcean.uniforms.uFogColor.value.copy(this.cFog)
    this.cloudOcean.uniforms.uHorizon.value.copy(this.cHorizon)

    this.orbitalPlanet.planetUniforms.uColor.value.copy(this.cPlanet)
    this.orbitalPlanet.planetUniforms.uSunColor.value.copy(this.cSun)
    this.orbitalPlanet.ringMat.color.copy(this.cPlanetRing)
    this.orbitalPlanet.atmoUniforms.uGlow.value.copy(this.cPlanetGlow)
    this.moteMat.color.copy(this.cMote)

    this.fog.color.copy(this.cFog)
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, sc.fogDensity, lerpRate)
    this.hemiLight.color.copy(this.cAmbient)
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, sc.ambientIntensity, lerpRate)
    this.keyLight.color.copy(this.cKey)
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, sc.keyLightIntensity, lerpRate)
    this.rimLight.color.copy(this.cRim)
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, sc.rimLightIntensity, lerpRate)
    if (this.bloomPass) {
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, sc.bloomStrength, lerpRate)
    }
  }

  private stepGliderDetails(dt: number, flowSpeed: number, boostFactor: number): void {
    const spinRate = 18 + boostFactor * 26
    for (const fan of this.glider.turbines) fan.rotation.z += dt * spinRate
    if (this.glider.tailHalo) this.glider.tailHalo.rotation.z = Math.PI * 0.02 + Math.sin(this.time * 2.2) * 0.045
    const pulse = 0.65 + 0.35 * Math.sin(this.time * 8.5)
    for (let i = 0; i < this.glider.strobes.length; i++) {
      const s = this.glider.strobes[i]
      const sz = i === 0 ? 0.22 + pulse * 0.1 : 0.26 + pulse * 0.09
      s.scale.set(sz, sz, 1)
      ;(s.material as THREE.SpriteMaterial).opacity = 0.58 + pulse * 0.28
    }
    const flLen = (0.88 + boostFactor * 1.45) + Math.sin(this.time * 36) * 0.14
    const flRad = 1.0 + boostFactor * 0.35
    this.glider.flameL.scale.set(flRad, flRad, flLen)
    this.glider.flameR.scale.set(flRad, flRad, flLen)
    this.glider.flameCenter.scale.set(flRad * 1.05, flRad * 1.05, flLen * 1.08)

    this.glider.root.updateMatrixWorld(true)
    this.glider.wingTipL.getWorldPosition(this.tipWorldL)
    this.glider.wingTipR.getWorldPosition(this.tipWorldR)
    this.trailL.update(this.tipWorldL, flowSpeed, dt, Math.min(1, 0.32 + boostFactor * 0.68 + Math.abs(this.bank) * 0.7), 0.048 + boostFactor * 0.055)
    this.trailR.update(this.tipWorldR, flowSpeed, dt, Math.min(1, 0.32 + boostFactor * 0.68 + Math.abs(this.bank) * 0.7), 0.048 + boostFactor * 0.055)
  }

  private handleResize(): void {
    if (this.disposed) return
    const w = Math.max(240, this.container.clientWidth)
    const h = Math.max(180, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.fov = this.calcAspectFov(this.phase === "menu" || this.phase === "gameover" ? 48 : 58)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.hudOverlay?.resize(w, h)
    if (this.composer && this.bloomPass) {
      this.composer.setSize(w, h)
      this.bloomPass.setSize(Math.max(120, Math.floor(w * 0.5)), Math.max(90, Math.floor(h * 0.5)))
    }
  }

  private loop = (now: number) => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000))
    this.lastNow = now
    if (this.phase !== "paused") {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt)
      } else {
        let timeScale = 1.0
        if (this.slowMoTimer > 0) {
          this.slowMoTimer = Math.max(0, this.slowMoTimer - dt)
          timeScale = 0.28 + (1 - Math.min(1, this.slowMoTimer / 0.58)) * 0.72
        }
        const scaledDt = dt * timeScale
        this.time += scaledDt
        this.step(scaledDt)
      }
    }
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
    if (this.hudOverlay) {
      const { scene } = resolveStageConfig(this.stage)
      this.vPlayerWorld.set(this.px, this.py, 0)
      this.hudOverlay.render({
        phase: this.phase,
        camera: this.camera,
        playerWorld: this.vPlayerWorld,
        speedKmh: this.speed * 11.5,
        altitudeM: 1200 + this.py * 85,
        bankRad: this.bank,
        pitchRad: this.pitch,
        accentHex: scene.accentGlow,
        empActive: this.empTimer > 0,
        empFlash: this.empFlash,
        bossWarning: this.bossWarningTimer > 0,
        grazeFlash: this.grazeFlash,
        hitFlash: this.hitFlash,
        lock: this.activeLock,
        hitMarker: this.hitMarker,
        callouts: this.callouts,
      }, this.time)
    }
  }

  private step(dt: number): void {
    const spec = CRAFT_SPECS[this.craftId]
    this.skyDome.uniforms.uTime.value = this.time
    this.cloudOcean.uniforms.uTime.value = this.time
    this.orbitalPlanet.planet.rotation.y += dt * 0.02

    if (this.phase === "menu" || this.phase === "gameover") {
      const { scene: previewScene } = resolveStageConfig(this.selectedStartStage)
      if (this.craftSwitchTimer > 0) this.craftSwitchTimer = Math.max(0, this.craftSwitchTimer - dt)
      const sw = this.craftSwitchTimer / 0.85
      this.speedOffset += dt * 16
      this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
      const hoverY = 5.4 + Math.sin(this.time * 1.15) * 0.28 + sw * 0.22
      const flourishRoll = sw > 0 ? Math.sin((1 - sw) * Math.PI * 2) * 0.28 * sw : 0
      this.glider.root.position.set(Math.sin(this.time * 0.55) * 0.3, hoverY, 0)
      this.glider.root.rotation.set(Math.sin(this.time * 0.85) * 0.03 + sw * 0.08, Math.sin(this.time * 0.34) * 0.42, Math.cos(this.time * 0.55) * 0.1 + flourishRoll)
      const isPortrait = this.camera.aspect < 0.85
      const baseDist = isPortrait ? 11.4 : 9.2
      const camDist = baseDist - Math.sin(sw * Math.PI) * (isPortrait ? 0.9 : 1.45)
      const camAngle = Math.sin(this.time * 0.24) * 0.4 + this.menuParallaxX * 0.32
      const camY = hoverY + (isPortrait ? 2.55 : 2.05) + Math.cos(this.time * 0.32) * 0.22 - this.menuParallaxY * 0.85
      this.camera.position.lerp(this.vCamTarget.set(Math.sin(camAngle) * camDist, camY, Math.cos(camAngle) * camDist), 0.08)
      this.camera.lookAt(0, hoverY + 0.05, -0.5)
      this.camera.rotation.z = 0
      const targetMenuFov = this.calcAspectFov(48 - Math.sin(sw * Math.PI) * 3.5)
      const nextMenuFov = THREE.MathUtils.lerp(this.camera.fov, targetMenuFov, 0.08)
      if (Math.abs(nextMenuFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextMenuFov
        this.camera.updateProjectionMatrix()
      }
      this.stepGliderDetails(dt, 18, 0.08 + sw * 0.52)
      this.stepProps(dt, 12, previewScene)
      this.stepWind(dt, 20)
      this.stepMotes(dt, 10)
      this.stepParticles(dt)
      return
    }

    const { cfg: stageCfg, scene: sceneCfg } = resolveStageConfig(this.stage)
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt)
    if (this.waveTimer > 0) this.waveTimer = Math.max(0, this.waveTimer - dt)
    if (this.empTimer > 0) this.empTimer = Math.max(0, this.empTimer - dt)
    if (this.rapidTimer > 0) this.rapidTimer = Math.max(0, this.rapidTimer - dt)
    if (this.sectorBannerTimer > 0) this.sectorBannerTimer = Math.max(0, this.sectorBannerTimer - dt)
    if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt)
    if (this.critPopupCd > 0) this.critPopupCd = Math.max(0, this.critPopupCd - dt)
    if (this.grazeFlash > 0) this.grazeFlash = Math.max(0, this.grazeFlash - dt * 3.4)
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.6)
    if (this.empFlash > 0) this.empFlash = Math.max(0, this.empFlash - dt * 3.6)
    if (this.hitMarker) {
      this.hitMarker.life -= dt
      if (this.hitMarker.life <= 0) this.hitMarker = null
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].life -= dt
      if (this.callouts[i].life <= 0) this.callouts.splice(i, 1)
    }
    this.shake = Math.max(0, this.shake - dt * 2.8)

    this.overdrive = Math.min(100, this.overdrive + dt * 2.6 * spec.boostRate * calcUpgradeBonuses(this.upgrades).boostMult)
    const curEmpCharges = Math.floor(this.overdrive / EMP_COST)
    if (curEmpCharges > this.lastEmpCharges) {
      sfxEmpReady()
      this.showToast(curEmpCharges >= 2 ? "EMP 双格蓄满！" : "EMP 充能就绪！", 1.35)
    }
    this.lastEmpCharges = curEmpCharges
    this.fireRecoil = Math.max(0, this.fireRecoil - dt * 1.1)
    const targetSpeed = this.empTimer > 0 ? 54 : Math.min(50, 34 + (this.stage - 1) * 2.8)
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, dt * 3.8)
    const moveZ = this.speed * dt
    this.speedOffset += moveZ
    this.distance += moveZ * 0.65
    this.score += moveZ * 0.14
    this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
    this.applySceneSmooth(sceneCfg, dt)

    let ix = 0, iy = 0
    if (this.keys.has("arrowleft") || this.keys.has("a")) ix -= 1
    if (this.keys.has("arrowright") || this.keys.has("d")) ix += 1
    if (this.keys.has("arrowup") || this.keys.has("w")) iy += 1
    if (this.keys.has("arrowdown") || this.keys.has("s")) iy -= 1

    const maxSpd = 19.5 * spec.handling
    if (this.pointerActive && this.pointerTarget && ix === 0 && iy === 0) {
      this.vx = THREE.MathUtils.lerp(this.vx, THREE.MathUtils.clamp((this.pointerTarget.x - this.px) * 5.8, -maxSpd, maxSpd), dt * 12)
      this.vy = THREE.MathUtils.lerp(this.vy, THREE.MathUtils.clamp((this.pointerTarget.y - this.py) * 5.8, -maxSpd * 0.88, maxSpd * 0.88), dt * 12)
    } else {
      this.vx = THREE.MathUtils.lerp(this.vx, ix * maxSpd, dt * 9.5)
      this.vy = THREE.MathUtils.lerp(this.vy, iy * maxSpd * 0.88, dt * 9.5)
    }

    this.px = THREE.MathUtils.clamp(this.px + this.vx * dt, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW)
    this.py = THREE.MathUtils.clamp(this.py + this.vy * dt, FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.maxY)
    this.bank = THREE.MathUtils.lerp(this.bank, -this.vx * 0.036, dt * 9.5)
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.vy * 0.026, dt * 9.5)
    this.glider.root.position.set(this.px, this.py, this.fireRecoil)
    this.glider.root.rotation.set(this.pitch + this.fireRecoil * 0.14, -this.vx * 0.012, this.bank)

    this.stepGliderDetails(dt, this.speed, this.empTimer > 0 ? 1.0 : this.rapidTimer > 0 ? 0.55 : 0.0)
    const sm = this.glider.shieldMesh.material as THREE.MeshBasicMaterial
    sm.opacity = this.empTimer > 0 ? 0.28 + Math.sin(this.time * 24) * 0.08 : this.invulnTimer > 0 ? (Math.sin(this.time * 32) > 0 ? 0.38 : 0.06) : 0

    const wm = this.shockwaveRing.material as THREE.MeshBasicMaterial
    if (this.waveTimer > 0) {
      const p = 1 - this.waveTimer / 0.45
      this.shockwaveRing.position.set(this.px, this.py, -0.5); this.shockwaveRing.scale.setScalar(1 + p * 7.5); wm.opacity = (1 - p) * 0.78
    } else wm.opacity = 0

    const em = this.empDome.material as THREE.MeshBasicMaterial
    if (this.empTimer > 0) {
      const p = 1 - this.empTimer / 1.05
      this.empDome.position.set(this.px, this.py, -6); this.empDome.scale.setScalar(2 + p * 68); this.empDome.rotation.y += dt * 1.4; em.opacity = (1 - p) * 0.52
    } else em.opacity = 0

    const aimTarget = this.findBestAimTarget()
    if (aimTarget) {
      if (aimTarget.key && aimTarget.key !== this.lastLockKey) {
        this.lastLockKey = aimTarget.key
        sfxLockOn()
      }
      this.vLockWorld.set(aimTarget.x, aimTarget.y, aimTarget.z + 1.0)
      this.activeLock = {
        world: this.vLockWorld,
        label: aimTarget.label ?? "LOCK",
        hpRatio: aimTarget.hpRatio ?? 1,
        isBoss: Boolean(aimTarget.isBoss),
      }
      this.reticle.group.position.lerp(this.vReticleTarget.set(aimTarget.x, aimTarget.y, aimTarget.z + 1.2), dt * 14)
      this.reticle.group.rotation.z += dt * 2.2
      this.reticle.mat.color.set("#fb7185"); this.reticle.mat.opacity = 0.88
      this.reticle.group.scale.setScalar(1.0 + Math.sin(this.time * 14) * 0.08)
    } else {
      this.lastLockKey = ""
      this.activeLock = null
      this.reticle.group.position.lerp(this.vReticleTarget.set(this.px, this.py, -32), dt * 10)
      this.reticle.group.rotation.z += dt * 0.6
      this.reticle.mat.color.set("#7dd3fc"); this.reticle.mat.opacity = 0.48
      this.reticle.group.scale.setScalar(0.95)
    }

    this.fireCd -= dt
    if (this.fireCd <= 0) this.firePlayerWeapon()

    const bossIntro = Boolean(this.boss && this.boss.age < 2.2)
    const rawFov = this.empTimer > 0 ? 72 : 58 + (this.speed - 34) * 0.16 + (bossIntro ? 4.5 : 0)
    const targetFov = this.calcAspectFov(rawFov)
    const nextFov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 4.5)
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov
      this.camera.updateProjectionMatrix()
    }
    const shX = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    const shY = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    const camZ = (this.camera.aspect < 0.85 ? 13.6 : 10.6) + (bossIntro ? 1.6 : 0)
    this.camera.position.lerp(this.vCamTarget.set(this.px * 0.48 + shX, this.py + 2.85 + shY, camZ), dt * 7.0)
    this.camera.lookAt(this.px * 0.25, this.py + (bossIntro ? 1.0 : 0.4), -24)
    this.camera.rotation.z += this.bank * 0.14

    if (!this.boss) {
      if (this.bossWarningTimer > 0) {
        this.bossWarningTimer -= dt
        if (this.bossWarningTimer <= 0) this.spawnBoss()
      } else {
        this.stageWaveTime += dt
        if (this.stageWaveTime >= stageCfg.waveDuration) {
          this.bossWarningTimer = 3.0
          sfxBossWarning()
          this.emitSnapshot(true, sceneCfg.name)
        } else {
          this.squadCd -= dt
          if (this.squadCd <= 0 && this.enemies.length < stageCfg.maxActiveEnemies) {
            const kind = stageCfg.lightPool[Math.floor(Math.random() * stageCfg.lightPool.length)]
            const count = Math.min(5, 3 + Math.floor(Math.random() * 2 + (this.stage > 1 ? 0.6 : 0)))
            this.spawnLightSquad(kind, count, (Math.random() - 0.5) * 9, 4.6 + Math.random() * 3.8)
            this.squadCd = stageCfg.squadInterval
          }
          this.heavyCd -= dt
          if (this.heavyCd <= 0 && this.enemies.filter((e) => e.kind === "gunship" || e.kind === "weaver" || e.kind === "bomber").length < 2) {
            const kind = stageCfg.heavyPool[Math.floor(Math.random() * stageCfg.heavyPool.length)]
            this.spawnHeavyEnemy(kind)
            this.heavyCd = stageCfg.heavyInterval
          }
        }
      }
    }

    this.ringZCursor += moveZ
    if (this.ringZCursor > -125 && !this.boss) {
      this.ringZCursor -= 56
      this.spawnRingAndCrystals(this.ringZCursor)
    }

    this.stepPlayerBullets(dt)
    this.stepEnemies(dt, sceneCfg.name)
    this.stepBoss(dt)
    if (this.stepEnemyBullets(dt, sceneCfg.name)) return
    this.stepPickups(dt, moveZ)
    if (this.stepWorldObjects(dt, moveZ, sceneCfg.name)) return
    this.stepProps(dt, this.speed * 0.55, sceneCfg)
    this.stepWind(dt, this.speed)
    this.stepMotes(dt, this.speed * 0.45)
    this.stepParticles(dt)

    if (this.time - this.lastSnapAt > 0.08) this.emitSnapshot(false, sceneCfg.name)
  }

  private stepPlayerBullets(dt: number): void {
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i]
      b.life -= dt
      if (b.homing && b.life > 0) {
        let tgt: { x: number; y: number; z: number } | null = null
        let bestD = 36
        for (const e of this.enemies) {
          if (e.z >= b.pos.z - 2) continue
          const d = b.pos.distanceTo(this.vTemp.set(e.x, e.y, e.z))
          if (d < bestD) { bestD = d; tgt = { x: e.x, y: e.y, z: e.z } }
        }
        if (!tgt && this.boss) tgt = { x: this.boss.x, y: this.boss.y - 0.1, z: this.boss.z + 4.35 }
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

      if (!remove) {
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei]
          if (Math.abs(b.pos.z - e.z) > 3.2) continue
          if (Math.hypot(b.pos.x - e.x, b.pos.y - e.y) < e.radius + 0.55) {
            if (b.hitIds.has(e.id)) continue
            b.hitIds.add(e.id)
            e.hp -= b.dmg; e.flashTimer = 0.08
            this.triggerHitMarker(b.pos, false)
            this.spawnBurst(b.pos, "#fde047", 4, 8); sfxEnemyHit()
            if (e.hp <= 0) this.killEnemy(ei)
            if (b.pierce > 0) {
              b.pierce--
              this.spawnBlastRing(b.pos, "#e879f9", 2.4, 0.24)
            } else { remove = true; break }
          }
        }
      }
      if (!remove) {
        for (let hi = this.hazards.length - 1; hi >= 0; hi--) {
          const h = this.hazards[hi]
          if (h.broken || Math.abs(b.pos.z - h.z) > 2.8) continue
          if (Math.hypot(b.pos.x - h.x, b.pos.y - h.y) < 2.2) {
            h.hp -= b.dmg; this.spawnBurst(b.pos, "#fb923c", 3, 6)
            if (h.hp <= 0) {
              h.broken = true; this.score += 140
              this.gainOverdrive(5)
              const hp = new THREE.Vector3(h.x, h.y, h.z)
              this.pushCallout(hp, "BREAK +140", "#fb923c", 1.05, 0.8)
              this.spawnBurst(hp, "#fb923c", 16, 15)
              this.spawnArmorShards(hp, "#1e293b", "#fb7185", 5)
              sfxEnemyExplode(false)
              this.scene.remove(h.group); disposeObjectTree(h.group); this.hazards.splice(hi, 1)
            }
            if (b.pierce > 0) b.pierce--; else { remove = true; break }
          }
        }
      }
      if (!remove && this.boss && Math.abs(b.pos.z - (this.boss.z + 3.0)) < 5.5) {
        const inCore = Math.hypot(b.pos.x - this.boss.x, b.pos.y - this.boss.y) < 3.6
        const inHull = Math.abs(b.pos.x - this.boss.x) < 10.6 && Math.abs(b.pos.y - this.boss.y) < 3.0
        if (inCore || inHull) {
          const bid = this.nextBulletId++
          if (!b.hitIds.has(bid)) {
            b.hitIds.add(bid)
            this.damageBoss(inCore ? b.dmg * 1.25 : b.dmg * 0.85)
            this.triggerHitMarker(b.pos, inCore)
            if (inCore) {
              this.crits += 1
              sfxCritHit()
              if (this.critPopupCd <= 0) {
                this.critPopupCd = 0.28
                this.pushCallout(b.pos, "CRIT", "#fde047", 1.08, 0.55)
              }
            } else {
              sfxEnemyHit()
            }
            this.spawnBurst(b.pos, inCore ? "#fffbeb" : "#fb923c", 3, 8)
          }
          remove = true
        }
      }
      if (remove) { this.scene.remove(b.mesh); this.playerBullets.splice(i, 1) }
    }
  }

  private stepEnemies(dt: number, sceneName: string): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      const arch = ENEMY_ARCHETYPES[e.kind]
      e.age += dt
      if (e.flashTimer > 0) {
        e.flashTimer -= dt; e.hullMat.emissive.set("#ffffff"); e.hullMat.emissiveIntensity = 1.35
      } else if (e.fireCd > 0 && e.fireCd < 0.36 && e.z > -48 && e.z < -12 && e.age < e.stayTime) {
        // 开火前蓄力预警脉冲，提升弹幕可读性与闪避爽感
        const charge = 1 - e.fireCd / 0.36
        e.hullMat.emissive.copy(this.ebMats[arch.bulletStyle].color)
        e.hullMat.emissiveIntensity = 0.16 + charge * 0.52
      } else e.hullMat.emissiveIntensity = 0

      if (e.age < e.stayTime) {
        const swayX = e.targetX + Math.sin(e.age * arch.swayFreq + e.phase) * arch.swayX
        const swayY = e.targetY + Math.cos(e.age * (arch.swayFreq * 0.72) + e.phase) * arch.swayY
        e.x = THREE.MathUtils.lerp(e.x, swayX, dt * 2.5)
        e.y = THREE.MathUtils.lerp(e.y, swayY, dt * 2.5)
        e.z = THREE.MathUtils.lerp(e.z, e.targetZ, dt * 2.2)
      } else {
        e.z += dt * 44
        e.x += (e.targetX >= 0 ? 1 : -1) * dt * 8
      }
      e.group.position.set(e.x, e.y, e.z)
      e.group.rotation.z = Math.sin(e.age * arch.swayFreq + e.phase) * (e.kind === "viper" || e.kind === "lancer" ? 0.42 : 0.2)
      if (e.turret) e.turret.rotation.y = Math.atan2(this.px - e.x, 0 - e.z) * 0.5
      if (e.spinner) e.spinner.rotation.z += dt * 2.1
      if (e.hpBarFill) e.hpBarFill.scale.x = Math.max(0.01, e.hp / e.maxHp)

      e.fireCd -= dt
      if (e.fireCd <= 0 && e.z > -48 && e.z < -12 && e.age < e.stayTime) {
        const origin = new THREE.Vector3(e.x, e.y, e.z + 1.4)
        const toPlayer = new THREE.Vector3(this.px - e.x, this.py - e.y, 0 - e.z).normalize()
        const spd = arch.bulletSpeed + this.stage * 1.4
        if (e.kind === "gunship") {
          for (const ang of [-0.16, 0, 0.16]) this.spawnEnemyBullet(origin, toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang), spd, arch.bulletStyle)
        } else if (e.kind === "weaver") {
          for (let k = 0; k < 4; k++) {
            const ang = e.age * 1.1 + (k / 4) * Math.PI * 2
            this.spawnEnemyBullet(origin, new THREE.Vector3(Math.cos(ang) * 0.3, Math.sin(ang) * 0.22, 1).normalize(), spd, arch.bulletStyle)
          }
        } else if (e.kind === "bomber") {
          // 轰炸机发射一枚会在中途分裂的熔核母弹！
          this.spawnEnemyBullet(origin, toPlayer, spd, "ember", true)
        } else if (e.kind === "lancer") {
          // 猎机发射双发高速电弧光矛
          for (const ox of [-1.1, 1.1]) {
            this.spawnEnemyBullet(origin.clone().add(new THREE.Vector3(ox, 0, 0)), toPlayer, spd, "arc")
          }
        } else {
          this.spawnEnemyBullet(origin, toPlayer, spd, arch.bulletStyle)
        }
        e.fireCd = Math.max(1.3, arch.fireInterval - this.stage * 0.1)
      }

      if (Math.abs(e.z) < 2.2 && Math.hypot(e.x - this.px, e.y - this.py) < e.radius + 1.1) {
        this.killEnemy(i)
        if (this.hitPlayer(sceneName)) return
        continue
      }
      if (e.z > 20) { this.scene.remove(e.group); disposeObjectTree(e.group); this.enemies.splice(i, 1) }
    }
  }

  private stepBoss(dt: number): void {
    const b = this.boss
    if (!b) return
    b.age += dt
    b.z = THREE.MathUtils.lerp(b.z, -31, dt * (b.age < 2.2 ? 1.65 : 1.2))
    const ws = b.phase === 2 ? 0.95 : 0.62
    b.x = THREE.MathUtils.lerp(b.x, Math.sin(b.age * ws) * 5.6, dt * 2.2)
    b.y = THREE.MathUtils.lerp(b.y, 6.4 + Math.cos(b.age * 0.72) * 1.35, dt * (b.age < 2.2 ? 1.85 : 2.2))
    b.rig.group.position.set(b.x, b.y, b.z)
    b.rig.group.rotation.x = b.age < 2.2 ? (1 - b.age / 2.2) * 0.26 : THREE.MathUtils.lerp(b.rig.group.rotation.x, 0, dt * 4)
    b.rig.group.rotation.z = Math.cos(b.age * ws) * 0.08
    b.rig.coreRing1.rotation.z += dt * (b.phase === 2 ? 3.2 : 1.6)
    b.rig.coreRing2.rotation.y -= dt * (b.phase === 2 ? 2.8 : 1.4)
    if (b.rig.haloRing) b.rig.haloRing.rotation.z += dt * (b.phase === 2 ? 0.85 : 0.35)
    b.rig.turretL.lookAt(this.px, this.py, 0)
    b.rig.turretR.lookAt(this.px, this.py, 0)
    const cs = 6.2 + Math.sin(this.time * 6) * 0.8 + (b.phase === 2 ? 1.4 : 0)
    b.rig.coreHalo.scale.set(cs, cs, 1)

    if (b.flashTimer > 0) {
      b.flashTimer -= dt
      for (const m of b.rig.hitFlashMats) { m.emissive.set("#fff7ed"); m.emissiveIntensity = 1.1 }
    } else if (b.phase === 2) {
      b.rig.hullMat.emissive.set("#f97316")
      b.rig.hullMat.emissiveIntensity = 0.55 + Math.sin(this.time * 9) * 0.22
      b.rig.hitFlashMats[1].emissive.set("#ef4444")
      b.rig.hitFlashMats[1].emissiveIntensity = 0.35 + Math.sin(this.time * 12) * 0.15
      this.bossSparkCd -= dt
      if (this.bossSparkCd <= 0) {
        this.bossSparkCd = 0.26
        const side = Math.random() < 0.5 ? -1 : 1
        const dp = new THREE.Vector3(b.x + side * (2.5 + Math.random() * 5), b.y + 0.6, b.z + (Math.random() - 0.5) * 3)
        this.spawnBurst(dp, "#fb923c", 4, 8)
        if (Math.random() < 0.35) this.spawnArmorShards(dp, b.rig.hullMat.color.getStyle(), "#f97316", 1)
      }
    } else {
      b.rig.hullMat.emissive.set(b.baseGlowHex)
      b.rig.hullMat.emissiveIntensity = 0.65
      b.rig.hitFlashMats[1].emissive.set("#000000")
      b.rig.hitFlashMats[1].emissiveIntensity = 0
    }

    if (b.z > -42) {
      const bs = b.bulletStyle
      const p2 = b.phase === 2

      // 1. 双侧副炮（按 BOSS 型号定制弹道与弹种）
      b.turretCd -= dt
      if (b.turretCd <= 0) {
        for (const side of [-5.8, 5.8]) {
          const orig = new THREE.Vector3(b.x + side, b.y - 0.15, b.z + 3.4)
          const base = new THREE.Vector3(this.px - orig.x, this.py - orig.y, 0 - orig.z).normalize()
          if (b.archetype === "carrier") {
            // 双体空母：高速双联霓虹针弹连射
            this.spawnEnemyBullet(orig, base, 33 + this.stage * 1.4, "needle")
            this.spawnEnemyBullet(orig.clone().add(new THREE.Vector3(0, 0.45, 0)), base, 30 + this.stage * 1.4, "needle")
          } else if (b.archetype === "fortress") {
            // 熔穹要塞：双发分裂熔核母弹
            this.spawnEnemyBullet(orig, base, 22 + this.stage * 1.2, "ember", true)
          } else {
            this.spawnEnemyBullet(orig, base, 27 + this.stage * 1.5, bs)
          }
        }
        b.turretCd = p2 ? 1.05 : 1.55
      }

      // 2. 中央扇形/环形招牌弹幕
      b.spreadCd -= dt
      if (b.spreadCd <= 0) {
        const orig = new THREE.Vector3(b.x, b.y - 0.1, b.z + 4.6)
        const base = new THREE.Vector3(this.px - orig.x, this.py - orig.y, 0 - orig.z).normalize()
        if (b.archetype === "sovereign") {
          // 恒星主宰：日冕环形耀斑新星！
          const cnt = p2 ? 10 : 7
          for (let i = 0; i < cnt; i++) {
            const ang = (i / cnt) * Math.PI * 2 + b.age * 0.4
            this.spawnEnemyBullet(orig, new THREE.Vector3(Math.cos(ang) * 0.36, Math.sin(ang) * 0.25, 1).normalize(), 24 + this.stage * 1.3, "solar")
          }
        } else if (b.archetype === "leviathan") {
          // 沧澜母舰：交替闪电光矛墙
          const cnt = p2 ? 8 : 6
          for (let i = 0; i < cnt; i++) {
            const f = (i / (cnt - 1)) * 2 - 1
            this.spawnEnemyBullet(orig, base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), f * 0.48), 26 + this.stage * 1.4, "arc")
          }
        } else {
          const cnt = p2 ? 7 : 5
          for (let i = 0; i < cnt; i++) {
            this.spawnEnemyBullet(orig, base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ((i / (cnt - 1)) * 2 - 1) * 0.42), 24 + this.stage * 1.4, bs)
          }
        }
        b.spreadCd = p2 ? 2.1 : 2.8
      }

      // 3. 二阶段狂暴螺旋弹幕 + 战区专属护卫机
      if (p2) {
        b.spiralCd -= dt
        if (b.spiralCd <= 0) {
          const orig = new THREE.Vector3(b.x, b.y - 0.1, b.z + 4.8)
          const arms = b.archetype === "leviathan" || b.archetype === "sovereign" ? 3 : 2
          for (let k = 0; k < arms; k++) {
            const ang = b.spiralAngle + (k / arms) * Math.PI * 2
            this.spawnEnemyBullet(orig, new THREE.Vector3(Math.cos(ang) * 0.34, Math.sin(ang) * 0.24, 1).normalize(), 25 + this.stage * 1.4, bs)
          }
          b.spiralAngle += 0.52; b.spiralCd = 0.32
        }
        b.escortCd -= dt
        if (b.escortCd <= 0 && this.enemies.length < 3) {
          const { cfg } = resolveStageConfig(this.stage)
          const ek = cfg.lightPool[Math.floor(Math.random() * cfg.lightPool.length)]
          this.spawnLightSquad(ek, 2, (Math.random() - 0.5) * 8, 5.2)
          b.escortCd = 11.2
        }
      }
    }
  }

  private stepEnemyBullets(dt: number, sceneName: string): boolean {
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i]
      eb.life -= dt; eb.pos.addScaledVector(eb.vel, dt); eb.group.position.copy(eb.pos)
      if (eb.style === "arc" || eb.style === "solar") eb.group.rotation.z += dt * 4.5
      if (eb.style !== "needle") eb.group.scale.setScalar(1.0 + Math.sin(this.time * 18 + i) * 0.1)

      // 熔核母弹中程分裂成 3 枚小爆裂弹！
      if (eb.splitPending && eb.pos.z > -15) {
        eb.splitPending = false
        const base = eb.vel.clone().normalize()
        const spd = eb.vel.length() * 1.12
        for (const ang of [-0.24, 0, 0.24]) {
          this.spawnEnemyBullet(eb.pos, base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang), spd, "ember", false)
        }
        this.spawnBurst(eb.pos, "#f97316", 8, 10)
        this.spawnBlastRing(eb.pos, "#f97316", 3.6, 0.34)
        this.scene.remove(eb.group)
        this.enemyBullets.splice(i, 1)
        continue
      }

      if (Math.abs(eb.pos.z) < 1.65) {
        const d = Math.hypot(eb.pos.x - this.px, eb.pos.y - this.py)
        if (d < 1.18) { this.scene.remove(eb.group); this.enemyBullets.splice(i, 1); if (this.hitPlayer(sceneName)) return true; continue }
        else if (!eb.grazed && d < 2.35) {
          eb.grazed = true
          this.grazes += 1
          this.score += 45
          this.grazeFlash = 0.85
          this.gainOverdrive(4.5)
          this.pushCallout(eb.pos, "GRAZE +45", "#7dd3fc", 0.9, 0.6)
          this.spawnBurst(eb.pos.clone(), "#7dd3fc", 6, 9)
          sfxGraze()
        }
      }
      if (eb.life <= 0 || eb.pos.z > 14) { this.scene.remove(eb.group); this.enemyBullets.splice(i, 1) }
    }
    return false
  }

  private stepPickups(dt: number, moveZ: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]
      pk.z += moveZ * 0.48; pk.core.rotation.y += dt * 2.6; pk.ring.rotation.x += dt * 2.0; pk.ring2.rotation.y -= dt * 2.4
      if (Math.hypot(pk.x - this.px, pk.y - this.py, pk.z) < 10.5) {
        pk.x = THREE.MathUtils.lerp(pk.x, this.px, dt * 7.2)
        pk.y = THREE.MathUtils.lerp(pk.y, this.py, dt * 7.2)
        pk.z = THREE.MathUtils.lerp(pk.z, 0, dt * 7.2)
      }
      pk.group.position.set(pk.x, pk.y + Math.sin(this.time * 4 + pk.phase) * 0.25, pk.z)
      if (Math.abs(pk.z) < 2.3 && Math.hypot(pk.x - this.px, pk.y - this.py) < 2.8) {
        if (pk.kind === "power") {
          if (this.weaponLevel < 4) { this.weaponLevel += 1; this.showToast(`火力升级 Lv.${this.weaponLevel}！`) }
          else { this.score += 450; this.showToast("满级火力 · +450 分") }
          this.gainOverdrive(12)
        } else if (pk.kind === "shield") {
          if (this.shield < this.maxShield) { this.shield += 1; this.showToast("护盾已修复 +1") }
          else { this.score += 400; this.showToast("护盾满格 · +400 分") }
        } else if (pk.kind === "weapon" && pk.weaponId) {
          this.weapon = pk.weaponId; this.weaponLevel = Math.min(4, Math.max(this.weaponLevel, 2)); this.score += 200
          this.showToast(`切换武器：${WEAPON_SPECS[pk.weaponId].name}`)
        }
        this.spawnBurst(new THREE.Vector3(this.px, this.py, 0), "#fde047", 12, 10); sfxPowerup()
        this.scene.remove(pk.group); disposeObjectTree(pk.group); this.pickups.splice(i, 1); this.emitSnapshot(true)
        continue
      }
      if (pk.z > 16) { this.scene.remove(pk.group); disposeObjectTree(pk.group); this.pickups.splice(i, 1) }
    }
  }

  private stepWorldObjects(dt: number, moveZ: number, sceneName: string): boolean {
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]
      g.z += moveZ; g.group.position.z = g.z; g.group.rotation.z += dt * 0.36; g.chevronGroup.rotation.z -= dt * 1.4
      g.portalUniforms.uTime.value = this.time
      if (g.passed && g.passedAnim < 1) { g.passedAnim = Math.min(1, g.passedAnim + dt * 3.5); g.portalUniforms.uPassed.value = g.passedAnim }
      if (!g.passed && Math.abs(g.z) < 2.2 && Math.hypot(g.x - this.px, g.y - this.py) < 3.65) {
        g.passed = true; this.rings += 1; this.combo += 1; this.bestCombo = Math.max(this.bestCombo, this.combo)
        this.rapidTimer = 3.5; this.gainOverdrive(15)
        this.score += 180 * Math.min(8, this.combo); this.waveTimer = 0.36
        g.innerMat.emissive.set("#34d399"); g.innerMat.color.set("#a7f3d0"); g.portalUniforms.uColor.value.set("#34d399")
        this.pushCallout(new THREE.Vector3(g.x, g.y + 1.4, -2), `RING ×${this.combo}`, "#34d399", 1.15, 0.85)
        this.spawnBurst(new THREE.Vector3(g.x, g.y, 0), "#7dd3fc", 16, 14); sfxRing(this.combo)
        this.showToast("星环充能 · 射速激增！", 1.25)
      }
      if (g.z > 18) { this.scene.remove(g.group); disposeObjectTree(g.group); this.gates.splice(i, 1) }
    }
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i]
      c.z += moveZ; c.group.position.z = c.z; c.group.position.y = c.y + Math.sin(this.time * 3.5 + c.phase) * 0.35
      c.gem.rotation.y += dt * 2.5; c.ring.rotation.y -= dt * 1.9; c.ring.rotation.z += dt * 1.2
      if (!c.collected && Math.abs(c.z) < 2.1 && Math.hypot(c.x - this.px, c.y - this.py) < 2.6) {
        c.collected = true; c.group.visible = false; this.score += 75 * Math.max(1, Math.min(8, this.combo))
        this.gainOverdrive(6)
        this.spawnBurst(new THREE.Vector3(c.x, c.y, 0), "#fde047", 10, 10); sfxCrystal()
      }
      if (c.z > 16) { this.scene.remove(c.group); disposeObjectTree(c.group); this.crystals.splice(i, 1) }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]
      h.z += moveZ; h.group.position.z = h.z; h.coreUniforms.uTime.value = this.time
      h.r1.rotation.y += dt * 1.8; h.r1.rotation.x += dt * 0.65; h.r2.rotation.z -= dt * 2.4
      if (!h.broken && !h.hit && Math.abs(h.z) < 2.25 && Math.hypot(h.x - this.px, h.y - this.py) < 2.3) {
        if (this.empTimer > 0) { h.broken = true; h.group.visible = false; this.score += 200; this.spawnBurst(new THREE.Vector3(h.x, h.y, 0), "#fb923c", 20, 16); sfxSmash() }
        else { h.hit = true; h.group.visible = false; if (this.hitPlayer(sceneName)) return true }
      }
      if (h.z > 16) { this.scene.remove(h.group); disposeObjectTree(h.group); this.hazards.splice(i, 1) }
    }
    return false
  }

  private stepProps(dt: number, spd: number, sceneCfg: SceneConfig): void {
    for (const pr of this.props) {
      pr.z += spd * dt
      if (pr.z > 36) {
        pr.z -= 260
        const side = Math.random() < 0.5 ? -1 : 1
        pr.baseY = -4.0 + Math.random() * 13.0
        const x = side * (28 + Math.random() * 32)
        if (pr.sceneId !== sceneCfg.id) {
          this.scene.remove(pr.rig.group)
          disposeObjectTree(pr.rig.group)
          const kind = pickSceneProp(sceneCfg)
          pr.rig = createScenePropMesh(kind, this.textures, pr.scale, pr.seed, sceneCfg.accentGlow)
          pr.sceneId = sceneCfg.id
          this.scene.add(pr.rig.group)
        }
        pr.rig.group.position.x = x
      }
      pr.rig.group.position.z = pr.z
      pr.rig.group.position.y = pr.baseY + Math.sin(this.time * 0.7 + pr.phase) * 0.85
      pr.rig.beaconCrystal.rotation.y += dt * 1.8
      for (let i = 0; i < pr.rig.satellites.length; i++) {
        pr.rig.satellites[i].rotation.y += dt * (0.42 + i * 0.16)
      }
    }
  }

  private stepWind(dt: number, spd: number): void {
    const attr = this.windLines.geometry.getAttribute("position") as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const sb = this.empTimer > 0 ? 2.2 : 1.0
    ;(this.windLines.material as THREE.LineBasicMaterial).opacity = this.empTimer > 0 ? 0.58 : 0.28
    for (let i = 0; i < this.windSpeeds.length; i++) {
      const vi = i * 6
      arr[vi + 2] += spd * this.windSpeeds[i] * dt * 1.6
      arr[vi + 5] = arr[vi + 2] + this.windLengths[i] * sb
      if (arr[vi + 2] > 20) {
        const wx = (Math.random() - 0.5) * 46, wy = 0.6 + Math.random() * 17.5, wz = -130 - Math.random() * 30
        arr[vi] = wx; arr[vi + 1] = wy; arr[vi + 2] = wz
        arr[vi + 3] = wx; arr[vi + 4] = wy; arr[vi + 5] = wz + this.windLengths[i] * sb
      }
    }
    attr.needsUpdate = true
  }

  private stepMotes(dt: number, spd: number): void {
    const attr = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    for (let i = 0; i < this.moteVel.length; i++) {
      arr[i * 3 + 1] += Math.sin(this.time * 1.2 + i) * dt * 0.45
      arr[i * 3 + 2] += spd * this.moteVel[i] * dt
      if (arr[i * 3 + 2] > 18) {
        arr[i * 3] = (Math.random() - 0.5) * 58
        arr[i * 3 + 1] = -2 + Math.random() * 22
        arr[i * 3 + 2] = -110 - Math.random() * 20
      }
    }
    attr.needsUpdate = true
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      if (p.life <= 0) { this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose(); this.particles.splice(i, 1); continue }
      p.mesh.position.addScaledVector(p.vel, dt)
      p.vel.multiplyScalar(0.95)
      const a = p.life / p.maxLife
      p.mesh.scale.setScalar(0.4 + a * 0.9)
      ;(p.mesh.material as THREE.MeshBasicMaterial).opacity = a
    }
    for (let i = this.blastRings.length - 1; i >= 0; i--) {
      const r = this.blastRings[i]
      r.life -= dt
      if (r.life <= 0) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); this.blastRings.splice(i, 1); continue }
      const p = 1 - r.life / r.maxLife
      r.mesh.scale.setScalar(0.6 + p * r.maxScale)
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (1 - p) * 0.9
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]
      d.life -= dt
      if (d.life <= 0) { this.scene.remove(d.mesh); (d.mesh.material as THREE.Material).dispose(); this.debris.splice(i, 1); continue }
      d.vel.y -= dt * 16.5
      d.mesh.position.addScaledVector(d.vel, dt)
      d.mesh.rotation.x += d.rotVel.x * dt
      d.mesh.rotation.y += d.rotVel.y * dt
      d.mesh.rotation.z += d.rotVel.z * dt
      ;(d.mesh.material as THREE.MeshStandardMaterial).opacity = Math.min(1, (d.life / d.maxLife) * 1.45)
    }
  }

  private emitSnapshot(force: boolean, sceneName?: string): void {
    if (!force && this.time - this.lastSnapAt < 0.08) return
    this.lastSnapAt = this.time
    const { cfg, scene, displayTitle } = resolveStageConfig(this.stage)
    this.onSnapshot({
      phase: this.phase,
      craftId: this.craftId,
      biomeName: sceneName ?? scene.name,
      stageTitle: displayTitle,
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
      waveProgress: this.boss ? 1 : Math.min(1, this.stageWaveTime / cfg.waveDuration),
      sectorBanner: this.sectorBannerTimer > 0 ? this.sectorBannerText : "",
      toast: this.toastTimer > 0 ? this.toastText : "",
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
    stopSkyBgm()
    this.hudOverlay?.clear()
    this.hudOverlay = null
    cancelAnimationFrame(this.rafId)
    this.ro.disconnect()
    window.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("keyup", this.onKeyUp)
    this.clearDynamicEntities()
    for (const pr of this.props) { this.scene.remove(pr.rig.group); disposeObjectTree(pr.rig.group) }
    this.props = []
    disposeObjectTree(this.glider.root)
    disposeObjectTree(this.reticle.group)
    disposeObjectTree(this.skyDome.mesh)
    disposeObjectTree(this.orbitalPlanet.group)
    disposeObjectTree(this.cloudOcean.mesh)
    disposeObjectTree(this.shockwaveRing)
    disposeObjectTree(this.empDome)
    this.boltGeo.dispose(); this.railGeo.dispose()
    Object.values(this.bulletMats).forEach((m) => m.dispose())
    this.ebCoreGeo.dispose(); this.ebCoreMat.dispose()
    this.ebShellGeo.dispose(); this.ebNeedleGeo.dispose()
    this.ebArcGeo.dispose(); this.ebSolarRingGeo.dispose()
    Object.values(this.ebMats).forEach((m) => m.dispose())
    this.windLines.geometry.dispose(); (this.windLines.material as THREE.Material).dispose()
    this.motes.geometry.dispose(); this.moteMat.dispose()
    this.trailL.dispose(); this.trailR.dispose()
    this.envRT.dispose(); this.pmrem.dispose()
    this.textures.dispose(); this.burstGeo.dispose(); this.blastRingGeo.dispose(); this.debrisGeo.dispose()
    this.bloomPass?.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) this.container.removeChild(this.renderer.domElement)
  }
}
