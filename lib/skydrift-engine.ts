// 《星海巡航》Three.js 核心实时 3D 竞速引擎
// 包含：PMREM 环境反射烘焙、三套电影级天色无缝过渡、FBM 翻涌云海、流线飞艇操控与 Banking 侧滚、
// 翼尖速度流光粒子、穿环音爆冲击波、氮气冲刺 FOV 拉宽推背感、碰撞震屏与零 GC 泄漏资源清理。

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  CRAFT_SPECS,
  FLIGHT_BOUNDS,
  SKY_BIOMES,
  type CraftId,
  type GamePhase,
  type SkyFinishSummary,
  type SkySnapshot,
} from "./skydrift-types"
import {
  createBrushedMetalTexture,
  createCloudOcean,
  createCrystalMesh,
  createFloatingIslandMesh,
  createGateMesh,
  createGliderMesh,
  createHazardMesh,
  createSkyDome,
} from "./skydrift-meshes"
import {
  sfxBoost,
  sfxCrash,
  sfxCrystal,
  sfxGameOver,
  sfxLaunch,
  sfxRing,
  sfxSmash,
} from "./skydrift-audio"

interface GateItem {
  group: THREE.Group
  innerMat: THREE.MeshStandardMaterial
  portalMat: THREE.MeshBasicMaterial
  passed: boolean
  z: number
  x: number
  y: number
}

interface CrystalItem {
  group: THREE.Group
  gem: THREE.Mesh
  ring: THREE.Mesh
  collected: boolean
  z: number
  x: number
  y: number
  phase: number
}

interface HazardItem {
  group: THREE.Group
  r1: THREE.Mesh
  r2: THREE.Mesh
  broken: boolean
  hit: boolean
  z: number
  x: number
  y: number
}

interface BurstParticle {
  mesh: THREE.Mesh
  vel: THREE.Vector3
  life: number
  maxLife: number
}

interface IslandItem {
  group: THREE.Group
  z: number
  baseY: number
  phase: number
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
  private bumpTex: THREE.CanvasTexture

  private skyDome: ReturnType<typeof createSkyDome>
  private cloudOcean: ReturnType<typeof createCloudOcean>
  private glider: ReturnType<typeof createGliderMesh>

  private gates: GateItem[] = []
  private crystals: CrystalItem[] = []
  private hazards: HazardItem[] = []
  private islands: IslandItem[] = []
  private particles: BurstParticle[] = []
  private windPoints: THREE.Points
  private windVel: Float32Array
  private burstGeo = new THREE.SphereGeometry(0.18, 8, 8)
  private shockwaveRing: THREE.Mesh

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
  private speed = 34 // 世界单位/秒
  private speedOffset = 0
  private distance = 0
  private score = 0
  private combo = 0
  private bestCombo = 0
  private rings = 0
  private shield = 3
  private maxShield = 3
  private boost = 40 // 开局自带 40% 氮气供体验冲刺！
  private boosting = false
  private invulnTimer = 0
  private shake = 0
  private waveTimer = 0
  private spawnZCursor = -75
  private lastSnapAt = 0

  // 输入状态
  private keys = new Set<string>()
  private pointerTarget: { x: number; y: number } | null = null
  private pointerActive = false

  private onSnapshot: (s: SkySnapshot) => void
  private onFinish: (sum: SkyFinishSummary) => void
  private ro: ResizeObserver

  // 天色插值缓存
  private cZenith = new THREE.Color()
  private cHorizon = new THREE.Color()
  private cSun = new THREE.Color()
  private cFog = new THREE.Color()
  private cCloudTop = new THREE.Color()
  private cCloudBot = new THREE.Color()
  private cCloudRim = new THREE.Color()
  private cAmbient = new THREE.Color()
  private cKey = new THREE.Color()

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
    this.renderer.toneMappingExposure = 1.12
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(this.renderer.domElement)

