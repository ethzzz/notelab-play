// 《赤线突击》专职第一人称高精连手枪械骨骼控制器（FPRig 扭转骨二骨解析 IK + 真实弹匣/拉机柄/泵动护木联动）
// + 世界空间玩家自身下身战靴步态与阴影投射（完全告别第三人称 Soldier 手臂硬掰导致的腕部扭曲与悬空穿模）。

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

/**
 * 按骨骼主导权重对 SkinnedMesh 三角面做几何级精准过滤（仅用于下身双腿/战靴阴影建模）。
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
      if (w > 0.32 && !ok) allowed = false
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

/**
 * 玩家自身世界空间下身双腿与战靴（挂到 scene）：低头可见装甲战靴步态并向地面投射真实阴影，
 * 完全剔除上身/腰带/手臂，零空心胸甲穿模。
 */
export class FirstPersonLowerBody {
  readonly bodyGroup = new THREE.Group()
  private mixer: THREE.AnimationMixer | null = null
  private actions: {
    idle: THREE.AnimationAction | null
    walk: THREE.AnimationAction | null
    run: THREE.AnimationAction | null
  } = { idle: null, walk: null, run: null }
  private activeClip: "idle" | "walk" | "run" = "idle"

  constructor(soldierGltf: GLTF) {
    const body = SkeletonUtils.clone(soldierGltf.scene) as THREE.Group
    body.traverse((obj) => {
      const n = obj.name
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (n.toLowerCase().includes("visor")) {
          mesh.visible = false
          return
        }
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          filterSkinnedMeshTriangles(
            mesh as THREE.SkinnedMesh,
            (bn) => bn.includes("Leg") || bn.includes("Foot") || bn.includes("Toe"),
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
    const findClip = (kw: string) => soldierGltf.animations.find((a) => a.name.toLowerCase().includes(kw)) ?? null
    const idleClip = findClip("idle")
    const walkClip = findClip("walk")
    const runClip = findClip("run")
    this.actions = {
      idle: idleClip ? mixer.clipAction(idleClip) : null,
      walk: walkClip ? mixer.clipAction(walkClip) : null,
      run: runClip ? mixer.clipAction(runClip) : null,
    }
    this.actions.idle?.play()
    this.mixer = mixer
  }

  update(dt: number, px: number, py: number, pz: number, yaw: number, speed: number, visible: boolean): void {
    this.bodyGroup.visible = visible
    if (!visible) return

    // 略微后移 10cm，低头俯视时刚好清晰看到双腿战靴步态而不截切大腿顶面
    this.bodyGroup.position.set(px + Math.sin(yaw) * 0.1, py, pz + Math.cos(yaw) * 0.1)
    this.bodyGroup.rotation.y = yaw

    if (this.mixer) {
      const desired: "idle" | "walk" | "run" = speed < 0.6 ? "idle" : speed > 8.2 ? "run" : "walk"
      if (desired !== this.activeClip) {
        const prev = this.actions[this.activeClip]
        const next = this.actions[desired] ?? this.actions.walk ?? this.actions.idle
        if (next && next !== prev) {
          next.reset().fadeIn(0.16).play()
          prev?.fadeOut(0.16)
          this.activeClip = desired
        }
      }
      this.mixer.update(dt * (desired === "run" ? 1.2 : 1.0))
    }
  }
}

// =========================================================================
// 专职第一人称连手 GLB 骨骼控制器（基于 FPRig 扭转骨骨架：零腕部扭曲！）
// =========================================================================

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _m = new THREE.Matrix4()
const _shoulder = new THREE.Vector3()
const _elbow = new THREE.Vector3()
const _wrist = new THREE.Vector3()
const _goal = new THREE.Vector3()
const _reach = new THREE.Vector3()
const _bend = new THREE.Vector3()
const _poleWorld = new THREE.Vector3()
const _targetP = new THREE.Vector3()
const _targetQ = new THREE.Quaternion()
const _rootPos = new THREE.Vector3()
const _rootQuat = new THREE.Quaternion()
const _rootScale = new THREE.Vector3()

interface SavedBone {
  b: THREE.Object3D
  p: THREE.Vector3
  q: THREE.Quaternion
}

/**
 * 针对 FPRig 专职第一人称扭转骨手臂的解析二骨 IK：
 * - 非换弹/非泵动时调用 reset()，100% 保持原厂艺术家烘焙的 0.0~0.27mm 零穿模握枪姿态；
 * - 换弹或拉动霰弹枪泵动护木时，沿原厂肘部自然折弯平面精准驱动左手，零麻花腕扭曲。
 */
export class FpArmIK {
  readonly up: THREE.Object3D | null
  readonly fo: THREE.Object3D | null
  readonly end: THREE.Object3D | null
  readonly ctrl: THREE.Object3D | null
  readonly hand: THREE.Object3D | null
  readonly ok: boolean
  private rest: SavedBone[] = []

  constructor(
    armRoot: THREE.Object3D,
    side: "L" | "R",
    shoulderOffset?: [number, number, number],
    handOffset?: [number, number, number],
  ) {
    const g = (n: string) => armRoot.getObjectByName(n) ?? null
    this.up = g(`UpArm_${side}`)
    this.fo = g(`Forearm_${side}`)
    this.end = g(`BoneTwist_01${side}_end`) ?? g(`BoneTwist_01.${side}_end`)
    this.ctrl = g(`IK_Hand_Cntrl_${side}`)
    this.hand = g(`Hand_${side}`)
    this.ok = !!(this.up && this.fo && this.end && this.ctrl && this.hand && this.up.parent && this.ctrl.parent)
    if (!this.ok) return

    armRoot.updateMatrixWorld(true)
    const gap = this.hand!.getWorldPosition(_v).sub(this.end!.getWorldPosition(_v2))
    if (gap.lengthSq() > 1e-8) {
      const sh = this.up!.getWorldPosition(_v2).add(gap)
      this.up!.position.copy(this.up!.parent!.worldToLocal(sh))
      this.up!.updateMatrixWorld(true)
    }

    const tracked = [this.up!.parent!, this.up!, this.fo!, this.ctrl!]
    this.rest = tracked.map((b) => ({ b, p: b.position.clone(), q: b.quaternion.clone() }))

    if (shoulderOffset || handOffset) {
      // 在未缩放的原厂 K=2 骨骼空间内一次性烘焙肩袖下压与托枪微调，使左肘贴底隐出、手指严丝合缝托住护木下缘
      const ctrlPos = this.ctrl!.getWorldPosition(new THREE.Vector3())
      const ctrlQuat = this.ctrl!.getWorldQuaternion(new THREE.Quaternion())
      if (handOffset) {
        ctrlPos.x += handOffset[0]
        ctrlPos.y += handOffset[1]
        ctrlPos.z += handOffset[2]
      }
      const shVec = shoulderOffset ? new THREE.Vector3(shoulderOffset[0], shoulderOffset[1], shoulderOffset[2]) : null
      this.solve(ctrlPos, ctrlQuat, null, 0, shVec)
      for (const r of this.rest) {
        r.p.copy(r.b.position)
        r.q.copy(r.b.quaternion)
      }
    }
  }

  reset(): void {
    if (!this.ok) return
    for (const r of this.rest) {
      r.b.position.copy(r.p)
      r.b.quaternion.copy(r.q)
    }
  }

  private swing(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return
    const delta = _q.setFromUnitVectors(from.normalize(), to.normalize())
    bone.matrixWorld.decompose(_v, _q2, _v2)
    delta.multiply(_q2)
    bone.parent!.matrixWorld.decompose(_v, _q2, _v2)
    bone.quaternion.copy(_q2.invert().multiply(delta))
    bone.updateMatrixWorld(true)
  }

  solve(
    posWorld: THREE.Vector3,
    quatWorld: THREE.Quaternion,
    poleWorld: THREE.Vector3 | null = null,
    poleK = 0,
    shoulderShift: THREE.Vector3 | null = null,
  ): void {
    if (!this.ok) return
    this.reset()
    const top = this.up!.parent!
    top.updateWorldMatrix(true, false)
    if (shoulderShift && top.parent) {
      top.position
        .setFromMatrixPosition(top.matrixWorld)
        .add(shoulderShift)
        .applyMatrix4(_m.copy(top.parent.matrixWorld).invert())
    }
    top.updateMatrixWorld(true)

    const S = _shoulder.setFromMatrixPosition(this.up!.matrixWorld)
    const E0 = _elbow.setFromMatrixPosition(this.fo!.matrixWorld)
    const W0 = _wrist.setFromMatrixPosition(this.end!.matrixWorld)

    const ctrlParent = this.ctrl!.parent!
    if (ctrlParent !== top.parent) ctrlParent.updateWorldMatrix(true, false)
    _m.copy(ctrlParent.matrixWorld).invert()
    this.ctrl!.position.copy(posWorld).applyMatrix4(_m)
    ctrlParent.matrixWorld.decompose(_v, _q, _v2)
    this.ctrl!.quaternion.copy(_q.invert().multiply(quatWorld))
    this.ctrl!.updateWorldMatrix(false, false)
    this.hand!.updateWorldMatrix(false, false)

    const W = _goal.setFromMatrixPosition(this.hand!.matrixWorld)
    const a = E0.distanceTo(S)
    const b = W0.distanceTo(E0)
    const SW = _reach.subVectors(W, S)
    const length = SW.length()
    if (length < 1e-5) return
    const d = clamp(length, Math.abs(a - b) + 1e-4, a + b - 1e-4)
    const x = SW.divideScalar(length)

    if (length !== d) {
      const delta = _v.copy(x).multiplyScalar(length - d)
      S.add(delta)
      E0.add(delta)
      W0.add(delta)
      this.up!.position.copy(S).applyMatrix4(_m.copy(top.matrixWorld).invert())
    }

    const u0 = _bend.subVectors(E0, S)
    const x0 = _v.subVectors(W0, S).normalize()
    u0.addScaledVector(x0, -u0.dot(x0))
    const rot = _q.setFromUnitVectors(x0, x)
    const u = u0.applyQuaternion(rot)
    u.addScaledVector(x, -u.dot(x))
    if (u.lengthSq() < 1e-8) u.set(0, -1, 0)
    else u.normalize()

    if (poleWorld && poleK > 0) {
      const up = _v.subVectors(poleWorld, S)
      up.addScaledVector(x, -up.dot(x))
      if (up.lengthSq() > 1e-8) {
        u.lerp(up.normalize(), poleK)
        u.addScaledVector(x, -u.dot(x)).normalize()
      }
    }

    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    const direction = _v.copy(x).multiplyScalar(cosA).addScaledVector(u, sinA)
    this.swing(this.up!, E0.sub(S), direction)

    const E1 = _elbow.setFromMatrixPosition(this.fo!.matrixWorld)
    const W1 = _wrist.setFromMatrixPosition(this.end!.matrixWorld)
    this.swing(this.fo!, W1.sub(E1), W.sub(E1))
  }
}

/**
 * 微调 FPRig 手指基础弯曲度（绕局部 Z 轴负向扣紧四指、绕局部 X 轴负向内收大拇指），
 * 防止指尖或大拇指在腰射与机瞄时向上探出枪管/照门视野。
 */
export function applyFpFingerRestCurl(
  armRoot: THREE.Object3D,
  side: "L" | "R",
  curl: { index?: number; others?: number; thumb?: number },
): void {
  const getBone = (i: number) => {
    const raw = `Bone_${side}.${String(i).padStart(3, "0")}`
    return armRoot.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(raw)) ?? armRoot.getObjectByName(raw) ?? null
  }
  const applyChain = (startIdx: number, amount: number, weights: [number, number, number], axis: THREE.Vector3) => {
    if (!amount) return
    for (let k = 0; k < 3; k++) {
      const b = getBone(startIdx + k)
      if (!b) continue
      b.quaternion.multiply(_q.setFromAxisAngle(axis, -amount * weights[k]))
    }
  }
  const zAxis = new THREE.Vector3(0, 0, 1)
  const xAxis = new THREE.Vector3(1, 0, 0)
  if (curl.index) applyChain(5, curl.index, [0.85, 0.9, 0.7], zAxis)
  if (curl.others) {
    applyChain(9, curl.others, [0.8, 1.0, 0.7], zAxis)
    applyChain(13, curl.others, [0.8, 1.0, 0.7], zAxis)
    applyChain(17, curl.others, [0.8, 1.0, 0.7], zAxis)
  }
  if (curl.thumb) applyChain(20, curl.thumb, [0.65, 0.85, 0.6], xAxis)
}

export interface FpWeaponNodes {
  weaponId: WeaponId
  /** 带缩放的根容器（挂在 weaponPivot 下），所有局部坐标均以 root 局部 K=2 空间为准 */
  root: THREE.Object3D
  ikL: FpArmIK
  magazine: THREE.Object3D | null
  magGrip: THREE.Object3D | null
  charging: THREE.Object3D | null
  pump: THREE.Object3D | null
}

/**
 * 单把专职连手武器的动作编排与局部部件/左手 IK 驱动器：
 * - 常态（腰射/战术腰射/精准瞄准）下零 IK 介入，完全保留艺术家烘焙握姿；
 * - 射击时联动真实 AK 拉机柄复进、M870 左手拉动泵动护木、AWM 枪机旋转拉栓；
 * - 换弹时驱动真实弹匣拔插/12号红壳霰弹逐发填装 + 左手战术手套追踪 + 精准机械节点音效！
 */
export class FpWeaponController {
  private readonly weaponId: WeaponId
  private readonly root: THREE.Object3D
  private readonly ikL: FpArmIK
  private readonly magazine: THREE.Object3D | null
  private readonly magGrip: THREE.Object3D | null
  private readonly charging: THREE.Object3D | null
  private readonly pump: THREE.Object3D | null

  private readonly magHomePos: THREE.Vector3 | null
  private readonly magHomeQuat: THREE.Quaternion | null
  private readonly chargingHomePos: THREE.Vector3 | null
  private readonly chargingHomeQuat: THREE.Quaternion | null
  private readonly pumpHomePos: THREE.Vector3 | null

  private homeLP = new THREE.Vector3()
  private homeLQ = new THREE.Quaternion()
  private homeCaptured = false

  // 在 root 局部（K=2）空间缓存的换弹交互点
  private magGripLocal = new THREE.Vector3()
  private chargingLocal = new THREE.Vector3()
  private loadPortLocal = new THREE.Vector3(0.0, 0.02, 0.22)
  private pouchLocal = new THREE.Vector3(-0.18, -0.58, 0.14)

  // 霰弹枪换弹左手持 12 号红壳黄铜底霰弹（挂在 Hand_L 上，K=2 空间尺寸）
  private shellProp: THREE.Group | null = null

  private lastCueStage = -1
  private outPos = new THREE.Vector3()
  private outRot = new THREE.Euler()
  private tmpOffset = new THREE.Vector3()
  private tmpLocalP = new THREE.Vector3()
  private tmpLocalQ = new THREE.Quaternion()
  private tmpExtraQ = new THREE.Quaternion()

  constructor(nodes: FpWeaponNodes) {
    this.weaponId = nodes.weaponId
    this.root = nodes.root
    this.ikL = nodes.ikL
    this.magazine = nodes.magazine
    this.magGrip = nodes.magGrip
    this.charging = nodes.charging
    this.pump = nodes.pump

    this.magHomePos = nodes.magazine ? nodes.magazine.position.clone() : null
    this.magHomeQuat = nodes.magazine ? nodes.magazine.quaternion.clone() : null
    this.chargingHomePos = nodes.charging ? nodes.charging.position.clone() : null
    this.chargingHomeQuat = nodes.charging ? nodes.charging.quaternion.clone() : null
    this.pumpHomePos = nodes.pump ? nodes.pump.position.clone() : null

    if (nodes.weaponId === "shotgun" && this.ikL.hand) {
      this.shellProp = this.createShotgunShellProp()
      this.shellProp.visible = false
      // Hand_L 在 K=2 空间下，位置微调至掌心前缘
      this.shellProp.position.set(0.0, 0.075, 0.025)
      this.shellProp.rotation.set(0.25, 0.15, Math.PI / 2)
      this.ikL.hand.add(this.shellProp)
    }
  }

  private createShotgunShellProp(): THREE.Group {
    const g = new THREE.Group()
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.34, metalness: 0.16 })
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a326, roughness: 0.24, metalness: 0.92 })
    // K=2 空间：真实 12ga 霰弹长 ~58mm、直径 ~20mm → K 空间约 0.115 / r=0.019
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.092, 12), redMat)
    hull.rotation.x = Math.PI / 2
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.028, 12), brassMat)
    rim.rotation.x = Math.PI / 2
    rim.position.z = 0.056
    g.add(hull, rim)
    return g
  }

  private captureHomeOnce(): void {
    if (this.homeCaptured || !this.ikL.ok) return
    this.ikL.reset()
    this.root.updateMatrixWorld(true)
    const inv = _m.copy(this.root.matrixWorld).invert()
    const rel = new THREE.Matrix4().multiplyMatrices(inv, this.ikL.ctrl!.matrixWorld)
    rel.decompose(this.homeLP, this.homeLQ, _v)

    const toRoot = (obj: THREE.Object3D | null, fallback: THREE.Vector3) => {
      if (!obj) return fallback.clone()
      obj.updateWorldMatrix(true, false)
      return obj.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)
    }

    if (this.magGrip) {
      this.magGripLocal.copy(toRoot(this.magGrip, this.homeLP))
    } else if (this.magazine) {
      this.magGripLocal.copy(toRoot(this.magazine, this.homeLP)).add(new THREE.Vector3(0, -0.14, 0))
    }
    if (this.charging) {
      this.chargingLocal.copy(toRoot(this.charging, this.homeLP))
    }
    this.homeCaptured = true
  }

  /** 切枪或中断换弹时立即复位所有可动件与左手 IK，绝不遗留悬空弹匣或变形手臂 */
  resetPose(): void {
    this.lastCueStage = -1
    if (this.magazine && this.magHomePos && this.magHomeQuat) {
      this.magazine.position.copy(this.magHomePos)
      this.magazine.quaternion.copy(this.magHomeQuat)
      this.magazine.visible = true
    }
    if (this.charging && this.chargingHomePos && this.chargingHomeQuat) {
      this.charging.position.copy(this.chargingHomePos)
      this.charging.quaternion.copy(this.chargingHomeQuat)
    }
    if (this.pump && this.pumpHomePos) {
      this.pump.position.copy(this.pumpHomePos)
    }
    if (this.shellProp) this.shellProp.visible = false
    this.ikL.reset()
  }

  /** 计算 weaponPivot 的换弹/拉栓/泵动姿态增量与机械节点音效触发点 */
  computeActionPose(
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
      if (this.weaponId === "shotgun" && pumpAnim > 0) {
        const s = Math.sin(pumpAnim * Math.PI)
        this.outPos.set(0, s * 0.012, s * 0.018)
        this.outRot.set(s * 0.09, 0, s * 0.07)
      } else if (this.weaponId === "railgun" && boltCycleAnim > 0) {
        const s = Math.sin(boltCycleAnim * Math.PI)
        this.outPos.set(-s * 0.016, s * 0.01, s * 0.014)
        this.outRot.set(s * 0.07, 0.04 * s, s * 0.2)
      }
      return { extraPos: this.outPos, extraRot: this.outRot, audioCue }
    }

    const p = clamp(reloadProgress, 0, 1)

    if (this.weaponId === "rifle") {
      const tiltIn = segLerp(p, 0, 0.14)
      const tiltOut = 1 - segLerp(p, 0.88, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.62 && p < 0.72 ? Math.sin(((p - 0.62) / 0.1) * Math.PI) : 0
      const rackBump = p > 0.78 && p < 0.88 ? Math.sin(((p - 0.78) / 0.1) * Math.PI) : 0

      this.outPos.set(-0.032 * hold, 0.052 * hold + seatBump * 0.024, 0.022 * hold + rackBump * 0.018)
      this.outRot.set(0.14 * hold + seatBump * 0.07, 0.1 * hold, 0.36 * hold - rackBump * 0.12)

      if (p >= 0.22 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.62 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.78 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    } else if (this.weaponId === "shotgun") {
      const liftIn = segLerp(p, 0, 0.14)
      const liftOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = liftIn * liftOut
      let shellJolt = 0
      if (p >= 0.16 && p < 0.76) {
        const sub = ((p - 0.16) / 0.6) * 3
        const frac = sub - Math.floor(sub)
        shellJolt = frac > 0.58 ? Math.sin(((frac - 0.58) / 0.42) * Math.PI) : 0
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

      this.outPos.set(-0.024 * hold, 0.042 * hold + shellJolt * 0.018, 0.024 * hold + rack * 0.022)
      this.outRot.set(0.2 * hold + shellJolt * 0.06, 0.08 * hold, -0.44 * hold + rack * 0.24)
    } else {
      const tiltIn = segLerp(p, 0, 0.14)
      const tiltOut = 1 - segLerp(p, 0.9, 1.0)
      const hold = tiltIn * tiltOut
      const seatBump = p > 0.58 && p < 0.68 ? Math.sin(((p - 0.58) / 0.1) * Math.PI) : 0
      const boltBump = p > 0.74 && p < 0.88 ? Math.sin(((p - 0.74) / 0.14) * Math.PI) : 0

      this.outPos.set(-0.026 * hold, 0.045 * hold + seatBump * 0.02, 0.022 * hold + boltBump * 0.016)
      this.outRot.set(0.12 * hold + seatBump * 0.06, 0.09 * hold, 0.34 * hold - boltBump * 0.12)

      if (p >= 0.2 && this.lastCueStage < 1) { this.lastCueStage = 1; audioCue = "magOut" }
      else if (p >= 0.58 && this.lastCueStage < 2) { this.lastCueStage = 2; audioCue = "magIn" }
      else if (p >= 0.75 && this.lastCueStage < 3) { this.lastCueStage = 3; audioCue = "boltRack" }
    }

    return { extraPos: this.outPos, extraRot: this.outRot, audioCue }
  }

  /** 在 weaponPivot 完成位置更新后调用：驱动真实弹匣/拉机柄/泵动护木以及 FPRig 左手解析 IK */
  applyRigPose(
    camera: THREE.Camera,
    reloading: boolean,
    reloadProgress: number,
    pumpAnim: number,
    boltCycleAnim: number,
    boltRecoilAnim: number,
  ): void {
    this.captureHomeOnce()

    // 1. 先恢复所有活动件基线
    if (this.magazine && this.magHomePos && this.magHomeQuat) {
      this.magazine.position.copy(this.magHomePos)
      this.magazine.quaternion.copy(this.magHomeQuat)
      this.magazine.visible = true
    }
    if (this.charging && this.chargingHomePos && this.chargingHomeQuat) {
      this.charging.position.copy(this.chargingHomePos)
      this.charging.quaternion.copy(this.chargingHomeQuat)
    }
    if (this.pump && this.pumpHomePos) {
      this.pump.position.copy(this.pumpHomePos)
    }
    if (this.shellProp) this.shellProp.visible = false

    // 2. 非换弹状态：仅处理开火后拉机柄/泵动/拉栓，其余时间 100% 保持原厂零穿模握姿
    if (!reloading) {
      if (this.weaponId === "rifle" && this.charging && this.chargingHomePos && boltRecoilAnim > 0) {
        const kick = Math.sin(boltRecoilAnim * Math.PI)
        this.charging.position.z = this.chargingHomePos.z + kick * 0.11
      }

      if (this.weaponId === "shotgun" && pumpAnim > 0) {
        const s = Math.sin(pumpAnim * Math.PI)
        const stroke = 0.21 * s
        if (this.pump && this.pumpHomePos) {
          this.pump.position.z = this.pumpHomePos.z + stroke
        }
        this.tmpOffset.set(0, 0, stroke)
        this.solveLeftOffset(camera, this.tmpOffset, null, 0.35)
        return
      }

      if (this.weaponId === "railgun" && this.charging && this.chargingHomePos && this.chargingHomeQuat && boltCycleAnim > 0) {
        const b = 1 - boltCycleAnim
        const lift = segLerp(b, 0.0, 0.22) * (1 - segLerp(b, 0.78, 1.0))
        const pull = Math.sin(segLerp(b, 0.2, 0.78) * Math.PI)
        this.charging.position.set(
          this.chargingHomePos.x - lift * 0.012,
          this.chargingHomePos.y + lift * 0.036,
          this.chargingHomePos.z + pull * 0.13,
        )
        this.charging.quaternion.copy(this.chargingHomeQuat).multiply(
          this.tmpExtraQ.setFromEuler(new THREE.Euler(0, 0, lift * 0.95)),
        )
      }

      this.ikL.reset()
      return
    }

    // 3. 多阶段战术换弹：真实可动部件与 FPRig 左手战术手套精准联动
    const p = clamp(reloadProgress, 0, 1)

    if (this.weaponId === "rifle") {
      // AK-47：左手抓弯钢弹匣 -> 向下拔出换新匣 -> 猛插回弹匣井 -> 拉动右侧真实拉机柄 -> 归位护木
      if (p < 0.22) {
        const t = segLerp(p, 0.02, 0.22)
        this.tmpLocalP.copy(this.homeLP).lerp(this.magGripLocal, t)
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.7)
      } else if (p < 0.44) {
        const t = segLerp(p, 0.22, 0.44)
        this.moveMagRelative(0, -0.24 * t, 0.05 * t, -0.28 * t)
        this.tmpLocalP.copy(this.magGripLocal).add(new THREE.Vector3(-0.04 * t, -0.24 * t, 0.05 * t))
        if (this.magazine && p > 0.41) this.magazine.visible = false
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.8)
      } else if (p < 0.64) {
        const t = segLerp(p, 0.46, 0.64)
        const invT = 1 - t
        if (this.magazine) this.magazine.visible = p >= 0.47
        this.moveMagRelative(0, -0.24 * invT, 0.05 * invT, -0.28 * invT)
        this.tmpLocalP.copy(this.magGripLocal).add(new THREE.Vector3(-0.04 * invT, -0.24 * invT, 0.05 * invT))
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.8)
      } else if (p < 0.88) {
        // 伸向 AK 拉机柄并拉回释放
        const reach = segLerp(p, 0.64, 0.76)
        const pull = Math.sin(segLerp(p, 0.76, 0.88) * Math.PI)
        if (this.charging && this.chargingHomePos) {
          this.charging.position.z = this.chargingHomePos.z + pull * 0.13
        }
        const boltHand = this.tmpOffset.copy(this.chargingLocal).add(new THREE.Vector3(-0.04, -0.08, 0.06 + pull * 0.13))
        this.tmpLocalP.copy(this.magGripLocal).lerp(boltHand, reach)
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.7)
      } else {
        const t = segLerp(p, 0.88, 1.0)
        const boltHand = this.tmpOffset.copy(this.chargingLocal).add(new THREE.Vector3(-0.04, -0.08, 0.06))
        this.tmpLocalP.copy(boltHand).lerp(this.homeLP, t)
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.6 * (1 - t))
      }
      return
    }

    if (this.weaponId === "shotgun") {
      // Remington 870：左手下探至腰间取 12 号红壳霰弹 -> 连续 3 发顶入底侧装填口 -> 归位泵动护木拉动上膛
      if (p < 0.16) {
        const t = segLerp(p, 0.02, 0.16)
        this.tmpLocalP.copy(this.homeLP).lerp(this.loadPortLocal, t)
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.65)
      } else if (p < 0.76) {
        const sub = ((p - 0.16) / 0.6) * 3
        const frac = sub - Math.floor(sub)
        const dip = Math.sin(frac * Math.PI)
        this.tmpLocalP.copy(this.loadPortLocal).lerp(this.pouchLocal, dip * 0.72)
        if (this.shellProp) this.shellProp.visible = frac > 0.25 && frac < 0.88
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.78)
      } else if (p < 0.94) {
        const backToPump = segLerp(p, 0.76, 0.82)
        const rack = Math.sin(segLerp(p, 0.8, 0.94) * Math.PI)
        const stroke = 0.16 * rack
        if (this.pump && this.pumpHomePos) {
          this.pump.position.z = this.pumpHomePos.z + stroke
        }
        this.tmpLocalP.copy(this.loadPortLocal).lerp(this.homeLP, backToPump)
        this.tmpLocalP.z += stroke
        this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.5 * (1 - backToPump) + 0.25)
      } else {
        this.ikL.reset()
      }
      return
    }

    // AWM 狙击步枪：左手拔出真实底部方匣 -> 换入新弹匣 -> 旋转拉动真实枪栓 -> 归位前托
    if (p < 0.2) {
      const t = segLerp(p, 0.02, 0.2)
      this.tmpLocalP.copy(this.homeLP).lerp(this.magGripLocal, t)
      this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.7)
    } else if (p < 0.42) {
      const t = segLerp(p, 0.2, 0.42)
      this.moveMagRelative(0, -0.24 * t, 0.02 * t, 0)
      this.tmpLocalP.copy(this.magGripLocal).add(new THREE.Vector3(-0.03 * t, -0.24 * t, 0.02 * t))
      if (this.magazine && p > 0.39) this.magazine.visible = false
      this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.8)
    } else if (p < 0.62) {
      const t = segLerp(p, 0.44, 0.62)
      const invT = 1 - t
      if (this.magazine) this.magazine.visible = p >= 0.45
      this.moveMagRelative(0, -0.24 * invT, 0.02 * invT, 0)
      this.tmpLocalP.copy(this.magGripLocal).add(new THREE.Vector3(-0.03 * invT, -0.24 * invT, 0.02 * invT))
      this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.8)
    } else {
      const t = segLerp(p, 0.62, 0.82)
      this.tmpLocalP.copy(this.magGripLocal).lerp(this.homeLP, t)
      this.solveLeftLocal(camera, this.tmpLocalP, this.homeLQ, 0.6 * (1 - t))
      if (p >= 0.72 && p <= 0.94 && this.charging && this.chargingHomePos && this.chargingHomeQuat) {
        const b = (p - 0.72) / 0.22
        const lift = segLerp(b, 0.0, 0.24) * (1 - segLerp(b, 0.76, 1.0))
        const pull = Math.sin(segLerp(b, 0.22, 0.76) * Math.PI)
        this.charging.position.set(
          this.chargingHomePos.x - lift * 0.012,
          this.chargingHomePos.y + lift * 0.036,
          this.chargingHomePos.z + pull * 0.13,
        )
        this.charging.quaternion.copy(this.chargingHomeQuat).multiply(
          this.tmpExtraQ.setFromEuler(new THREE.Euler(0, 0, lift * 0.95)),
        )
      }
      if (p > 0.84) this.ikL.reset()
    }
  }

  private moveMagRelative(dx: number, dy: number, dz: number, pitchX: number): void {
    if (!this.magazine || !this.magHomePos || !this.magHomeQuat) return
    // AK 的 Gun_ak47 有 1.2575 统一缩放，按父节点世界缩放换算以保证视觉位移一致
    const parentScale = this.magazine.parent
      ? Math.max(0.2, this.magazine.parent.getWorldScale(_v).y / Math.max(0.1, this.root.getWorldScale(_v2).y))
      : 1
    this.magazine.position.set(
      this.magHomePos.x + dx / parentScale,
      this.magHomePos.y + dy / parentScale,
      this.magHomePos.z + dz / parentScale,
    )
    if (Math.abs(pitchX) > 1e-4) {
      this.magazine.quaternion.copy(this.magHomeQuat).multiply(
        this.tmpExtraQ.setFromEuler(new THREE.Euler(pitchX, 0, 0)),
      )
    }
  }

  private solveLeftOffset(
    camera: THREE.Camera,
    offsetLocal: THREE.Vector3,
    rotQ: THREE.Quaternion | null,
    poleK: number,
  ): void {
    this.tmpLocalP.copy(this.homeLP).add(offsetLocal)
    this.tmpLocalQ.copy(this.homeLQ)
    if (rotQ) this.tmpLocalQ.premultiply(rotQ)
    this.solveLeftLocal(camera, this.tmpLocalP, this.tmpLocalQ, poleK)
  }

  private solveLeftLocal(
    camera: THREE.Camera,
    posLocal: THREE.Vector3,
    quatLocal: THREE.Quaternion,
    poleK: number,
  ): void {
    if (!this.ikL.ok) return
    this.root.updateMatrixWorld(true)
    this.root.matrixWorld.decompose(_rootPos, _rootQuat, _rootScale)
    _targetP.copy(posLocal).applyMatrix4(this.root.matrixWorld)
    _targetQ.copy(quatLocal).premultiply(_rootQuat)
    // 左肘自然下垂至相机左下方（绝不外翻入镜挡视野）
    _poleWorld.set(-0.46, -0.84, 0.12).applyMatrix4(camera.matrixWorld)
    this.ikL.solve(_targetP, _targetQ, _poleWorld, poleK)
  }
}
