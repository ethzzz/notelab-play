// 《星海巡航》高精度程序化 3D 建模工厂（NormalMap + EmissiveMap + 多敌机 + 多场景建筑 + 星际环行星）
// 所有纹理烘焙独立于 ./skydrift-textures.ts；多场景/多敌机配置统一声明于 ./skydrift-scenes.ts。

import * as THREE from "three"
import type { CraftSpec } from "./skydrift-types"
import type { BossArchetype, EnemyKind, PropKind } from "./skydrift-scenes"
import { createSkyTextures, type SkyTextures } from "./skydrift-textures"

export { createSkyTextures, type SkyTextures }

function seededRand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 递归释放 Object3D 树内的 geometry 与 material（跳过共享纹理与 Sprite 全局默认几何体） */
export function disposeObjectTree(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>()
  const mats = new Set<THREE.Material>()
  obj.traverse((child) => {
    if (!(child instanceof THREE.Sprite)) {
      const geo = (child as { geometry?: THREE.BufferGeometry }).geometry
      if (geo) geos.add(geo)
    }
    const mat = (child as { material?: THREE.Material | THREE.Material[] }).material
    if (Array.isArray(mat)) mat.forEach((m) => mats.add(m))
    else if (mat) mats.add(mat)
  })
  geos.forEach((g) => g.dispose())
  mats.forEach((m) => m.dispose())
}

// ==================== 天穹 / 星际环行星 / 能量网格云海 ====================

export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color("#040916") },
    uHorizon: { value: new THREE.Color("#0b3556") },
    uSunColor: { value: new THREE.Color("#7dd3fc") },
    uSunDir: { value: new THREE.Vector3(0.45, 0.34, -1).normalize() },
    uTime: { value: 0 },
    uStarAlpha: { value: 0.92 },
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
        float h = clamp(d.y * 0.95 + 0.06, 0.0, 1.0);
        float t = pow(h, 0.5);
        vec3 col = mix(uHorizon, uZenith, t);

        // 地平线冷冽电离层辉带
        float band = exp(-abs(d.y - 0.015) * 9.8);
        col += uSunColor * band * 0.22;

        // 极光能量流动丝带
        if (d.y > 0.04) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.7;
          float aurora = sin(cuv.x * 2.4 + uTime * 0.14) * cos(cuv.y * 3.1 - cuv.x * 0.85);
          float cMask = smoothstep(0.38, 0.96, aurora) * smoothstep(0.05, 0.25, d.y) * smoothstep(0.82, 0.32, d.y);
          col += uSunColor * cMask * 0.15;
        }

        // 克制的远方恒星冷光（零刺眼白斑）
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9982, 0.9994, sunDot);
        float sunGlow = pow(sunDot, 32.0) * 0.34;
        float sunWide = pow(sunDot, 6.0) * 0.13;
        col += uSunColor * (sunDisc * 0.85 + sunGlow + sunWide);

        // 柔和斜贯银河星尘带（低对比度烘托深空层次，不抢占弹幕视线）
        float galCoord = d.x * 0.62 - d.y * 0.72 + d.z * 0.31;
        float galBand = exp(-galCoord * galCoord * 12.0) * smoothstep(0.0, 0.24, d.y);
        float dust = 0.5 + 0.5 * sin(d.x * 11.0 + d.z * 7.5 + sin(d.y * 14.0) * 1.6);
        float dust2 = 0.5 + 0.5 * cos(d.x * 23.0 - d.z * 17.0);
        col += mix(uHorizon, uSunColor, 0.45) * galBand * (0.1 + dust * dust2 * 0.14) * uStarAlpha;

        // 双层圆形柔光星野（亚像素抖动圆点 + 光谱冷暖色差，彻底消除方块像素星！）
        if (uStarAlpha > 0.01 && d.y > 0.025) {
          vec2 proj1 = (d.xz / (d.y + 0.34)) * 128.0;
          vec2 cell1 = floor(proj1);
          vec2 f1 = fract(proj1) - 0.5;
          float h1 = hash(cell1);
          vec2 off1 = vec2(fract(h1 * 17.3) - 0.5, fract(h1 * 43.1) - 0.5) * 0.58;
          float dist1 = length(f1 - off1);
          float dot1 = smoothstep(0.24, 0.02, dist1) * step(0.92, h1);
          float twinkle1 = 0.62 + 0.38 * sin(uTime * 2.2 + h1 * 62.8);
          vec3 tint1 = mix(vec3(0.72, 0.88, 1.0), vec3(1.0, 0.88, 0.74), fract(h1 * 97.3));
          col += tint1 * dot1 * twinkle1 * smoothstep(0.025, 0.24, d.y) * uStarAlpha * 0.92;

          vec2 proj2 = (d.xz / (d.y + 0.38)) * 68.0;
          vec2 cell2 = floor(proj2);
          vec2 f2 = fract(proj2) - 0.5;
          float h2 = hash(cell2 + 31.7);
          vec2 off2 = vec2(fract(h2 * 29.7) - 0.5, fract(h2 * 61.9) - 0.5) * 0.52;
          float dist2 = length(f2 - off2);
          float core2 = smoothstep(0.18, 0.015, dist2);
          float halo2 = smoothstep(0.42, 0.02, dist2) * 0.28;
          float star2 = (core2 + halo2) * step(0.972, h2);
          float twinkle2 = 0.72 + 0.28 * sin(uTime * 3.4 + h2 * 40.0);
          vec3 tint2 = mix(vec3(0.84, 0.95, 1.0), vec3(1.0, 0.82, 0.68), fract(h2 * 53.3));
          col += tint2 * star2 * twinkle2 * smoothstep(0.05, 0.3, d.y) * uStarAlpha * 1.15;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(290, 32, 24), mat)
  return { mesh, uniforms }
}

