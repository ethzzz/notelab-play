// 《赤线突击》第一人称自身躯干/双腿建模 + 双臂二骨解析 IK 真实手托枪系统 + 多阶段换弹/拉栓编排
// 直接复用已加载的 Mixamo 骨骼高模 Soldier.glb（零额外下载开销！）：
// 1) 世界空间自身躯干与战靴：低头可见战术护甲与双腿随移动/冲刺同步步态动画，并在地面投射玩家自身阴影；
// 2) 相机空间战术双臂与五指装甲手套：每帧通过解析二骨 IK 精准托握 AK-47 / M3-12 / AWP 的握把与护木，
//    并完整驱动 AK 拔插弯匣+拉枪机、M3-12 逐发塞 12 号霰弹+拉泵动、AWP 射击拉栓与换匣全流程动画！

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

const GRIP_SPECS: Record<WeaponId, WeaponGripSpec> = {
  rifle: {
    rightHand: new THREE.Vector3(0.014, -0.064, 0.03),
    leftHand: new THREE.Vector3(-0.022, -0.028, -0.24),
    magWell: new THREE.Vector3(-0.01, -0.105, -0.12),
    boltHandle: new THREE.Vector3(0.034, 0.022, -0.08),
    loadPort: new THREE.Vector3(-0.01, -0.08, -0.12),
  },
  shotgun: {
    rightHand: new THREE.Vector3(0.016, -0.052, 0.08),
    leftHand: new THREE.Vector3(-0.024, -0.032, -0.23),
    magWell: new THREE.Vector3(-0.01, -0.06, -0.06),
    boltHandle: new THREE.Vector3(0.032, 0.01, -0.02),
    loadPort: new THREE.Vector3(-0.01, -0.058, -0.04),
  },
  railgun: {
    rightHand: new THREE.Vector3(0.018, -0.055, 0.095),
    leftHand: new THREE.Vector3(-0.022, -0.036, -0.22),
    magWell: new THREE.Vector3(-0.01, -0.095, -0.06),
    boltHandle: new THREE.Vector3(0.05, 0.028, 0.035),
    loadPort: new THREE.Vector3(-0.01, -0.08, -0.06),
  },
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
  /** 玩家自身躯干与战靴（挂到 scene，低头可见自身腿脚与地面阴影） */
  readonly bodyGroup = new THREE.Group()
  /** 相机空间第一人称双臂与战术手套（挂到 camera） */
  readonly armsGroup = new THREE.Group()

  private bodyMixer: THREE.AnimationMixer | null = null
  private bodyActions: {
    idle: THREE.AnimationAction | null
    walk: THREE.AnimationAction | null
    run: THREE.AnimationAction | null
  } = { idle: null, walk: null, run: null }
  private activeBodyClip: "idle" | "walk" | "run" = "idle"

  // 双臂核心骨骼引用
  private leftArm: THREE.Object3D | null = null
  private leftForeArm: THREE.Object3D | null = null
  private leftHand: THREE.Object3D | null = null
  private rightArm: THREE.Object3D | null = null
  private rightForeArm: THREE.Object3D | null = null
  private rightHand: THREE.Object3D | null = null
  private leftL1 = 0.28
  private leftL2 = 0.29
  private rightL1 = 0.28
  private rightL2 = 0.29
  private measured = false

  // 左手换弹手持道具（AK 钢弯匣 / 12 号铜底霰弹 / AWP 狙击弹匣）
  private propAkMag: THREE.Group
  private propShotShell: THREE.Group
  private propAwpMag: THREE.Group

  // 换弹音效去重游标
  private lastCueStage = -1

  // 复用临时向量与四元数，避免每帧 GC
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

    // 构造左手换弹可见金属道具（挂在 LeftHand 骨骼上，平时隐藏）
    this.propAkMag = this.createAkMagProp()
    this.propShotShell = this.createShotgunShellProp()
    this.propAwpMag = this.createAwpMagProp()
    this.propAkMag.visible = false
    this.propShotShell.visible = false
    this.propAwpMag.visible = false

    if (this.leftHand) {
      // Soldier 骨骼内部单位为厘米（根节点 0.01），道具需缩放 100 倍并贴紧掌心（-X）
      for (const prop of [this.propAkMag, this.propShotShell, this.propAwpMag]) {
        prop.scale.setScalar(100)
        prop.position.set(-4.5, 9.5, 0)
        this.leftHand.add(prop)
      }
    }
  }

  private buildBodyClone(gltf: GLTF): void {
    const body = SkeletonUtils.clone(gltf.scene) as THREE.Group
    body.traverse((obj) => {
      const n = obj.name
      if (n.endsWith("Head") || n.endsWith("Neck") || n.endsWith("LeftShoulder") || n.endsWith("RightShoulder")) {
        obj.scale.setScalar(0.001)
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (n.toLowerCase().includes("visor")) {
          mesh.visible = false
          return
        }
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        const orig = mesh.material as THREE.MeshStandardMaterial
        if (orig && orig.clone) {
          const m = orig.clone()
          m.color.multiply(new THREE.Color(0x525d68)) // 特种干员深炭灰战术服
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
    // 侧身战术持枪姿态：左肩自然前倾、右肩略后收，胸腔位于相机近裁剪面后方，绝不挡镜头！
    arms.position.set(0.03, -1.78, 0.13)
    arms.rotation.set(0, -0.26, 0)
    arms.scale.setScalar(1.26)

    arms.traverse((obj) => {
      const n = obj.name
      if (n.endsWith("Head") || n.endsWith("Neck") || n.endsWith("LeftUpLeg") || n.endsWith("RightUpLeg")) {
        obj.scale.setScalar(0.001)
      }
      if (n.endsWith("LeftArm")) this.leftArm = obj
      else if (n.endsWith("LeftForeArm")) this.leftForeArm = obj
      else if (n.endsWith("LeftHand")) this.leftHand = obj
      else if (n.endsWith("RightArm")) this.rightArm = obj
      else if (n.endsWith("RightForeArm")) this.rightForeArm = obj
      else if (n.endsWith("RightHand")) this.rightHand = obj

      // 将五指自然弯曲成战术握枪手势（掌心在 -X，绕 +Z 正向旋转即可向掌心合拢！）
      if (n.includes("HandThumb")) {
        if (n.endsWith("1")) obj.rotation.set(0.2, 0.25, 0.35)
        else obj.rotation.set(0, 0, 0.32)
      } else if (n.includes("RightHandIndex")) {
        // 右手食指微弯搭在扳机上
        obj.rotation.set(0, 0, n.endsWith("1") ? 0.35 : 0.45)
      } else if (n.includes("RightHand") && (n.includes("Middle") || n.includes("Ring") || n.includes("Pinky"))) {
        obj.rotation.set(0, 0, n.endsWith("1") ? 0.82 : 0.92)
      } else if (n.includes("LeftHand") && (n.includes("Index") || n.includes("Middle") || n.includes("Ring") || n.includes("Pinky"))) {
        // 左手四指自然托扣护木下缘
        obj.rotation.set(0, 0, n.endsWith("1") ? 0.56 : 0.68)
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (n.toLowerCase().includes("visor")) {
          mesh.visible = false
          return
        }
        mesh.frustumCulled = false
        mesh.castShadow = false
        mesh.receiveShadow = true
        const orig = mesh.material as THREE.MeshStandardMaterial
        if (orig && orig.clone) {
          const m = orig.clone()
          m.color.multiply(new THREE.Color(0x5a6570)) // 哑光战术护臂与手套质感
          m.roughness = Math.max(0.45, m.roughness)
          m.envMapIntensity = 1.05
          mesh.material = m
        }
      }
    })

    this.armsGroup.add(arms)
  }

  private createAkMagProp(): THREE.Group {
    const g = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.38, metalness: 0.82 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.17, 0.064), steel)
    body.rotation.x = 0.22
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.068), steel)
    floor.position.set(0, -0.088, 0.02)
    g.add(body, floor)
    return g
  }

  private createShotgunShellProp(): THREE.Group {
    const g = new THREE.Group()
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e2b, roughness: 0.3, metalness: 0.2 })
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.92 })
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.052, 10), redMat)
    hull.rotation.x = Math.PI / 2
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 10), brassMat)
    rim.rotation.x = Math.PI / 2
    rim.position.z = 0.032
    g.add(hull, rim)
    return g
  }

  private createAwpMagProp(): THREE.Group {
    const g = new THREE.Group()
    const steel = new THREE.MeshStandardMaterial({ color: 0x252b34, roughness: 0.42, metalness: 0.78 })
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.088), steel)
    g.add(box)
    return g
  }

  /** 更新玩家自身躯干动画与地面同步位置 */
  updateBody(dt: number, px: number, py: number, pz: number, yaw: number, speed: number, visible: boolean): void {
    this.bodyGroup.visible = visible
    if (!visible) return

    // 向玩家背后偏移 0.22m，低头可见自身战靴与双腿且不挡近景镜头
    this.bodyGroup.position.set(px + Math.sin(yaw) * 0.22, py, pz + Math.cos(yaw) * 0.22)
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

  /**
   * 计算武器当前换弹 / 拉栓 / 泵动的附加姿态偏移，并驱动双臂二骨 IK 精准贴合枪械！
   * 注意：引擎应先将返回的 extraPos/extraRot 叠到 weaponPivot 后调用 solveArmsIK()。
   */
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
      // 霰弹射击后泵动轻仰 + AWP 射击后手动拉栓侧倾！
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
      // AK-47 多阶段战术换弹：斜倾展示弹匣井 → 拔旧匣 → 插新匣震动 → 左手越顶拉枪机 → 回正
      const tiltIn = segLerp(p, 0, 0.16)
      const tiltOut = 1 - segLerp(p, 0.88, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.64 && p < 0.74 ? Math.sin(((p - 0.64) / 0.1) * Math.PI) : 0
      const rackBump = p > 0.78 && p < 0.88 ? Math.sin(((p - 0.78) / 0.1) * Math.PI) : 0

      this.outPos.set(-0.045 * hold, -0.025 * hold + seatBump * 0.028, 0.03 * hold + rackBump * 0.024)
      this.outRot.set(0.16 * hold + seatBump * 0.09, 0.14 * hold, 0.56 * hold - rackBump * 0.16)

      if (p >= 0.24 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.64 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.79 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    } else if (weapon === "shotgun") {
      // M3-12 逐发塞 12 号霰弹 + 最后泵动上膛！
      const liftIn = segLerp(p, 0, 0.14)
      const liftOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = liftIn * liftOut
      // 3 次节奏感塞弹上推震动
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

      this.outPos.set(-0.03 * hold, 0.015 * hold + shellJolt * 0.022, 0.035 * hold + rack * 0.025)
      this.outRot.set(0.36 * hold + shellJolt * 0.08, 0.1 * hold, -0.42 * hold + rack * 0.25)
    } else {
      // AWP 狙击换弹：斜倾卸方匣 → 插新方匣 → 右手拉栓上膛 → 回正
      const tiltIn = segLerp(p, 0, 0.15)
      const tiltOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.58 && p < 0.68 ? Math.sin(((p - 0.58) / 0.1) * Math.PI) : 0
      const boltBump = p > 0.72 && p < 0.88 ? Math.sin(((p - 0.72) / 0.16) * Math.PI) : 0

      this.outPos.set(-0.04 * hold, -0.02 * hold + seatBump * 0.026, 0.025 * hold + boltBump * 0.02)
      this.outRot.set(0.14 * hold + seatBump * 0.08, 0.1 * hold, 0.48 * hold - boltBump * 0.14)

      if (p >= 0.22 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.58 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.74 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    }

    return { extraPos: this.outPos, extraRot: this.outRot, audioCue }
  }

  /** 在 weaponPivot 矩阵更新完成后求解双臂二骨解析 IK，让双手严丝合缝托枪并执行换弹/拉栓动作！ */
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

    // 默认隐藏换弹手持道具
    this.propAkMag.visible = false
    this.propShotShell.visible = false
    this.propAwpMag.visible = false

    // 1) 射击后动作联动（霰弹左手抽拉泵动护木 / AWP 右手拉栓）
    if (!reloading) {
      if (weapon === "shotgun" && pumpAnim > 0) {
        this.tmpLeftTarget.z += Math.sin(pumpAnim * Math.PI) * 0.115
      } else if (weapon === "railgun" && boltCycleAnim > 0) {
        const b = 1 - boltCycleAnim // 0 -> 1
        const up = segLerp(b, 0, 0.22) * (1 - segLerp(b, 0.78, 1.0))
        const pull = Math.sin(segLerp(b, 0.22, 0.78) * Math.PI)
        this.tmpRightTarget.lerp(spec.boltHandle, up)
        this.tmpRightTarget.y += up * 0.015
        this.tmpRightTarget.z += pull * 0.095
      }
    } else {
      // 2) 多阶段换弹手部路径编排
      const p = clamp(reloadProgress, 0, 1)
      if (weapon === "rifle") {
        if (p < 0.24) {
          this.tmpLeftTarget.lerp(spec.magWell, segLerp(p, 0.04, 0.24))
        } else if (p < 0.48) {
          const t = segLerp(p, 0.24, 0.48)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.08, -0.22, 0.05), t)
          this.propAkMag.visible = true
        } else if (p < 0.68) {
          const t = segLerp(p, 0.48, 0.68)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.08, -0.22, 0.05), 1 - t)
          this.propAkMag.visible = true
        } else if (p < 0.9) {
          const reach = segLerp(p, 0.68, 0.78)
          const pull = Math.sin(segLerp(p, 0.78, 0.9) * Math.PI)
          this.tmpLeftTarget.copy(spec.magWell).lerp(spec.boltHandle, reach)
          this.tmpLeftTarget.z += pull * 0.085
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
          this.tmpLeftTarget.copy(spec.loadPort).add(new THREE.Vector3(-0.07 * dip, -0.17 * dip, 0.03 * dip))
          this.propShotShell.visible = frac > 0.28 && frac < 0.88
        } else if (p < 0.94) {
          const t = segLerp(p, 0.76, 0.82)
          const rack = Math.sin(segLerp(p, 0.8, 0.94) * Math.PI)
          this.tmpLeftTarget.copy(spec.loadPort).lerp(spec.leftHand, t)
          this.tmpLeftTarget.z += rack * 0.12
        }
      } else {
        // AWP 换弹：左手卸插方匣 + 右手拉栓上膛
        if (p < 0.22) {
          this.tmpLeftTarget.lerp(spec.magWell, segLerp(p, 0.04, 0.22))
        } else if (p < 0.44) {
          const t = segLerp(p, 0.22, 0.44)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.07, -0.22, 0.04), t)
          this.propAwpMag.visible = true
        } else if (p < 0.64) {
          const t = segLerp(p, 0.44, 0.64)
          this.tmpLeftTarget.copy(spec.magWell).addScaledVector(new THREE.Vector3(-0.07, -0.22, 0.04), 1 - t)
          this.propAwpMag.visible = true
        } else {
          this.tmpLeftTarget.copy(spec.magWell).lerp(spec.leftHand, segLerp(p, 0.64, 0.8))
        }
        if (p >= 0.7 && p <= 0.96) {
          const up = segLerp(p, 0.7, 0.77) * (1 - segLerp(p, 0.9, 0.96))
          const pull = Math.sin(segLerp(p, 0.76, 0.9) * Math.PI)
          this.tmpRightTarget.lerp(spec.boltHandle, up)
          this.tmpRightTarget.z += pull * 0.095
        }
      }
    }

    // 转换到世界坐标求解二骨 IK
    weaponPivot.localToWorld(this.tmpLeftTarget)
    weaponPivot.localToWorld(this.tmpRightTarget)

    this.tmpLeftPole.set(-0.46, -0.52, -0.14)
    this.tmpRightPole.set(0.48, -0.48, -0.04)
    camera.localToWorld(this.tmpLeftPole)
    camera.localToWorld(this.tmpRightPole)

    this.solveTwoBoneIK(this.leftArm, this.leftForeArm, this.leftHand, this.leftL1, this.leftL2, this.tmpLeftTarget, this.tmpLeftPole, true)
    this.solveTwoBoneIK(this.rightArm, this.rightForeArm, this.rightHand, this.rightL1, this.rightL2, this.tmpRightTarget, this.tmpRightPole, false)

    // 对齐双掌朝向，让装甲手套自然托住护木（左）与紧握握把（右）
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

    // 肘部弯曲平面方向（垂直于肩→手连线）
    this.tmpPole.subVectors(poleWorld, this.tmpP0)
    const proj = this.tmpPole.dot(this.tmpDir)
    this.tmpBend.copy(this.tmpPole).addScaledVector(this.tmpDir, -proj)
    if (this.tmpBend.lengthSq() < 1e-6) this.tmpBend.set(0, -1, 0)
    else this.tmpBend.normalize()

    const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    this.tmpElbow.copy(this.tmpP0).addScaledVector(this.tmpDir, L1 * cosA).addScaledVector(this.tmpBend, L1 * sinA)

    // 1) 上臂 local +Y 指向肘部
    this.aimBoneY(upper, this.tmpP0, this.tmpElbow, this.tmpBend, isLeft)
    upper.updateMatrixWorld(true)

    // 2) 前臂 local +Y 指向手部目标点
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

    // 稳定扭转轴避免护臂翻转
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
    // Soldier.glb 手掌：+Y 为手指伸展方向，-X 为掌心朝向
    if (isLeft) {
      this.tmpHandFwd.set(0.62, 0.34, -0.7).normalize()
      this.tmpHandPalm.set(0.18, 0.94, -0.22).normalize()
    } else {
      this.tmpHandFwd.set(-0.36, -0.22, -0.9).normalize()
      this.tmpHandPalm.set(-0.92, 0.28, -0.22).normalize()
    }
    weaponPivot.getWorldQuaternion(this.tmpQParent)
    this.tmpHandFwd.applyQuaternion(this.tmpQParent)
    this.tmpHandPalm.applyQuaternion(this.tmpQParent)

    // 构造右手坐标系：Y = fingers(+Y), X = -palm(手背), Z = X × Y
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
