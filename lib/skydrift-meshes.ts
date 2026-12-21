// 《星海巡航》高精度程序化 3D 建模、PBR 材质与自定义 GLSL Shader
// 设计底线：全采用 Lathe / Extrude(bezier bevel) / Torus / Sphere 平滑曲面 + PMREM 环境反射，彻底告别方块拼凑感。

import * as THREE from "three"
import type { CraftSpec } from "./skydrift-types"

/** 生成精细拉丝航空金属粗糙度/微凹凸贴图（CanvasTexture） */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const ctx = c.getContext("2d")!
  ctx.fillStyle = "#888888"
  ctx.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y++) {
    const v = 120 + Math.floor(Math.sin(y * 0.45) * 10 + Math.random() * 24)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(0, y, 256, 1)
  }
  // 细微舱板接缝线
  ctx.strokeStyle = "rgba(40,40,40,0.4)"
  ctx.lineWidth = 1.5
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke()
  }
  ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke()
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  return tex
}

/** 创建大气散射天空穹顶（随航程平滑插值晨曦 / 碧空 / 紫霞三套天色） */
export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color("#2563a6") },
    uHorizon: { value: new THREE.Color("#f8c9a8") },
    uSunColor: { value: new THREE.Color("#fff4d6") },
    uSunDir: { value: new THREE.Vector3(0.18, 0.22, -1).normalize() },
    uTime: { value: 0 },
    uStarAlpha: { value: 0 },
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uStarAlpha;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.95 + 0.08, 0.0, 1.0);
        // 柔和指数大气过渡
        float t = pow(h, 0.58);
        vec3 col = mix(uHorizon, uZenith, t);

        // 地平线暖雾辉带
        float band = exp(-abs(d.y - 0.02) * 8.5);
        col = mix(col, uSunColor * 0.92 + uHorizon * 0.15, band * 0.36);

        // 太阳本体 + 双层Mie大气散射光晕
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9965, 0.999, sunDot);
        float sunGlow = pow(sunDot, 22.0) * 0.62;
        float sunWide = pow(sunDot, 4.5) * 0.24;
        col += uSunColor * (sunDisc * 1.45 + sunGlow + sunWide);

        // 紫霞暮光时淡入高空星点
        if (uStarAlpha > 0.01 && d.y > 0.05) {
          vec2 suv = floor((d.xz / (d.y + 0.25)) * 180.0);
          float s = hash(suv);
          float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + s * 62.8);
          float star = step(0.9968, s) * twinkle * smoothstep(0.05, 0.45, d.y);
          col += vec3(0.92, 0.95, 1.0) * star * uStarAlpha;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), mat)
  return { mesh, uniforms }
}