/** 创建悬浮于深空地平线的巨型星际环行星（带日夜晨昏线明暗过渡 + 柔和大气光晕） */
export function createOrbitalPlanet(tex: SkyTextures) {
  const group = new THREE.Group()

  const planetUniforms = {
    uMap: { value: tex.planetAlbedo },
    uColor: { value: new THREE.Color("#1d527d") },
    uSunColor: { value: new THREE.Color("#93e2ff") },
    uSunDir: { value: new THREE.Vector3(0.7, 0.45, -0.3).normalize() },
  }
  const planetMat = new THREE.ShaderMaterial({
    uniforms: planetUniforms,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float bands = texture2D(uMap, vUv).r;
        float ndl = dot(normalize(vNormal), normalize(uSunDir));
        float lit = smoothstep(-0.28, 0.65, ndl);
        float rim = pow(clamp(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 0.0, 1.0), 3.0);
        vec3 base = uColor * (0.48 + bands * 0.92);
        vec3 night = uColor * 0.08;
        vec3 col = mix(night, base, lit);
        col += uSunColor * rim * (0.14 + lit * 0.42);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const planet = new THREE.Mesh(new THREE.SphereGeometry(24, 42, 32), planetMat)
  group.add(planet)

  // 柔和大气散射外晕（避免生硬细亮边圈）
  const atmoUniforms = {
    uGlow: { value: new THREE.Color("#38bdf8") },
  }
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: atmoUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlow;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float glow = pow(clamp(max(dot(normalize(vNormal), normalize(-vView)), 0.0) * 1.25, 0.0, 1.0), 2.6);
        gl_FragColor = vec4(uGlow, glow * 0.56);
      }
    `,
  })
  group.add(new THREE.Mesh(new THREE.SphereGeometry(28.5, 32, 24), atmoMat))

  // 倾斜星环（带同心环纹透明贴图）
  const ringGeo = new THREE.RingGeometry(31, 53, 84)
  const uv = ringGeo.attributes.uv as THREE.BufferAttribute
  const pos = ringGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i))
    uv.setXY(i, (r - 31) / 22, 0.5)
  }
  const ringMat = new THREE.MeshBasicMaterial({
    map: tex.planetRing,
    color: new THREE.Color("#7dd3fc"),
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.rotation.x = Math.PI * 0.41
  ring.rotation.y = 0.28
  group.add(ring)

  group.position.set(-56, 35, -198)
  return { group, planet, planetUniforms, ring, ringMat, atmoUniforms }
}

/**
 * 深邃五境有机地形与翻涌云海（彻底移除网格线！）
 * uTerrainMode:
 *   0 = 星轨夜航：立体背光风暴云海 + 云隙微光城簇
 *   1 = 量子霓城：薄雾云层下隐现的有机霓虹都会光带/散景
 *   2 = 苍穹裂隙：黑曜火山山脊 + 脉动熔岩裂缝河谷
 *   3 = 渊海磁暴：翻涌暗海浪涌 + 镜面冷光 + 隐约电离雷闪
 *   4 = 恒星日冕：黑曜星尘暗海 + 流动熔金日冕等离子波纹
 */
export function createCloudOcean() {
  const uniforms = {
    uTime: { value: 0 },
    uTerrainMode: { value: 0 },
    uCloudTop: { value: new THREE.Color("#163b5e") },
    uCloudBot: { value: new THREE.Color("#040a16") },
    uCloudRim: { value: new THREE.Color("#38bdf8") },
    uAccentGlow: { value: new THREE.Color("#38bdf8") },
    uFogColor: { value: new THREE.Color("#08182d") },
    uHorizon: { value: new THREE.Color("#0d3a5c") },
    uSpeedOffset: { value: 0 },
  }

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uSpeedOffset;
      uniform float uTerrainMode;
      varying vec2 vWorldXZ;
      varying float vHeight;
      varying float vDist;
      varying vec3 vNormalEst;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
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
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
        return v;
      }
      float sampleTerrain(vec2 xz) {
        vec2 np = vec2(xz.x * 0.026, xz.y * 0.022);
        float base = fbm(np) + fbm(np * 1.95 + 4.3) * 0.42;
        if (uTerrainMode > 1.5 && uTerrainMode < 2.5) {
          // 熔岩裂谷：更锐利的峡谷山脊
          float ridge = 1.0 - abs(fbm(np * 1.35 + 2.1) * 2.0 - 1.0);
          return mix(base, ridge * ridge * 1.55, 0.55);
        }
        return base;
      }

      void main() {
        vec3 pos = position;
        vec2 wxz = vec2(pos.x, pos.z - uSpeedOffset);
        vWorldXZ = wxz;
        float eps = 2.6;
        float h = sampleTerrain(wxz);
        float hx = sampleTerrain(wxz + vec2(eps, 0.0));
        float hz = sampleTerrain(wxz + vec2(0.0, eps));
        float amp = uTerrainMode > 2.5 && uTerrainMode < 3.5 ? 7.4 : 10.6;
        pos.y += (h - 0.55) * amp;
        vHeight = clamp(h * 0.84, 0.0, 1.0);
        vNormalEst = normalize(vec3((h - hx) * amp / eps, 1.0, (h - hz) * amp / eps));
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTerrainMode;
      uniform vec3 uCloudTop;
      uniform vec3 uCloudBot;
      uniform vec3 uCloudRim;
      uniform vec3 uAccentGlow;
      uniform vec3 uFogColor;
      uniform vec3 uHorizon;
      varying vec2 vWorldXZ;
      varying float vHeight;
      varying float vDist;
      varying vec3 vNormalEst;

      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise2(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 sunDir = normalize(vec3(0.45, 0.42, -0.78));
        vec3 n = normalize(vNormalEst);
        float diff = clamp(dot(n, sunDir) * 0.5 + 0.5, 0.0, 1.0);
        float detail = noise2(vWorldXZ * 0.11);
        vec3 base = mix(uCloudBot, uCloudTop, smoothstep(0.16, 0.86, vHeight) * (0.68 + diff * 0.42));
        float ridge = smoothstep(0.56, 0.96, vHeight) * (0.45 + diff * 0.55);
        vec3 col = mix(base, uCloudRim, ridge * 0.42);

        float nearFade = smoothstep(195.0, 34.0, vDist);

        if (uTerrainMode < 0.5) {
          // 0. 星轨夜航：立体薄雾 + 云隙圆形柔光轨道灯火群落（绝无硬网格或方块）
          float cluster = smoothstep(0.62, 0.92, noise2(vWorldXZ * 0.045));
          vec2 cell = floor(vWorldXZ * 0.42);
          vec2 localUv = fract(vWorldXZ * 0.42) - 0.5;
          float dotRand = hash2(cell);
          float dotMask = smoothstep(0.32, 0.06, length(localUv)) * step(0.84, dotRand) * smoothstep(0.48, 0.14, vHeight);
          vec3 lightCol = mix(vec3(1.0, 0.84, 0.58), uAccentGlow, hash2(cell + 9.2));
          col += lightCol * cluster * dotMask * 0.58 * nearFade;
          // 柔和飘移云缕高光
          col += uCloudRim * smoothstep(0.68, 0.98, detail * vHeight) * 0.18;
        } else if (uTerrainMode < 1.5) {
          // 1. 量子霓城：云谷之下若隐若现的霓虹都会光簇与软光带
          float district = smoothstep(0.46, 0.86, noise2(vWorldXZ * 0.055 + 3.1));
          float bokeh = smoothstep(0.68, 0.98, noise2(vWorldXZ * 0.28 + vec2(0.0, 1.7)));
          float valley = smoothstep(0.66, 0.24, vHeight);
          float vein = smoothstep(0.86, 0.98, abs(sin(vWorldXZ.x * 0.09 + noise2(vWorldXZ * 0.03) * 3.8)));
          vec3 neon = mix(uCloudRim, uAccentGlow, smoothstep(0.2, 0.8, detail));
          col += neon * (district * bokeh * 0.55 + vein * district * 0.24) * valley * nearFade;
        } else if (uTerrainMode < 2.5) {
          // 2. 苍穹裂隙：峡谷底部有机熔岩裂缝脉动辉光
          float lavaMask = smoothstep(0.44, 0.14, vHeight);
          float flow = noise2(vWorldXZ * 0.14 + vec2(uTime * 0.08, -uTime * 0.06));
          float vein = smoothstep(0.42, 0.78, sin(vWorldXZ.x * 0.12 + flow * 4.2) * 0.5 + 0.5);
          vec3 molten = mix(vec3(0.85, 0.18, 0.04), vec3(1.0, 0.74, 0.24), smoothstep(0.32, 0.9, flow + vein * 0.4));
          col += molten * lavaMask * (0.55 + 0.45 * sin(uTime * 2.1 + flow * 6.0)) * nearFade;
        } else if (uTerrainMode < 3.5) {
          // 3. 渊海磁暴：波光冷冽洋面 + 隐约涌动的深海生物/电离雷闪
          float wave = smoothstep(0.58, 0.95, sin(vWorldXZ.x * 0.18 + vWorldXZ.y * 0.14 + uTime * 1.4 + detail * 2.5) * 0.5 + 0.5);
          float spec = pow(clamp(diff, 0.0, 1.0), 4.0) * wave;
          col += uCloudRim * spec * 0.38 * nearFade;
          float stormCell = smoothstep(0.66, 0.92, noise2(vWorldXZ * 0.04 + uTime * 0.05));
          float flashPhase = noise2(vWorldXZ * 0.06 + 4.7) * 9.0;
          float flash = pow(max(0.0, sin(uTime * 3.1 + flashPhase)), 18.0);
          col += uAccentGlow * stormCell * flash * 0.55 * nearFade;
        } else {
          // 4. 恒星日冕：沉稳暗金黑曜尘海 + 柔和流动的琥珀日冕波纹（避免高对比黄斑干扰弹幕视线）
          float flow = noise2(vWorldXZ * 0.032 + vec2(uTime * 0.05, -uTime * 0.03));
          float band = smoothstep(0.45, 0.92, sin(vWorldXZ.x * 0.028 + vWorldXZ.y * 0.018 + flow * 2.4 - uTime * 0.25) * 0.5 + 0.5);
          vec3 corona = mix(vec3(0.56, 0.22, 0.05), uAccentGlow * 0.72, band * 0.6);
          col += corona * band * (0.14 + smoothstep(0.38, 0.92, vHeight) * 0.2) * nearFade;
          col += vec3(0.95, 0.68, 0.24) * smoothstep(0.72, 0.99, detail * vHeight) * 0.12;
        }

        float fogFactor = smoothstep(66.0, 212.0, vDist);
        vec3 midHaze = mix(uFogColor, uHorizon, 0.42);
        col = mix(col, midHaze, fogFactor);
        float skyBlend = smoothstep(186.0, 298.0, vDist);
        col = mix(col, uHorizon, skyBlend);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const geo = new THREE.PlaneGeometry(390, 390, 104, 104)
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, -11.5, -108)
  return { mesh, uniforms }
}

// ==================== 玩家战机（NormalMap + EmissiveMap 电影级细节） ====================

function buildTurbineFan(radius: number, bladeMat: THREE.Material, hubMat: THREE.Material): THREE.Group {
  const fan = new THREE.Group()
  const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.28, radius * 0.55, 16), hubMat)
  hub.rotation.x = -Math.PI / 2
  hub.position.z = -radius * 0.14
  fan.add(hub)
  const bladeGeo = new THREE.BoxGeometry(radius * 0.72, 0.016, radius * 0.22)
  bladeGeo.translate(radius * 0.42, 0, 0)
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(bladeGeo, bladeMat)
    b.rotation.z = (i / 8) * Math.PI * 2
    b.rotation.x = 0.42
    fan.add(b)
  }
  return fan
}

function buildExhaustPetals(radius: number, length: number, petalMat: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const ps = new THREE.Shape()
  const w = radius * 0.34
  ps.moveTo(-w, 0); ps.lineTo(w, 0)
  ps.quadraticCurveTo(w * 0.65, length * 0.72, w * 0.38, length)
  ps.lineTo(-w * 0.38, length)
  ps.quadraticCurveTo(-w * 0.65, length * 0.72, -w, 0)
  const geo = new THREE.ExtrudeGeometry(ps, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 })
  geo.rotateX(Math.PI / 2)
  for (let i = 0; i < 8; i++) {
    const pivot = new THREE.Group()
    pivot.rotation.z = (i / 8) * Math.PI * 2
    const p = new THREE.Mesh(geo, petalMat)
    p.position.set(0, radius, 0)
    p.rotation.x = 0.18
    pivot.add(p)
    group.add(pivot)
  }
  return group
}

export interface GliderRig {
  root: THREE.Group
  flameL: THREE.Group
  flameR: THREE.Group
  flameCenter: THREE.Group
  shieldMesh: THREE.Mesh
  glowMat: THREE.MeshStandardMaterial
  turbines: THREE.Group[]
  wingTipL: THREE.Object3D
  wingTipR: THREE.Object3D
  strobes: THREE.Sprite[]
  tailHalo?: THREE.Mesh
}

export function createGliderMesh(spec: CraftSpec, tex: SkyTextures): GliderRig {
  const root = new THREE.Group()
  const isSolaris = spec.id === "solaris"
  const isAstral = spec.id === "astral"

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: tex.liveries[spec.id],
    emissive: new THREE.Color("#ffffff"),
    emissiveMap: tex.craftEmissive[spec.id],
    emissiveIntensity: 1.08,
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: tex.panelRough,
    roughness: 1.0,
    metalness: isSolaris ? 0.72 : 0.62,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.88,
  })
  const plainBodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: tex.panelRough,
    roughness: 0.82,
    metalness: isSolaris ? 0.7 : 0.6,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
    envMapIntensity: 0.82,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    metalness: 0.68,
    roughness: 0.2,
    clearcoat: 0.88,
  })
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: "#151e2c",
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.9,
    roughness: 0.26,
  })
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: "#2b374a",
    metalness: 0.84,
    roughness: 0.32,
  })
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: "#e2e8f0",
    metalness: 0.96,
    roughness: 0.1,
    clearcoat: 0.5,
  })
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: spec.canopyColor,
    metalness: 0.15,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.6,
    envMapIntensity: 2.0,
  })
  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.glowColor,
    emissive: spec.glowColor,
    emissiveIntensity: 2.15,
    roughness: 0.14,
  })
  const innerWhiteMat = new THREE.MeshBasicMaterial({
    color: "#f0f9ff",
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  // 面积律机身
  const fuseGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 2.55),
    new THREE.Vector2(0.11, 2.42),
    new THREE.Vector2(0.28, 2.08),
    new THREE.Vector2(0.46, 1.5),
    new THREE.Vector2(0.61, 0.72),
    new THREE.Vector2(0.64, 0.08),
    new THREE.Vector2(0.56, -0.52),
    new THREE.Vector2(0.58, -1.05),
    new THREE.Vector2(0.45, -1.68),
    new THREE.Vector2(0.3, -2.12),
    new THREE.Vector2(0.23, -2.26),
    new THREE.Vector2(0.0, -2.28),
  ], 44)
  fuseGeo.rotateX(-Math.PI / 2)
  fuseGeo.scale(1.02, 0.62, 1.0)
  const fuse = new THREE.Mesh(fuseGeo, bodyMat)
  fuse.castShadow = true
  fuse.receiveShadow = true
  root.add(fuse)

  // 雷达罩 + 空速管 + 机鼻饰环
  const radomeGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0.42), new THREE.Vector2(0.12, 0.25), new THREE.Vector2(0.22, 0)], 24)
  radomeGeo.rotateX(-Math.PI / 2); radomeGeo.scale(1, 0.64, 1)
  const radome = new THREE.Mesh(radomeGeo, darkMetalMat)
  radome.position.set(0, 0, -2.18); root.add(radome)

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 0.56, 10), chromeMat)
  pitot.rotation.x = Math.PI / 2; pitot.position.set(0, 0, -2.76); root.add(pitot)
  const pitotTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), glowMat)
  pitotTip.position.set(0, 0, -3.04); root.add(pitotTip)

  const noseBand = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.036, 12, 32), accentMat)
  noseBand.position.set(0, 0, -1.68); noseBand.scale.set(1.02, 0.64, 1); root.add(noseBand)
  const noseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.018, 10, 32), chromeMat)
  noseTrim.position.set(0, 0, -1.52); noseTrim.scale.set(1.02, 0.64, 1); root.add(noseTrim)

  // 机腹传感器与腹鳍
  const sensorPod = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 12), darkMetalMat)
  sensorPod.scale.set(1, 0.72, 1.35); sensorPod.position.set(0, -0.27, -1.42); root.add(sensorPod)
  const sensorLens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), glowMat)
  sensorLens.position.set(0, -0.28, -1.55); root.add(sensorLens)

  const keelShape = new THREE.Shape()
  keelShape.moveTo(0.85, 0); keelShape.quadraticCurveTo(0.2, -0.2, -0.8, -0.22); keelShape.lineTo(-1.15, 0); keelShape.closePath()
  const keelGeo = new THREE.ExtrudeGeometry(keelShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 })
  keelGeo.rotateY(Math.PI / 2); keelGeo.translate(-0.03, 0, 0)
  const keel = new THREE.Mesh(keelGeo, gunmetalMat)
  keel.position.set(0, -0.34, 0.15); root.add(keel)

  // 顺滑收尖的机背脊背整流罩 + 百叶散热 + 天线
  const spineShape = new THREE.Shape()
  spineShape.moveTo(0.55, 0.02)
  spineShape.bezierCurveTo(-0.08, 0.28, -1.08, 0.25, -1.98, -0.02)
  spineShape.lineTo(-2.06, -0.06); spineShape.lineTo(0.55, -0.06); spineShape.closePath()
  const spineGeo = new THREE.ExtrudeGeometry(spineShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 3 })
  spineGeo.rotateY(Math.PI / 2); spineGeo.translate(-0.07, 0, 0)
  const spine = new THREE.Mesh(spineGeo, plainBodyMat)
  spine.position.set(0, 0.22, 0.28); spine.castShadow = true; root.add(spine)

  for (let i = 0; i < 3; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.18), darkMetalMat)
    vent.position.set(0, 0.44 - i * 0.025, 0.72 + i * 0.28); vent.rotation.x = 0.25; root.add(vent)
    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.04), glowMat)
    ventGlow.position.set(0, 0.46 - i * 0.025, 0.72 + i * 0.28); root.add(ventGlow)
  }

  const antShape = new THREE.Shape()
  antShape.moveTo(0.14, 0); antShape.lineTo(-0.06, 0.34); antShape.lineTo(-0.18, 0.34); antShape.lineTo(-0.1, 0); antShape.closePath()
  const antGeo = new THREE.ExtrudeGeometry(antShape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 })
  antGeo.rotateY(Math.PI / 2); antGeo.translate(-0.012, 0, 0)
  const ant = new THREE.Mesh(antGeo, accentMat)
  ant.position.set(0, 0.42, 1.32); root.add(ant)

  const strobes: THREE.Sprite[] = []
  const dorsalStrobe = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex.glowSprite, color: spec.glowColor, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  dorsalStrobe.position.set(0, 0.78, 1.44); dorsalStrobe.scale.set(0.28, 0.28, 1)
  root.add(dorsalStrobe); strobes.push(dorsalStrobe)

  // 座舱内饰 + 气泡玻璃罩 + 金属拱筋
  const tub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), darkMetalMat)
  tub.scale.set(0.84, 0.35, 1.85); tub.position.set(0, 0.22, -0.38); root.add(tub)
  const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 6, 12), gunmetalMat)
  seatBack.position.set(0, 0.33, -0.08); seatBack.rotation.x = -0.32; root.add(seatBack)
  const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), accentMat)
  headrest.scale.set(1.1, 0.85, 0.75); headrest.position.set(0, 0.47, -0.02); root.add(headrest)
  const hudDash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.11),
    new THREE.MeshBasicMaterial({ color: spec.glowColor, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  )
  hudDash.position.set(0, 0.36, -0.78); hudDash.rotation.x = -0.4; root.add(hudDash)

  const canopyGeo = new THREE.SphereGeometry(0.49, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)
  canopyGeo.scale(0.85, 0.74, 2.02)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.18, -0.36); root.add(canopy)
  const canopyRim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.028, 10, 32), darkMetalMat)
  canopyRim.rotation.x = Math.PI / 2; canopyRim.scale.set(0.86, 2.02, 1); canopyRim.position.set(0, 0.21, -0.36); root.add(canopyRim)
  for (const [rz, sy, tilt] of [[-0.64, 0.72, -0.24], [-0.12, 0.78, 0.14]] as [number, number, number][]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.022, 8, 22, Math.PI), gunmetalMat)
    arch.scale.set(0.88, sy, 1); arch.position.set(0, 0.2, rz); arch.rotation.x = tilt; root.add(arch)
  }

  // 前置鸭翼与侧边条
  for (const side of [-1, 1]) {
    const canardShape = new THREE.Shape()
    canardShape.moveTo(0.28, 0.24); canardShape.quadraticCurveTo(0.68, 0.1, 0.96, -0.18)
    canardShape.quadraticCurveTo(0.92, -0.28, 0.72, -0.26); canardShape.lineTo(0.26, -0.16); canardShape.closePath()
    const canardGeo = new THREE.ExtrudeGeometry(canardShape, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.02, bevelSegments: 2, curveSegments: 12 })
    canardGeo.rotateX(-Math.PI / 2)
    const canard = new THREE.Mesh(canardGeo, accentMat)
    canard.position.set(0, -0.02, -1.25); canard.scale.x = side; canard.rotation.z = side * 0.06; root.add(canard)
    const chine = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.35, 6, 12), gunmetalMat)
    chine.rotation.x = Math.PI / 2; chine.scale.set(0.75, 1, 1.4); chine.position.set(side * 0.56, 0.02, -0.3); root.add(chine)
  }

  // 三款独立主翼
  const wingShape = new THREE.Shape()
  if (isSolaris) {
    wingShape.moveTo(0.32, 0.98)
    wingShape.bezierCurveTo(1.15, 0.85, 2.25, 0.35, 3.35, -0.45)
    wingShape.quadraticCurveTo(3.52, -0.68, 3.25, -0.88)
    wingShape.bezierCurveTo(2.35, -0.92, 1.25, -0.78, 0.38, -0.82)
  } else if (isAstral) {
    wingShape.moveTo(0.28, 0.82)
    wingShape.bezierCurveTo(1.4, 0.92, 2.35, 0.15, 3.22, -0.92)
    wingShape.quadraticCurveTo(3.26, -1.16, 2.94, -1.08)
    wingShape.bezierCurveTo(2.05, -0.68, 1.2, -0.58, 0.35, -0.72)
  } else {
    wingShape.moveTo(0.3, 0.8)
    wingShape.bezierCurveTo(1.25, 0.68, 2.32, 0.08, 3.16, -0.72)
    wingShape.quadraticCurveTo(3.32, -0.94, 3.08, -1.05)
    wingShape.bezierCurveTo(2.15, -0.92, 1.12, -0.7, 0.36, -0.74)
  }
  wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.075, bevelEnabled: true, bevelThickness: 0.048, bevelSize: 0.048, bevelSegments: 4, curveSegments: 22 })
  wingGeo.rotateX(-Math.PI / 2)

  const flapStartX = isSolaris ? 1.38 : 1.24
  const flapEndX = isSolaris ? 2.86 : isAstral ? 2.58 : 2.66
  const flapStartZ = isSolaris ? 0.78 : isAstral ? 0.56 : 0.72
  const flapEndZ = isSolaris ? 0.88 : isAstral ? 0.88 : 0.94
  const flapLen = Math.hypot(flapEndX - flapStartX, flapEndZ - flapStartZ)
  const flapAngle = Math.atan2(flapEndZ - flapStartZ, flapEndX - flapStartX)

  const wingletShape = new THREE.Shape()
  wingletShape.moveTo(0.28, 0); wingletShape.quadraticCurveTo(0.05, 0.25, -0.22, 0.72)
  wingletShape.quadraticCurveTo(-0.34, 0.76, -0.38, 0.62); wingletShape.lineTo(-0.18, 0); wingletShape.closePath()
  const wingletGeo = new THREE.ExtrudeGeometry(wingletShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 2 })
  wingletGeo.rotateY(Math.PI / 2); wingletGeo.translate(-0.016, 0, 0)

  const wingTipX = isSolaris ? 3.38 : isAstral ? 3.12 : 3.22
  const wingTipZ = isSolaris ? 0.68 : isAstral ? 1.02 : 0.88

  for (const side of [-1, 1]) {
    const wMesh = new THREE.Mesh(wingGeo, plainBodyMat)
    wMesh.position.set(0, -0.05, 0.08); wMesh.scale.x = side; wMesh.castShadow = true; wMesh.receiveShadow = true; root.add(wMesh)

    const fillet = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.32, 8, 14), accentMat)
    fillet.rotation.x = Math.PI / 2; fillet.scale.set(1.25, 1, 0.52); fillet.position.set(side * 0.62, 0, 0.06); root.add(fillet)

    const leadBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, isSolaris ? 1.75 : isAstral ? 1.55 : 1.62, 6, 10), chromeMat)
    leadBar.rotation.z = Math.PI / 2; leadBar.rotation.y = -side * (isSolaris ? 0.44 : isAstral ? 0.58 : 0.48)
    leadBar.position.set(side * (isSolaris ? 2.18 : isAstral ? 2.04 : 2.06), -0.01, isSolaris ? 0.02 : isAstral ? 0.14 : 0.08); root.add(leadBar)

    const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, isSolaris ? 1.65 : 1.58, 6, 10), glowMat)
    strip.rotation.z = Math.PI / 2; strip.rotation.y = -side * (isSolaris ? 0.42 : isAstral ? 0.52 : 0.45)
    strip.position.set(side * (isSolaris ? 1.98 : 1.72), 0.078, isSolaris ? 0.34 : 0.32); root.add(strip)

    const flap = new THREE.Mesh(new THREE.BoxGeometry(flapLen, 0.042, 0.16), darkMetalMat)
    flap.position.set(side * (flapStartX + flapEndX) * 0.5, 0.044, (flapStartZ + flapEndZ) * 0.5)
    flap.rotation.y = -side * flapAngle; root.add(flap)

    for (const frac of [0.28, 0.72]) {
      const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.22, 6, 8), gunmetalMat)
      fairing.rotation.x = Math.PI / 2
      fairing.position.set(side * THREE.MathUtils.lerp(flapStartX, flapEndX, frac), -0.095, THREE.MathUtils.lerp(flapStartZ, flapEndZ, frac))
      root.add(fairing)
    }

    const winglet = new THREE.Mesh(wingletGeo, accentMat)
    winglet.position.set(side * (wingTipX - 0.14), 0.02, wingTipZ - 0.1); winglet.rotation.z = -side * (isAstral ? 0.72 : 0.42); winglet.castShadow = true; root.add(winglet)

    const navColor = side < 0 ? "#fb7185" : "#4ade80"
    const navBulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ color: navColor }))
    navBulb.position.set(side * wingTipX, 0.04, wingTipZ); root.add(navBulb)
    const navSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex.glowSprite, color: navColor, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    navSprite.position.set(side * wingTipX, 0.04, wingTipZ); navSprite.scale.set(0.32, 0.32, 1)
    root.add(navSprite); strobes.push(navSprite)

    if (isSolaris) {
      for (const ribX of [1.45, 1.92, 2.38]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.03, 0.88), accentMat)
        rib.position.set(side * ribX, 0.086, 0.2 + (ribX - 1.45) * 0.22); root.add(rib)
      }
    } else if (!isAstral) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.72, 8, 14), accentMat)
      tank.rotation.x = Math.PI / 2; tank.position.set(side * 1.68, -0.17, 0.34); root.add(tank)
      const tp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.28), gunmetalMat)
      tp.position.set(side * 1.68, -0.1, 0.34); root.add(tp)
    } else {
      const vFin = new THREE.Mesh(wingletGeo, darkMetalMat)
      vFin.scale.set(0.8, 0.72, 0.8); vFin.position.set(side * 1.92, -0.06, 0.75); vFin.rotation.z = side * 2.35; root.add(vFin)
    }

    const finShape = new THREE.Shape()
    finShape.moveTo(0.24, 0); finShape.quadraticCurveTo(0.08, 0.22, -0.26, isSolaris ? 0.96 : 0.88)
    finShape.quadraticCurveTo(-0.48, 0.98, -0.58, 0.84); finShape.lineTo(-0.46, 0); finShape.closePath()
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.042, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.02, bevelSegments: 2 })
    finGeo.rotateY(Math.PI / 2); finGeo.translate(-0.021, 0, 0)
    const fin = new THREE.Mesh(finGeo, accentMat)
    fin.position.set(side * (isSolaris ? 0.62 : 0.48), 0.1, 1.38); fin.rotation.z = -side * (isAstral ? 0.7 : 0.5); fin.castShadow = true; root.add(fin)
    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.04, 0.26), glowMat)
    finTip.position.set(side * (isSolaris ? 1.05 : 0.88), isSolaris ? 0.92 : 0.82, 1.66); finTip.rotation.z = -side * 0.5; root.add(finTip)
  }

  let tailHalo: THREE.Mesh | undefined
  if (isAstral) {
    const haloMat = new THREE.MeshStandardMaterial({
      color: spec.glowColor,
      emissive: spec.glowColor,
      emissiveIntensity: 1.38,
      transparent: true,
      opacity: 0.86,
      roughness: 0.18,
    })
    tailHalo = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.026, 12, 56, Math.PI * 0.96), haloMat)
    tailHalo.position.set(0, 0.14, 1.96); tailHalo.rotation.z = Math.PI * 0.02; root.add(tailHalo)
  }

  // 双涡扇短舱 + 吊架 + 8 叶风扇 + 8 瓣收敛喷口
  const turbines: THREE.Group[] = []
  const podGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.17, -0.94), new THREE.Vector2(0.22, -0.96), new THREE.Vector2(0.27, -0.64),
    new THREE.Vector2(0.285, 0.06), new THREE.Vector2(0.24, 0.66), new THREE.Vector2(0.185, 0.94), new THREE.Vector2(0.145, 0.92),
  ], 28)
  podGeo.rotateX(Math.PI / 2)
  const nacelleX = isSolaris ? 1.02 : 0.9
  const nacelleY = -0.11
  const nacelleZ = 0.8

  const makeFlame = (radius: number, length: number) => {
    const fg = new THREE.Group()
    // 外层水滴流线离子羽流（取代生硬三角圆锥）
    const outerGeo = new THREE.LatheGeometry([
      new THREE.Vector2(radius * 0.92, 0),
      new THREE.Vector2(radius * 1.0, length * 0.14),
      new THREE.Vector2(radius * 0.68, length * 0.42),
      new THREE.Vector2(radius * 0.3, length * 0.74),
      new THREE.Vector2(0.0, length),
    ], 20)
    outerGeo.rotateX(Math.PI / 2)
    fg.add(new THREE.Mesh(outerGeo, new THREE.MeshBasicMaterial({
      color: spec.glowColor,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })))
    // 内层高亮激波核
    const coreGeo = new THREE.LatheGeometry([
      new THREE.Vector2(radius * 0.46, 0.02),
      new THREE.Vector2(radius * 0.38, length * 0.24),
      new THREE.Vector2(radius * 0.16, length * 0.44),
      new THREE.Vector2(0.0, length * 0.56),
    ], 14)
    coreGeo.rotateX(Math.PI / 2)
    fg.add(new THREE.Mesh(coreGeo, innerWhiteMat))
    // 双段马赫环（Mach shock diamonds）
    const diamondGeo = new THREE.OctahedronGeometry(radius * 0.28, 0)
    diamondGeo.scale(0.95, 0.95, 1.9)
    for (const f of [0.23, 0.45]) {
      const dm = new THREE.Mesh(diamondGeo, innerWhiteMat)
      dm.position.z = length * f
      fg.add(dm)
    }
    // 收敛喷口辉光（克制半径避免淹没垂尾）
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: spec.glowColor,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }))
    fl.scale.set(radius * 3.1, radius * 3.1, 1)
    fl.position.z = 0.05
    fg.add(fl)
    return fg
  }

  const flames: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.86), gunmetalMat)
    pylon.position.set(side * (nacelleX - 0.28), nacelleY + 0.06, nacelleZ - 0.1); pylon.rotation.z = -side * 0.14; root.add(pylon)
    const pod = new THREE.Mesh(podGeo, darkMetalMat)
    pod.position.set(side * nacelleX, nacelleY, nacelleZ); pod.castShadow = true; root.add(pod)
    const midBand = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.022, 10, 28), accentMat)
    midBand.position.set(side * nacelleX, nacelleY, nacelleZ - 0.1); root.add(midBand)
    const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.032, 12, 28), chromeMat)
    intakeLip.position.set(side * nacelleX, nacelleY, nacelleZ - 0.94); root.add(intakeLip)
    const fanGlow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 22), glowMat)
    fanGlow.position.set(side * nacelleX, nacelleY, nacelleZ - 0.8); root.add(fanGlow)
    const fan = buildTurbineFan(0.185, chromeMat, accentMat)
    fan.position.set(side * nacelleX, nacelleY, nacelleZ - 0.72); root.add(fan); turbines.push(fan)
    const petals = buildExhaustPetals(0.185, 0.28, gunmetalMat)
    petals.position.set(side * nacelleX, nacelleY, nacelleZ + 0.88); root.add(petals)
    const noz = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 10, 24), glowMat)
    noz.position.set(side * nacelleX, nacelleY, nacelleZ + 0.96); root.add(noz)
    const flame = makeFlame(0.15, 1.75); flame.position.set(side * nacelleX, nacelleY, nacelleZ + 0.98); root.add(flame); flames.push(flame)
  }

  const centerPetals = buildExhaustPetals(0.22, 0.3, darkMetalMat)
  centerPetals.position.set(0, 0, 2.12); root.add(centerPetals)
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 12, 26), glowMat)
  coreRing.position.set(0, 0, 2.2); root.add(coreRing)
  const flameCenter = makeFlame(0.165, 1.9); flameCenter.position.set(0, 0, 2.22); root.add(flameCenter)

  const wingTipL = new THREE.Object3D(); wingTipL.position.set(-wingTipX, 0.04, wingTipZ); root.add(wingTipL)
  const wingTipR = new THREE.Object3D(); wingTipR.position.set(wingTipX, 0.04, wingTipZ); root.add(wingTipR)

  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.75, 2),
    new THREE.MeshBasicMaterial({ color: spec.glowColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }),
  )
  shieldMesh.scale.set(1.28, 0.56, 1.02); root.add(shieldMesh)

  return { root, flameL: flames[0], flameR: flames[1], flameCenter, shieldMesh, glowMat, turbines, wingTipL, wingTipR, strobes, tailHalo }
}

// ==================== 场景道具与战术星环 ====================

export function createGateMesh(tex: SkyTextures, accentHex = "#38bdf8") {
  const group = new THREE.Group()
  const outerMat = new THREE.MeshPhysicalMaterial({
    color: "#2b394f",
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: tex.panelRough,
    emissive: new THREE.Color(accentHex),
    emissiveMap: tex.panelEmissive,
    emissiveIntensity: 0.78,
    metalness: 0.88,
    roughness: 0.9,
    clearcoat: 0.8,
  })
  const darkClampMat = new THREE.MeshStandardMaterial({ color: "#111927", metalness: 0.92, roughness: 0.28 })
  const innerMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 2.35, roughness: 0.14 })

  group.add(new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.23, 16, 56), outerMat))
  const clampGeo = new THREE.TorusGeometry(0.285, 0.045, 8, 16)
  for (let i = 0; i < 12; i++) {
    const p = new THREE.Group(); p.rotation.z = (i / 12) * Math.PI * 2
    const c = new THREE.Mesh(clampGeo, darkClampMat); c.position.set(3.38, 0, 0); c.rotation.x = Math.PI / 2
    p.add(c); group.add(p)
  }
  group.add(new THREE.Mesh(new THREE.TorusGeometry(2.98, 0.085, 12, 52), innerMat))

  const chevShape = new THREE.Shape()
  chevShape.moveTo(0, -0.26); chevShape.lineTo(0.2, 0.12); chevShape.lineTo(0, 0.02); chevShape.lineTo(-0.2, 0.12); chevShape.closePath()
  const chevGeo = new THREE.ExtrudeGeometry(chevShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 })
  chevGeo.translate(0, 0, -0.02)
  const chevronGroup = new THREE.Group()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const ch = new THREE.Mesh(chevGeo, innerMat)
    ch.position.set(Math.cos(a) * 2.66, Math.sin(a) * 2.66, 0.12); ch.rotation.z = a - Math.PI / 2
    chevronGroup.add(ch)
  }
  group.add(chevronGroup)

  const pylonShape = new THREE.Shape()
  pylonShape.moveTo(-0.28, 0); pylonShape.quadraticCurveTo(-0.22, 0.65, -0.07, 1.32)
  pylonShape.quadraticCurveTo(0, 1.46, 0.07, 1.32); pylonShape.quadraticCurveTo(0.22, 0.65, 0.28, 0); pylonShape.closePath()
  const pylonGeo = new THREE.ExtrudeGeometry(pylonShape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 })
  pylonGeo.translate(0, 0, -0.12)
  for (let i = 0; i < 4; i++) {
    const h = new THREE.Group(); h.rotation.z = (Math.PI / 2) * i - Math.PI / 4
    const py = new THREE.Mesh(pylonGeo, outerMat); py.position.set(0, 3.45, 0); h.add(py)
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.38), darkClampMat); col.position.set(0, 3.62, 0); h.add(col)
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }))
    b.position.set(0, 4.78, 0); b.scale.set(1.05, 1.05, 1); h.add(b)
    group.add(h)
  }

  const portalUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(accentHex) }, uPassed: { value: 0 } }
  const portalMat = new THREE.ShaderMaterial({
    uniforms: portalUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uPassed; varying vec2 vUv;
      void main() {
        float r = length(vUv); if (r > 1.0) discard;
        float ang = atan(vUv.y, vUv.x);
        float spiral = 0.5 + 0.5 * sin(ang * 5.0 - r * 14.0 + uTime * 3.8);
        float pulse = 0.5 + 0.5 * sin(r * 16.0 - uTime * 4.5);
        float rim = smoothstep(0.66, 0.99, r);
        float alpha = (rim * 0.52 + spiral * 0.16 * (1.0 - r * 0.5) + pulse * 0.08 * r);
        vec3 col = mix(uColor, vec3(0.95, 1.0, 1.0), rim * 0.55 + uPassed * 0.25);
        gl_FragColor = vec4(col, alpha * (1.0 - uPassed * 0.45));
      }
    `,
  })
  group.add(new THREE.Mesh(new THREE.CircleGeometry(2.92, 48), portalMat))
  return { group, innerMat, portalUniforms, chevronGroup }
}

