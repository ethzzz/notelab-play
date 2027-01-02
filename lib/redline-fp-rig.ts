// 《赤线突击》第一人称自身腿部/战靴建模 + 双臂二骨解析 IK 真实手托枪系统 + 多阶段换弹/拉栓编排
// 直接复用已加载的 Mixamo 骨骼高模 Soldier.glb（零额外下载开销！）：
// 1) 世界空间自身双腿与战靴（折叠上胸/头/肩杜绝低头穿模）：低头可见装甲战靴步态，并在地面投射玩家阴影；
// 2) 相机空间双臂二骨解析 IK 装甲手套：低肩位侧身持枪（不遮挡左半屏视野），五指紧扣握把与护木底缘，
//    并完整驱动 AK 拔插弯钢弹匣+拉枪机、M3-12 逐发塞 12 号铜底霰弹+拉泵动、AWP 射击拉栓与换匣全流程动画！

import * as THREE from "three"
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js"
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js"
import type { WeaponId } from "./redline-types"

export type ReloadAudioCue = "magOut" | "magIn" | "shellInsert" | "boltRack"

export interface WeaponActionAnimResult {
  extraPos: THREE.Vector3
  extraRot: THREE.Euler
  audioCue: ReloadAudioCue | null
}

interface WeaponGripSpec {
  rightHand: THREE.Vector3
  leftHand: THREE.Vector3
  magWell: THREE.Vector3
  boltHandle: THREE.Vector3
  loadPort: THREE.Vector3
}

/** 精确标定在 weaponPivot 局部坐标系下的左右手腕落点（手掌位于手腕前方，左腕精准托住护木/泵动护木） */
const GRIP_SPECS: Record<WeaponId, WeaponGripSpec> = {
  rifle: {
    rightHand: new THREE.Vector3(0.022, -0.088, 0.048),
    leftHand: new THREE.Vector3(-0.042, -0.056, -0.3),
    magWell: new THREE.Vector3(-0.02, -0.115, -0.11),
    boltHandle: new THREE.Vector3(0.036, 0.015, -0.07),
    loadPort: new THREE.Vector3(-0.02, -0.09, -0.11),
  },
  shotgun: {
    rightHand: new THREE.Vector3(0.022, -0.078, 0.088),
    leftHand: new THREE.Vector3(-0.044, -0.058, -0.28),
    magWell: new THREE.Vector3(-0.02, -0.072, -0.05),
    boltHandle: new THREE.Vector3(0.034, 0.008, -0.02),
    loadPort: new THREE.Vector3(-0.02, -0.072, -0.04),
  },
  railgun: {
    rightHand: new THREE.Vector3(0.024, -0.082, 0.1),
    leftHand: new THREE.Vector3(-0.042, -0.062, -0.27),
    magWell: new THREE.Vector3(-0.02, -0.105, -0.05),
    boltHandle: new THREE.Vector3(0.052, 0.024, 0.04),
    loadPort: new THREE.Vector3(-0.02, -0.09, -0.05),
  },
}

/**
 * 按骨骼主导权重对 SkinnedMesh 的三角面做几何级精准过滤：
 * 彻底删除头盔/护领/胸甲/肩甲等不在白名单骨骼上的三角面（绝不受 AnimationMixer 关键帧覆写，零悬浮碎面与穿模！）。
 */