/** 创建脚下翻涌的 FBM 云海（金色次表面散射镶边 + 远景大气熔融） */
export function createCloudOcean() {
  const uniforms = {
    uTime: { value: 0 },
    uCloudTop: { value: new THREE.Color("#fff4ec") },
    uCloudBot: { value: new THREE.Color("#93a5c4") },
    uCloudRim: { value: new THREE.Color("#ffd8a8") },
    uFogColor: { value: new THREE.Color("#ecc6b4") },
    uSpeedOffset: { value: 0 },
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeedOffset;
      varying vec2 vUv;
      varying float vHeight;
      varying float vDist;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 np = vec2(pos.x * 0.028, pos.z * 0.024 - uSpeedOffset * 0.024);
        float h = fbm(np) * 1.0 + fbm(np * 1.9 + 4.3) * 0.38;
        pos.y += (h - 0.55) * 9.5;
        vHeight = clamp(h * 0.85, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCloudTop;
      uniform vec3 uCloudBot;
      uniform vec3 uCloudRim;
      uniform vec3 uFogColor;
      varying float vHeight;
      varying float vDist;

      void main() {
        vec3 base = mix(uCloudBot, uCloudTop, smoothstep(0.2, 0.88, vHeight));
        // 云顶金色镶边高光
        float rim = smoothstep(0.62, 0.96, vHeight);
        vec3 col = mix(base, uCloudRim, rim * 0.45);
        // 远方无缝融入地平线大气雾
        float fogFactor = smoothstep(65.0, 215.0, vDist);
        col = mix(col, uFogColor, fogFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const geo = new THREE.PlaneGeometry(360, 360, 92, 92)
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, -11.5, -105)
  return { mesh, uniforms }
}

/** 创建流线型航空金属滑翔飞艇（全平滑曲面建模，无方块） */
export function createGliderMesh(spec: CraftSpec, bumpTex: THREE.Texture) {
  const root = new THREE.Group()
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    bumpMap: bumpTex,
    bumpScale: 0.015,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    metalness: 0.58,
    roughness: 0.22,
    clearcoat: 0.8,
  })
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    metalness: 0.85,
    roughness: 0.3,
  })
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: spec.canopyColor,
    metalness: 0.12,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.6,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.glowColor,
    emissive: spec.glowColor,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  })

  // 1. 流线机身（LatheGeometry 纺锤航空气动体，前端朝 -Z）
  const fusePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 2.35),
    new THREE.Vector2(0.28, 2.05),
    new THREE.Vector2(0.52, 1.35),
    new THREE.Vector2(0.62, 0.35),
    new THREE.Vector2(0.58, -0.7),
    new THREE.Vector2(0.42, -1.65),
    new THREE.Vector2(0.26, -2.15),
    new THREE.Vector2(0.0, -2.25),
  ]
  const fuseGeo = new THREE.LatheGeometry(fusePts, 32)
  fuseGeo.rotateX(-Math.PI / 2)
  fuseGeo.scale(1.0, 0.62, 1.0)
  const fuse = new THREE.Mesh(fuseGeo, bodyMat)
  fuse.castShadow = true
  fuse.receiveShadow = true
  root.add(fuse)

  // 2. 机鼻精致涂装饰环
  const noseBand = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 12, 28), accentMat)
  noseBand.position.set(0, 0.0, -1.45)
  noseBand.scale.set(1.0, 0.68, 1.0)
  root.add(noseBand)

  // 3. 气泡流线玻璃座舱（MeshPhysicalMaterial 清漆镀膜反射天空）
  const canopyGeo = new THREE.SphereGeometry(0.48, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56)
  canopyGeo.scale(0.86, 0.72, 1.95)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.2, -0.35)
  root.add(canopy)

  // 4. 优雅曲面后掠主翼（ExtrudeGeometry + 倒角）
  const wingShape = new THREE.Shape()
  wingShape.moveTo(0.28, 0.75)
  wingShape.bezierCurveTo(1.2, 0.62, 2.3, 0.05, 3.05, -0.72)
  wingShape.quadraticCurveTo(3.18, -0.92, 2.98, -1.04)
  wingShape.bezierCurveTo(2.1, -0.9, 1.1, -0.68, 0.35, -0.72)
  wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 20,
  })
  wingGeo.rotateX(-Math.PI / 2)

  const rightWing = new THREE.Mesh(wingGeo, bodyMat)
  rightWing.position.set(0, -0.05, 0.05)
  rightWing.castShadow = true
  root.add(rightWing)

  const leftWing = rightWing.clone()
  leftWing.scale.x = -1
  root.add(leftWing)

  // 翼面发光能量饰条 + 翼尖航行灯
  for (const side of [-1, 1]) {
    const stripGeo = new THREE.CapsuleGeometry(0.028, 1.65, 6, 10)
    stripGeo.rotateZ(Math.PI / 2)
    stripGeo.rotateY(side * 0.42)
    const strip = new THREE.Mesh(stripGeo, glowMat)
    strip.position.set(side * 1.45, 0.055, 0.25)
    root.add(strip)

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), glowMat)
    tip.position.set(side * 3.02, 0.02, 0.85)
    root.add(tip)

    // 外倾双斜垂尾翼（更显竞速感）
    const finShape = new THREE.Shape()
    finShape.moveTo(0, 0)
    finShape.quadraticCurveTo(0.35, 0.12, 0.65, 0.86)
    finShape.quadraticCurveTo(0.5, 0.96, 0.22, 0.88)
    finShape.lineTo(-0.35, 0)
    finShape.closePath()
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.025,
      bevelSegments: 2,
    })
    finGeo.rotateY(Math.PI / 2)
    const fin = new THREE.Mesh(finGeo, accentMat)
    fin.position.set(side * 0.48, 0.12, 1.1)
    fin.rotation.z = -side * 0.52
    fin.castShadow = true
    root.add(fin)

    // 流线型双引擎短舱
    const podPts = [
      new THREE.Vector2(0.0, 0.92),
      new THREE.Vector2(0.18, 0.72),
      new THREE.Vector2(0.24, 0.18),
      new THREE.Vector2(0.22, -0.58),
      new THREE.Vector2(0.16, -0.92),
    ]
    const podGeo = new THREE.LatheGeometry(podPts, 20)
    podGeo.rotateX(Math.PI / 2)
    const pod = new THREE.Mesh(podGeo, darkMetalMat)
    pod.position.set(side * 0.86, -0.1, 0.78)
    pod.castShadow = true
    root.add(pod)

    const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.026, 10, 20), accentMat)
    nozzle.position.set(side * 0.86, -0.1, 1.66)
    root.add(nozzle)
  }

  // 双引擎等离子推进焰锥
  const flameGeo = new THREE.ConeGeometry(0.145, 1.55, 16, 1, true)
  flameGeo.rotateX(Math.PI / 2)
  flameGeo.translate(0, 0, 0.75)
  const flameMat = new THREE.MeshBasicMaterial({
    color: spec.glowColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const flameL = new THREE.Mesh(flameGeo, flameMat)
  flameL.position.set(-0.86, -0.1, 1.65)
  const flameR = flameL.clone()
  flameR.position.x = 0.86
  root.add(flameL, flameR)

  // 中央主喷口核心光环
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 12, 24), glowMat)
  coreRing.position.set(0, 0.0, 2.02)
  root.add(coreRing)

  // 护盾球形微光（受击或满护盾低透明闪耀）
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 24, 16),
    new THREE.MeshBasicMaterial({
      color: spec.glowColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    }),
  )
  shieldMesh.scale.set(1.22, 0.56, 0.96)
  root.add(shieldMesh)

  return { root, flameL, flameR, shieldMesh, glowMat }
}