export function createCrystalMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const outerMat = new THREE.MeshPhysicalMaterial({ color: "#fde047", emissive: "#f59e0b", emissiveIntensity: 1.25, metalness: 0.2, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.86 })
  const coreMat = new THREE.MeshBasicMaterial({ color: "#fffbeb" })
  const goldMetal = new THREE.MeshStandardMaterial({ color: "#fcd34d", emissive: "#d97706", emissiveIntensity: 0.85, metalness: 0.9, roughness: 0.18 })
  const pts = [new THREE.Vector2(0, 1.38), new THREE.Vector2(0.32, 0.72), new THREE.Vector2(0.54, 0.08), new THREE.Vector2(0.46, -0.45), new THREE.Vector2(0.24, -0.95), new THREE.Vector2(0, -1.28)]
  const gem = new THREE.Group()
  gem.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 6), outerMat))
  const inner = new THREE.Mesh(new THREE.LatheGeometry(pts, 6), coreMat); inner.scale.setScalar(0.52); gem.add(inner)
  const subGeo = new THREE.LatheGeometry(pts, 6)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const sub = new THREE.Mesh(subGeo, outerMat)
    sub.scale.set(0.36, 0.44, 0.36); sub.position.set(Math.cos(a) * 0.56, -0.25 + (i % 2) * 0.15, Math.sin(a) * 0.56)
    sub.rotation.z = -Math.cos(a) * 0.48; sub.rotation.x = Math.sin(a) * 0.48; gem.add(sub)
  }
  group.add(gem)

  const ring = new THREE.Group()
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.036, 8, 32), goldMetal); r1.rotation.x = Math.PI / 2.5; ring.add(r1)
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.024, 8, 28), goldMetal); r2.rotation.y = Math.PI / 3; r2.rotation.x = -Math.PI / 4; ring.add(r2)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat); d.position.set(Math.cos(a) * 1.24, 0, Math.sin(a) * 1.24); r1.add(d)
  }
  group.add(ring)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: "#fde047", transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(3.8, 3.8, 1); group.add(halo)
  return { group, gem, ring }
}