function filterSkinnedMeshTriangles(mesh: THREE.SkinnedMesh, allowBone: (boneName: string) => boolean): void {
  const geo = mesh.geometry
  const idx = geo.index
  const skinIdx = geo.getAttribute("skinIndex")
  const skinWt = geo.getAttribute("skinWeight")
  const bones = mesh.skeleton?.bones
  if (!idx || !skinIdx || !skinWt || !bones || bones.length === 0) return

  const boneAllowed = bones.map((b) => allowBone(b.name || ""))
  const vertAllowed = new Uint8Array(skinIdx.count)
  for (let v = 0; v < skinIdx.count; v++) {
    // 取最大权重的主导骨骼；若任一显著权重（>0.35）落在禁止骨骼（如头/胸/领口）上也剔除，杜绝边缘拉伸碎带！
    let allowed = true
    let bestW = -1
    let bestAllow = false
    for (let k = 0; k < 4; k++) {
      const w = skinWt.getComponent(v, k)
      if (w <= 0.001) continue
      const bi = Math.round(skinIdx.getComponent(v, k))
      const ok = bi >= 0 && bi < boneAllowed.length ? boneAllowed[bi] : false
      if (w > bestW) {
        bestW = w
        bestAllow = ok
      }
      if (w > 0.32 && !ok) {
        allowed = false
      }
    }
    vertAllowed[v] = allowed && bestAllow ? 1 : 0
  }

  const kept: number[] = []
  const arr = idx.array
  for (let i = 0; i < arr.length; i += 3) {
    const a = arr[i]
    const b = arr[i + 1]
    const c = arr[i + 2]
    if (vertAllowed[a] && vertAllowed[b] && vertAllowed[c]) {
      kept.push(a, b, c)
    }
  }

  const clonedGeo = geo.clone()
  clonedGeo.setIndex(kept)
  mesh.geometry = clonedGeo
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smooth01(t: number): number {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

function segLerp(t: number, a: number, b: number): number {
  if (b <= a) return t >= b ? 1 : 0
  return smooth01((t - a) / (b - a))
}

export class FirstPersonOperatorRig {
  /** 玩家自身下身装甲双腿与战靴（挂到 scene，低头可见自身腿脚且绝不穿空心胸甲） */
  readonly bodyGroup = new THREE.Group()
  /** 相机空间第一人称低肩位双臂与战术手套（挂到 camera） */
  readonly armsGroup = new THREE.Group()

  private bodyMixer: THREE.AnimationMixer | null = null
  private bodyActions: {
    idle: THREE.AnimationAction | null
    walk: THREE.AnimationAction | null
    run: THREE.AnimationAction | null
  } = { idle: null, walk: null, run: null }
  private activeBodyClip: "idle" | "walk" | "run" = "idle"

  private leftArm: THREE.Object3D | null = null
  private leftForeArm: THREE.Object3D | null = null
  private leftHand: THREE.Object3D | null = null
  private rightArm: THREE.Object3D | null = null
  private rightForeArm: THREE.Object3D | null = null
  private rightHand: THREE.Object3D | null = null
  private leftL1 = 0.24
  private leftL2 = 0.25
  private rightL1 = 0.24
  private rightL2 = 0.25
  private measured = false

  // 左手换弹手持道具（真实弧形 AK 钢弯匣 / 12 号铜底红壳霰弹 / AWP 狙击方匣）
  private propAkMag: THREE.Group
  private propShotShell: THREE.Group
  private propAwpMag: THREE.Group

  private lastCueStage = -1

  // 复用临时变量避免每帧 GC
  private tmpP0 = new THREE.Vector3()
  private tmpP1 = new THREE.Vector3()
  private tmpP2 = new THREE.Vector3()
  private tmpToTarget = new THREE.Vector3()
  private tmpDir = new THREE.Vector3()
  private tmpPole = new THREE.Vector3()
  private tmpBend = new THREE.Vector3()
  private tmpElbow = new THREE.Vector3()
  private tmpAxisX = new THREE.Vector3()
  private tmpAxisY = new THREE.Vector3()
  private tmpAxisZ = new THREE.Vector3()
  private tmpMat4 = new THREE.Matrix4()
  private tmpQWorld = new THREE.Quaternion()
  private tmpQParent = new THREE.Quaternion()
  private tmpLeftTarget = new THREE.Vector3()
  private tmpRightTarget = new THREE.Vector3()
  private tmpLeftPole = new THREE.Vector3()
  private tmpRightPole = new THREE.Vector3()
  private tmpHandFwd = new THREE.Vector3()
  private tmpHandPalm = new THREE.Vector3()
  private outPos = new THREE.Vector3()
  private outRot = new THREE.Euler()

  constructor(soldierGltf: GLTF) {
    this.buildBodyClone(soldierGltf)
    this.buildArmsClone(soldierGltf)

    this.propAkMag = this.createAkMagProp()
    this.propShotShell = this.createShotgunShellProp()
    this.propAwpMag = this.createAwpMagProp()
    this.propAkMag.visible = false
    this.propShotShell.visible = false
    this.propAwpMag.visible = false

    if (this.leftHand) {
      for (const prop of [this.propAkMag, this.propShotShell, this.propAwpMag]) {
        prop.scale.setScalar(100)
        prop.position.set(-5.2, 8.5, 0)
        this.leftHand.add(prop)
      }
    }
  }

  private buildBodyClone(gltf: GLTF): void {
    const body = SkeletonUtils.clone(gltf.scene) as THREE.Group
    body.traverse((obj) => {
      const n = obj.name
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (n.toLowerCase().includes("visor")) {
          mesh.visible = false
          return
        }
        // 三角面级精准剔除：仅保留腰部以下双腿与战靴（Leg / Foot / Toe / Hips），100% 消除头盔/胸甲/上臂遮挡！
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          filterSkinnedMeshTriangles(
            mesh as THREE.SkinnedMesh,
            (bn) => bn.includes("Hips") || bn.includes("Leg") || bn.includes("Foot") || bn.includes("Toe"),
          )
        }
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        const orig = mesh.material as THREE.MeshStandardMaterial
        if (orig && orig.clone) {
          const m = orig.clone()
          m.color.multiply(new THREE.Color(0x525d68))
          m.envMapIntensity = 1.05
          mesh.material = m
        }
      }
    })
    this.bodyGroup.add(body)

    const mixer = new THREE.AnimationMixer(body)
    const findClip = (kw: string) => gltf.animations.find((a) => a.name.toLowerCase().includes(kw)) ?? null
    const idleClip = findClip("idle")
    const walkClip = findClip("walk")
    const runClip = findClip("run")
    this.bodyActions = {
      idle: idleClip ? mixer.clipAction(idleClip) : null,
      walk: walkClip ? mixer.clipAction(walkClip) : null,
      run: runClip ? mixer.clipAction(runClip) : null,
    }
    this.bodyActions.idle?.play()
    this.bodyMixer = mixer
  }

  private buildArmsClone(gltf: GLTF): void {
    const arms = SkeletonUtils.clone(gltf.scene) as THREE.Group
    // 关键标定：scale=1.06 时肩高=1.60m，放置于 y=-1.88 可让双肩严格位于眼下 28cm 处！
    // 侧身偏转 -0.34 rad 让左肩自然前探、胸腔沉在画面底缘之外，绝不遮挡左侧视野！
    arms.position.set(0.05, -1.88, -0.05)
    arms.rotation.set(0, -0.34, 0)
    arms.scale.setScalar(1.06)

    arms.traverse((obj) => {
      const n = obj.name
      if (n.endsWith("LeftArm")) this.leftArm = obj
      else if (n.endsWith("LeftForeArm")) this.leftForeArm = obj
      else if (n.endsWith("LeftHand")) this.leftHand = obj
      else if (n.endsWith("RightArm")) this.rightArm = obj
      else if (n.endsWith("RightForeArm")) this.rightForeArm = obj
      else if (n.endsWith("RightHand")) this.rightHand = obj

      // 紧握战术手势：Soldier.glb 掌心为 -X、指节沿 +Y，绕 +Z 大角度正向旋转可将五指彻底卷紧贴合护木与握把！
      if (n.includes("LeftHandThumb")) {
        if (n.endsWith("1")) obj.rotation.set(0.45, 0.25, 0.72)
        else if (n.endsWith("2")) obj.rotation.set(0, 0, 0.55)
        else obj.rotation.set(0, 0, 0.45)
      } else if (n.includes("RightHandThumb")) {
        if (n.endsWith("1")) obj.rotation.set(-0.25, -0.35, 0.95)
        else if (n.endsWith("2")) obj.rotation.set(0, 0, 0.65)
        else obj.rotation.set(0, 0, 0.5)
      } else if (n.includes("RightHandIndex")) {
        // 右手食指弯扣扳机
        if (n.endsWith("1")) obj.rotation.set(0, 0, 0.88)
        else if (n.endsWith("2")) obj.rotation.set(0, 0, 1.12)
        else obj.rotation.set(0, 0, 0.78)
      } else if (n.includes("RightHand") && (n.includes("Middle") || n.includes("Ring") || n.includes("Pinky"))) {
        // 右手中/无名/小指紧紧抱合握把
        if (n.endsWith("1")) obj.rotation.set(0, 0, 1.22)
        else if (n.endsWith("2")) obj.rotation.set(0, 0, 1.38)
        else obj.rotation.set(0, 0, 1.05)
      } else if (n.includes("LeftHand") && (n.includes("Index") || n.includes("Middle") || n.includes("Ring") || n.includes("Pinky"))) {
        // 左手四指紧托护木下缘与右侧（绝不向上竖起遮挡准星！）
        if (n.endsWith("1")) obj.rotation.set(0, 0, 0.98)
        else if (n.endsWith("2")) obj.rotation.set(0, 0, 1.24)
        else obj.rotation.set(0, 0, 0.95)
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (n.toLowerCase().includes("visor")) {
          mesh.visible = false
          return
        }
        // 三角面级精准剔除：仅保留大臂/前臂/五指装甲手套三角面，100% 删掉头盔、护领、胸甲与腿部残片！
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          filterSkinnedMeshTriangles(
            mesh as THREE.SkinnedMesh,
            (bn) => (bn.includes("Arm") || bn.includes("Hand")) && !bn.includes("Shoulder"),
          )
        }
        mesh.frustumCulled = false
        mesh.castShadow = false
        mesh.receiveShadow = true
        const orig = mesh.material as THREE.MeshStandardMaterial
        if (orig && orig.clone) {
          const m = orig.clone()
          m.color.multiply(new THREE.Color(0x525c66))
          m.roughness = Math.max(0.5, m.roughness)
          m.envMapIntensity = 0.98
          mesh.material = m
        }
      }
    })

    this.armsGroup.add(arms)
  }

  /** 真实弧形冲压蓝钢 AK-47 香蕉弹匣（含底板与顶发 7.62mm 黄铜弹头） */
  private createAkMagProp(): THREE.Group {
    const g = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.34, metalness: 0.86 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a326, roughness: 0.24, metalness: 0.92 })

    const shape = new THREE.Shape()
    shape.moveTo(-0.028, 0.085)
    shape.lineTo(0.028, 0.085)
    shape.quadraticCurveTo(0.042, 0.0, 0.068, -0.095)
    shape.lineTo(0.012, -0.112)
    shape.quadraticCurveTo(-0.014, -0.01, -0.028, 0.085)
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 2,
    })
    geo.center()
    geo.rotateY(Math.PI / 2)
    const body = new THREE.Mesh(geo, steel)
    g.add(body)

    const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.005, 0.042, 8), brass)
    bullet.rotation.x = Math.PI / 2
    bullet.position.set(0, 0.098, -0.004)
    g.add(bullet)
    return g
  }

  private createShotgunShellProp(): THREE.Group {
    const g = new THREE.Group()
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e2b, roughness: 0.28, metalness: 0.22 })
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.2, metalness: 0.94 })
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.052, 12), redMat)
    hull.rotation.x = Math.PI / 2
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 12), brassMat)
    rim.rotation.x = Math.PI / 2
    rim.position.z = 0.032
    g.add(hull, rim)
    return g
  }

  private createAwpMagProp(): THREE.Group {
    const g = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.38, metalness: 0.82 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a326, roughness: 0.24, metalness: 0.92 })
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.11, 0.076), steel)
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.082), steel)
    base.position.y = -0.056
    const round = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0055, 0.054, 8), brass)
    round.rotation.x = Math.PI / 2
    round.position.y = 0.058
    g.add(box, base, round)
    return g
  }

  /** 更新玩家自身下身双腿步态与位置（低头可清晰看到双腿战靴踩在地面上） */
  updateBody(dt: number, px: number, py: number, pz: number, yaw: number, speed: number, visible: boolean): void {
    this.bodyGroup.visible = visible
    if (!visible) return

    this.bodyGroup.position.set(px + Math.sin(yaw) * 0.05, py, pz + Math.cos(yaw) * 0.05)
    this.bodyGroup.rotation.y = yaw

    if (this.bodyMixer) {
      const desired: "idle" | "walk" | "run" = speed < 0.6 ? "idle" : speed > 8.2 ? "run" : "walk"
      if (desired !== this.activeBodyClip) {
        const prev = this.bodyActions[this.activeBodyClip]
        const next = this.bodyActions[desired] ?? this.bodyActions.walk ?? this.bodyActions.idle
        if (next && next !== prev) {
          next.reset().fadeIn(0.16).play()
          prev?.fadeOut(0.16)
          this.activeBodyClip = desired
        }
      }
      this.bodyMixer.update(dt * (desired === "run" ? 1.2 : 1.0))
    }
  }

  computeWeaponActionPose(
    weapon: WeaponId,
    reloading: boolean,
    reloadProgress: number,
    pumpAnim: number,
    boltCycleAnim: number,
  ): WeaponActionAnimResult {
    this.outPos.set(0, 0, 0)
    this.outRot.set(0, 0, 0)
    let audioCue: ReloadAudioCue | null = null

    if (!reloading) {
      this.lastCueStage = -1
      if (weapon === "shotgun" && pumpAnim > 0) {
        const s = Math.sin(pumpAnim * Math.PI)
        this.outPos.set(0, s * 0.014, s * 0.022)
        this.outRot.set(s * 0.12, 0, s * 0.08)
      } else if (weapon === "railgun" && boltCycleAnim > 0) {
        const s = Math.sin(boltCycleAnim * Math.PI)
        this.outPos.set(-s * 0.018, s * 0.012, s * 0.015)
        this.outRot.set(s * 0.08, 0, s * 0.24)
      }
      return { extraPos: this.outPos, extraRot: this.outRot, audioCue }
    }

    const p = clamp(reloadProgress, 0, 1)

    if (weapon === "rifle") {
      const tiltIn = segLerp(p, 0, 0.16)
      const tiltOut = 1 - segLerp(p, 0.88, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.64 && p < 0.74 ? Math.sin(((p - 0.64) / 0.1) * Math.PI) : 0
      const rackBump = p > 0.78 && p < 0.88 ? Math.sin(((p - 0.78) / 0.1) * Math.PI) : 0

      this.outPos.set(-0.04 * hold, -0.022 * hold + seatBump * 0.026, 0.028 * hold + rackBump * 0.022)
      this.outRot.set(0.15 * hold + seatBump * 0.09, 0.12 * hold, 0.52 * hold - rackBump * 0.16)

      if (p >= 0.24 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.64 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.79 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    } else if (weapon === "shotgun") {
      const liftIn = segLerp(p, 0, 0.14)
      const liftOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = liftIn * liftOut
      let shellJolt = 0
      if (p >= 0.18 && p < 0.76) {
        const sub = ((p - 0.18) / 0.58) * 3
        const frac = sub - Math.floor(sub)
        shellJolt = frac > 0.55 ? Math.sin(((frac - 0.55) / 0.45) * Math.PI) : 0
        const idx = Math.floor(sub) + 1
        if (frac > 0.6 && this.lastCueStage < idx) {
          this.lastCueStage = idx
          audioCue = "shellInsert"
        }
      } else if (p >= 0.8 && this.lastCueStage < 4) {
        this.lastCueStage = 4
        audioCue = "boltRack"
      }
      const rack = p >= 0.78 && p <= 0.92 ? Math.sin(((p - 0.78) / 0.14) * Math.PI) : 0

      this.outPos.set(-0.028 * hold, 0.015 * hold + shellJolt * 0.02, 0.03 * hold + rack * 0.024)
      this.outRot.set(0.34 * hold + shellJolt * 0.08, 0.1 * hold, -0.4 * hold + rack * 0.24)
    } else {
      const tiltIn = segLerp(p, 0, 0.15)
      const tiltOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.58 && p < 0.68 ? Math.sin(((p - 0.58) / 0.1) * Math.PI) : 0
      const boltBump = p > 0.72 && p < 0.88 ? Math.sin(((p - 0.72) / 0.16) * Math.PI) : 0

      this.outPos.set(-0.038 * hold, -0.02 * hold + seatBump * 0.024, 0.024 * hold + boltBump * 0.02)
      this.outRot.set(0.14 * hold + seatBump * 0.08, 0.1 * hold, 0.46 * hold - boltBump * 0.14)

      if (p >= 0.22 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.58 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.74 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    }

    return { extraPos: this.outPos, extraRot: this.outRot, audioCue }
  }

  solveArmsIK(
    camera: THREE.Camera,
    weaponPivot: THREE.Object3D,
    weapon: WeaponId,
    visible: boolean,
    reloading: boolean,
    reloadProgress: number,
    pumpAnim: number,
    boltCycleAnim: number,
  ): void {
    this.armsGroup.visible = visible
    if (!visible || !this.leftArm || !this.leftForeArm || !this.leftHand || !this.rightArm || !this.rightForeArm || !this.rightHand) {
      return
    }

    camera.updateMatrixWorld(true)
    weaponPivot.updateMatrixWorld(true)

    if (!this.measured) {
      this.leftArm.getWorldPosition(this.tmpP0)
      this.leftForeArm.getWorldPosition(this.tmpP1)
      this.leftHand.getWorldPosition(this.tmpP2)
      this.leftL1 = Math.max(0.12, this.tmpP0.distanceTo(this.tmpP1))
      this.leftL2 = Math.max(0.12, this.tmpP1.distanceTo(this.tmpP2))

      this.rightArm.getWorldPosition(this.tmpP0)
      this.rightForeArm.getWorldPosition(this.tmpP1)
      this.rightHand.getWorldPosition(this.tmpP2)
      this.rightL1 = Math.max(0.12, this.tmpP0.distanceTo(this.tmpP1))
      this.rightL2 = Math.max(0.12, this.tmpP1.distanceTo(this.tmpP2))
      this.measured = true
    }

    const spec = GRIP_SPECS[weapon]
    this.tmpLeftTarget.copy(spec.leftHand)
    this.tmpRightTarget.copy(spec.rightHand)

    this.propAkMag.visible = false
    this.propShotShell.visible = false
    this.propAwpMag.visible = false

    if (!reloading) {
      if (weapon === "shotgun" && pumpAnim > 0) {
        this.tmpLeftTarget.z += Math.sin(pumpAnim * Math.PI) * 0.11
      } else if (weapon === "railgun" && boltCycleAnim > 0) {
        const b = 1 - boltCycleAnim
        const up = segLerp(b, 0, 0.22) * (1 - segLerp(b, 0.78, 1.0))
        const pull = Math.sin(segLerp(b, 0.22, 0.78) * Math.PI)
        this.tmpRightTarget.lerp(spec.boltHandle, up)
        this.tmpRightTarget.y += up * 0.015
        this.tmpRightTarget.z += pull * 0.09
      }
    } else {
      const p = clamp(reloadProgress, 0, 1)
      if (weapon === "rifle") {
        if (p < 0.24) {
          this.tmpLeftTarget.lerp(spec.magWell, segLerp(p, 0.04, 0.24))
        } else if (p < 0.48) {
          const t = segLerp(p, 0.24, 0.48)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.07, -0.2, 0.04), t)
          this.propAkMag.visible = true
        } else if (p < 0.68) {
          const t = segLerp(p, 0.48, 0.68)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.07, -0.2, 0.04), 1 - t)
          this.propAkMag.visible = true
        } else if (p < 0.9) {
          const reach = segLerp(p, 0.68, 0.78)
          const pull = Math.sin(segLerp(p, 0.78, 0.9) * Math.PI)
          this.tmpLeftTarget.copy(spec.magWell).lerp(spec.boltHandle, reach)
          this.tmpLeftTarget.z += pull * 0.08
        } else {
          this.tmpLeftTarget.copy(spec.boltHandle).lerp(spec.leftHand, segLerp(p, 0.9, 1.0))
        }
      } else if (weapon === "shotgun") {
        if (p < 0.18) {
          this.tmpLeftTarget.lerp(spec.loadPort, segLerp(p, 0.04, 0.18))
        } else if (p < 0.76) {
          const sub = ((p - 0.18) / 0.58) * 3
          const frac = sub - Math.floor(sub)
          const dip = Math.sin(frac * Math.PI)
          this.tmpLeftTarget.copy(spec.loadPort).add(new THREE.Vector3(-0.06 * dip, -0.16 * dip, 0.03 * dip))
          this.propShotShell.visible = frac > 0.28 && frac < 0.88
        } else if (p < 0.94) {
          const t = segLerp(p, 0.76, 0.82)
          const rack = Math.sin(segLerp(p, 0.8, 0.94) * Math.PI)
          this.tmpLeftTarget.copy(spec.loadPort).lerp(spec.leftHand, t)
          this.tmpLeftTarget.z += rack * 0.115
        }
      } else {
        if (p < 0.22) {
          this.tmpLeftTarget.lerp(spec.magWell, segLerp(p, 0.04, 0.22))
        } else if (p < 0.44) {
          const t = segLerp(p, 0.22, 0.44)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.06, -0.2, 0.04), t)
          this.propAwpMag.visible = true
        } else if (p < 0.64) {
          const t = segLerp(p, 0.44, 0.64)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.06, -0.2, 0.04), 1 - t)
          this.propAwpMag.visible = true
        } else {
          this.tmpLeftTarget.copy(spec.magWell).lerp(spec.leftHand, segLerp(p, 0.64, 0.8))
        }
        if (p >= 0.7 && p <= 0.96) {
          const up = segLerp(p, 0.7, 0.77) * (1 - segLerp(p, 0.9, 0.96))
          const pull = Math.sin(segLerp(p, 0.76, 0.9) * Math.PI)
          this.tmpRightTarget.lerp(spec.boltHandle, up)
          this.tmpRightTarget.z += pull * 0.09
        }
      }
    }

    weaponPivot.localToWorld(this.tmpLeftTarget)
    weaponPivot.localToWorld(this.tmpRightTarget)

    // 肘部自然垂向下方（绝不横向外拐挡左半屏！）
    this.tmpLeftPole.set(-0.24, -0.82, -0.28)
    this.tmpRightPole.set(0.42, -0.74, -0.1)
    camera.localToWorld(this.tmpLeftPole)
    camera.localToWorld(this.tmpRightPole)

    this.solveTwoBoneIK(this.leftArm, this.leftForeArm, this.leftHand, this.leftL1, this.leftL2, this.tmpLeftTarget, this.tmpLeftPole, true)
    this.solveTwoBoneIK(this.rightArm, this.rightForeArm, this.rightHand, this.rightL1, this.rightL2, this.tmpRightTarget, this.tmpRightPole, false)

    this.orientHand(this.leftHand, weaponPivot, true)
    this.orientHand(this.rightHand, weaponPivot, false)
  }

  private solveTwoBoneIK(
    upper: THREE.Object3D,
    lower: THREE.Object3D,
    end: THREE.Object3D,
    L1: number,
    L2: number,
    targetWorld: THREE.Vector3,
    poleWorld: THREE.Vector3,
    isLeft: boolean,
  ): void {
    upper.getWorldPosition(this.tmpP0)
    this.tmpToTarget.subVectors(targetWorld, this.tmpP0)
    const rawDist = this.tmpToTarget.length()
    if (rawDist < 0.001) return
    const maxReach = L1 + L2 - 0.006
    const dist = clamp(rawDist, Math.abs(L1 - L2) + 0.02, maxReach)
    this.tmpDir.copy(this.tmpToTarget).divideScalar(rawDist)

    this.tmpPole.subVectors(poleWorld, this.tmpP0)
    const proj = this.tmpPole.dot(this.tmpDir)
    this.tmpBend.copy(this.tmpPole).addScaledVector(this.tmpDir, -proj)
    if (this.tmpBend.lengthSq() < 1e-6) this.tmpBend.set(0, -1, 0)
    else this.tmpBend.normalize()

    const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    this.tmpElbow.copy(this.tmpP0).addScaledVector(this.tmpDir, L1 * cosA).addScaledVector(this.tmpBend, L1 * sinA)

    this.aimBoneY(upper, this.tmpP0, this.tmpElbow, this.tmpBend, isLeft)
    upper.updateMatrixWorld(true)

    lower.getWorldPosition(this.tmpP1)
    this.aimBoneY(lower, this.tmpP1, targetWorld, this.tmpBend, isLeft)
    lower.updateMatrixWorld(true)
    void end
  }

  private aimBoneY(
    bone: THREE.Object3D,
    fromWorld: THREE.Vector3,
    toWorld: THREE.Vector3,
    hintOut: THREE.Vector3,
    isLeft: boolean,
  ): void {
    this.tmpAxisY.subVectors(toWorld, fromWorld)
    if (this.tmpAxisY.lengthSq() < 1e-8) return
    this.tmpAxisY.normalize()

    this.tmpAxisZ.crossVectors(this.tmpAxisY, hintOut)
    if (this.tmpAxisZ.lengthSq() < 1e-6) this.tmpAxisZ.set(0, 0, 1)
    else this.tmpAxisZ.normalize()
    if (!isLeft) this.tmpAxisZ.negate()

    this.tmpAxisX.crossVectors(this.tmpAxisY, this.tmpAxisZ).normalize()
    this.tmpAxisZ.crossVectors(this.tmpAxisX, this.tmpAxisY).normalize()

    this.tmpMat4.makeBasis(this.tmpAxisX, this.tmpAxisY, this.tmpAxisZ)
    this.tmpQWorld.setFromRotationMatrix(this.tmpMat4)

    if (bone.parent) {
      bone.parent.getWorldQuaternion(this.tmpQParent)
      bone.quaternion.copy(this.tmpQParent.invert().multiply(this.tmpQWorld))
    } else {
      bone.quaternion.copy(this.tmpQWorld)
    }
  }

  private orientHand(hand: THREE.Object3D, weaponPivot: THREE.Object3D, isLeft: boolean): void {
    // 左手水平横托护木下缘（掌心正朝上贴紧护木底部，绝不竖起遮挡准星！）
    // 右手从握把后右侧紧握（指尖朝前下方绕扣握把与扳机）
    if (isLeft) {
      this.tmpHandFwd.set(0.86, 0.04, -0.5).normalize()
      this.tmpHandPalm.set(0.06, 0.99, -0.1).normalize()
    } else {
      this.tmpHandFwd.set(-0.42, -0.44, -0.79).normalize()
      this.tmpHandPalm.set(-0.92, 0.24, -0.22).normalize()
    }
    weaponPivot.getWorldQuaternion(this.tmpQParent)
    this.tmpHandFwd.applyQuaternion(this.tmpQParent)
    this.tmpHandPalm.applyQuaternion(this.tmpQParent)

    this.tmpAxisY.copy(this.tmpHandFwd).normalize()
    this.tmpAxisX.copy(this.tmpHandPalm).negate()
    this.tmpAxisX.addScaledVector(this.tmpAxisY, -this.tmpAxisX.dot(this.tmpAxisY))
    if (this.tmpAxisX.lengthSq() < 1e-6) this.tmpAxisX.set(1, 0, 0)
    else this.tmpAxisX.normalize()
    this.tmpAxisZ.crossVectors(this.tmpAxisX, this.tmpAxisY).normalize()

    this.tmpMat4.makeBasis(this.tmpAxisX, this.tmpAxisY, this.tmpAxisZ)
    this.tmpQWorld.setFromRotationMatrix(this.tmpMat4)

    if (hand.parent) {
      hand.parent.getWorldQuaternion(this.tmpQParent)
      hand.quaternion.copy(this.tmpQParent.invert().multiply(this.tmpQWorld))
    } else {
      hand.quaternion.copy(this.tmpQWorld)
    }
    hand.updateMatrixWorld(true)
  }
}
