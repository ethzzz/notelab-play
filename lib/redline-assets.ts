// 《赤线突击》写实高模 3D 资产加载器（GLB 枪械 / Mixamo 骨骼士兵 / Poly Haven CC0 HDRI、PBR 贴图与实扫 3D 道具）
// 所有资源托管在 /play/redline-assets/（由 notelab-play 独立静态服务提供，与 notelab-c 同域零冲突）。

import * as THREE from "three"
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js"
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js"
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js"
import { ENEMY_SPECS, type EnemyKind, type MapId, type WeaponId } from "./redline-types"

const ASSET_BASE = "/play/redline-assets"

export interface WeaponRigInstance {
  group: THREE.Group
  muzzleZ: number
  muzzleY: number
  hipPos: [number, number, number]
  hipRotY: number
  adsPos: [number, number, number]
}

export interface SoldierRigInstance {
  group: THREE.Group
  mixer: THREE.AnimationMixer
  actions: {
    idle: THREE.AnimationAction | null
    walk: THREE.AnimationAction | null
    run: THREE.AnimationAction | null
  }
  activeClip: "idle" | "walk" | "run"
  flashMats: THREE.MeshStandardMaterial[]
  haloRing: THREE.Mesh | null
}

interface PbrTexSet {
  diff: THREE.Texture
  nor: THREE.Texture
  arm: THREE.Texture
}

export class RedlineAssetBundle {
  private gltfLoader = new GLTFLoader()
  private texLoader = new THREE.TextureLoader()
  private rgbeLoader = new RGBELoader()
  private pmrem: THREE.PMREMGenerator

  private weaponProtos: Partial<Record<WeaponId, THREE.Group>> = {}
  private soldierGltf: GLTF | null = null
  private barrierProto: THREE.Group | null = null
  private barrelProto: THREE.Group | null = null
  private crateProto: THREE.Group | null = null
  private ammoBoxProto: THREE.Group | null = null

  private texFloor: PbrTexSet | null = null
  private texWall: PbrTexSet | null = null
  private texSteel: PbrTexSet | null = null

  private hdriCache = new Map<MapId, { env: THREE.Texture; bg: THREE.Texture }>()
  private disposables: Array<{ dispose: () => void }> = []

  // 高写实程序化粒子贴图（径向柔和火球枪口焰 / 弹孔焦痕 / 枪口硝烟 / 柔边丁达尔光柱）
  readonly muzzleFlashTex: THREE.CanvasTexture
  readonly bulletHoleTex: THREE.CanvasTexture
  readonly smokeTex: THREE.CanvasTexture
  readonly godRayTex: THREE.CanvasTexture