export function createHazardMesh(tex: SkyTextures) {
  const group = new THREE.Group()
  const coreUniforms = { uTime: { value: 0 } }
  const coreMat = new THREE.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vL; void main(){ vL=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vL;
      void main() {
        float p = 0.5 + 0.5 * sin(uTime * 5.2);
        float v = abs(sin(vL.x * 5.0 + uTime * 1.4) * cos(vL.y * 5.0 - uTime * 1.1) + sin(vL.z * 6.0));
        float g = smoothstep(0.35, 0.95, v);
        float fres = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
        vec3 col = mix(vec3(0.18, 0.02, 0.06), vec3(1.0, 0.14, 0.28), g * (0.75 + p * 0.35));
        col += vec3(1.0, 0.68, 0.18) * fres * (0.95 + p * 0.4);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 3), coreMat))

  const armorBandMat = new THREE.MeshStandardMaterial({ map: tex.hazardStripe, metalness: 0.78, roughness: 0.32 })
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.38, 28, 1, true), armorBandMat))
  const darkMetal = new THREE.MeshStandardMaterial({ color: "#151e2c", metalness: 0.9, roughness: 0.26 })
  const lipGeo = new THREE.TorusGeometry(1.24, 0.06, 8, 28)
  for (const sy of [-0.19, 0.19]) { const l = new THREE.Mesh(lipGeo, darkMetal); l.rotation.x = Math.PI / 2; l.position.y = sy; group.add(l) }

  const prongGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0.66), new THREE.Vector2(0.06, 0.56), new THREE.Vector2(0.11, 0.2), new THREE.Vector2(0.22, 0.06), new THREE.Vector2(0.24, 0)], 10)
  const tipMat = new THREE.MeshBasicMaterial({ color: "#fb7185" })
  const dirs = [
    [1, 0.55, 0], [-1, 0.55, 0], [0, 0.55, 1], [0, 0.55, -1],
    [1, -0.55, 1], [-1, -0.55, 1], [1, -0.55, -1], [-1, -0.55, -1],
  ]
  const up = new THREE.Vector3(0, 1, 0)
  for (const [dx, dy, dz] of dirs) {
    const d = new THREE.Vector3(dx, dy, dz).normalize()
    const h = new THREE.Group(); h.quaternion.setFromUnitVectors(up, d)
    const sp = new THREE.Mesh(prongGeo, darkMetal); sp.position.y = 1.06; h.add(sp)
    const tp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), tipMat); tp.position.y = 1.72; h.add(tp)
    group.add(h)
  }

  const r1 = new THREE.Group(); r1.add(new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.13, 10, 36), armorBandMat))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), darkMetal)
    lug.position.set(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0); lug.rotation.z = a; r1.add(lug)
  }
  const r2 = new THREE.Group()
  r2.add(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.085, 10, 32), new THREE.MeshStandardMaterial({ color: "#fb7185", emissive: "#e11d48", emissiveIntensity: 2.2, metalness: 0.4, roughness: 0.2 })))
  r2.rotation.x = Math.PI / 2
  group.add(r1, r2)
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: "#f43f5e", transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }))
  aura.scale.set(5.4, 5.4, 1); group.add(aura)
  return { group, r1, r2, coreUniforms }
}