/** 创建浮空能量星环（穿过加速 + 连击倍率） */
export function createGateMesh() {
  const group = new THREE.Group()
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: "#cbd5e1",
    metalness: 0.82,
    roughness: 0.22,
    clearcoat: 0.7,
  })
  const outer = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.22, 16, 48), outerMat)
  group.add(outer)

  const innerMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0ea5e9",
    emissiveIntensity: 2.2,
    roughness: 0.15,
  })
  const inner = new THREE.Mesh(new THREE.TorusGeometry(2.96, 0.095, 12, 48), innerMat)
  group.add(inner)

  // 四向流线稳流翼鳍
  const finGeo = new THREE.ConeGeometry(0.24, 1.35, 8)
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4
    const fin = new THREE.Mesh(finGeo, outerMat)
    fin.position.set(Math.cos(a) * 3.85, Math.sin(a) * 3.85, 0)
    fin.rotation.z = a - Math.PI / 2
    group.add(fin)
  }

  // 半透明旋转能量涡环
  const portalMat = new THREE.MeshBasicMaterial({
    color: "#7dd3fc",
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const portal = new THREE.Mesh(new THREE.CircleGeometry(2.88, 36), portalMat)
  group.add(portal)

  return { group, innerMat, portalMat }
}

/** 创建星辉光晶（收集加分 + 微充氮气） */
export function createCrystalMesh() {
  const group = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({
    color: "#fde047",
    emissive: "#f59e0b",
    emissiveIntensity: 1.4,
    metalness: 0.25,
    roughness: 0.08,
    clearcoat: 1.0,
  })
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), mat)
  gem.scale.set(0.75, 1.35, 0.75)
  group.add(gem)

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.04, 8, 28),
    new THREE.MeshBasicMaterial({
      color: "#fef08a",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  ring.rotation.x = Math.PI / 2.6
  group.add(ring)
  return { group, gem, ring }
}

/** 创建光滑磁能警戒浮标障碍（赤红双旋转金属环 + 能量核心，一眼辨识危险！） */
export function createHazardMesh() {
  const group = new THREE.Group()
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: "#f43f5e",
    emissive: "#e11d48",
    emissiveIntensity: 1.65,
    metalness: 0.3,
    roughness: 0.18,
    clearcoat: 0.9,
  })
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 2), coreMat)
  group.add(core)

  const ringMat = new THREE.MeshStandardMaterial({
    color: "#334155",
    metalness: 0.85,
    roughness: 0.26,
  })
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.14, 12, 32), ringMat)
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.1, 10, 28), coreMat)
  r2.rotation.x = Math.PI / 2
  group.add(r1, r2)

  return { group, r1, r2 }
}

/** 创建光滑流线云端浮岛（远景装饰，营造壮丽高空纵深感） */
export function createFloatingIslandMesh(scale = 1) {
  const group = new THREE.Group()

  // 倒锥岩石底（Lathe 平滑削切，绝非方块）
  const rockPts = [
    new THREE.Vector2(0.0, -5.8),
    new THREE.Vector2(1.2, -4.0),
    new THREE.Vector2(2.6, -2.0),
    new THREE.Vector2(3.8, -0.3),
    new THREE.Vector2(4.0, 0.4),
    new THREE.Vector2(0.0, 0.5),
  ]
  const rockGeo = new THREE.LatheGeometry(rockPts, 18)
  const rockMat = new THREE.MeshStandardMaterial({
    color: "#57657a",
    roughness: 0.88,
    metalness: 0.06,
    flatShading: true,
  })
  const rock = new THREE.Mesh(rockGeo, rockMat)
  group.add(rock)

  // 圆润草甸冠顶
  const topGeo = new THREE.SphereGeometry(4.05, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42)
  topGeo.scale(1, 0.36, 1)
  const topMat = new THREE.MeshStandardMaterial({
    color: "#4da37f",
    roughness: 0.82,
    metalness: 0.02,
  })
  const top = new THREE.Mesh(topGeo, topMat)
  top.position.y = 0.25
  group.add(top)

  // 环绕浮岛的薄纱云带
  const cloudBand = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.48, 8, 24),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.32, depthWrite: false }),
  )
  cloudBand.rotation.x = Math.PI / 2
  cloudBand.position.y = -0.9
  group.add(cloudBand)

  // 浮岛上点缀 1 座极简流线白色尖塔
  const spireGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 3.2),
    new THREE.Vector2(0.18, 2.0),
    new THREE.Vector2(0.45, 0.6),
    new THREE.Vector2(0.65, 0.0),
  ], 16)
  const spireMat = new THREE.MeshPhysicalMaterial({
    color: "#f1f5f9",
    metalness: 0.3,
    roughness: 0.25,
    clearcoat: 0.8,
  })
  const spire = new THREE.Mesh(spireGeo, spireMat)
  spire.position.set(0.5, 1.15, -0.4)
  group.add(spire)

  group.scale.setScalar(scale)
  return group
}