  ready = false

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this.pmrem.compileEquirectangularShader()
    this.muzzleFlashTex = this.makeMuzzleFlashTexture()
    this.bulletHoleTex = this.makeBulletHoleTexture()
    this.smokeTex = this.makeSmokeTexture()
    this.godRayTex = this.makeGodRayTexture()
    this.disposables.push(this.muzzleFlashTex, this.bulletHoleTex, this.smokeTex, this.godRayTex)
  }

  async preloadCore(onProgress?: (ratio: number) => void): Promise<void> {
    const tasks: Array<() => Promise<void>> = [
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/weapons/ak47.glb`)
        this.weaponProtos.rifle = g.scene
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/weapons/shotgun.glb`)
        this.weaponProtos.shotgun = g.scene
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/weapons/awp.glb`)
        this.weaponProtos.railgun = g.scene
      },
      async () => {
        this.soldierGltf = await this.loadGltf(`${ASSET_BASE}/chars/soldier.glb`)
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/props/barrier/concrete_road_barrier_02.gltf`)
        this.barrierProto = this.normalizeGroundProp(g.scene)
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/props/barrel/Barrel_01.gltf`)
        this.barrelProto = this.normalizeGroundProp(g.scene)
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/props/crate/old_military_crate.gltf`)
        this.crateProto = this.normalizeGroundProp(g.scene)
      },
      async () => {
        const g = await this.loadGltf(`${ASSET_BASE}/props/ammo_box/ammo_box.gltf`)
        this.ammoBoxProto = this.normalizeGroundProp(g.scene)
      },
      async () => {
        this.texFloor = await this.loadPbrSet("concrete_floor")
      },
      async () => {
        this.texWall = await this.loadPbrSet("concrete_wall")
      },
      async () => {
        this.texSteel = await this.loadPbrSet("corrugated_steel")
      },
      async () => {
        await this.loadMapHdri("atrium")
      },
    ]

    let done = 0
    onProgress?.(0.05)
    await Promise.all(
      tasks.map(async (fn) => {
        try {
          await fn()
        } catch (err) {
          console.warn("[RedlineAssetBundle] asset load warning:", err)
        } finally {
          done += 1
          onProgress?.(done / tasks.length)
        }
      }),
    )
    this.ready = true
  }

  getSoldierGltf(): GLTF | null {
    return this.soldierGltf
  }

  async loadMapHdri(mapId: MapId): Promise<{ env: THREE.Texture; bg: THREE.Texture } | null> {
    const cached = this.hdriCache.get(mapId)
    if (cached) return cached
    const file = mapId === "skybridge" ? "sunset.hdr" : mapId === "vault" ? "vault.hdr" : "warehouse.hdr"
    try {
      const equirect = await this.rgbeLoader.loadAsync(`${ASSET_BASE}/hdri/${file}`)
      equirect.mapping = THREE.EquirectangularReflectionMapping
      const rt = this.pmrem.fromEquirectangular(equirect)
      const entry = { env: rt.texture, bg: equirect }
      this.hdriCache.set(mapId, entry)
      this.disposables.push(equirect, rt)
      return entry
    } catch (err) {
      console.warn(`[RedlineAssetBundle] HDRI load failed (${file}):`, err)
      return null
    }
  }

  /** 构建归一化后的第一人称高精写实武器模型（自动对齐 -Z 枪口、精准比例与金属 PBR 反光） */
  buildFirstPersonWeapon(id: WeaponId): WeaponRigInstance | null {
    const proto = this.weaponProtos[id]
    if (!proto) return null

    const cfg: Record<
      WeaponId,
      {
        rotY: number
        targetLen: number
        hipPos: [number, number, number]
        hipRotY: number
        adsPos: [number, number, number]
        muzzleYBias: number
      }
    > = {
      rifle: {
        rotY: Math.PI / 2,
        targetLen: 0.92,
        hipPos: [0.21, -0.2, -0.37],
        hipRotY: 0.055,
        adsPos: [0.0, -0.146, -0.29],
        muzzleYBias: 0.032,
      },
      shotgun: {
        rotY: -Math.PI / 2,
        targetLen: 0.96,
        hipPos: [0.21, -0.2, -0.39],
        hipRotY: 0.06,
        adsPos: [0.0, -0.102, -0.31],
        muzzleYBias: 0.03,
      },
      railgun: {
        rotY: Math.PI,
        targetLen: 1.15,
        hipPos: [0.2, -0.2, -0.41],
        hipRotY: 0.05,
        adsPos: [0.0, -0.14, -0.26],
        muzzleYBias: 0.015,
      },
    }

    const c = cfg[id]
    const wrapper = new THREE.Group()
    const inner = proto.clone(true)
    inner.rotation.y = c.rotY
    inner.updateMatrixWorld(true)

    const rawBox = new THREE.Box3().setFromObject(inner)
    const size = rawBox.getSize(new THREE.Vector3())
    const maxHoriz = Math.max(size.z, size.x, 0.001)
    const scale = c.targetLen / maxHoriz
    inner.scale.multiplyScalar(scale)
    inner.updateMatrixWorld(true)

    const scaledBox = new THREE.Box3().setFromObject(inner)
    const center = scaledBox.getCenter(new THREE.Vector3())
    // 将枪身重心平移至局部原点偏前（-Z），枪口位于 minZ
    inner.position.set(-center.x, -center.y, -center.z - 0.16)
    inner.updateMatrixWorld(true)

    const finalBox = new THREE.Box3().setFromObject(inner)
    inner.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        mesh.frustumCulled = false
        mesh.castShadow = false
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (m && "envMapIntensity" in m) {
            const sm = m as THREE.MeshStandardMaterial
            sm.envMapIntensity = 1.08
            // 抑制超高光死白热点同时保留真实枪钢拉丝质感
            if (sm.roughness < 0.22 && sm.metalness > 0.7) {
              sm.roughness = 0.28
            } else if (sm.roughness > 0.82 && sm.metalness > 0.4) {
              sm.roughness = 0.45
            }
            sm.needsUpdate = true
          }
        }
      }
    })

    wrapper.add(inner)
    return {
      group: wrapper,
      muzzleZ: finalBox.min.z - 0.04,
      muzzleY: c.muzzleYBias,
      hipPos: c.hipPos,
      hipRotY: c.hipRotY,
      adsPos: c.adsPos,
    }
  }

  /** 创建独立骨骼动画实例的写实战术士兵（挂载真实武器到右手骨骼 + 按兵种着色战术护目镜与涂装） */
  createSoldierInstance(kind: EnemyKind): SoldierRigInstance | null {
    if (!this.soldierGltf) return null
    const spec = ENEMY_SPECS[kind]
    const scaleMult = kind === "boss" ? 1.52 : kind === "juggernaut" ? 1.2 : kind === "rusher" ? 0.96 : 1.0

    const root = new THREE.Group()
    const cloned = SkeletonUtils.clone(this.soldierGltf.scene) as THREE.Group
    // Soldier.glb 默认朝向 -Z；引擎中敌人朝向 +Z，故内层旋转 180°
    cloned.rotation.y = Math.PI
    cloned.scale.setScalar(scaleMult)

    const tintMap: Record<EnemyKind, number> = {
      striker: 0xd0d4c8,    // 战术灰绿军装
      rusher: 0x9c8276,     // 暗铁锈红突击涂装
      marksman: 0x737b86,   // 夜战暗灰狙击涂装
      juggernaut: 0x8d8370, // 重装沙棕护甲
      boss: 0x4b4652,       // 曜石黑重装首领
    }

    const flashMats: THREE.MeshStandardMaterial[] = []
    let rightHandBone: THREE.Object3D | null = null

    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone || obj.type === "Bone") {
        const n = obj.name
        if (n.endsWith("RightHand") || n === "mixamorigRightHand" || n === "mixamorig:RightHand") {
          rightHandBone = obj
        }
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        const origMat = mesh.material as THREE.MeshStandardMaterial
        if (origMat && origMat.clone) {
          const mat = origMat.clone()
          mat.envMapIntensity = 1.25
          if (mesh.name.toLowerCase().includes("visor")) {
            // 战术头盔护目镜微发光，成为写实战场下的精准爆头识别锚点
            mat.color.setHex(spec.accentHex)
            mat.emissive.setHex(spec.accentHex)
            mat.emissiveIntensity = 1.6
            mat.roughness = 0.18
            mat.metalness = 0.8
          } else {
            mat.color.multiply(new THREE.Color(tintMap[kind]))
            flashMats.push(mat)
          }
          mesh.material = mat
        }
      }
    })

    // 将真实写实武器挂进士兵右手骨骼（mixamorig:RightHand，骨骼空间单位为厘米即 100x！）
    const wepId: WeaponId = kind === "marksman" ? "railgun" : kind === "rusher" ? "shotgun" : "rifle"
    const wepProto = this.weaponProtos[wepId]
    if (rightHandBone && wepProto) {
      const wep = wepProto.clone(true)
      const baseRotY = wepId === "rifle" ? Math.PI / 2 : wepId === "shotgun" ? -Math.PI / 2 : Math.PI
      wep.rotation.set(0, baseRotY, 0)
      wep.updateMatrixWorld(true)
      const wb = new THREE.Box3().setFromObject(wep)
      const ws = wb.getSize(new THREE.Vector3())
      const desiredMeters = wepId === "railgun" ? 1.18 : 0.88
      // Soldier 骨骼根节点有 scale=0.01，因此挂载在骨骼上的模型需乘 100
      const sc = (desiredMeters / Math.max(ws.x, ws.z, 0.001)) * 100
      const holder = new THREE.Group()
      wep.scale.multiplyScalar(sc)
      wep.updateMatrixWorld(true)
      const wc = new THREE.Box3().setFromObject(wep).getCenter(new THREE.Vector3())
      wep.position.set(-wc.x, -wc.y, -wc.z - 22)
      holder.add(wep)
      holder.position.set(2, 10, 4)
      holder.rotation.set(Math.PI * 0.48, 0.15, -Math.PI * 0.45)
      ;(rightHandBone as THREE.Object3D).add(holder)
    }

    root.add(cloned)

    // 首领 AEGIS-09：背部精密战术红光反应环（不遮挡真人建模轮廓，凸显 Boss 压迫感）
    let haloRing: THREE.Mesh | null = null
    if (kind === "boss") {
      const haloMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xe11d48,
        emissiveIntensity: 1.9,
        roughness: 0.25,
        metalness: 0.7,
      })
      haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 10, 32), haloMat)
      haloRing.position.set(0, 1.95, -0.45)
      root.add(haloRing)
    }

    // 骨骼动画播放器（Idle / Walk / Run）
    const mixer = new THREE.AnimationMixer(cloned)
    const findClip = (kw: string) =>
      this.soldierGltf!.animations.find((a) => a.name.toLowerCase().includes(kw)) ?? null
    const idleClip = findClip("idle")
    const walkClip = findClip("walk")
    const runClip = findClip("run")
    const idle = idleClip ? mixer.clipAction(idleClip) : null
    const walk = walkClip ? mixer.clipAction(walkClip) : null
    const run = runClip ? mixer.clipAction(runClip) : null

    const startAct = kind === "rusher" ? (run ?? walk ?? idle) : (walk ?? run ?? idle)
    if (startAct) {
      startAct.time = Math.random() * 1.2
      startAct.play()
    }

    return {
      group: root,
      mixer,
      actions: { idle, walk, run },
      activeClip: startAct === run ? "run" : startAct === walk ? "walk" : "idle",
      flashMats,
      haloRing,
    }
  }

  /** 创建照片扫描混凝土防撞护栏实例（匹配指定宽高深） */
  cloneBarrier(targetW: number, targetH: number, targetD: number): THREE.Group | null {
    if (!this.barrierProto) return null
    const g = new THREE.Group()
    const baseBox = new THREE.Box3().setFromObject(this.barrierProto)
    const bs = baseBox.getSize(new THREE.Vector3())
    // 按宽度自动并排拼接 1~3 段真实混凝土护栏，拒绝把单段拉伸变形！
    const segLen = Math.max(0.8, bs.x)
    const horizSpan = Math.max(targetW, targetD)
    const rotate90 = targetD > targetW
    const count = Math.max(1, Math.round(horizSpan / (segLen * 1.05)))
    const eachSpan = horizSpan / count
    const sy = targetH / Math.max(0.2, bs.y)
    const sx = eachSpan / segLen
    const sz = Math.min(1.6, (rotate90 ? targetW : targetD) / Math.max(0.2, bs.z))

    for (let i = 0; i < count; i++) {
      const seg = this.barrierProto.clone(true)
      seg.scale.set(sx, sy, sz)
      const offset = -horizSpan / 2 + eachSpan * (i + 0.5)
      if (rotate90) {
        seg.rotation.y = Math.PI / 2
        seg.position.set(0, 0, offset)
      } else {
        seg.position.set(offset, 0, 0)
      }
      g.add(seg)
    }
    return g
  }

  /** 创建照片扫描红漆防爆工业油桶实例 */
  cloneBarrel(targetH = 1.22): THREE.Group | null {
    if (!this.barrelProto) return null
    const b = this.barrelProto.clone(true)
    const bs = new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3())
    const s = targetH / Math.max(0.2, bs.y)
    b.scale.setScalar(s)
    return b
  }

  /** 创建照片扫描军用木箱实例（自动堆叠成真实战术箱组，不拉伸变形） */
  cloneCrateStack(targetW: number, targetH: number, targetD: number): THREE.Group | null {
    if (!this.crateProto) return null
    const g = new THREE.Group()
    const bs = new THREE.Box3().setFromObject(this.crateProto).getSize(new THREE.Vector3())
    const baseScale = Math.min(targetW / Math.max(0.2, bs.x), targetD / Math.max(0.2, bs.z)) * 0.96
    const layerH = bs.y * baseScale
    const layers = Math.max(1, Math.min(3, Math.round(targetH / Math.max(0.2, layerH))))

    for (let ly = 0; ly < layers; ly++) {
      const c = this.crateProto.clone(true)
      c.scale.setScalar(baseScale)
      c.position.y = ly * layerH * 0.96
      if (ly > 0) c.rotation.y = 0.08 * (ly % 2 === 0 ? 1 : -1)
      g.add(c)
    }
    return g
  }

  /** 创建照片扫描金属军用弹药补给箱实例 */
  cloneAmmoBox(): THREE.Group | null {
    if (!this.ammoBoxProto) return null
    const b = this.ammoBoxProto.clone(true)
    b.scale.setScalar(2.35)
    return b
  }

  /** 创建照片扫描 PBR 地面材质（带真实 AO / Roughness / Normal） */
  createFloorMaterial(repX: number, repY: number, tintHex = 0xd6dce2): THREE.MeshStandardMaterial {
    if (!this.texFloor) {
      return new THREE.MeshStandardMaterial({ color: tintHex, roughness: 0.78, metalness: 0.08 })
    }
    const diff = this.cloneTex(this.texFloor.diff, repX, repY)
    const nor = this.cloneTex(this.texFloor.nor, repX, repY)
    const arm = this.cloneTex(this.texFloor.arm, repX, repY)
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      map: diff,
      normalMap: nor,
      normalScale: new THREE.Vector2(1.05, 1.05),
      aoMap: arm,
      aoMapIntensity: 0.85,
      roughnessMap: arm,
      roughness: 1.0,
      metalnessMap: arm,
      metalness: 0.18,
      envMapIntensity: 0.95,
    })
    this.disposables.push(mat)
    return mat
  }

  /** 创建照片扫描 PBR 清水混凝土墙体/立柱材质 */
  createWallMaterial(repX: number, repY: number, tintHex = 0xcfd5dc): THREE.MeshStandardMaterial {
    if (!this.texWall) {
      return new THREE.MeshStandardMaterial({ color: tintHex, roughness: 0.82, metalness: 0.06 })
    }
    const diff = this.cloneTex(this.texWall.diff, repX, repY)
    const nor = this.cloneTex(this.texWall.nor, repX, repY)
    const arm = this.cloneTex(this.texWall.arm, repX, repY)
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      map: diff,
      normalMap: nor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      aoMap: arm,
      aoMapIntensity: 0.9,
      roughnessMap: arm,
      roughness: 1.0,
      metalnessMap: arm,
      metalness: 0.12,
      envMapIntensity: 0.85,
    })
    this.disposables.push(mat)
    return mat
  }

  /** 创建照片扫描 PBR 工业波纹钢板/集装箱材质 */
  createSteelMaterial(repX: number, repY: number, tintHex = 0xadb8c4): THREE.MeshStandardMaterial {
    if (!this.texSteel) {
      return new THREE.MeshStandardMaterial({ color: tintHex, roughness: 0.45, metalness: 0.72 })
    }
    const diff = this.cloneTex(this.texSteel.diff, repX, repY)
    const nor = this.cloneTex(this.texSteel.nor, repX, repY)
    const arm = this.cloneTex(this.texSteel.arm, repX, repY)
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      map: diff,
      normalMap: nor,
      normalScale: new THREE.Vector2(1.2, 1.2),
      aoMap: arm,
      aoMapIntensity: 0.9,
      roughnessMap: arm,
      roughness: 0.95,
      metalnessMap: arm,
      metalness: 0.82,
      envMapIntensity: 1.15,
    })
    this.disposables.push(mat)
    return mat
  }

  dispose(): void {
    this.pmrem.dispose()
    for (const d of this.disposables) d.dispose()
    this.disposables = []
  }

  // ==================== 内部加载与纹理工具 ====================

  private loadGltf(url: string): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject)
    })
  }

  private async loadPbrSet(sub: string): Promise<PbrTexSet> {
    const loadOne = (name: string, isColor: boolean) =>
      this.texLoader.loadAsync(`${ASSET_BASE}/tex/${sub}/${name}`).then((t) => {
        t.wrapS = THREE.RepeatWrapping
        t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        if (isColor) t.colorSpace = THREE.SRGBColorSpace
        this.disposables.push(t)
        return t
      })
    const [diff, nor, arm] = await Promise.all([
      loadOne("diff.jpg", true),
      loadOne("nor.jpg", false),
      loadOne("arm.jpg", false),
    ])
    return { diff, nor, arm }
  }

  private cloneTex(src: THREE.Texture, rx: number, ry: number): THREE.Texture {
    const t = src.clone()
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, ry)
    t.needsUpdate = true
    this.disposables.push(t)
    return t
  }

  private normalizeGroundProp(scene: THREE.Group): THREE.Group {
    const wrap = new THREE.Group()
    const inner = scene.clone(true)
    inner.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(inner)
    const center = box.getCenter(new THREE.Vector3())
    inner.position.set(-center.x, -box.min.y, -center.z)
    inner.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (m && "envMapIntensity" in m) {
            ;(m as THREE.MeshStandardMaterial).envMapIntensity = 1.15
          }
        }
      }
    })
    wrap.add(inner)
    return wrap
  }

  private makeMuzzleFlashTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas")
    c.width = 256
    c.height = 256
    const g = c.getContext("2d")!
    g.clearRect(0, 0, 256, 256)

    // 柔和核心白炽火球
    const rad = g.createRadialGradient(128, 128, 6, 128, 128, 118)
    rad.addColorStop(0, "rgba(255,255,245,1)")
    rad.addColorStop(0.22, "rgba(255,214,110,0.95)")
    rad.addColorStop(0.55, "rgba(255,112,24,0.48)")
    rad.addColorStop(1, "rgba(255,60,0,0)")
    g.fillStyle = rad
    g.fillRect(0, 0, 256, 256)

    // 星芒制退器喷焰
    g.save()
    g.translate(128, 128)
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3)
      const beam = g.createLinearGradient(0, -110, 0, 110)
      beam.addColorStop(0, "rgba(255,120,20,0)")
      beam.addColorStop(0.5, "rgba(255,245,205,0.85)")
      beam.addColorStop(1, "rgba(255,120,20,0)")
      g.fillStyle = beam
      g.beginPath()
      g.ellipse(0, 0, 11, 108, 0, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()

    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }

  private makeBulletHoleTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas")
    c.width = 128
    c.height = 128
    const g = c.getContext("2d")!
    g.clearRect(0, 0, 128, 128)

    // 焦黑烟熏外晕
    const scorch = g.createRadialGradient(64, 64, 8, 64, 64, 58)
    scorch.addColorStop(0, "rgba(8,8,10,0.95)")
    scorch.addColorStop(0.35, "rgba(28,25,22,0.75)")
    scorch.addColorStop(0.65, "rgba(60,55,48,0.28)")
    scorch.addColorStop(1, "rgba(0,0,0,0)")
    g.fillStyle = scorch
    g.fillRect(0, 0, 128, 128)

    // 放射碎裂混凝土裂纹
    g.strokeStyle = "rgba(18,18,22,0.78)"
    g.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3
      g.beginPath()
      g.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10)
      g.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44)
      g.stroke()
    }

    // 弹孔深坑
    g.fillStyle = "#060608"
    g.beginPath()
    g.arc(64, 64, 15, 0, Math.PI * 2)
    g.fill()

    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }

  private makeSmokeTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas")
    c.width = 128
    c.height = 128
    const g = c.getContext("2d")!
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62)
    grad.addColorStop(0, "rgba(215,222,230,0.48)")
    grad.addColorStop(0.55, "rgba(170,180,192,0.18)")
    grad.addColorStop(1, "rgba(140,150,165,0)")
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }

  /** 四周高斯柔羽化丁达尔光柱贴图（彻底杜绝硬矩形边缘！） */
  private makeGodRayTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas")
    c.width = 128
    c.height = 256
    const g = c.getContext("2d")!
    const img = g.createImageData(128, 256)
    for (let y = 0; y < 256; y++) {
      const ny = y / 255
      // 顶部柔和渐入、中上最亮、底部彻底消隐在空气中
      const vFade = Math.sin(Math.pow(ny, 0.72) * Math.PI) * (1 - ny * 0.45)
      for (let x = 0; x < 128; x++) {
        const nx = (x / 127) * 2 - 1
        const hFade = Math.pow(Math.max(0, 1 - nx * nx), 2.2)
        const a = Math.max(0, Math.min(255, Math.round(vFade * hFade * 255)))
        const idx = (y * 128 + x) * 4
        img.data[idx] = 255
        img.data[idx + 1] = 242
        img.data[idx + 2] = 216
        img.data[idx + 3] = a
      }
    }
    g.putImageData(img, 0, 0)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }
}

/** 为几何体补全 uv1（使 Poly Haven ARM 贴图的 R 通道 aoMap 在任意 Three.js 几何体上生效） */
export function ensureUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute("uv1") && geo.getAttribute("uv")) {
    geo.setAttribute("uv1", geo.getAttribute("uv"))
  }
  return geo
}