// ==================== 多类型未来科幻场景巨构（支持按场景权重混排） ====================

export interface ScenePropRig {
  group: THREE.Group
  beaconCrystal: THREE.Object3D
  satellites: THREE.Object3D[]
}

/** 1. 轨道能源要塞浮岛（玄武钛岩法线 + 碳纤甲板 + 雷达阵列 + 等离子瀑布） */
export function createFloatingIslandMesh(tex: SkyTextures, scale = 1, seed = 1, accentHex = "#38bdf8"): ScenePropRig {
  const rng = seededRand(seed * 7919 + 13)
  const group = new THREE.Group()

  const rockGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -7.2), new THREE.Vector2(0.7, -5.6), new THREE.Vector2(1.5, -4.4),
    new THREE.Vector2(1.9, -3.5), new THREE.Vector2(2.8, -2.5), new THREE.Vector2(2.6, -1.7),
    new THREE.Vector2(3.65, -0.75), new THREE.Vector2(4.25, 0.22), new THREE.Vector2(3.9, 0.65), new THREE.Vector2(0, 0.72),
  ], 28)
  const posAttr = rockGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i)
    if (Math.hypot(x, z) > 0.2) {
      const ang = Math.atan2(z, x)
      const n = 1 + 0.14 * Math.sin(ang * 3 + seed) + 0.08 * Math.cos(ang * 5 - y * 0.9) + 0.05 * Math.sin(y * 1.8)
      posAttr.setX(i, x * n); posAttr.setZ(i, z * n)
    }
  }
  rockGeo.computeVertexNormals()
  const rockMat = new THREE.MeshStandardMaterial({
    map: tex.rockAlbedo,
    normalMap: tex.rockNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    emissive: new THREE.Color(accentHex),
    emissiveMap: tex.rockEmissive,
    emissiveIntensity: 0.75,
    roughness: 0.85,
    metalness: 0.22,
  })
  group.add(new THREE.Mesh(rockGeo, rockMat))

  const topGeo = new THREE.SphereGeometry(4.35, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42)
  topGeo.scale(1.04, 0.34, 0.96)
  const topPos = topGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < topPos.count; i++) {
    const x = topPos.getX(i), z = topPos.getZ(i), ang = Math.atan2(z, x)
    const n = 1 + 0.11 * Math.sin(ang * 3 + seed) + 0.05 * Math.cos(ang * 5)
    topPos.setX(i, x * n); topPos.setZ(i, z * n)
  }
  topGeo.computeVertexNormals()
  const topMat = new THREE.MeshStandardMaterial({
    map: tex.deckAlbedo,
    normalMap: tex.deckNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color(accentHex),
    emissiveMap: tex.deckEmissive,
    emissiveIntensity: 0.9,
    roughness: 0.42,
    metalness: 0.65,
  })
  const top = new THREE.Mesh(topGeo, topMat); top.position.y = 0.28; group.add(top)

  const mastMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.88, roughness: 0.26 })
  const pylonGlowMat = new THREE.MeshBasicMaterial({ color: accentHex })
  const pylonCount = 2 + Math.floor(rng() * 3)
  for (let i = 0; i < pylonCount; i++) {
    const a = (i / pylonCount) * Math.PI * 2 + rng() * 0.7
    const r = 1.65 + rng() * 1.45, tx = Math.cos(a) * r, tz = Math.sin(a) * r, th = 1.45 + rng() * 0.95
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, th, 8), mastMat)
    mast.position.set(tx, 0.95 + th * 0.5, tz); group.add(mast)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32 + rng() * 0.14, 0.032, 8, 20), pylonGlowMat)
    ring.rotation.x = Math.PI / 2; ring.position.set(tx, 0.95 + th * 0.72, tz); group.add(ring)
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), pylonGlowMat)
    tip.position.set(tx, 0.98 + th, tz); group.add(tip)
  }

  const spire = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 4.1), new THREE.Vector2(0.14, 3.2), new THREE.Vector2(0.32, 2.2),
    new THREE.Vector2(0.26, 1.55), new THREE.Vector2(0.54, 0.75), new THREE.Vector2(0.86, 0),
  ], 18), new THREE.MeshPhysicalMaterial({ color: "#2b394f", normalMap: tex.panelNormal, metalness: 0.82, roughness: 0.26, clearcoat: 0.85 }))
  spire.position.set(0.35, 1.15, -0.35); group.add(spire)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 10, 22), pylonGlowMat)
  collar.rotation.x = Math.PI / 2; collar.position.set(0.35, 2.95, -0.35); group.add(collar)

  const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshBasicMaterial({ color: "#e0f2fe" }))
  beaconCrystal.scale.set(0.75, 1.4, 0.75); beaconCrystal.position.set(0.35, 5.75, -0.35); group.add(beaconCrystal)
  const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }))
  beaconHalo.position.set(0.35, 5.75, -0.35); beaconHalo.scale.set(2.8, 2.8, 1); group.add(beaconHalo)

  // 等离子瀑布与底部能量雾
  const wfAngle = seed * 1.7, wfX = Math.cos(wfAngle), wfZ = Math.sin(wfAngle)
  const wfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(wfX * 3.1, 0.85, wfZ * 3.1), new THREE.Vector3(wfX * 4.22, -0.15, wfZ * 4.22),
    new THREE.Vector3(wfX * 4.38, -2.6, wfZ * 4.38), new THREE.Vector3(wfX * 4.32, -5.1, wfZ * 4.32),
  ])
  group.add(new THREE.Mesh(new THREE.TubeGeometry(wfCurve, 12, 0.22, 8, false), new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })))
  for (let m = 0; m < 2; m++) {
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.cloudPuff, color: accentHex, transparent: true, opacity: 0.34 - m * 0.1, blending: THREE.AdditiveBlending, depthWrite: false }))
    mist.position.set(wfX * (4.3 + m * 0.25), -5.0 - m * 0.7, wfZ * (4.3 + m * 0.25))
    const ms = 2.6 + m * 1.5; mist.scale.set(ms * 1.15, ms * 0.78, 1); group.add(mist)
  }

  const satellites: THREE.Object3D[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed, sr = 5.4 + rng() * 1.4
    const sGeo = new THREE.DodecahedronGeometry(0.45 + rng() * 0.42, 1); sGeo.scale(1.1, 1.35, 0.95)
    const sat = new THREE.Mesh(sGeo, rockMat)
    sat.position.set(Math.cos(a) * sr, -1.6 + rng() * 2.4, Math.sin(a) * sr)
    group.add(sat); satellites.push(sat)
  }

  // 柔和暗调云雾衬裙（让浮空要塞自然熔融进高空大气层）
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.5
    const cr = 3.0 + rng() * 1.5
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.cloudPuff, color: "#0e2238", transparent: true, opacity: 0.36 + rng() * 0.14, depthWrite: false,
    }))
    const sz = 5.4 + rng() * 2.6
    puff.scale.set(sz * 1.45, sz * 0.65, 1)
    puff.position.set(Math.cos(a) * cr, -2.5 + rng() * 1.2, Math.sin(a) * cr)
    group.add(puff)
  }

  group.scale.setScalar(scale)
  return { group, beaconCrystal, satellites }
}