    // 2. 场景与大气指数雾
    this.scene = new THREE.Scene()
    this.fog = new THREE.FogExp2(SKY_BIOMES[0].fogColor, 0.0052)
    this.scene.fog = this.fog

    // 3. 相机
    const w = Math.max(240, container.clientWidth)
    const h = Math.max(180, container.clientHeight)
    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.5, 420)
    this.renderer.setSize(w, h)

    // 4. PMREM 物理环境反射贴图（让飞艇玻璃座舱和金属蒙皮呈现真实反射！）
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04)
    this.scene.environment = this.envRT.texture

    // 5. 三点电影光照（天空半球光 + 暖阳主光 + 逆光冷轮廓）
    this.hemiLight = new THREE.HemisphereLight(SKY_BIOMES[0].ambientColor, "#546e8f", 0.95)
    this.scene.add(this.hemiLight)

    this.keyLight = new THREE.DirectionalLight(SKY_BIOMES[0].keyLightColor, 2.35)
    this.keyLight.position.set(18, 32, -20)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(1024, 1024)
    this.keyLight.shadow.camera.near = 2
    this.keyLight.shadow.camera.far = 90
    this.keyLight.shadow.camera.left = -22
    this.keyLight.shadow.camera.right = 22
    this.keyLight.shadow.camera.top = 20
    this.keyLight.shadow.camera.bottom = -20
    this.scene.add(this.keyLight)

    this.rimLight = new THREE.DirectionalLight("#7dd3fc", 0.95)
    this.rimLight.position.set(-14, 10, 26)
    this.scene.add(this.rimLight)

    // 6. 天空穹顶 + 翻涌云海 + 拉丝金属贴图 + 飞艇
    this.skyDome = createSkyDome()
    this.scene.add(this.skyDome.mesh)

    this.cloudOcean = createCloudOcean()
    this.scene.add(this.cloudOcean.mesh)

    this.bumpTex = createBrushedMetalTexture()
    this.glider = createGliderMesh(CRAFT_SPECS[this.craftId], this.bumpTex)
    this.glider.root.position.set(0, this.py, 0)
    this.scene.add(this.glider.root)

    // 7. 穿环音爆扩散环（挂在飞艇周身）
    this.shockwaveRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.09, 10, 40),
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.scene.add(this.shockwaveRing)

    // 8. 高空疾风流光粒子（强化高速飞行推背感）
    const windCount = 130
    const windPos = new Float32Array(windCount * 3)
    this.windVel = new Float32Array(windCount)
    for (let i = 0; i < windCount; i++) {
      windPos[i * 3] = (Math.random() - 0.5) * 44
      windPos[i * 3 + 1] = 0.5 + Math.random() * 18
      windPos[i * 3 + 2] = -Math.random() * 140
      this.windVel[i] = 0.8 + Math.random() * 0.65
    }
    const windGeo = new THREE.BufferGeometry()
    windGeo.setAttribute("position", new THREE.BufferAttribute(windPos, 3))
    this.windPoints = new THREE.Points(
      windGeo,
      new THREE.PointsMaterial({
        color: "#ffffff",
        size: 0.24,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.scene.add(this.windPoints)

    // 9. 初始化远景流线浮空岛屿
    this.initIslands()

    // 10. 绑定事件与自适应尺寸
    this.ro = new ResizeObserver(() => this.handleResize())
    this.ro.observe(container)
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)

    this.applyBiome(0)
    this.emitSnapshot(true)

    this.lastNow = performance.now()
    this.loop(this.lastNow)
  }

  private initIslands(): void {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const scale = 0.9 + Math.random() * 1.4
      const mesh = createFloatingIslandMesh(scale)
      const x = side * (22 + Math.random() * 34)
      const y = -5 + Math.random() * 14
      const z = -25 - i * 32
      mesh.position.set(x, y, z)
      this.scene.add(mesh)
      this.islands.push({ group: mesh, z, baseY: y, phase: Math.random() * Math.PI * 2 })
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault()
    }
    this.keys.add(k)
    if (k === " " || k === "shift") {
      if (this.phase === "playing") this.triggerBoost()
    } else if (k === "p" || k === "escape") {
      if (this.phase === "playing" || this.phase === "paused") this.togglePause()
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase())
  }

  /** 供触控拖拽或鼠标滑动直接控制飞艇目标坐标（nx/ny ∈ [-1, 1]） */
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
    this.glider = createGliderMesh(CRAFT_SPECS[id], this.bumpTex)
    this.glider.root.position.set(this.px, this.py, 0)
    this.scene.add(this.glider.root)
    this.emitSnapshot(true)
  }

  public triggerBoost(): void {
    if (this.phase !== "playing" || this.boosting) return
    if (this.boost < 28) return
    this.boosting = true
    sfxBoost()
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
    this.maxShield = spec.maxShield
    this.shield = spec.maxShield
    this.boost = 45
    this.boosting = false
    this.invulnTimer = 0
    this.shake = 0
    this.waveTimer = 0
    this.spawnZCursor = -72
    this.phase = "playing"

    // 预生成前 4 组航道元素，开局眼前立刻有壮观的星环和光晶！
    for (let i = 0; i < 4; i++) {
      this.spawnPattern(this.spawnZCursor, i === 0)
      this.spawnZCursor -= 36
    }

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
    this.boosting = false
    this.emitSnapshot(true)
  }

  private clearDynamicEntities(): void {
    for (const g of this.gates) this.scene.remove(g.group)
    for (const c of this.crystals) this.scene.remove(c.group)
    for (const h of this.hazards) this.scene.remove(h.group)
    for (const p of this.particles) this.scene.remove(p.mesh)
    this.gates = []
    this.crystals = []
    this.hazards = []
    this.particles = []
  }

  /** 生成一组富有节奏感的星环 + 光晶引导弧线 + 障碍浮标 */
  private spawnPattern(z: number, isStarter = false): void {
    const gateX = isStarter ? 0 : (Math.random() - 0.5) * 14
    const gateY = isStarter ? 5.6 : 3.8 + Math.random() * 5.2

    // 1. 主能量星环
    const gm = createGateMesh()
    gm.group.position.set(gateX, gateY, z)
    this.scene.add(gm.group)
    this.gates.push({ ...gm, passed: false, z, x: gateX, y: gateY })

    // 2. 星环前方引路星辉光晶（形成视觉引导线）
    for (let i = 0; i < 3; i++) {
      const cm = createCrystalMesh()
      const cx = gateX + Math.sin(i * 0.9) * (isStarter ? 0 : 0.4)
      const cy = gateY + (i - 1) * 0.15
      const cz = z + 10 + i * 4.5
      cm.group.position.set(cx, cy, cz)
      this.scene.add(cm.group)
      this.crystals.push({ ...cm, collected: false, z: cz, x: cx, y: cy, phase: Math.random() * 6.28 })
    }

    if (isStarter) return

    // 3. 根据里程递增障碍密度（保证与星环口留足安全空间！）
    const diff = Math.min(1, this.distance / 3200)
    const hazardCount = 1 + (Math.random() < 0.45 + diff * 0.45 ? 1 : 0) + (diff > 0.45 && Math.random() < 0.45 ? 1 : 0)

    for (let i = 0; i < hazardCount; i++) {
      let hx = (Math.random() - 0.5) * (FLIGHT_BOUNDS.halfW * 1.9)
      let hy = FLIGHT_BOUNDS.minY + 0.8 + Math.random() * (FLIGHT_BOUNDS.maxY - FLIGHT_BOUNDS.minY - 1.6)
      const hz = z - 12 - i * 8 + (Math.random() - 0.5) * 6
      // 确保障碍不堵死星环正中心
      if (Math.hypot(hx - gateX, hy - gateY) < 4.6) {
        hx = gateX > 0 ? gateX - 6.8 : gateX + 6.8
        hx = THREE.MathUtils.clamp(hx, -FLIGHT_BOUNDS.halfW + 1.2, FLIGHT_BOUNDS.halfW - 1.2)
      }
      const hm = createHazardMesh()
      hm.group.position.set(hx, hy, hz)
      this.scene.add(hm.group)
      this.hazards.push({ ...hm, broken: false, hit: false, z: hz, x: hx, y: hy })
    }
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: string, count = 16, speed = 12): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.burstGeo, mat.clone())
      m.position.copy(pos)
      const theta = Math.random() * Math.PI * 2
      const phi = Math.random() * Math.PI
      const spd = (0.4 + Math.random() * 0.75) * speed
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd + this.speed * 0.2,
      )
      this.scene.add(m)
      this.particles.push({ mesh: m, vel, life: 0.45 + Math.random() * 0.25, maxLife: 0.65 })
    }
  }

  /** 根据航行距离平滑插值三大电影级天色 */
  private applyBiome(distMeters: number): string {
    const cycle = distMeters / 650 // 每 650m 丝滑过渡至下一片天域
    const idxA = Math.floor(cycle) % SKY_BIOMES.length
    const idxB = (idxA + 1) % SKY_BIOMES.length
    const f = cycle - Math.floor(cycle)
    const t = THREE.MathUtils.smoothstep(f, 0.55, 1.0)
    const a = SKY_BIOMES[idxA]
    const b = SKY_BIOMES[idxB]

    this.cZenith.set(a.zenith).lerp(new THREE.Color(b.zenith), t)
    this.cHorizon.set(a.horizon).lerp(new THREE.Color(b.horizon), t)
    this.cSun.set(a.sunColor).lerp(new THREE.Color(b.sunColor), t)
    this.cFog.set(a.fogColor).lerp(new THREE.Color(b.fogColor), t)
    this.cCloudTop.set(a.cloudTop).lerp(new THREE.Color(b.cloudTop), t)
    this.cCloudBot.set(a.cloudBot).lerp(new THREE.Color(b.cloudBot), t)
    this.cCloudRim.set(a.cloudRim).lerp(new THREE.Color(b.cloudRim), t)
    this.cAmbient.set(a.ambientColor).lerp(new THREE.Color(b.ambientColor), t)
    this.cKey.set(a.keyLightColor).lerp(new THREE.Color(b.keyLightColor), t)

    this.skyDome.uniforms.uZenith.value.copy(this.cZenith)
    this.skyDome.uniforms.uHorizon.value.copy(this.cHorizon)
    this.skyDome.uniforms.uSunColor.value.copy(this.cSun)
    // 紫霞暮光时渐变浮现高空繁星
    const starA = (idxA === 2 ? 1 - t : idxB === 2 ? t : 0) * 0.85
    this.skyDome.uniforms.uStarAlpha.value = starA

    this.cloudOcean.uniforms.uCloudTop.value.copy(this.cCloudTop)
    this.cloudOcean.uniforms.uCloudBot.value.copy(this.cCloudBot)
    this.cloudOcean.uniforms.uCloudRim.value.copy(this.cCloudRim)
    this.cloudOcean.uniforms.uFogColor.value.copy(this.cFog)

    this.fog.color.copy(this.cFog)
    this.hemiLight.color.copy(this.cAmbient)
    this.keyLight.color.copy(this.cKey)

    return t > 0.5 ? b.name : a.name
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

    // 菜单展示态：电影级缓慢环绕飞行 + 云海滚动
    if (this.phase === "menu" || this.phase === "gameover") {
      this.speedOffset += dt * 18
      this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
      const hoverY = 5.4 + Math.sin(this.time * 1.4) * 0.45
      this.glider.root.position.set(Math.sin(this.time * 0.7) * 0.6, hoverY, 0)
      this.glider.root.rotation.set(
        Math.sin(this.time * 1.1) * 0.05,
        Math.sin(this.time * 0.45) * 0.28,
        Math.cos(this.time * 0.7) * 0.14,
      )
      const camX = Math.sin(this.time * 0.35) * 4.5
      this.camera.position.lerp(new THREE.Vector3(camX, hoverY + 2.6, 10.5), 0.05)
      this.camera.lookAt(0, hoverY + 0.2, -8)
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, 0.05)
      this.camera.updateProjectionMatrix()

      const fl = 0.85 + Math.sin(this.time * 28) * 0.12
      this.glider.flameL.scale.set(1, 1, fl)
      this.glider.flameR.scale.set(1, 1, fl)
      this.stepIslands(dt, 14)
      this.stepWind(dt, 18)
      this.stepParticles(dt)
      return
    }

    // ==================== 正式飞行态 ====================
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt)
    if (this.waveTimer > 0) this.waveTimer = Math.max(0, this.waveTimer - dt)
    this.shake = Math.max(0, this.shake - dt * 2.8)

    // 速度曲线：随航程逐步提升，氮气冲刺额外 +75% 推背感！
    const baseSpeed = Math.min(72, 34 + this.distance * 0.0085)
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt * 36)
      if (this.boost <= 0) this.boosting = false
    } else {
      this.boost = Math.min(100, this.boost + dt * 3.8 * spec.boostRate)
    }

    const targetSpeed = this.boosting ? baseSpeed * 1.72 : baseSpeed
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, dt * 4.2)
    const moveZ = this.speed * dt
    this.speedOffset += moveZ
    this.distance += moveZ * 0.72 // 换算成直观米数
    this.score += moveZ * (this.boosting ? 0.55 : 0.3) * Math.max(1, this.combo * 0.25 + 1)

    this.cloudOcean.uniforms.uSpeedOffset.value = this.speedOffset
    const biomeName = this.applyBiome(this.distance)

    // 飞行操控（键盘 + 触控拖拽无缝融合）
    let ix = 0
    let iy = 0
    if (this.keys.has("arrowleft") || this.keys.has("a")) ix -= 1
    if (this.keys.has("arrowright") || this.keys.has("d")) ix += 1
    if (this.keys.has("arrowup") || this.keys.has("w")) iy += 1
    if (this.keys.has("arrowdown") || this.keys.has("s")) iy -= 1

    const maxSpd = 18.5 * spec.handling
    if (this.pointerActive && this.pointerTarget && ix === 0 && iy === 0) {
      const dx = this.pointerTarget.x - this.px
      const dy = this.pointerTarget.y - this.py
      this.vx = THREE.MathUtils.lerp(this.vx, THREE.MathUtils.clamp(dx * 5.2, -maxSpd, maxSpd), dt * 11)
      this.vy = THREE.MathUtils.lerp(this.vy, THREE.MathUtils.clamp(dy * 5.2, -maxSpd * 0.85, maxSpd * 0.85), dt * 11)
    } else {
      this.vx = THREE.MathUtils.lerp(this.vx, ix * maxSpd, dt * 8.5)
      this.vy = THREE.MathUtils.lerp(this.vy, iy * maxSpd * 0.85, dt * 8.5)
    }

    this.px = THREE.MathUtils.clamp(this.px + this.vx * dt, -FLIGHT_BOUNDS.halfW, FLIGHT_BOUNDS.halfW)
    this.py = THREE.MathUtils.clamp(this.py + this.vy * dt, FLIGHT_BOUNDS.minY, FLIGHT_BOUNDS.maxY)

    // 航空气动侧滚（Banking）与俯仰
    this.bank = THREE.MathUtils.lerp(this.bank, -this.vx * 0.036, dt * 9)
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.vy * 0.028, dt * 9)
    this.glider.root.position.set(this.px, this.py, 0)
    this.glider.root.rotation.set(this.pitch, -this.vx * 0.012, this.bank)

    // 推进尾焰 + 护盾微光反馈
    const flameScale = (this.boosting ? 2.4 : 0.95) + Math.sin(this.time * 36) * 0.18
    this.glider.flameL.scale.set(this.boosting ? 1.35 : 1, this.boosting ? 1.35 : 1, flameScale)
    this.glider.flameR.scale.set(this.boosting ? 1.35 : 1, this.boosting ? 1.35 : 1, flameScale)
    const sm = this.glider.shieldMesh.material as THREE.MeshBasicMaterial
    if (this.boosting) {
      sm.opacity = 0.24 + Math.sin(this.time * 24) * 0.08
    } else if (this.invulnTimer > 0) {
      sm.opacity = Math.sin(this.time * 30) > 0 ? 0.35 : 0.05
    } else {
      sm.opacity = 0
    }

    // 音爆冲击波环
    const wm = this.shockwaveRing.material as THREE.MeshBasicMaterial
    if (this.waveTimer > 0) {
      const p = 1 - this.waveTimer / 0.42
      this.shockwaveRing.position.set(this.px, this.py, -0.5)
      this.shockwaveRing.scale.setScalar(1 + p * 4.5)
      wm.opacity = (1 - p) * 0.72
    } else {
      wm.opacity = 0
    }

    // 动态跟随相机 + 冲刺 FOV 拉宽 + 震屏
    const targetFov = this.boosting ? 76 : 58 + (this.speed - 34) * 0.22
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 4.5)
    this.camera.updateProjectionMatrix()
    const shX = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    const shY = this.shake > 0.02 ? (Math.random() - 0.5) * this.shake : 0
    this.camera.position.lerp(new THREE.Vector3(this.px * 0.52 + shX, this.py + 2.85 + shY, 10.6), dt * 6.5)
    this.camera.lookAt(this.px * 0.3, this.py + 0.35, -18)

    // 动态推进并回收星环 / 光晶 / 障碍
    this.spawnZCursor += moveZ
    while (this.spawnZCursor > -165) {
      this.spawnZCursor -= Math.max(26, 36 - this.distance * 0.002)
      this.spawnPattern(this.spawnZCursor)
    }

    // 星环判定
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]
      g.z += moveZ
      g.group.position.z = g.z
      g.group.rotation.z += dt * 0.5

      if (!g.passed && Math.abs(g.z) < 2.2) {
        const d = Math.hypot(g.x - this.px, g.y - this.py)
        if (d < 3.6) {
          g.passed = true
          this.rings += 1
          this.combo += 1
          this.bestCombo = Math.max(this.bestCombo, this.combo)
          this.boost = Math.min(100, this.boost + 24 * spec.boostRate)
          this.score += 180 * Math.min(8, this.combo)
          this.waveTimer = 0.42
          g.innerMat.emissive.set("#34d399")
          g.portalMat.color.set("#6ee7b7")
          this.spawnBurst(new THREE.Vector3(g.x, g.y, 0), "#7dd3fc", 18, 15)
          sfxRing(this.combo)
        }
      } else if (!g.passed && g.z > 6) {
        g.passed = true
        this.combo = 0
      }

      if (g.z > 18) {
        this.scene.remove(g.group)
        this.gates.splice(i, 1)
      }
    }

    // 光晶判定
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i]
      c.z += moveZ
      c.group.position.z = c.z
      c.group.position.y = c.y + Math.sin(this.time * 3.5 + c.phase) * 0.35
      c.gem.rotation.y += dt * 2.8
      c.ring.rotation.z -= dt * 2.2

      if (!c.collected && Math.abs(c.z) < 2.1 && Math.hypot(c.x - this.px, c.y - this.py) < 2.55) {
        c.collected = true
        c.group.visible = false
        this.score += 75 * Math.max(1, Math.min(8, this.combo))
        this.boost = Math.min(100, this.boost + 8 * spec.boostRate)
        this.spawnBurst(new THREE.Vector3(c.x, c.y, 0), "#fde047", 10, 10)
        sfxCrystal()
      }
      if (c.z > 16) {
        this.scene.remove(c.group)
        this.crystals.splice(i, 1)
      }
    }

    // 障碍浮标判定
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]
      h.z += moveZ
      h.group.position.z = h.z
      h.r1.rotation.y += dt * 1.9
      h.r2.rotation.z -= dt * 2.3

      if (!h.broken && !h.hit && Math.abs(h.z) < 2.2 && Math.hypot(h.x - this.px, h.y - this.py) < 2.3) {
        if (this.boosting) {
          h.broken = true
          h.group.visible = false
          this.score += 220
          this.shake = Math.max(this.shake, 0.45)
          this.spawnBurst(new THREE.Vector3(h.x, h.y, 0), "#fb923c", 22, 18)
          sfxSmash()
        } else if (this.invulnTimer <= 0) {
          h.hit = true
          h.group.visible = false
          this.shield = Math.max(0, this.shield - 1)
          this.combo = 0
          this.invulnTimer = 1.6
          this.shake = 1.15
          this.spawnBurst(new THREE.Vector3(this.px, this.py, 0), "#f43f5e", 26, 16)
          sfxCrash()
          if (this.shield <= 0) {
            this.phase = "gameover"
            sfxGameOver()
            this.emitSnapshot(true, biomeName)
            this.onFinish({
              craftId: this.craftId,
              score: Math.round(this.score),
              distance: Math.round(this.distance),
              bestCombo: this.bestCombo,
              rings: this.rings,
            })
            return
          }
        }
      }

      if (h.z > 16) {
        this.scene.remove(h.group)
        this.hazards.splice(i, 1)
      }
    }

    this.stepIslands(dt, moveZ / Math.max(0.001, dt) * 0.6)
    this.stepWind(dt, moveZ / Math.max(0.001, dt))
    this.stepParticles(dt)

    if (this.time - this.lastSnapAt > 0.1) {
      this.emitSnapshot(false, biomeName)
    }
  }

  private stepIslands(dt: number, spd: number): void {
    for (const isl of this.islands) {
      isl.z += spd * dt
      if (isl.z > 30) {
        isl.z -= 260
        const side = Math.random() < 0.5 ? -1 : 1
        isl.group.position.x = side * (22 + Math.random() * 34)
        isl.baseY = -5 + Math.random() * 14
      }
      isl.group.position.z = isl.z
      isl.group.position.y = isl.baseY + Math.sin(this.time * 0.7 + isl.phase) * 0.9
    }
  }

  private stepWind(dt: number, spd: number): void {
    const attr = this.windPoints.geometry.getAttribute("position") as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    for (let i = 0; i < this.windVel.length; i++) {
      arr[i * 3 + 2] += spd * this.windVel[i] * dt * 1.4
      if (arr[i * 3 + 2] > 18) {
        arr[i * 3] = (Math.random() - 0.5) * 44
        arr[i * 3 + 1] = 0.5 + Math.random() * 18
        arr[i * 3 + 2] = -125 - Math.random() * 30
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

  private emitSnapshot(force: boolean, biomeName = SKY_BIOMES[0].name): void {
    if (!force && this.time - this.lastSnapAt < 0.08) return
    this.lastSnapAt = this.time
    this.onSnapshot({
      phase: this.phase,
      craftId: this.craftId,
      biomeName,
      score: Math.round(this.score),
      distance: Math.round(this.distance),
      speedKmh: Math.round(this.speed * 11.5),
      combo: this.combo,
      bestCombo: this.bestCombo,
      rings: this.rings,
      shield: this.shield,
      maxShield: this.maxShield,
      boost: Math.round(this.boost),
      boosting: this.boosting,
    })
  }

  public dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    this.ro.disconnect()
    window.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("keyup", this.onKeyUp)
    this.clearDynamicEntities()
    this.envRT.dispose()
    this.pmrem.dispose()
    this.bumpTex.dispose()
    this.burstGeo.dispose()
    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