/** 2. 轨道折跃中继环（双层倾斜旋转巨型钢环 + 悬空核心晶核） */
export function createOrbitalRelayMesh(tex: SkyTextures, scale = 1, seed = 1, accentHex = "#38bdf8"): ScenePropRig {
  const group = new THREE.Group()
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: "#1e293b",
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color(accentHex),
    emissiveMap: tex.panelEmissive,
    emissiveIntensity: 0.85,
    metalness: 0.9,
    roughness: 0.26,
    clearcoat: 0.8,
  })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.34, 14, 48), frameMat)
  outerRing.rotation.y = (seed % 3) * 0.35 + 0.4
  group.add(outerRing)
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.1, 10, 48), glowMat)
  outerRing.add(innerRing)

  const clampGeo = new THREE.BoxGeometry(0.9, 0.9, 0.95)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const c = new THREE.Mesh(clampGeo, frameMat)
    c.position.set(Math.cos(a) * 4.8, Math.sin(a) * 4.8, 0)
    c.rotation.z = a
    outerRing.add(c)
  }

  // 旋转内环卫星
  const subRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 10, 32), frameMat)
  subRing.rotation.x = Math.PI / 2.2
  group.add(subRing)

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: "#f0f9ff" }))
  group.add(core)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(6.5, 6.5, 1); group.add(halo)

  group.scale.setScalar(scale)
  return { group, beaconCrystal: core, satellites: [subRing] }
}

/** 3. 星渊能源方尖碑（高耸分段钛金属纪念碑 + 侧向能量导光槽 + 环绕浮石） */
export function createMonolithSpireMesh(tex: SkyTextures, scale = 1, seed = 1, accentHex = "#38bdf8"): ScenePropRig {
  const group = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({
    color: "#182233",
    normalMap: tex.panelNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    emissive: new THREE.Color(accentHex),
    emissiveMap: tex.panelEmissive,
    emissiveIntensity: 0.95,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.75,
  })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const body = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 9.5), new THREE.Vector2(0.45, 7.6), new THREE.Vector2(1.15, 2.2),
    new THREE.Vector2(1.45, -1.5), new THREE.Vector2(0.95, -5.8), new THREE.Vector2(0.0, -8.2),
  ], 6), mat)
  body.rotation.y = seed * 0.7
  group.add(body)

  // 3 道悬空发光能源卡环
  const satellites: THREE.Object3D[] = []
  for (const [ry, rad] of [[-1.6, 2.2], [1.8, 1.95], [5.2, 1.35]]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.08, 8, 28), glowMat)
    r.rotation.x = Math.PI / 2 + 0.14
    r.position.y = ry
    group.add(r)
    satellites.push(r)
  }

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: "#f8fafc" }))
  beacon.scale.set(0.7, 1.5, 0.7); beacon.position.y = 10.6; group.add(beacon)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.position.y = 10.6; halo.scale.set(4.5, 4.5, 1); group.add(halo)

  group.scale.setScalar(scale)
  return { group, beaconCrystal: beacon, satellites }
}

/** 4. 磁暴冰晶尖簇（渊海磁暴 / 恒星日冕浮空棱晶塔 + 环绕符文碎晶） */
export function createCrystalSpireMesh(tex: SkyTextures, scale = 1, seed = 1, accentHex = "#2dd4bf"): ScenePropRig {
  const rng = seededRand(seed * 4177 + 29)
  const group = new THREE.Group()

  const baseMat = new THREE.MeshStandardMaterial({
    map: tex.rockAlbedo, normalMap: tex.rockNormal, normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.85, metalness: 0.25,
  })
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: accentHex, emissive: accentHex, emissiveIntensity: 0.95,
    metalness: 0.25, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.82,
  })
  const coreMat = new THREE.MeshBasicMaterial({ color: "#f0fdfa" })

  // 倒锥基座
  const baseGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -5.2), new THREE.Vector2(1.4, -2.2), new THREE.Vector2(2.6, 0.2), new THREE.Vector2(2.0, 0.9), new THREE.Vector2(0, 1.0),
  ], 10)
  group.add(new THREE.Mesh(baseGeo, baseMat))

  // 中央主巨晶 + 5 根斜生副晶簇
  const spirePts = [
    new THREE.Vector2(0, 8.2), new THREE.Vector2(0.75, 5.2), new THREE.Vector2(1.18, 1.4), new THREE.Vector2(0.85, -0.4), new THREE.Vector2(0, -0.8),
  ]
  const mainCrystal = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 6), crystalMat)
  mainCrystal.position.y = 0.6; group.add(mainCrystal)
  const inner = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 6), coreMat)
  inner.scale.set(0.45, 0.85, 0.45); inner.position.y = 0.8; group.add(inner)

  const subGeo = new THREE.LatheGeometry(spirePts, 6)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed * 0.4
    const s = new THREE.Mesh(subGeo, crystalMat)
    const sh = 0.42 + rng() * 0.34
    s.scale.set(sh * 0.72, sh, sh * 0.72)
    s.position.set(Math.cos(a) * 1.45, 0.3, Math.sin(a) * 1.45)
    s.rotation.z = -Math.cos(a) * (0.34 + rng() * 0.18)
    s.rotation.x = Math.sin(a) * (0.34 + rng() * 0.18)
    group.add(s)
  }

  const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), coreMat)
  beaconCrystal.position.y = 9.6; beaconCrystal.scale.set(0.75, 1.45, 0.75); group.add(beaconCrystal)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
  }))
  halo.position.y = 6.2; halo.scale.set(6.8, 8.8, 1); group.add(halo)

  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.08, 8, 32), new THREE.MeshBasicMaterial({ color: accentHex }))
  ring.rotation.x = Math.PI / 2.2; ring.position.y = 2.6; group.add(ring)

  group.scale.setScalar(scale)
  return { group, beaconCrystal, satellites: [ring] }
}

/** 5. 日冕戴森聚能环（裂隙/日冕专属：四翼弧形集热翼 + 旋转黄金外环 + 微型恒星核心） */
export function createSolarRingMesh(tex: SkyTextures, scale = 1, seed = 1, accentHex = "#fbbf24"): ScenePropRig {
  const group = new THREE.Group()
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: "#211c17", normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color(accentHex), emissiveMap: tex.panelEmissive, emissiveIntensity: 0.8,
    metalness: 0.9, roughness: 0.25, clearcoat: 0.82,
  })
  const goldMat = new THREE.MeshStandardMaterial({
    color: accentHex, emissive: accentHex, emissiveIntensity: 1.5, metalness: 0.75, roughness: 0.2,
  })

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.28, 12, 48), frameMat)
  haloRing.rotation.y = seed * 0.5 + 0.35; group.add(haloRing)
  const innerGold = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.09, 10, 48), goldMat)
  haloRing.add(innerGold)

  // 四枚弧形辐射聚能帆翼
  const wingGeo = new THREE.BoxGeometry(0.45, 3.6, 1.35)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const holder = new THREE.Group(); holder.rotation.z = a
    const wing = new THREE.Mesh(wingGeo, frameMat); wing.position.y = 6.2; holder.add(wing)
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 1.45), goldMat); tip.position.y = 7.95; holder.add(tip)
    haloRing.add(holder)
  }

  // 立体日冕等离子核（中心金白渐变为外沿熔橙，取代扁平白球）+ 内环约束圈
  const sunCoreMat = new THREE.ShaderMaterial({
    uniforms: { uCore: { value: new THREE.Color("#fef08a") }, uEdge: { value: new THREE.Color(accentHex) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCore; uniform vec3 uEdge; varying vec3 vN; varying vec3 vV; void main(){ float f=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0); vec3 c=mix(uEdge*0.75, uCore, pow(f,1.4)); gl_FragColor=vec4(c, 0.94); }`,
    transparent: true,
  })
  const sunCore = new THREE.Mesh(new THREE.SphereGeometry(1.12, 24, 18), sunCoreMat)
  group.add(sunCore)
  const cageRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.06, 8, 36), goldMat)
  cageRing.rotation.x = Math.PI * 0.36; cageRing.rotation.y = 0.5
  haloRing.add(cageRing)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false,
  }))
  halo.scale.set(7.6, 7.6, 1); group.add(halo)

  group.scale.setScalar(scale)
  return { group, beaconCrystal: sunCore, satellites: [haloRing] }
}

/** 统一场景建筑工厂（按 PropKind 路由） */
export function createScenePropMesh(kind: PropKind, tex: SkyTextures, scale: number, seed: number, accentHex: string): ScenePropRig {
  if (kind === "relay") return createOrbitalRelayMesh(tex, scale, seed, accentHex)
  if (kind === "monolith") return createMonolithSpireMesh(tex, scale, seed, accentHex)
  if (kind === "crystalSpire") return createCrystalSpireMesh(tex, scale, seed, accentHex)
  if (kind === "solarRing") return createSolarRingMesh(tex, scale, seed, accentHex)
  return createFloatingIslandMesh(tex, scale, seed, accentHex)
}

// ==================== 6 类敌机模型（支持场景阵营涂装） + 3D 血条 + 5 种独立 BOSS 造型 ====================

export interface EnemyMeshRig {
  group: THREE.Group
  hullMat: THREE.MeshPhysicalMaterial
  turret?: THREE.Group
  spinner?: THREE.Object3D
  hpBarFill?: THREE.Mesh
  hpBarGroup?: THREE.Group
}

function attachEnemyHpBar(group: THREE.Group, yOffset: number, width: number): { hpBarGroup: THREE.Group; hpBarFill: THREE.Mesh } {
  const hpBarGroup = new THREE.Group()
  hpBarGroup.position.set(0, yOffset, 0)
  hpBarGroup.add(new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.16, 0.34),
    new THREE.MeshBasicMaterial({ color: "#020617", transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  ))
  const fillGeo = new THREE.PlaneGeometry(width, 0.2)
  fillGeo.translate(width * 0.5, 0, 0)
  const hpBarFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: "#fb7185", side: THREE.DoubleSide }))
  hpBarFill.position.set(-width * 0.5, 0, 0.02)
  hpBarGroup.add(hpBarFill)
  group.add(hpBarGroup)
  return { hpBarGroup, hpBarFill }
}

export function createEnemyInterceptorMesh(tex: SkyTextures, hullHex = "#222d3f", accentHex = "#e11d48"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.7, 0.7),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.82, roughness: 0.26, clearcoat: 0.78,
  })
  const accentMat = new THREE.MeshPhysicalMaterial({ color: accentHex, metalness: 0.62, roughness: 0.22, clearcoat: 0.85 })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const fuseGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 1.9), new THREE.Vector2(0.24, 1.2), new THREE.Vector2(0.46, 0.2),
    new THREE.Vector2(0.38, -0.95), new THREE.Vector2(0.18, -1.45), new THREE.Vector2(0, -1.52),
  ], 20)
  fuseGeo.rotateX(Math.PI / 2); fuseGeo.scale(1, 0.62, 1)
  group.add(new THREE.Mesh(fuseGeo, hullMat))

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), glowMat)
  visor.scale.set(0.85, 0.5, 1.6); visor.position.set(0, 0.22, 0.35); group.add(visor)

  const wingShape = new THREE.Shape()
  wingShape.moveTo(0.28, 0.45); wingShape.quadraticCurveTo(1.25, 0.88, 2.25, 1.15)
  wingShape.lineTo(2.05, 0.62); wingShape.quadraticCurveTo(1.25, -0.15, 0.32, -0.68); wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 })
  wingGeo.rotateX(Math.PI / 2)
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, hullMat); w.scale.x = side; w.position.set(0, 0.02, 0.05); group.add(w)
    const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 1.35, 6, 8), accentMat)
    blade.rotation.z = Math.PI / 2; blade.rotation.y = side * 0.32; blade.position.set(side * 1.25, 0.02, 0.58); group.add(blade)
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 8), accentMat)
    gun.rotation.x = Math.PI / 2; gun.position.set(side * 0.72, -0.08, 0.82); group.add(gun)
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.82, 8), accentMat)
    fin.position.set(side * 0.48, 0.36, -0.78); fin.rotation.z = -side * 0.45; fin.rotation.x = -0.35; group.add(fin)
  }
  const coreSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false }))
  coreSprite.scale.set(2.4, 2.4, 1); coreSprite.position.set(0, 0.05, 0.4); group.add(coreSprite)
  return { group, hullMat }
}

export function createEnemyViperMesh(tex: SkyTextures, hullHex = "#1e1633", accentHex = "#e879f9"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.7, 0.7),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.85, roughness: 0.22, clearcoat: 0.85,
  })
  const neonMat = new THREE.MeshBasicMaterial({ color: accentHex })
  const body = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 2.1), new THREE.Vector2(0.28, 1.0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0.32, -1.2), new THREE.Vector2(0, -1.5),
  ], 18), hullMat)
  body.rotation.x = Math.PI / 2; body.scale.set(1.1, 0.52, 1); group.add(body)

  const wingShape = new THREE.Shape()
  wingShape.moveTo(0.25, 0.6); wingShape.bezierCurveTo(1.2, 1.25, 2.1, 0.5, 2.6, -0.8)
  wingShape.quadraticCurveTo(2.0, -0.45, 1.35, -0.3); wingShape.lineTo(0.35, -0.9); wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 })
  wingGeo.rotateX(Math.PI / 2)
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, hullMat); w.scale.x = side; group.add(w)
    const edge = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 1.85, 6, 8), neonMat)
    edge.rotation.z = Math.PI / 2; edge.rotation.y = side * 0.24; edge.position.set(side * 1.45, 0.04, 0.35); group.add(edge)
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), neonMat)
  core.position.set(0, 0.16, 0.85); core.scale.set(0.8, 0.6, 1.4); group.add(core)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(2.8, 2.8, 1); halo.position.set(0, 0.1, 0.6); group.add(halo)
  return { group, hullMat }
}

/** 新增敌机：磁暴相位猎机（细长针锋隐身机体 + 前掠双电磁弧刃） */
export function createEnemyLancerMesh(tex: SkyTextures, hullHex = "#122a30", accentHex = "#2dd4bf"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.7, 0.7),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.88, roughness: 0.2, clearcoat: 0.88,
  })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const lance = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 2.75), new THREE.Vector2(0.14, 1.8), new THREE.Vector2(0.38, 0.4),
    new THREE.Vector2(0.42, -0.8), new THREE.Vector2(0.2, -1.6), new THREE.Vector2(0, -1.75),
  ], 16), hullMat)
  lance.rotation.x = Math.PI / 2; lance.scale.set(1.0, 0.56, 1); group.add(lance)

  // 前掠双电磁刃翼 + 能量弧环
  for (const side of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.14, 3.2, 8), hullMat)
    prong.rotation.x = Math.PI / 2
    prong.position.set(side * 1.15, 0, 0.65)
    group.add(prong)
    const rail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 2.2, 6, 8), glowMat)
    rail.rotation.x = Math.PI / 2
    rail.position.set(side * 1.15, 0, 1.05)
    group.add(rail)
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.42), hullMat)
    strut.position.set(side * 0.62, 0, -0.25)
    group.add(strut)
  }
  const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 22), glowMat)
  arcRing.position.set(0, 0, 1.1)
  group.add(arcRing)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(3.2, 3.2, 1); halo.position.set(0, 0, 1.2); group.add(halo)
  return { group, hullMat, spinner: arcRing }
}

export function createEnemyGunshipMesh(tex: SkyTextures, hullHex = "#273449", accentHex = "#f97316"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.8, 0.8),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.84, roughness: 0.28, clearcoat: 0.68,
  })
  const hazardMat = new THREE.MeshStandardMaterial({ map: tex.hazardStripe, metalness: 0.72, roughness: 0.34 })
  const accentMat = new THREE.MeshPhysicalMaterial({ color: accentHex, metalness: 0.62, roughness: 0.24, clearcoat: 0.82 })
  const coreMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const body = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 16), hullMat)
  body.scale.set(1.38, 0.68, 1.32); group.add(body)
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.16, 10, 32), hazardMat)
  band.rotation.x = Math.PI / 2; band.scale.set(1.36, 1.25, 1); group.add(band)
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 12), coreMat)
  eye.position.set(0, 0.05, 1.62); group.add(eye)

  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.58, 1.9, 10, 16), hullMat)
    pod.rotation.x = Math.PI / 2; pod.position.set(side * 2.25, -0.05, 0.15); group.add(pod)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.09, 8, 22), accentMat)
    collar.position.set(side * 2.25, -0.05, 0.96); group.add(collar)
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 1.1), hazardMat)
    strut.position.set(side * 1.48, -0.02, 0.1); group.add(strut)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 10), accentMat)
    barrel.rotation.x = Math.PI / 2; barrel.position.set(side * 2.25, -0.05, 1.45); group.add(barrel)
  }

  const turret = new THREE.Group(); turret.position.set(0, 0.85, 0.1)
  turret.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat))
  for (const sx of [-0.22, 0.22]) {
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 8), hullMat)
    tb.rotation.x = Math.PI / 2; tb.position.set(sx, 0.2, 0.65); turret.add(tb)
  }
  group.add(turret)
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false }))
  aura.scale.set(4.5, 4.5, 1); aura.position.set(0, 0.1, 1.2); group.add(aura)
  const { hpBarGroup, hpBarFill } = attachEnemyHpBar(group, 2.35, 3.4)
  return { group, hullMat, turret, hpBarGroup, hpBarFill }
}

/** 新增敌机：熔核重型轰炸机（宽翼重甲双体三角轰炸机 + 腹挂熔核弹仓 + 分裂爆裂弹） */
export function createEnemyBomberMesh(tex: SkyTextures, hullHex = "#2c1e1b", accentHex = "#f97316"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.86, roughness: 0.3, clearcoat: 0.65,
  })
  const hazardMat = new THREE.MeshStandardMaterial({ map: tex.hazardStripe, metalness: 0.72, roughness: 0.35 })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })

  const wingShape = new THREE.Shape()
  wingShape.moveTo(0, 2.2); wingShape.lineTo(3.6, 0.4); wingShape.lineTo(3.8, -1.2)
  wingShape.lineTo(1.8, -1.8); wingShape.lineTo(-1.8, -1.8); wingShape.lineTo(-3.8, -1.2)
  wingShape.lineTo(-3.6, 0.4); wingShape.closePath()
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.56, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.16, bevelSegments: 2 })
  wingGeo.rotateX(Math.PI / 2)
  const hull = new THREE.Mesh(wingGeo, hullMat); hull.position.y = 0.25; group.add(hull)

  const band = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 0.72), hazardMat)
  band.position.set(0, 0.44, 0.2); group.add(band)

  // 中央熔核投弹舱
  const bay = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.18, 10, 24), hazardMat)
  bay.position.set(0, -0.35, 1.0); bay.rotation.x = Math.PI / 2; group.add(bay)
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), glowMat)
  orb.position.set(0, -0.32, 1.0); group.add(orb)

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 1.8), hullMat)
    fin.position.set(side * 2.8, 0.65, -0.7); fin.rotation.z = -side * 0.28; group.add(fin)
    const vent = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), glowMat)
    vent.position.set(side * 2.0, -0.1, 1.35); group.add(vent)
  }

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(5.6, 5.6, 1); halo.position.set(0, -0.2, 1.1); group.add(halo)
  const { hpBarGroup, hpBarFill } = attachEnemyHpBar(group, 2.3, 3.8)
  return { group, hullMat, hpBarGroup, hpBarFill }
}

export function createEnemyWeaverMesh(tex: SkyTextures, hullHex = "#1a293a", accentHex = "#2dd4bf"): EnemyMeshRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.75, 0.75),
    emissive: new THREE.Color("#000000"), emissiveIntensity: 0, metalness: 0.88, roughness: 0.24, clearcoat: 0.85,
  })
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex })
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: "#f0fdfa" }))
  group.add(core)

  const spinner = new THREE.Group()
  const petalShape = new THREE.Shape()
  petalShape.moveTo(0, 0.5); petalShape.quadraticCurveTo(0.85, 1.1, 0.45, 2.2)
  petalShape.quadraticCurveTo(0, 2.45, -0.45, 2.2); petalShape.quadraticCurveTo(-0.85, 1.1, 0, 0.5)
  const pGeo = new THREE.ExtrudeGeometry(petalShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 })
  pGeo.translate(0, 0, -0.07)
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Group(); h.rotation.z = (i / 3) * Math.PI * 2
    const p = new THREE.Mesh(pGeo, hullMat); p.position.y = 0.72; h.add(p)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 16), glowMat)
    rim.position.set(0, 2.05, 0.08); h.add(rim)
    spinner.add(h)
  }
  group.add(spinner)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.07, 10, 32), glowMat)
  ring.rotation.x = Math.PI / 2; group.add(ring)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: accentHex, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(4.8, 4.8, 1); group.add(halo)
  const { hpBarGroup, hpBarFill } = attachEnemyHpBar(group, 3.0, 3.2)
  return { group, hullMat, spinner, hpBarGroup, hpBarFill }
}

/** 统一敌机网格工厂（自动应用当前战区涂装） */
export function createEnemyMeshByKind(kind: EnemyKind, tex: SkyTextures, hullHex?: string, accentHex?: string): EnemyMeshRig {
  if (kind === "viper") return createEnemyViperMesh(tex, hullHex, accentHex)
  if (kind === "lancer") return createEnemyLancerMesh(tex, hullHex, accentHex)
  if (kind === "gunship") return createEnemyGunshipMesh(tex, hullHex, accentHex)
  if (kind === "weaver") return createEnemyWeaverMesh(tex, hullHex, accentHex)
  if (kind === "bomber") return createEnemyBomberMesh(tex, hullHex, accentHex)
  return createEnemyInterceptorMesh(tex, hullHex, accentHex)
}

export interface BossRig {
  group: THREE.Group
  hullMat: THREE.MeshPhysicalMaterial
  coreMat: THREE.MeshBasicMaterial
  coreRing1: THREE.Group
  coreRing2: THREE.Group
  turretL: THREE.Group
  turretR: THREE.Group
  coreHalo: THREE.Sprite
  haloRing?: THREE.Object3D
  hitFlashMats: THREE.MeshPhysicalMaterial[]
}

function buildBossTurret(xPos: number, yPos: number, zPos: number, armorMat: THREE.Material, hullMat: THREE.Material, coreMat: THREE.Material): THREE.Group {
  const t = new THREE.Group(); t.position.set(xPos, yPos, zPos)
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.96, 18, 14), armorMat); pod.scale.set(1, 0.78, 1.25); t.add(pod)
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), coreMat); lens.position.set(0, 0.05, 1.02); t.add(lens)
  for (const bx of [-0.34, 0.34]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.2, 10), hullMat)
    b.rotation.x = Math.PI / 2; b.position.set(bx, -0.18, 1.45); t.add(b)
  }
  return t
}

/** 5 种完全独立剪影的巨型浮空战舰 BOSS 工厂 */
export function createBossMeshByArchetype(archetype: BossArchetype, tex: SkyTextures, hullHex: string, accentHex: string, glowHex: string): BossRig {
  const group = new THREE.Group()
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex, normalMap: tex.panelNormal, normalScale: new THREE.Vector2(0.9, 0.9),
    emissive: new THREE.Color(glowHex), emissiveMap: tex.panelEmissive, emissiveIntensity: 0.65,
    metalness: 0.85, roughness: 0.28, clearcoat: 0.78,
  })
  const armorAccent = new THREE.MeshPhysicalMaterial({
    color: accentHex, metalness: 0.68, roughness: 0.22, clearcoat: 0.86, emissive: "#000000", emissiveIntensity: 0,
  })
  const hazardMat = new THREE.MeshStandardMaterial({ map: tex.hazardStripe, metalness: 0.76, roughness: 0.32 })
  const glowMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 2.5, roughness: 0.12 })
  const coreMat = new THREE.MeshBasicMaterial({ color: "#ffffff" })

  let haloRing: THREE.Object3D | undefined
  let turretL: THREE.Group
  let turretR: THREE.Group
  const cp = new THREE.Vector3(0, -0.1, 4.35)

  if (archetype === "carrier") {
    // 2. 霓穹星母：双体空母 + 中央发光拱门桥接
    for (const side of [-1, 1]) {
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.75, 8.8, 12, 22), hullMat)
      hull.rotation.x = Math.PI / 2; hull.scale.set(1.25, 0.58, 1.0); hull.position.set(side * 6.0, 0, -0.4); group.add(hull)
      const deckGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 7.6), glowMat)
      deckGlow.position.set(side * 6.0, 1.15, 0.2); group.add(deckGlow)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.35, 3.2, 10), armorAccent)
      tower.position.set(side * 6.8, 2.2, -1.6); group.add(tower)
    }
    // 连接双体的巨型霓虹折跃拱桥
    const bridgeArch = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.38, 12, 40, Math.PI), glowMat)
    bridgeArch.position.set(0, -0.2, 0.6); group.add(bridgeArch)
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.72, 2.4), hazardMat)
    crossBeam.position.set(0, 0.2, -1.2); group.add(crossBeam)
    turretL = buildBossTurret(-6.0, -0.3, 4.2, armorAccent, hullMat, coreMat)
    turretR = buildBossTurret(6.0, -0.3, 4.2, armorAccent, hullMat, coreMat)
    cp.set(0, 0.6, 2.6)
  } else if (archetype === "fortress") {
    // 3. 熔穹要塞：六边形重装甲环形堡垒 + 四角重炮堡
    const body = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.2, 2.8, 6), hullMat)
    body.rotation.x = Math.PI * 0.08; group.add(body)
    const armorRim = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.58, 12, 36), hazardMat)
    armorRim.rotation.x = Math.PI / 2; group.add(armorRim)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const bastion = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.55, 2.6, 8), armorAccent)
      bastion.position.set(Math.cos(a) * 7.8, 0.85, Math.sin(a) * 7.8); group.add(bastion)
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), glowMat)
      cap.position.set(Math.cos(a) * 7.8, 2.25, Math.sin(a) * 7.8); group.add(cap)
    }
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.22, 10, 32), glowMat)
    innerRing.position.set(0, 0.3, 4.4); group.add(innerRing); haloRing = innerRing
    turretL = buildBossTurret(-5.9, -0.3, 5.2, armorAccent, hullMat, coreMat)
    turretR = buildBossTurret(5.9, -0.3, 5.2, armorAccent, hullMat, coreMat)
    cp.set(0, 0.1, 5.2)
  } else if (archetype === "leviathan") {
    // 4. 沧澜母舰：流线蝠鲼弯翼 + 三座特斯拉磁暴尖塔
    const wingShape = new THREE.Shape()
    wingShape.moveTo(0, 4.8); wingShape.bezierCurveTo(4.5, 4.0, 9.5, 1.8, 12.6, -2.8)
    wingShape.quadraticCurveTo(9.2, -1.6, 5.5, -3.0); wingShape.lineTo(0, -5.2)
    wingShape.lineTo(-5.5, -3.0); wingShape.quadraticCurveTo(-9.2, -1.6, -12.6, -2.8)
    wingShape.bezierCurveTo(-9.5, 1.8, -4.5, 4.0, 0, 4.8)
    const wGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.26, bevelSize: 0.24, bevelSegments: 3, curveSegments: 24 })
    wGeo.rotateX(Math.PI / 2)
    const body = new THREE.Mesh(wGeo, hullMat); body.position.y = 0.4; group.add(body)
    for (const [sx, sz, sh] of [[-4.8, -1.2, 4.4], [0, -2.2, 5.6], [4.8, -1.2, 4.4]]) {
      const coil = new THREE.Mesh(new THREE.ConeGeometry(0.68, sh, 10), armorAccent)
      coil.position.set(sx, sh * 0.5, sz); group.add(coil)
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glowMat)
      orb.position.set(sx, sh + 0.5, sz); group.add(orb)
    }
    turretL = buildBossTurret(-6.6, -0.25, 2.2, armorAccent, hullMat, coreMat)
    turretR = buildBossTurret(6.6, -0.25, 2.2, armorAccent, hullMat, coreMat)
    cp.set(0, -0.05, 4.6)
  } else if (archetype === "sovereign") {
    // 5. 恒星主宰：黑曜指挥塔 + 巨大旋转戴森日冕光环（最终史诗首领！）
    const spire = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 6.2), new THREE.Vector2(1.8, 4.2), new THREE.Vector2(3.8, 1.2),
      new THREE.Vector2(3.2, -3.5), new THREE.Vector2(1.4, -5.8), new THREE.Vector2(0, -6.4),
    ], 24), hullMat)
    spire.rotation.x = Math.PI / 2; spire.scale.set(1.3, 0.72, 1.0); group.add(spire)
    const sunHalo = new THREE.Group(); sunHalo.position.set(0, 0.6, -1.4)
    sunHalo.add(new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.42, 12, 56), armorAccent))
    sunHalo.add(new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.16, 10, 56), glowMat))
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.72, 3.2, 8), glowMat)
      spike.position.set(Math.cos(a) * 11.1, Math.sin(a) * 11.1, 0)
      spike.rotation.z = a - Math.PI / 2
      sunHalo.add(spike)
    }
    group.add(sunHalo); haloRing = sunHalo
    turretL = buildBossTurret(-7.2, -0.2, 2.5, armorAccent, hullMat, coreMat)
    turretR = buildBossTurret(7.2, -0.2, 2.5, armorAccent, hullMat, coreMat)
    cp.set(0, 0.0, 5.1)
  } else {
    // 1. 铁翼巡洋舰：经典宽掠翼无畏舰
    const mainGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0, 5.8), new THREE.Vector2(1.4, 4.9), new THREE.Vector2(2.8, 2.8),
      new THREE.Vector2(3.6, 0.2), new THREE.Vector2(3.1, -3.2), new THREE.Vector2(1.9, -5.6), new THREE.Vector2(0, -6.2),
    ], 32)
    mainGeo.rotateX(Math.PI / 2); mainGeo.scale(1.45, 0.52, 1); group.add(new THREE.Mesh(mainGeo, hullMat))
    const bridge = new THREE.Mesh(new THREE.SphereGeometry(2.35, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), armorAccent)
    bridge.scale.set(1.3, 0.68, 1.65); bridge.position.set(0, 1.15, -0.45); group.add(bridge)
    const visorBand = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.11, 10, 32, Math.PI * 0.85), glowMat)
    visorBand.rotation.x = Math.PI / 2; visorBand.rotation.z = Math.PI * 0.075; visorBand.scale.set(1.22, 1.48, 1); visorBand.position.set(0, 1.65, -0.2); group.add(visorBand)
    const wingShape = new THREE.Shape()
    wingShape.moveTo(2.4, 3.1); wingShape.bezierCurveTo(5.6, 2.8, 8.8, 1.4, 11.2, -1.6)
    wingShape.quadraticCurveTo(11.6, -2.6, 10.6, -3.2); wingShape.bezierCurveTo(8.0, -3.4, 5.2, -2.8, 2.5, -3.2); wingShape.closePath()
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.62, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.2, bevelSegments: 3, curveSegments: 20 })
    wingGeo.rotateX(Math.PI / 2)
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(wingGeo, hullMat); w.scale.x = side; w.position.set(0, 0.28, -0.3); group.add(w)
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 0.72), hazardMat)
      strip.position.set(side * 6.4, 0.34, 0.55); strip.rotation.y = -side * 0.32; group.add(strip)
      const conduit = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 5.2, 8, 12), glowMat)
      conduit.rotation.z = Math.PI / 2; conduit.rotation.y = -side * 0.28; conduit.position.set(side * 6.0, 0.52, -0.45); group.add(conduit)
      const pylon = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.6, 10), armorAccent)
      pylon.position.set(side * 5.2, 2.05, -0.9); pylon.rotation.z = -side * 0.22; group.add(pylon)
      const pGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: glowHex, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }))
      pGlow.position.set(side * 5.6, 3.85, -0.9); pGlow.scale.set(2.8, 2.8, 1); group.add(pGlow)
    }
    turretL = buildBossTurret(-5.6, -0.15, 2.1, armorAccent, hullMat, coreMat)
    turretR = buildBossTurret(5.6, -0.15, 2.1, armorAccent, hullMat, coreMat)
  }

  group.add(turretL, turretR)
  const coreSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 2), coreMat); coreSphere.position.copy(cp); group.add(coreSphere)
  const coreRing1 = new THREE.Group(); coreRing1.position.copy(cp); coreRing1.add(new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.16, 12, 40), glowMat)); group.add(coreRing1)
  const coreRing2 = new THREE.Group(); coreRing2.position.copy(cp)
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.11, 10, 44), hazardMat); r2.rotation.x = Math.PI / 2; coreRing2.add(r2); group.add(coreRing2)
  const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: glowHex, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }))
  coreHalo.position.copy(cp); coreHalo.scale.set(7.4, 7.4, 1); group.add(coreHalo)

  return { group, hullMat, coreMat, coreRing1, coreRing2, turretL, turretR, coreHalo, haloRing, hitFlashMats: [hullMat, armorAccent] }
}

/** 兼容旧调用 */
export function createBossMesh(tex: SkyTextures, hullHex: string, accentHex: string, glowHex: string): BossRig {
  return createBossMeshByArchetype("cruiser", tex, hullHex, accentHex, glowHex)
}

export function createPickupMesh(tex: SkyTextures, colorHex: string, kind: "power" | "shield" | "weapon") {
  const group = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.65, metalness: 0.35, roughness: 0.1, clearcoat: 1 })
  const geo = kind === "shield" ? new THREE.CylinderGeometry(0.75, 0.75, 0.32, 6) : kind === "weapon" ? new THREE.DodecahedronGeometry(0.72, 0) : new THREE.OctahedronGeometry(0.82, 0)
  const core = new THREE.Mesh(geo, mat); if (kind === "shield") core.rotation.x = Math.PI / 2; group.add(core)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }))
  group.add(ring)
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring2.rotation.x = Math.PI / 2.2; group.add(ring2)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glowSprite, color: colorHex, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.set(3.6, 3.6, 1); group.add(halo)
  return { group, core, ring, ring2 }
}

export function createReticleMesh() {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide })
  group.add(new THREE.Mesh(new THREE.RingGeometry(1.02, 1.15, 32), mat))
  group.add(new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), mat))
  const tickGeo = new THREE.PlaneGeometry(0.45, 0.09)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const t = new THREE.Mesh(tickGeo, mat); t.position.set(Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0); t.rotation.z = a; group.add(t)
  }
  return { group, mat }
}
