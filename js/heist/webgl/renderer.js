// Shared Zero-Dependency WebGL2/WebGL1 PBR 3D Renderer
// Features: Lighting Presets + IBL Sky Dome, RGBA-Packed Directional PCF Shadow Map,
// Tangent-Space Normal + Packed ORM (AO/Roughness/Metalness) + Clearcoat PBR Shading,
// GPU Matrix-Palette Skinning (16 bones), FBO Bloom + FXAA + DoF + Vignette + Film Grain + Damage Chromatic Aberration,
// Frustum Culling, Quality Tiers with Hysteresis, & Strict GPU Disposal.

import {
  buildBootGeometry,
  buildBoxGeometry,
  buildCarBodyGeometry,
  buildCarCabinGeometry,
  buildConeWedgeGeometry,
  buildCylinderGeometry,
  buildFoliageClusterGeometry,
  buildHelicopterBodyGeometry,
  buildHumanHeadGeometry,
  buildHumanTorsoGeometry,
  buildJerseyBarrierGeometry,
  buildOctaSphereGeometry,
  buildPalmFrondGeometry,
  buildPistolSlideGeometry,
  buildPlaneGeometry,
  buildSuvBodyGeometry,
  buildSuvCabinGeometry,
  buildTaperedLimbGeometry,
  buildTorusGeometry,
  buildWedgeGeometry,
  createAlloyWheelTexture,
  createArmSkinTexture,
  createAsphaltRoadTexture,
  createBloodDecalTexture,
  createBloodMistTexture,
  createBrickFacadeTexture,
  createCobblestoneTexture,
  createConcreteCoverTexture,
  createFacadeTexture,
  createFaceTexture,
  createFloorCanvasTexture,
  createFoliageTexture,
  createGunmetalTexture,
  createHazardBarrelTexture,
  createHighwaySignTexture,
  createKevlarTexture,
  createMarbleTexture,
  createMetalCanvasTexture,
  createPantsTexture,
  createPlasterFacadeTexture,
  createPoliceLiveryTexture,
  createSkinTexture,
  createSmokePuffTexture,
  createTreeBarkTexture,
  createUniformTexture,
  createVaultWallTexture,
  createWaterTexture,
  createWoodTexture,
} from './meshes.js';
import {
  hexToRgbNorm,
  mat4Compose,
  mat4Create,
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  mat4Perspective,
} from './math.js';
import {
  buildNormalAndOrmFromAlbedo,
  createExtraProceduralAlbedo,
  resolveMaterialDef,
} from './materials.js';
import { QualityController } from './quality.js';

const MAX_POINT_LIGHTS = 6;
const MAX_SKIN_BONES = 16;

export const LIGHTING_PRESETS = Object.freeze({
  golden_hour: {
    id: 'golden_hour', dayFactor: 0.72, sunDir: [0.42, 0.56, -0.58], sunCol: [1.35, 1.08, 0.78], fillCol: [0.48, 0.65, 0.92],
    zenith: [0.16, 0.34, 0.62], mid: [0.46, 0.58, 0.74], horizon: [0.88, 0.64, 0.45], ground: [0.22, 0.20, 0.19],
    fogHex: '#c9b8a8', fogDensity: 0.011, exposure: 1.08, bloomStrength: 0.36,
  },
  bank_lobby: {
    id: 'bank_lobby', dayFactor: 0.85, sunDir: [0.35, 0.85, 0.32], sunCol: [1.22, 1.18, 1.10], fillCol: [0.64, 0.74, 0.88],
    zenith: [0.24, 0.46, 0.78], mid: [0.48, 0.68, 0.89], horizon: [0.80, 0.87, 0.94], ground: [0.28, 0.26, 0.24],
    fogHex: '#c6d5e3', fogDensity: 0.008, exposure: 1.05, bloomStrength: 0.28,
  },
  vault_subterranean: {
    id: 'vault_subterranean', dayFactor: 0.16, sunDir: [0.18, 0.94, 0.25], sunCol: [0.76, 0.88, 1.05], fillCol: [0.34, 0.44, 0.62],
    zenith: [0.05, 0.08, 0.14], mid: [0.08, 0.12, 0.19], horizon: [0.12, 0.16, 0.24], ground: [0.08, 0.09, 0.12],
    fogHex: '#182230', fogDensity: 0.016, exposure: 1.12, bloomStrength: 0.48,
  },
  rooftop_dusk: {
    id: 'rooftop_dusk', dayFactor: 0.64, sunDir: [0.46, 0.48, 0.38], sunCol: [1.34, 1.08, 0.84], fillCol: [0.54, 0.68, 0.88],
    zenith: [0.18, 0.34, 0.60], mid: [0.48, 0.62, 0.78], horizon: [0.86, 0.68, 0.56], ground: [0.22, 0.21, 0.21],
    fogHex: '#b8cde0', fogDensity: 0.012, exposure: 1.06, bloomStrength: 0.38,
  },
  night_city: {
    id: 'night_city', dayFactor: 0.10, sunDir: [-0.30, 0.64, -0.70], sunCol: [0.56, 0.68, 0.96], fillCol: [0.28, 0.36, 0.52],
    zenith: [0.02, 0.04, 0.10], mid: [0.06, 0.10, 0.20], horizon: [0.14, 0.18, 0.30], ground: [0.06, 0.07, 0.10],
    fogHex: '#161e2e', fogDensity: 0.014, exposure: 1.14, bloomStrength: 0.52,
  },
  chase_day: {
    id: 'chase_day', dayFactor: 0.90, sunDir: [0.40, 0.78, 0.35], sunCol: [1.28, 1.22, 1.12], fillCol: [0.62, 0.76, 0.94],
    zenith: [0.22, 0.45, 0.78], mid: [0.48, 0.68, 0.88], horizon: [0.80, 0.88, 0.94], ground: [0.25, 0.25, 0.24],
    fogHex: '#bfd2e2', fogDensity: 0.0085, exposure: 1.04, bloomStrength: 0.32,
  },
  chase_night: {
    id: 'chase_night', dayFactor: 0.12, sunDir: [-0.28, 0.60, -0.74], sunCol: [0.54, 0.66, 0.94], fillCol: [0.26, 0.34, 0.48],
    zenith: [0.02, 0.04, 0.10], mid: [0.07, 0.11, 0.22], horizon: [0.16, 0.20, 0.32], ground: [0.06, 0.07, 0.09],
    fogHex: '#182130', fogDensity: 0.011, exposure: 1.15, bloomStrength: 0.58,
  },
  chase_rain: {
    id: 'chase_rain', dayFactor: 0.38, sunDir: [0.25, 0.80, 0.20], sunCol: [0.84, 0.90, 0.98], fillCol: [0.46, 0.56, 0.68],
    zenith: [0.12, 0.17, 0.26], mid: [0.24, 0.30, 0.38], horizon: [0.44, 0.50, 0.58], ground: [0.14, 0.16, 0.19],
    fogHex: '#5a6b7c', fogDensity: 0.015, exposure: 1.08, bloomStrength: 0.46,
  },
});

const SKY_VERT = `
  attribute vec2 aQuad;
  varying vec2 vNdc;
  void main() {
    vNdc = aQuad;
    gl_Position = vec4(aQuad, 0.9999, 1.0);
  }
`;

const SKY_FRAG = `
  precision mediump float;
  varying vec2 vNdc;

  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform vec3 uCamFwd;
  uniform float uAspect;
  uniform float uTanHalfFov;
  uniform vec3 uFogColor;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunDir;
  uniform float uDayFactor;
  uniform float uTime;
  uniform float uLinearOut;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.07 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(
      uCamFwd +
      uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
      uCamUp * (vNdc.y * uTanHalfFov)
    );
    float h = clamp(dir.y, -0.35, 1.0);
    float dayFactor = uDayFactor;

    vec3 horizonCol = mix(uSkyHorizon, uFogColor, 0.25);
    vec3 col = mix(horizonCol, uSkyMid, smoothstep(0.0, 0.30, max(0.0, h)));
    col = mix(col, uSkyZenith, smoothstep(0.24, 0.86, max(0.0, h)));

    if (h < 0.0) {
      col = mix(horizonCol, uFogColor * mix(0.7, 0.92, dayFactor), smoothstep(0.0, -0.25, h));
    }

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += mix(vec3(1.0, 0.62, 0.34), vec3(1.0, 0.96, 0.86), dayFactor) * pow(sunDot, 7.0) * mix(0.45, 0.28, dayFactor);
    col += mix(vec3(0.95, 0.52, 0.30), vec3(0.90, 0.95, 1.0), dayFactor) * pow(sunDot, 2.4) * 0.14;
    col += vec3(1.0, 0.95, 0.84) * smoothstep(0.9965, 0.9992, sunDot) * (0.45 + 0.8 * dayFactor);

    if (h > 0.02) {
      vec2 cloudUv = dir.xz / (h + 0.16) * 0.9 + vec2(uTime * 0.008, uTime * 0.004);
      float c = fbm(cloudUv * 2.1);
      float density = smoothstep(0.42, 0.78, c) * smoothstep(0.02, 0.16, h) * (1.0 - smoothstep(0.45, 0.9, h));
      vec3 darkCloud = mix(vec3(0.08, 0.10, 0.18), vec3(0.76, 0.82, 0.88), dayFactor);
      vec3 litCloud = mix(vec3(0.95, 0.66, 0.45), vec3(1.0, 0.99, 0.96), dayFactor);
      vec3 cloudCol = mix(darkCloud, litCloud, 0.35 + 0.65 * pow(sunDot, 1.4));
      col = mix(col, cloudCol, density * mix(0.68, 0.52, dayFactor));
    }

    if (h > 0.18 && dayFactor < 0.45) {
      vec2 starUv = floor(vec2(atan(dir.x, dir.z) * 58.0, dir.y * 116.0));
      float st = hash21(starUv);
      if (st > 0.993) {
        float twinkle = 0.5 + 0.5 * sin(uTime * 2.5 + st * 90.0);
        col += vec3(0.8, 0.88, 1.0) * smoothstep(0.18, 0.5, h) * twinkle * 0.65 * (1.0 - dayFactor * 2.0);
      }
    }

    if (uLinearOut > 0.5) {
      col = pow(max(col, vec3(0.0)), vec3(1.8));
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SHADOW_VERT = `
  attribute vec3 aPos;
  uniform mat4 uModel;
  uniform mat4 uLightVP;
  varying float vDepth;
  void main() {
    vec4 lp = uLightVP * (uModel * vec4(aPos, 1.0));
    vDepth = lp.z * 0.5 + 0.5;
    gl_Position = lp;
  }
`;

const SHADOW_FRAG = `
  precision highp float;
  varying float vDepth;
  vec4 packDepth(float d) {
    const vec4 bitShift = vec4(1.0, 255.0, 65025.0, 16581375.0);
    const vec4 bitMask = vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
    vec4 res = fract(d * bitShift);
    res -= res.yzww * bitMask;
    return res;
  }
  void main() {
    gl_FragColor = packDepth(clamp(vDepth, 0.0, 0.99999));
  }
`;

const LIT_VERT = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;

  uniform mat4 uModel;
  uniform mat4 uVP;
  uniform mat4 uLightVP;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec4 vLightPos;

  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    vNorm = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm;
    vUv = aUv;
    vLightPos = uLightVP * wp;
    gl_Position = uVP * wp;
  }
`;

const SKIN_VERT = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;
  attribute vec2 aBone;
  attribute vec2 aWeight;

  uniform mat4 uModel;
  uniform mat4 uVP;
  uniform mat4 uLightVP;
  uniform mat4 uBones[${MAX_SKIN_BONES}];

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec4 vLightPos;

  void main() {
    int b0 = int(clamp(aBone.x + 0.5, 0.0, ${MAX_SKIN_BONES - 1}.0));
    int b1 = int(clamp(aBone.y + 0.5, 0.0, ${MAX_SKIN_BONES - 1}.0));
    mat4 skinMat = uBones[b0] * aWeight.x + uBones[b1] * aWeight.y;
    vec4 sp = skinMat * vec4(aPos, 1.0);
    vec3 sn = mat3(skinMat[0].xyz, skinMat[1].xyz, skinMat[2].xyz) * aNorm;
    vec4 wp = uModel * sp;
    vWorldPos = wp.xyz;
    vNorm = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * sn;
    vUv = aUv;
    vLightPos = uLightVP * wp;
    gl_Position = uVP * wp;
  }
`;

const LIT_FRAG = `
  precision highp float;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec4 vLightPos;

  uniform sampler2D uTex;
  uniform sampler2D uShadowMap;
  uniform sampler2D uNormMap;
  uniform sampler2D uOrmMap;
  uniform float uUseTex;
  uniform float uUsePbrMaps;
  uniform vec2 uTexScroll;
  uniform float uTexTile;
  uniform vec3 uColor;
  uniform vec3 uEmissive;
  uniform float uAlpha;
  uniform vec3 uEyePos;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uRoughness;
  uniform float uMetallic;
  uniform float uClearcoat;
  uniform float uNormalScale;
  uniform float uUseShadows;
  uniform float uShadowTexel;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uFillCol;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uGroundEnv;
  uniform float uDayFactor;
  uniform float uLinearOut;
  uniform float uExposure;
  uniform vec4 uPointPos[${MAX_POINT_LIGHTS}];
  uniform vec3 uPointCol[${MAX_POINT_LIGHTS}];

  float unpackDepth(vec4 rgba) {
    const vec4 bitShift = vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0);
    return dot(rgba, bitShift);
  }

  float calcShadow(vec3 N, vec3 L) {
    if (uUseShadows < 0.5) return 1.0;
    vec3 proj = vLightPos.xyz / max(0.0001, vLightPos.w);
    vec2 uv = proj.xy * 0.5 + 0.5;
    float depth = proj.z * 0.5 + 0.5;
    if (uv.x <= 0.01 || uv.x >= 0.99 || uv.y <= 0.01 || uv.y >= 0.99 || depth >= 0.99) {
      return 1.0;
    }
    float bias = max(0.0026 * (1.0 - max(dot(N, L), 0.0)), 0.0011);
    float lit = 0.0;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        float sd = unpackDepth(texture2D(uShadowMap, uv + vec2(float(x), float(y)) * uShadowTexel));
        lit += (depth - bias <= sd) ? 1.0 : 0.0;
      }
    }
    return mix(0.20, 1.0, lit / 9.0);
  }

  float puddleHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float puddleNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(puddleHash(i), puddleHash(i + vec2(1.0, 0.0)), f.x),
      mix(puddleHash(i + vec2(0.0, 1.0)), puddleHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float ggxNdf(float ndoth, float rough) {
    float a = rough * rough;
    float a2 = a * a;
    float d = (ndoth * ndoth) * (a2 - 1.0) + 1.0;
    return a2 / max(0.001, 3.14159 * d * d);
  }

  vec3 sampleIBL(vec3 R, float rough) {
    float skyFac = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 skyCol = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.75, max(0.0, R.y)));
    vec3 baseEnv = mix(uGroundEnv, mix(uFogColor * 0.9, skyCol, 1.0 - rough * 0.55), skyFac);
    float sunRef = max(dot(normalize(R), normalize(uSunDir)), 0.0);
    float specPow = mix(42.0, 4.0, rough);
    baseEnv += uSunCol * pow(sunRef, specPow) * mix(0.85, 0.14, rough);
    return baseEnv;
  }

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec3 baseN = normalize(vNorm);
    vec3 N = baseN;
    vec3 V = normalize(uEyePos - vWorldPos);
    vec2 uv = vUv * max(0.01, uTexTile) + uTexScroll;

    float rough = clamp(uRoughness, 0.035, 0.97);
    float metal = clamp(uMetallic, 0.0, 1.0);
    float texAo = 1.0;

    vec3 albedo = pow(max(uColor, vec3(0.0)), vec3(2.2));
    float effAlpha = uAlpha;

    if (uUseTex > 0.5) {
      vec4 texel = texture2D(uTex, uv);
      vec3 texLin = pow(max(texel.rgb, vec3(0.0)), vec3(2.2));
      albedo *= texLin;
      effAlpha *= texel.a;
      if (effAlpha < 0.015) discard;

      vec3 upRef = abs(baseN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      vec3 T = normalize(cross(upRef, baseN));
      vec3 B = cross(baseN, T);

      if (uUsePbrMaps > 0.5) {
        vec3 mapN = texture2D(uNormMap, uv).xyz * 2.0 - 1.0;
        mapN.xy *= uNormalScale;
        N = normalize(T * mapN.x + B * mapN.y + baseN * max(0.25, mapN.z));

        vec3 orm = texture2D(uOrmMap, uv).rgb;
        texAo = mix(1.0, orm.r, 0.85);
        rough = clamp(mix(orm.g, rough, 0.45), 0.04, 0.97);
        metal = clamp(mix(orm.b, metal, 0.65), 0.0, 1.0);
      } else {
        float hC = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
        float hX = dot(texture2D(uTex, uv + vec2(0.004, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
        float hY = dot(texture2D(uTex, uv + vec2(0.0, 0.004)).rgb, vec3(0.3, 0.59, 0.11));
        float bumpAmt = (1.0 - rough * 0.45) * 0.62;
        N = normalize(baseN + (T * (hC - hX) + B * (hC - hY)) * 2.2 * bumpAmt);
      }

      if (baseN.y > 0.88 && rough < 0.48) {
        float pn = puddleNoise(vWorldPos.xz * 0.28 + uTexScroll * 6.0);
        float wetPuddle = smoothstep(0.48, 0.78, pn) * (1.15 - uDayFactor * 0.55);
        rough = mix(rough + 0.06, 0.055, clamp(wetPuddle, 0.0, 1.0));
        albedo *= mix(1.0, 0.74, clamp(wetPuddle, 0.0, 1.0));
      }
    }

    vec3 L1 = normalize(uSunDir);
    vec3 L2 = normalize(vec3(-uSunDir.x * 0.9, 0.42, -uSunDir.z * 0.9));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    float shadow = calcShadow(N, L1);

    float ndotv = max(dot(N, V), 0.001);
    float fresnel = pow(1.0 - ndotv, 4.5);
    vec3 F0 = mix(vec3(0.042), albedo, metal);
    vec3 specTint = mix(F0, vec3(1.0), fresnel * 0.78);

    vec3 H1 = normalize(L1 + V);
    float spec1 = ggxNdf(max(dot(N, H1), 0.0), rough) * 0.36;

    // Clearcoat lobe for car paint, marble, glass & wet finishes
    float ccSpec = 0.0;
    if (uClearcoat > 0.02) {
      ccSpec = ggxNdf(max(dot(baseN, H1), 0.0), 0.065) * 0.34 * uClearcoat;
    }

    vec3 R = reflect(-V, N);
    vec3 envCol = sampleIBL(R, rough);
    float envStrength = (1.0 - rough * 0.85) * (0.28 + metal * 0.62 + uClearcoat * 0.32) * (0.26 + fresnel * 0.74);

    float hemi = 0.5 + 0.5 * N.y;
    float groundAo = baseN.y > 0.9 ? 1.0 : mix(0.62, 1.0, smoothstep(0.0, 0.48, max(0.0, vWorldPos.y)));
    float combinedAo = groundAo * texAo;
    vec3 ambBot = mix(vec3(0.05, 0.06, 0.09), vec3(0.18, 0.19, 0.21), uDayFactor);
    vec3 ambTop = mix(vec3(0.16, 0.20, 0.28), vec3(0.36, 0.43, 0.54), uDayFactor);
    vec3 ambient = mix(ambBot, ambTop, hemi) * combinedAo;

    vec3 diffWeight = albedo * (1.0 - metal * 0.82);
    vec3 lit = diffWeight * (
      ambient +
      diff1 * uSunCol * shadow +
      diff2 * uFillCol
    );
    lit += specTint * spec1 * uSunCol * shadow;
    lit += vec3(0.95, 0.97, 1.0) * ccSpec * uSunCol * shadow * (0.2 + fresnel * 0.8);
    lit += envCol * envStrength * mix(vec3(1.0), albedo, metal) * combinedAo;

    for (int i = 0; i < ${MAX_POINT_LIGHTS}; i++) {
      vec4 lp = uPointPos[i];
      if (lp.w > 0.0) {
        vec3 toL = lp.xyz - vWorldPos;
        float d2 = dot(toL, toL);
        float atten = clamp(1.0 - d2 * lp.w, 0.0, 1.0);
        if (atten > 0.0) {
          atten *= atten;
          vec3 pL = toL * inversesqrt(max(0.0001, d2));
          float pDiff = max(dot(N, pL), 0.0);
          vec3 pH = normalize(pL + V);
          float pSpec = ggxNdf(max(dot(N, pH), 0.0), max(0.10, rough)) * 0.30;
          lit += (diffWeight * pDiff + specTint * pSpec) * uPointCol[i] * atten;
        }
      }
    }

    lit += pow(max(uEmissive, vec3(0.0)), vec3(1.8));

    // Distance + subtle height fog
    float dist = length(uEyePos - vWorldPos);
    float hFactor = exp(-max(0.0, vWorldPos.y) * 0.045);
    float fog = 1.0 - exp(-pow(dist * uFogDensity * mix(0.75, 1.15, hFactor), 1.45));
    vec3 fogLin = pow(max(uFogColor, vec3(0.0)), vec3(2.2));
    vec3 finalCol = mix(lit, fogLin, clamp(fog, 0.0, 0.92));

    if (uLinearOut > 0.5) {
      gl_FragColor = vec4(finalCol * uExposure, effAlpha);
    } else {
      vec3 mapped = acesFilm(finalCol * uExposure);
      mapped = pow(mapped, vec3(1.0 / 2.2));
      gl_FragColor = vec4(mapped, effAlpha);
    }
  }
`;

const GLOW_VERT = `
  attribute vec3 aPos;
  attribute vec2 aUv;

  uniform mat4 uVP;
  uniform vec3 uCenter;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform float uSize;

  varying vec2 vUv;

  void main() {
    vUv = aUv;
    vec3 wp = uCenter + (uRight * aPos.x + uUp * aPos.z) * uSize;
    gl_Position = uVP * vec4(wp, 1.0);
  }
`;

const GLOW_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uAlpha;

  void main() {
    vec2 d = vUv - vec2(0.5);
    float r2 = dot(d, d) * 4.0;
    float halo = exp(-r2 * 3.4) * 0.65;
    float core = exp(-r2 * 14.0) * 0.95;
    float mask = clamp(1.0 - r2, 0.0, 1.0);
    float alpha = (halo + core) * mask * uAlpha;
    vec3 col = mix(uColor, vec3(1.0), core * 0.45) * (halo + core) * mask;
    gl_FragColor = vec4(col, alpha);
  }
`;

const POST_VERT = `
  attribute vec2 aQuad;
  varying vec2 vUv;
  void main() {
    vUv = aQuad * 0.5 + 0.5;
    gl_Position = vec4(aQuad, 0.0, 1.0);
  }
`;

const BLOOM_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uThreshold;

  void main() {
    vec3 s0 = texture2D(uSrc, vUv + vec2(-uTexel.x, -uTexel.y)).rgb;
    vec3 s1 = texture2D(uSrc, vUv + vec2( uTexel.x, -uTexel.y)).rgb;
    vec3 s2 = texture2D(uSrc, vUv + vec2(-uTexel.x,  uTexel.y)).rgb;
    vec3 s3 = texture2D(uSrc, vUv + vec2( uTexel.x,  uTexel.y)).rgb;
    vec3 c = (s0 + s1 + s2 + s3) * 0.25;
    if (uThreshold > 0.0) {
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float w = smoothstep(uThreshold, uThreshold + 0.45, lum);
      c *= w;
    }
    gl_FragColor = vec4(c, 1.0);
  }
`;

const POST_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uScene;
  uniform sampler2D uBloom;
  uniform vec2 uTexel;
  uniform float uBloomStrength;
  uniform float uFxaaOn;
  uniform float uDofAmount;
  uniform float uGrainAmount;
  uniform float uDamageFx;
  uniform float uTime;

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float rad2 = dot(centered, centered);

    // Damage chromatic aberration + subtle edge split
    vec3 col;
    if (uDamageFx > 0.01) {
      vec2 caOff = centered * (0.0085 * uDamageFx);
      col.r = texture2D(uScene, vUv + caOff).r;
      col.g = texture2D(uScene, vUv).g;
      col.b = texture2D(uScene, vUv - caOff).b;
    } else {
      col = texture2D(uScene, vUv).rgb;
    }

    // Fast luminance-guided FXAA smoothing
    if (uFxaaOn > 0.5) {
      vec3 cN = texture2D(uScene, vUv + vec2(0.0, uTexel.y)).rgb;
      vec3 cS = texture2D(uScene, vUv - vec2(0.0, uTexel.y)).rgb;
      vec3 cE = texture2D(uScene, vUv + vec2(uTexel.x, 0.0)).rgb;
      vec3 cW = texture2D(uScene, vUv - vec2(uTexel.x, 0.0)).rgb;
      float lC = dot(col, vec3(0.299, 0.587, 0.114));
      float lMin = min(lC, min(min(dot(cN, vec3(0.299, 0.587, 0.114)), dot(cS, vec3(0.299, 0.587, 0.114))),
                               min(dot(cE, vec3(0.299, 0.587, 0.114)), dot(cW, vec3(0.299, 0.587, 0.114)))));
      float lMax = max(lC, max(max(dot(cN, vec3(0.299, 0.587, 0.114)), dot(cS, vec3(0.299, 0.587, 0.114))),
                               max(dot(cE, vec3(0.299, 0.587, 0.114)), dot(cW, vec3(0.299, 0.587, 0.114)))));
      float edge = clamp((lMax - lMin) * 2.4, 0.0, 0.55);
      col = mix(col, (cN + cS + cE + cW) * 0.25, edge * 0.55);
    }

    // Cinematic peripheral DoF during cutscenes / ADS zoom
    if (uDofAmount > 0.02) {
      float blurMask = smoothstep(0.04, 0.34, rad2) * uDofAmount;
      vec2 d = uTexel * (2.6 * blurMask);
      vec3 dofCol = (
        texture2D(uScene, vUv + vec2( d.x,  d.y)).rgb +
        texture2D(uScene, vUv + vec2(-d.x,  d.y)).rgb +
        texture2D(uScene, vUv + vec2( d.x, -d.y)).rgb +
        texture2D(uScene, vUv + vec2(-d.x, -d.y)).rgb
      ) * 0.25;
      col = mix(col, dofCol, clamp(blurMask * 0.85, 0.0, 0.85));
    }

    // Bloom additive contribution
    if (uBloomStrength > 0.001) {
      col += texture2D(uBloom, vUv).rgb * uBloomStrength;
    }

    // Filmic ACES & sRGB Gamma
    col = acesFilm(col);
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

    // Vignette + optional film grain
    float vig = 1.0 - smoothstep(0.18, 0.72, rad2) * (0.28 + uDamageFx * 0.26);
    col *= vig;
    if (uGrainAmount > 0.001) {
      float g = (hash12(vUv * 512.0 + fract(uTime * 17.3) * 100.0) - 0.5) * uGrainAmount;
      col += vec3(g);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'shader error';
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'link error';
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

export class HeistWebGLRenderer {
  constructor(canvas, { onContextLost, onContextRestored, qualityMode = 'auto', onQualityChange = null } = {}) {
    this.canvas = canvas;
    this.onContextLost = onContextLost;
    this.onContextRestored = onContextRestored;
    this.gl = null;
    this.disposed = false;
    this.contextLost = false;
    this.softwareRenderer = false;
    this.anisoExt = null;
    this.maxAniso = 1;

    this.buffers = [];
    this.textures = [];
    this.programs = [];
    this.framebuffers = [];
    this.renderbuffers = [];
    this.meshes = {};
    this.skinnedMeshes = {};
    this.texMap = {};
    this.pbrMap = {}; // texKey -> { albedo, normal, orm }

    this.renderScale = 1.0;
    this.reducedEffects = false;
    this.shadowsEnabled = true;
    this.shadowRes = 1024;
    this.shadowActiveThisFrame = false;
    this.postActiveThisFrame = false;
    this.width = 360;
    this.height = 480;
    this.cssWidth = 360;
    this.cssHeight = 480;
    this.aspect = 360 / 480;
    this.timeSec = 0;

    // Post-processing state
    this.dofAmount = 0;
    this.damageFx = 0;
    this.grainAmount = 0.022;

    // Lighting preset & IBL parameters
    this.lighting = { ...LIGHTING_PRESETS.rooftop_dusk };
    this.fogColor = [0.72, 0.80, 0.88];
    this.fogDensity = 0.012;

    // Quality tier controller
    this.quality = new QualityController({
      mode: qualityMode,
      onTierChange: (tier, cfg) => {
        this._applyQualityConfig(cfg);
        if (onQualityChange) onQualityChange(tier, cfg);
      },
    });

    // Pre-allocated scratch matrices & uniforms (zero per-frame heap allocations)
    this.projMat = mat4Create();
    this.viewMat = mat4Create();
    this.vpMat = mat4Create();
    this.modelMat = mat4Create();
    this.lightProjMat = mat4Create();
    this.lightViewMat = mat4Create();
    this.lightVpMat = mat4Create();
    this.eyeScratch = new Float32Array(3);
    this.colorScratch = [1, 1, 1];
    this.emissiveScratch = [0, 0, 0];
    this.camRight = [1, 0, 0];
    this.camUp = [0, 1, 0];
    this.camFwd = [0, 0, -1];
    this.tanHalfFov = Math.tan((52 * Math.PI) / 360);
    this.skinBonesScratch = new Float32Array(MAX_SKIN_BONES * 16);

    // Frustum planes (6 planes * 4 floats = 24 floats, zero alloc)
    this.frustumPlanes = new Float32Array(24);

    // Dynamic point lights scratch arrays
    this.pointLightCount = 0;
    this.pointPosBuf = new Float32Array(MAX_POINT_LIGHTS * 4);
    this.pointColBuf = new Float32Array(MAX_POINT_LIGHTS * 3);
    this._skinAttribsEnabled = false;
    this._litLightsDirty = false;
    this._skinLightsDirty = false;

    this._onLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost();
    };
    this._onRestored = () => {
      if (this.disposed) return;
      this.contextLost = false;
      this._initResources();
      if (this.onContextRestored) this.onContextRestored();
    };

    canvas.addEventListener('webglcontextlost', this._onLost);
    canvas.addEventListener('webglcontextrestored', this._onRestored);

    this.supported = this._initContext();
    if (this.supported) {
      this.quality.setMode(qualityMode, { reducedEffects: this.reducedEffects, softwareRenderer: this.softwareRenderer });
      this._applyQualityConfig(this.quality.getConfig());
    }
  }

  setQualityMode(mode, reducedEffects = this.reducedEffects) {
    this.reducedEffects = Boolean(reducedEffects);
    this.quality.setMode(mode, { reducedEffects: this.reducedEffects, softwareRenderer: this.softwareRenderer });
    this._applyQualityConfig(this.quality.getConfig());
  }

  recordFrameTime(ms) {
    return this.quality.recordFrame(ms);
  }

  getQualityConfig() {
    return this.quality.getConfig();
  }

  _applyQualityConfig(cfg) {
    this.renderScale = cfg.renderScale;
    this.shadowsEnabled = cfg.shadows && !this.reducedEffects && !this.softwareRenderer;
    const prevShadow = this.shadowRes;
    this.shadowRes = cfg.shadowRes || 1024;
    if (this.gl && prevShadow !== this.shadowRes && this.shadowRes > 0) {
      this._resizeShadowTarget(this.shadowRes);
    }
    this.grainAmount = cfg.grainEnabled ? 0.024 : 0.0;
    if (this.gl && this.cssWidth > 0 && this.cssHeight > 0) {
      this.resize(this.cssWidth, this.cssHeight);
    }
  }

  setLightingPreset(presetId) {
    const p = LIGHTING_PRESETS[presetId];
    if (!p) return;
    this.lighting = p;
    hexToRgbNorm(p.fogHex, this.fogColor);
    this.fogDensity = p.fogDensity;
  }

  setPostEffects({ dof = 0, damage = 0 } = {}) {
    this.dofAmount = Math.max(0, Math.min(1, dof));
    this.damageFx = Math.max(0, Math.min(1, damage));
  }

  _initContext() {
    if (!this.canvas) return false;
    const opts = {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    };
    let gl = null;
    try {
      gl =
        this.canvas.getContext('webgl2', opts) ||
        this.canvas.getContext('webgl', opts) ||
        this.canvas.getContext('experimental-webgl', opts);
    } catch {
      gl = null;
    }
    if (!gl) return false;
    this.gl = gl;

    try {
      this.anisoExt =
        gl.getExtension('EXT_texture_filter_anisotropic') ||
        gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
        gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      if (this.anisoExt) {
        this.maxAniso = gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
      }
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
        if (name.includes('swiftshader') || name.includes('llvmpipe') || name.includes('software')) {
          this.softwareRenderer = true;
        }
      }
    } catch {
      // Ignore
    }

    return this._initResources();
  }

  _getLitLocations(prog) {
    const gl = this.gl;
    return {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      aUv: gl.getAttribLocation(prog, 'aUv'),
      aBone: gl.getAttribLocation(prog, 'aBone'),
      aWeight: gl.getAttribLocation(prog, 'aWeight'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uVP: gl.getUniformLocation(prog, 'uVP'),
      uLightVP: gl.getUniformLocation(prog, 'uLightVP'),
      uBones: gl.getUniformLocation(prog, 'uBones[0]'),
      uTex: gl.getUniformLocation(prog, 'uTex'),
      uShadowMap: gl.getUniformLocation(prog, 'uShadowMap'),
      uNormMap: gl.getUniformLocation(prog, 'uNormMap'),
      uOrmMap: gl.getUniformLocation(prog, 'uOrmMap'),
      uUseTex: gl.getUniformLocation(prog, 'uUseTex'),
      uUsePbrMaps: gl.getUniformLocation(prog, 'uUsePbrMaps'),
      uTexScroll: gl.getUniformLocation(prog, 'uTexScroll'),
      uTexTile: gl.getUniformLocation(prog, 'uTexTile'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
      uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
      uAlpha: gl.getUniformLocation(prog, 'uAlpha'),
      uEyePos: gl.getUniformLocation(prog, 'uEyePos'),
      uFogColor: gl.getUniformLocation(prog, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(prog, 'uFogDensity'),
      uRoughness: gl.getUniformLocation(prog, 'uRoughness'),
      uMetallic: gl.getUniformLocation(prog, 'uMetallic'),
      uClearcoat: gl.getUniformLocation(prog, 'uClearcoat'),
      uNormalScale: gl.getUniformLocation(prog, 'uNormalScale'),
      uUseShadows: gl.getUniformLocation(prog, 'uUseShadows'),
      uShadowTexel: gl.getUniformLocation(prog, 'uShadowTexel'),
      uSunDir: gl.getUniformLocation(prog, 'uSunDir'),
      uSunCol: gl.getUniformLocation(prog, 'uSunCol'),
      uFillCol: gl.getUniformLocation(prog, 'uFillCol'),
      uSkyZenith: gl.getUniformLocation(prog, 'uSkyZenith'),
      uSkyHorizon: gl.getUniformLocation(prog, 'uSkyHorizon'),
      uGroundEnv: gl.getUniformLocation(prog, 'uGroundEnv'),
      uDayFactor: gl.getUniformLocation(prog, 'uDayFactor'),
      uLinearOut: gl.getUniformLocation(prog, 'uLinearOut'),
      uExposure: gl.getUniformLocation(prog, 'uExposure'),
      uPointPos: gl.getUniformLocation(prog, 'uPointPos[0]'),
      uPointCol: gl.getUniformLocation(prog, 'uPointCol[0]'),
    };
  }

  _initResources() {
    const gl = this.gl;
    if (!gl) return false;
    this._releaseGpuObjects();

    try {
      this.skyProg = createProgram(gl, SKY_VERT, SKY_FRAG);
      this.shadowProg = createProgram(gl, SHADOW_VERT, SHADOW_FRAG);
      this.litProg = createProgram(gl, LIT_VERT, LIT_FRAG);
      this.skinProg = createProgram(gl, SKIN_VERT, LIT_FRAG);
      this.glowProg = createProgram(gl, GLOW_VERT, GLOW_FRAG);
      this.bloomProg = createProgram(gl, POST_VERT, BLOOM_FRAG);
      this.postProg = createProgram(gl, POST_VERT, POST_FRAG);
      this.programs.push(
        this.skyProg,
        this.shadowProg,
        this.litProg,
        this.skinProg,
        this.glowProg,
        this.bloomProg,
        this.postProg
      );

      this.skyLoc = {
        aQuad: gl.getAttribLocation(this.skyProg, 'aQuad'),
        uCamRight: gl.getUniformLocation(this.skyProg, 'uCamRight'),
        uCamUp: gl.getUniformLocation(this.skyProg, 'uCamUp'),
        uCamFwd: gl.getUniformLocation(this.skyProg, 'uCamFwd'),
        uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
        uTanHalfFov: gl.getUniformLocation(this.skyProg, 'uTanHalfFov'),
        uFogColor: gl.getUniformLocation(this.skyProg, 'uFogColor'),
        uSkyZenith: gl.getUniformLocation(this.skyProg, 'uSkyZenith'),
        uSkyMid: gl.getUniformLocation(this.skyProg, 'uSkyMid'),
        uSkyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
        uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
        uDayFactor: gl.getUniformLocation(this.skyProg, 'uDayFactor'),
        uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
        uLinearOut: gl.getUniformLocation(this.skyProg, 'uLinearOut'),
      };

      this.shadowLoc = {
        aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
        uModel: gl.getUniformLocation(this.shadowProg, 'uModel'),
        uLightVP: gl.getUniformLocation(this.shadowProg, 'uLightVP'),
      };

      this.litLoc = this._getLitLocations(this.litProg);
      this.skinLoc = this._getLitLocations(this.skinProg);

      this.glowLoc = {
        aPos: gl.getAttribLocation(this.glowProg, 'aPos'),
        aUv: gl.getAttribLocation(this.glowProg, 'aUv'),
        uVP: gl.getUniformLocation(this.glowProg, 'uVP'),
        uCenter: gl.getUniformLocation(this.glowProg, 'uCenter'),
        uRight: gl.getUniformLocation(this.glowProg, 'uRight'),
        uUp: gl.getUniformLocation(this.glowProg, 'uUp'),
        uSize: gl.getUniformLocation(this.glowProg, 'uSize'),
        uColor: gl.getUniformLocation(this.glowProg, 'uColor'),
        uAlpha: gl.getUniformLocation(this.glowProg, 'uAlpha'),
      };

      this.bloomLoc = {
        aQuad: gl.getAttribLocation(this.bloomProg, 'aQuad'),
        uSrc: gl.getUniformLocation(this.bloomProg, 'uSrc'),
        uTexel: gl.getUniformLocation(this.bloomProg, 'uTexel'),
        uThreshold: gl.getUniformLocation(this.bloomProg, 'uThreshold'),
      };

      this.postLoc = {
        aQuad: gl.getAttribLocation(this.postProg, 'aQuad'),
        uScene: gl.getUniformLocation(this.postProg, 'uScene'),
        uBloom: gl.getUniformLocation(this.postProg, 'uBloom'),
        uTexel: gl.getUniformLocation(this.postProg, 'uTexel'),
        uBloomStrength: gl.getUniformLocation(this.postProg, 'uBloomStrength'),
        uFxaaOn: gl.getUniformLocation(this.postProg, 'uFxaaOn'),
        uDofAmount: gl.getUniformLocation(this.postProg, 'uDofAmount'),
        uGrainAmount: gl.getUniformLocation(this.postProg, 'uGrainAmount'),
        uDamageFx: gl.getUniformLocation(this.postProg, 'uDamageFx'),
        uTime: gl.getUniformLocation(this.postProg, 'uTime'),
      };

      const skyQuadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      this.buffers.push(skyQuadBuf);
      this.skyQuadBuf = skyQuadBuf;

      this.dynFanBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFanBuf);
      gl.bufferData(gl.ARRAY_BUFFER, 26 * 3 * 8 * 4, gl.DYNAMIC_DRAW);
      this.buffers.push(this.dynFanBuf);

      this.meshes = {
        box: this._uploadMesh(buildBoxGeometry(1, 1, 1)),
        wedge: this._uploadMesh(buildWedgeGeometry(1, 1, 1)),
        cyl: this._uploadMesh(buildCylinderGeometry(0.5, 0.5, 1, 16)),
        cone: this._uploadMesh(buildCylinderGeometry(0.06, 0.5, 1, 14)),
        sphere: this._uploadMesh(buildOctaSphereGeometry(0.5)),
        limb: this._uploadMesh(buildTaperedLimbGeometry(0.54, 0.38, 14)),
        torus: this._uploadMesh(buildTorusGeometry(0.36, 0.14, 18, 10)),
        floor: this._uploadMesh(buildPlaneGeometry(1, 1, 12)),
        quad: this._uploadMesh(buildPlaneGeometry(1, 1, 1)),
        visionCone: this._uploadMesh(buildConeWedgeGeometry(0.46, 1, 16)),
        carBody: this._uploadMesh(buildCarBodyGeometry()),
        carCabin: this._uploadMesh(buildCarCabinGeometry()),
        suvBody: this._uploadMesh(buildSuvBodyGeometry()),
        suvCabin: this._uploadMesh(buildSuvCabinGeometry()),
        pistolSlide: this._uploadMesh(buildPistolSlideGeometry()),
        boot: this._uploadMesh(buildBootGeometry()),
        foliage: this._uploadMesh(buildFoliageClusterGeometry()),
        torso: this._uploadMesh(buildHumanTorsoGeometry()),
        head: this._uploadMesh(buildHumanHeadGeometry()),
        heliBody: this._uploadMesh(buildHelicopterBodyGeometry()),
        palmFrond: this._uploadMesh(buildPalmFrondGeometry()),
        jersey: this._uploadMesh(buildJerseyBarrierGeometry()),
      };

      // Base texture map + on-demand PBR Normal & ORM synthesis
      this._albedoCreators = {
        floor: () => createFloorCanvasTexture('#ff4d8d', '#00e5c3'),
        asphalt: () => createAsphaltRoadTexture(),
        asphalt_road: () => createAsphaltRoadTexture(),
        asphalt_wet: () => createExtraProceduralAlbedo('asphalt_wet', 256),
        wetAsphalt: () => createExtraProceduralAlbedo('asphalt_wet', 256),
        metal: () => createMetalCanvasTexture('#00e5c3'),
        steel_brushed: () => createMetalCanvasTexture('#00e5c3'),
        steel_painted: () => createMetalCanvasTexture('#64748b'),
        concrete: () => createConcreteCoverTexture(),
        concrete_cast: () => createConcreteCoverTexture(),
        concrete_chipped: () => createExtraProceduralAlbedo('concrete_chipped', 256),
        concreteChipped: () => createExtraProceduralAlbedo('concrete_chipped', 256),
        limestone_trim: () => createConcreteCoverTexture(),
        barrel: () => createHazardBarrelTexture(),
        barrel_hazard: () => createHazardBarrelTexture(),
        facade: () => createFacadeTexture('#ff4d8d', '#00e5c3'),
        water: () => createWaterTexture(),
        wood: () => createWoodTexture(),
        wood_varnished: () => createWoodTexture(),
        marble: () => createMarbleTexture(),
        marble_polished: () => createMarbleTexture(),
        kevlar: () => createKevlarTexture(),
        polymer_gun: () => createKevlarTexture(),
        rubber: () => createKevlarTexture(),
        leather: () => createKevlarTexture(),
        cobble: () => createCobblestoneTexture(),
        cobblestone: () => createCobblestoneTexture(),
        brick: () => createBrickFacadeTexture(),
        brick_old: () => createBrickFacadeTexture(),
        plaster: () => createPlasterFacadeTexture(),
        plaster_worn: () => createPlasterFacadeTexture(),
        policeLivery: () => createPoliceLiveryTexture(),
        paint_police_bw: () => createPoliceLiveryTexture(),
        paint_clearcoat: () => createExtraProceduralAlbedo('paint', 128),
        uniform: () => createUniformTexture(),
        fabric_uniform: () => createUniformTexture(),
        pants: () => createPantsTexture(),
        skin: () => createSkinTexture(),
        skin_tone: () => createSkinTexture(),
        gunmetal: () => createGunmetalTexture(),
        brass_casing: () => createMetalCanvasTexture('#fbbf24'),
        chrome_trim: () => createMetalCanvasTexture('#e2e8f0'),
        gold_bullion: () => createExtraProceduralAlbedo('gold', 256),
        gold: () => createExtraProceduralAlbedo('gold', 256),
        cash_stack: () => createExtraProceduralAlbedo('cash', 256),
        cash: () => createExtraProceduralAlbedo('cash', 256),
        cardboard_crate: () => createWoodTexture(),
        glass_clear: () => createExtraProceduralAlbedo('glass', 256),
        glass: () => createExtraProceduralAlbedo('glass', 256),
        glass_cracked: () => createExtraProceduralAlbedo('glass_cracked', 256),
        crackedGlass: () => createExtraProceduralAlbedo('glass_cracked', 256),
        bark: () => createTreeBarkTexture(),
        bark_oak: () => createTreeBarkTexture(),
        foliage: () => createFoliageTexture(),
        foliage_leaf: () => createFoliageTexture(),
        face: () => createFaceTexture(),
        armSkin: () => createArmSkinTexture(),
        bloodDecal: () => createBloodDecalTexture(),
        blood_decal: () => createBloodDecalTexture(),
        bloodMist: () => createBloodMistTexture(),
        blood_mist: () => createBloodMistTexture(),
        smokePuff: () => createSmokePuffTexture(),
        smoke_puff: () => createSmokePuffTexture(),
        bulletHole: () => createExtraProceduralAlbedo('bulletHole', 128),
        bullet_hole: () => createExtraProceduralAlbedo('bulletHole', 128),
        alloyWheel: () => createAlloyWheelTexture(),
        highwaySign: () => createHighwaySignTexture(),
        highway_sign: () => createHighwaySignTexture(),
        vaultWall: () => createVaultWallTexture(),
      };

      // Warm essential textures upfront; heavier stage textures lazily generated via ensureMaterial()
      for (const baseKey of ['floor', 'metal', 'concrete', 'wood', 'kevlar', 'gunmetal', 'smokePuff', 'bloodDecal', 'bloodMist']) {
        this.ensureMaterial(baseKey);
      }
      this.floorTex = this.texMap.floor;
      this.metalTex = this.texMap.metal;

      this._initShadowTarget(this.shadowRes);
      this._initPostTargets(this.width, this.height);
      return true;
    } catch {
      this._releaseGpuObjects();
      return false;
    }
  }

  /**
   * Lazily synthesizes & uploads Albedo + Tangent Normal + Packed ORM textures for any named material/texture key.
   */
  ensureMaterial(key) {
    if (!this.gl || !key) return null;
    if (this.pbrMap[key]) return this.pbrMap[key];

    const creator = this._albedoCreators[key];
    if (!creator) return null;
    const canvas = creator();
    if (!canvas) return null;

    const repeat = !['policeLivery', 'paint_police_bw', 'face', 'bloodDecal', 'blood_decal', 'bloodMist', 'blood_mist', 'smokePuff', 'smoke_puff', 'bulletHole', 'bullet_hole', 'alloyWheel', 'highwaySign', 'highway_sign'].includes(key);
    const albedoTex = this._uploadTexture(canvas, repeat);
    const matDef = resolveMaterialDef(key);
    const maps = buildNormalAndOrmFromAlbedo(canvas, matDef);
    const normalTex = maps?.normalCanvas ? this._uploadTexture(maps.normalCanvas, repeat) : null;
    const ormTex = maps?.ormCanvas ? this._uploadTexture(maps.ormCanvas, repeat) : null;

    const entry = { albedo: albedoTex, normal: normalTex, orm: ormTex, def: matDef };
    this.texMap[key] = albedoTex;
    this.pbrMap[key] = entry;
    return entry;
  }

  /**
   * Registers a custom procedural mesh (e.g. skinned humanoid, detailed weapons, multi-part vehicles).
   */
  registerMesh(key, floatData) {
    if (!this.gl || this.meshes[key]) return;
    this.meshes[key] = this._uploadMesh(floatData);
  }

  registerSkinnedMesh(key, floatData) {
    if (!this.gl || this.skinnedMeshes[key]) return;
    const buf = this.gl.createBuffer();
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buf);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, floatData, this.gl.STATIC_DRAW);
    this.buffers.push(buf);
    this.skinnedMeshes[key] = { buf, count: floatData.length / 12 };
  }

  _resizeShadowTarget(res) {
    if (!this.gl) return;
    const gl = this.gl;
    if (this.shadowFbo) { gl.deleteFramebuffer(this.shadowFbo); this.shadowFbo = null; }
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); this.shadowTex = null; }
    if (this.shadowRbo) { gl.deleteRenderbuffer(this.shadowRbo); this.shadowRbo = null; }
    if (res > 0) this._initShadowTarget(res);
  }

  _initShadowTarget(res = 1024) {
    const gl = this.gl;
    if (!gl || res <= 0) return;
    try {
      const fbo = gl.createFramebuffer();
      const tex = gl.createTexture();
      const rbo = gl.createRenderbuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, res, res, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, res, res);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);

      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        gl.deleteRenderbuffer(rbo);
        return;
      }
      this.shadowFbo = fbo;
      this.shadowTex = tex;
      this.shadowRbo = rbo;
      this.framebuffers.push(fbo);
      this.textures.push(tex);
      this.renderbuffers.push(rbo);
    } catch {
      this.shadowFbo = null;
      this.shadowTex = null;
    }
  }

  _createColorTarget(w, h, withDepth = false) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    let rbo = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (withDepth) {
      rbo = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      if (rbo) gl.deleteRenderbuffer(rbo);
      return null;
    }
    return { fbo, tex, rbo, w, h };
  }

  _disposeTarget(t) {
    if (!t || !this.gl) return;
    if (t.fbo) this.gl.deleteFramebuffer(t.fbo);
    if (t.tex) this.gl.deleteTexture(t.tex);
    if (t.rbo) this.gl.deleteRenderbuffer(t.rbo);
  }

  _initPostTargets(w, h) {
    if (!this.gl) return;
    this._disposeTarget(this.sceneTarget);
    this._disposeTarget(this.bloomTargetA);
    this._disposeTarget(this.bloomTargetB);
    this.sceneTarget = null;
    this.bloomTargetA = null;
    this.bloomTargetB = null;

    const bw = Math.max(80, Math.floor(w * 0.5));
    const bh = Math.max(80, Math.floor(h * 0.5));
    this.sceneTarget = this._createColorTarget(w, h, true);
    this.bloomTargetA = this._createColorTarget(bw, bh, false);
    this.bloomTargetB = this._createColorTarget(bw, bh, false);
  }

  _uploadMesh(floatData) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW);
    this.buffers.push(buf);
    return { buf, count: floatData.length / 8 };
  }

  _uploadTexture(canvasOrImg, repeat = true) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvasOrImg);
    const w = canvasOrImg.width || 0;
    const h = canvasOrImg.height || 0;
    const isPot = w > 0 && h > 0 && (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
    if (isPot) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    if (this.anisoExt) {
      const targetAniso = Math.min(this.maxAniso, this.quality?.getConfig()?.anisotropy || 4);
      if (targetAniso > 1) gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, targetAniso);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    this.textures.push(tex);
    return tex;
  }

  resize(cssWidth, cssHeight) {
    if (!this.gl || this.disposed) return;
    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    const cfg = this.quality.getConfig();
    const baseDpr = this.softwareRenderer ? 1 : Math.min(cfg.dprCap, window.devicePixelRatio || 1);
    const scale = this.reducedEffects ? Math.min(0.75, cfg.renderScale) : cfg.renderScale;
    const dpr = Math.max(0.65, baseDpr * scale);
    const w = Math.max(160, Math.round(cssWidth * dpr));
    const h = Math.max(160, Math.round(cssHeight * dpr));
    const changed = this.canvas.width !== w || this.canvas.height !== h;
    if (changed) {
      this.canvas.width = w;
      this.canvas.height = h;
      this._initPostTargets(w, h);
    }
    this.width = w;
    this.height = h;
    this.aspect = cssWidth / Math.max(1, cssHeight);
    this.gl.viewport(0, 0, w, h);
  }

  setAtmosphere(fogHex, fogDensity = 0.018) {
    hexToRgbNorm(fogHex, this.fogColor);
    this.fogDensity = fogDensity;
    // Adjust daylight heuristic smoothly for custom fog calls
    const lum = this.fogColor[0] * 0.3 + this.fogColor[1] * 0.59 + this.fogColor[2] * 0.11;
    if (lum > 0.5 && this.lighting.dayFactor < 0.4) {
      this.lighting = { ...LIGHTING_PRESETS.rooftop_dusk, fogHex, fogDensity };
    } else if (lum < 0.25 && this.lighting.dayFactor > 0.5) {
      this.lighting = { ...LIGHTING_PRESETS.vault_subterranean, fogHex, fogDensity };
    }
  }

  clearPointLights() {
    this.pointLightCount = 0;
    this.pointPosBuf.fill(0);
    this.pointColBuf.fill(0);
    this._litLightsDirty = true;
    this._skinLightsDirty = true;
  }

  addPointLight(x, y, z, colorHex, intensity = 1.6, radius = 8.0) {
    if (this.pointLightCount >= MAX_POINT_LIGHTS) return;
    const idx = this.pointLightCount++;
    const p = idx * 4;
    const c = idx * 3;
    this.pointPosBuf[p] = x;
    this.pointPosBuf[p + 1] = y;
    this.pointPosBuf[p + 2] = z;
    this.pointPosBuf[p + 3] = 1.0 / Math.max(0.5, radius * radius);

    hexToRgbNorm(colorHex, this.colorScratch);
    this.pointColBuf[c] = this.colorScratch[0] * intensity;
    this.pointColBuf[c + 1] = this.colorScratch[1] * intensity;
    this.pointColBuf[c + 2] = this.colorScratch[2] * intensity;
    this._litLightsDirty = true;
    this._skinLightsDirty = true;
  }

  _extractFrustumPlanes(m) {
    const p = this.frustumPlanes;
    // Left, Right, Bottom, Top, Near, Far
    p[0] = m[3] + m[0]; p[1] = m[7] + m[4]; p[2] = m[11] + m[8];  p[3] = m[15] + m[12];
    p[4] = m[3] - m[0]; p[5] = m[7] - m[4]; p[6] = m[11] - m[8];  p[7] = m[15] - m[12];
    p[8] = m[3] + m[1]; p[9] = m[7] + m[5]; p[10] = m[11] + m[9]; p[11] = m[15] + m[13];
    p[12] = m[3] - m[1]; p[13] = m[7] - m[5]; p[14] = m[11] - m[9]; p[15] = m[15] - m[13];
    p[16] = m[3] + m[2]; p[17] = m[7] + m[6]; p[18] = m[11] + m[10]; p[19] = m[15] + m[14];
    p[20] = m[3] - m[2]; p[21] = m[7] - m[6]; p[22] = m[11] - m[10]; p[23] = m[15] - m[14];
    for (let i = 0; i < 6; i++) {
      const o = i * 4;
      const l = Math.hypot(p[o], p[o + 1], p[o + 2]) || 1;
      p[o] /= l; p[o + 1] /= l; p[o + 2] /= l; p[o + 3] /= l;
    }
  }

  isSphereVisible(x, y, z, radius = 1.5) {
    const p = this.frustumPlanes;
    for (let i = 0; i < 6; i++) {
      const o = i * 4;
      if (p[o] * x + p[o + 1] * y + p[o + 2] * z + p[o + 3] < -radius) return false;
    }
    return true;
  }

  getLodLevel(x, y, z) {
    const dx = x - this.eyeScratch[0];
    const dy = y - this.eyeScratch[1];
    const dz = z - this.eyeScratch[2];
    const dist = Math.hypot(dx, dy, dz) * (this.quality?.getConfig()?.lodBias || 1.0);
    if (dist < 14) return 0;
    if (dist < 34) return 1;
    return 2;
  }

  canCastShadows() {
    return Boolean(this.shadowFbo && this.shadowsEnabled && this.shadowRes > 0 && !this.reducedEffects && !this.softwareRenderer);
  }

  beginShadowPass(centerX = 0, centerZ = 0, halfSpan = 20) {
    const gl = this.gl;
    if (!gl || !this.canCastShadows() || this.contextLost || this.disposed) {
      this.shadowActiveThisFrame = false;
      return false;
    }
    const snap = (halfSpan * 2) / this.shadowRes;
    const cx = Math.round(centerX / snap) * snap;
    const cz = Math.round(centerZ / snap) * snap;

    const sd = this.lighting.sunDir;
    const sunLen = Math.hypot(sd[0], sd[1], sd[2]) || 1;
    mat4Ortho(this.lightProjMat, -halfSpan, halfSpan, -halfSpan, halfSpan, 1, 72);
    mat4LookAt(
      this.lightViewMat,
      cx + (sd[0] / sunLen) * 32,
      Math.max(14, (sd[1] / sunLen) * 32),
      cz + (sd[2] / sunLen) * 32,
      cx, 0, cz, 0, 1, 0
    );
    mat4Multiply(this.lightVpMat, this.lightProjMat, this.lightViewMat);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowRes, this.shadowRes);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    this._disableSkinAttribs();
    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.shadowLoc.uLightVP, false, this.lightVpMat);
    this._activeProg = this.shadowProg;
    this._activeLoc = null;
    this._boundMesh = null;
    this._boundShadowMesh = null;
    this.shadowActiveThisFrame = true;
    return true;
  }

  drawShadowMesh(meshKey, { model = null, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 }) {
    if (!this.shadowActiveThisFrame) return;
    const gl = this.gl;
    const mesh = this.meshes[meshKey];
    if (!gl || !mesh) return;
    if (this._boundShadowMesh !== mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      gl.enableVertexAttribArray(this.shadowLoc.aPos);
      gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 32, 0);
      this._boundShadowMesh = mesh;
    }
    const m = model || mat4Compose(this.modelMat, x, y, z, rx, ry, rz, sx, sy, sz);
    gl.uniformMatrix4fv(this.shadowLoc.uModel, false, m);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  endShadowPass() {
    if (!this.shadowActiveThisFrame || !this.gl) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
  }

  _bindLightingUniforms(loc, eye, linearOut) {
    const gl = this.gl;
    const L = this.lighting;
    gl.uniformMatrix4fv(loc.uVP, false, this.vpMat);
    gl.uniformMatrix4fv(loc.uLightVP, false, this.lightVpMat);
    gl.uniform3fv(loc.uEyePos, eye);
    gl.uniform3fv(loc.uFogColor, this.fogColor);
    gl.uniform1f(loc.uFogDensity, this.fogDensity);
    gl.uniform1f(loc.uUseShadows, this.shadowActiveThisFrame ? 1.0 : 0.0);
    gl.uniform1f(loc.uShadowTexel, 1.0 / Math.max(256, this.shadowRes));
    gl.uniform3fv(loc.uSunDir, L.sunDir);
    gl.uniform3fv(loc.uSunCol, L.sunCol);
    gl.uniform3fv(loc.uFillCol, L.fillCol);
    gl.uniform3fv(loc.uSkyZenith, L.zenith);
    gl.uniform3fv(loc.uSkyHorizon, L.horizon);
    gl.uniform3fv(loc.uGroundEnv, L.ground);
    gl.uniform1f(loc.uDayFactor, L.dayFactor);
    gl.uniform1f(loc.uLinearOut, linearOut ? 1.0 : 0.0);
    gl.uniform1f(loc.uExposure, L.exposure);
    gl.uniform4fv(loc.uPointPos, this.pointPosBuf);
    gl.uniform3fv(loc.uPointCol, this.pointColBuf);

    if (this.shadowActiveThisFrame && this.shadowTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(loc.uShadowMap, 1);
    }
  }

  beginFrame(camera, timeSec = 0) {
    const gl = this.gl;
    if (!gl || this.contextLost || this.disposed) return false;
    this.timeSec = timeSec;

    const eye = camera.getShakenEye(this.eyeScratch);
    mat4Perspective(this.projMat, camera.fov, this.aspect, 0.08, 165);
    mat4LookAt(this.viewMat, eye[0], eye[1], eye[2], camera.tx, camera.ty, camera.tz);
    mat4Multiply(this.vpMat, this.projMat, this.viewMat);
    this._extractFrustumPlanes(this.vpMat);

    this.camRight[0] = this.viewMat[0]; this.camRight[1] = this.viewMat[4]; this.camRight[2] = this.viewMat[8];
    this.camUp[0] = this.viewMat[1]; this.camUp[1] = this.viewMat[5]; this.camUp[2] = this.viewMat[9];
    this.camFwd[0] = -this.viewMat[2]; this.camFwd[1] = -this.viewMat[6]; this.camFwd[2] = -this.viewMat[10];
    this.tanHalfFov = Math.tan(camera.fov * 0.5);

    const cfg = this.quality.getConfig();
    this.postActiveThisFrame = Boolean(cfg.postEnabled && !this.reducedEffects && this.sceneTarget && this.bloomTargetA && this.bloomTargetB);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.postActiveThisFrame ? this.sceneTarget.fbo : null);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky Dome Pass
    this._disableSkinAttribs();
    const L = this.lighting;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf);
    gl.enableVertexAttribArray(this.skyLoc.aQuad);
    gl.vertexAttribPointer(this.skyLoc.aQuad, 2, gl.FLOAT, false, 8, 0);
    gl.uniform3fv(this.skyLoc.uCamRight, this.camRight);
    gl.uniform3fv(this.skyLoc.uCamUp, this.camUp);
    gl.uniform3fv(this.skyLoc.uCamFwd, this.camFwd);
    gl.uniform1f(this.skyLoc.uAspect, this.aspect);
    gl.uniform1f(this.skyLoc.uTanHalfFov, this.tanHalfFov);
    gl.uniform3fv(this.skyLoc.uFogColor, this.fogColor);
    gl.uniform3fv(this.skyLoc.uSkyZenith, L.zenith);
    gl.uniform3fv(this.skyLoc.uSkyMid, L.mid);
    gl.uniform3fv(this.skyLoc.uSkyHorizon, L.horizon);
    gl.uniform3fv(this.skyLoc.uSunDir, L.sunDir);
    gl.uniform1f(this.skyLoc.uDayFactor, L.dayFactor);
    gl.uniform1f(this.skyLoc.uTime, this.timeSec);
    gl.uniform1f(this.skyLoc.uLinearOut, this.postActiveThisFrame ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Setup Main PBR Lit Pass
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(this.litProg);
    this._bindLightingUniforms(this.litLoc, eye, this.postActiveThisFrame);

    this._activeProg = this.litProg;
    this._activeLoc = null;
    this._boundMesh = null;
    this._litLightsDirty = false;
    this._skinLightsDirty = true;
    this.shadowActiveThisFrame = false;
    return true;
  }

  /**
   * Executes Bloom extraction/blur + FXAA + DoF + ACES + Vignette/Grain/Chromatic post pass.
   */
  endFrame() {
    const gl = this.gl;
    if (!gl || !this.postActiveThisFrame || this.contextLost || this.disposed) return;

    this._disableSkinAttribs();
    const cfg = this.quality.getConfig();
    const L = this.lighting;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);

    // Pass A: Downsample + bright extract into bloomTargetA
    if (cfg.bloomEnabled) {
      gl.useProgram(this.bloomProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf);
      gl.enableVertexAttribArray(this.bloomLoc.aQuad);
      gl.vertexAttribPointer(this.bloomLoc.aQuad, 2, gl.FLOAT, false, 8, 0);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomTargetA.fbo);
      gl.viewport(0, 0, this.bloomTargetA.w, this.bloomTargetA.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
      gl.uniform1i(this.bloomLoc.uSrc, 0);
      gl.uniform2f(this.bloomLoc.uTexel, 1.0 / this.width, 1.0 / this.height);
      gl.uniform1f(this.bloomLoc.uThreshold, 0.88);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Pass B: Box blur B -> A -> B
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomTargetB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTargetA.tex);
      gl.uniform2f(this.bloomLoc.uTexel, 2.0 / this.bloomTargetA.w, 2.0 / this.bloomTargetA.h);
      gl.uniform1f(this.bloomLoc.uThreshold, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Final Composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.postProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf);
    gl.enableVertexAttribArray(this.postLoc.aQuad);
    gl.vertexAttribPointer(this.postLoc.aQuad, 2, gl.FLOAT, false, 8, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
    gl.uniform1i(this.postLoc.uScene, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTargetB.tex);
    gl.uniform1i(this.postLoc.uBloom, 1);

    gl.uniform2f(this.postLoc.uTexel, 1.0 / this.width, 1.0 / this.height);
    gl.uniform1f(this.postLoc.uBloomStrength, cfg.bloomEnabled ? L.bloomStrength : 0.0);
    gl.uniform1f(this.postLoc.uFxaaOn, cfg.fxaaEnabled ? 1.0 : 0.0);
    gl.uniform1f(this.postLoc.uDofAmount, cfg.dofEnabled ? this.dofAmount : 0.0);
    gl.uniform1f(this.postLoc.uGrainAmount, this.grainAmount);
    gl.uniform1f(this.postLoc.uDamageFx, this.damageFx);
    gl.uniform1f(this.postLoc.uTime, this.timeSec);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    this._activeProg = null;
    this._activeLoc = null;
    this._boundMesh = null;
    this.postActiveThisFrame = false;
  }

  _disableSkinAttribs() {
    if (!this._skinAttribsEnabled || !this.gl || !this.skinLoc) return;
    if (this.skinLoc.aBone >= 0) this.gl.disableVertexAttribArray(this.skinLoc.aBone);
    if (this.skinLoc.aWeight >= 0) this.gl.disableVertexAttribArray(this.skinLoc.aWeight);
    this._skinAttribsEnabled = false;
  }

  _bindMesh(mesh, loc) {
    this._disableSkinAttribs();
    if (this._boundMesh === mesh && this._activeLoc === loc) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    const stride = 32;
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
    if (loc.aNorm !== undefined && loc.aNorm >= 0) {
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 12);
    }
    gl.enableVertexAttribArray(loc.aUv);
    gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, stride, 24);
    this._boundMesh = mesh;
    this._activeLoc = loc;
  }

  _bindLitSurface(loc, {
    color = '#ffffff',
    emissive = '#000000',
    emissiveMult = 0,
    alpha = 1,
    tex = null,
    material = null,
    texTile = 1.0,
    scrollU = 0,
    scrollV = 0,
    reflective = 0,
    roughness = null,
    metallic = null,
    clearcoat = null,
  }) {
    const gl = this.gl;
    const matKey = material || tex;
    const pbr = matKey ? (this.pbrMap[matKey] || this.ensureMaterial(matKey)) : null;
    const matDef = pbr?.def || (matKey ? resolveMaterialDef(matKey) : null);

    hexToRgbNorm(color, this.colorScratch);
    gl.uniform3fv(loc.uColor, this.colorScratch);

    if (emissiveMult > 0) {
      hexToRgbNorm(emissive, this.emissiveScratch);
      this.emissiveScratch[0] *= emissiveMult;
      this.emissiveScratch[1] *= emissiveMult;
      this.emissiveScratch[2] *= emissiveMult;
    } else {
      this.emissiveScratch[0] = 0;
      this.emissiveScratch[1] = 0;
      this.emissiveScratch[2] = 0;
    }
    gl.uniform3fv(loc.uEmissive, this.emissiveScratch);
    gl.uniform1f(loc.uAlpha, alpha);

    const effRough =
      roughness !== null && roughness !== undefined
        ? roughness
        : matDef
        ? matDef.roughness
        : Math.max(0.14, 0.72 - reflective * 0.56);
    const effMetal =
      metallic !== null && metallic !== undefined ? metallic : matDef ? matDef.metalness : 0;
    const effClearcoat =
      clearcoat !== null && clearcoat !== undefined
        ? clearcoat
        : matDef
        ? matDef.clearcoat
        : reflective > 0.3
        ? reflective * 0.65
        : 0;
    const effNormalScale = matDef ? matDef.normalScale : 0.8;

    gl.uniform1f(loc.uRoughness, effRough);
    gl.uniform1f(loc.uMetallic, effMetal);
    gl.uniform1f(loc.uClearcoat, effClearcoat);
    gl.uniform1f(loc.uNormalScale, effNormalScale);
    gl.uniform1f(loc.uTexTile, texTile);
    gl.uniform2f(loc.uTexScroll, scrollU, scrollV);

    if (pbr && pbr.albedo) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pbr.albedo);
      gl.uniform1i(loc.uTex, 0);
      gl.uniform1f(loc.uUseTex, 1);

      if (pbr.normal && pbr.orm) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, pbr.normal);
        gl.uniform1i(loc.uNormMap, 2);

        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, pbr.orm);
        gl.uniform1i(loc.uOrmMap, 3);
        gl.uniform1f(loc.uUsePbrMaps, 1);
      } else {
        gl.uniform1f(loc.uUsePbrMaps, 0);
      }
    } else {
      gl.uniform1f(loc.uUseTex, 0);
      gl.uniform1f(loc.uUsePbrMaps, 0);
    }

    return pbr;
  }

  drawMesh(meshKey, opts = {}) {
    const gl = this.gl;
    const mesh = this.meshes[meshKey];
    if (!gl || !mesh) return;

    if (this._activeProg !== this.litProg) {
      gl.useProgram(this.litProg);
      this._activeProg = this.litProg;
    }
    if (this._litLightsDirty) {
      gl.uniform4fv(this.litLoc.uPointPos, this.pointPosBuf);
      gl.uniform3fv(this.litLoc.uPointCol, this.pointColBuf);
      this._litLightsDirty = false;
    }

    this._bindMesh(mesh, this.litLoc);

    const {
      model = null,
      x = 0, y = 0, z = 0,
      rx = 0, ry = 0, rz = 0,
      sx = 1, sy = 1, sz = 1,
      alpha = 1,
      tex = null,
      material = null,
      billboard = false,
    } = opts;

    let m = model;
    if (!m) {
      if (billboard) {
        const mm = this.modelMat;
        mm[0] = this.camRight[0] * sx; mm[1] = this.camRight[1] * sx; mm[2] = this.camRight[2] * sx; mm[3] = 0;
        mm[4] = -this.camFwd[0]; mm[5] = -this.camFwd[1]; mm[6] = -this.camFwd[2]; mm[7] = 0;
        mm[8] = -this.camUp[0] * sz; mm[9] = -this.camUp[1] * sz; mm[10] = -this.camUp[2] * sz; mm[11] = 0;
        mm[12] = x; mm[13] = y; mm[14] = z; mm[15] = 1;
        m = mm;
      } else {
        m = mat4Compose(this.modelMat, x, y, z, rx, ry, rz, sx, sy, sz);
      }
    }
    gl.uniformMatrix4fv(this.litLoc.uModel, false, m);
    this._bindLitSurface(this.litLoc, opts);

    const effKey = material || tex;
    const useAlphaBlend =
      alpha < 0.99 ||
      effKey === 'bloodDecal' || effKey === 'blood_decal' ||
      effKey === 'bloodMist' || effKey === 'blood_mist' ||
      effKey === 'smokePuff' || effKey === 'smoke_puff' ||
      effKey === 'bulletHole' || effKey === 'bullet_hole' ||
      effKey === 'glass' || effKey === 'crackedGlass' ||
      effKey === 'glass_clear' || effKey === 'glass_cracked';

    if (useAlphaBlend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
  }

  /**
   * Draws a GPU-skinned mesh with up to 16 bone transform matrices (Float32Array of length 16*16).
   */
  drawSkinnedMesh(meshKey, boneMatrices, opts = {}) {
    const gl = this.gl;
    const mesh = this.skinnedMeshes[meshKey];
    if (!gl || !mesh) return;

    if (this._activeProg !== this.skinProg) {
      gl.useProgram(this.skinProg);
      this._bindLightingUniforms(this.skinLoc, this.eyeScratch, this.postActiveThisFrame);
      this._activeProg = this.skinProg;
      this._skinLightsDirty = false;
    } else if (this._skinLightsDirty) {
      gl.uniform4fv(this.skinLoc.uPointPos, this.pointPosBuf);
      gl.uniform3fv(this.skinLoc.uPointCol, this.pointColBuf);
      this._skinLightsDirty = false;
    }

    const loc = this.skinLoc;
    if (this._boundMesh !== mesh || this._activeLoc !== loc) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      const stride = 48;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(loc.aUv);
      gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, stride, 24);
      if (loc.aBone >= 0) {
        gl.enableVertexAttribArray(loc.aBone);
        gl.vertexAttribPointer(loc.aBone, 2, gl.FLOAT, false, stride, 32);
      }
      if (loc.aWeight >= 0) {
        gl.enableVertexAttribArray(loc.aWeight);
        gl.vertexAttribPointer(loc.aWeight, 2, gl.FLOAT, false, stride, 40);
      }
      this._skinAttribsEnabled = true;
      this._boundMesh = mesh;
      this._activeLoc = loc;
    }

    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, model = null, alpha = 1 } = opts;
    const m = model || mat4Compose(this.modelMat, x, y, z, rx, ry, rz, sx, sy, sz);
    gl.uniformMatrix4fv(loc.uModel, false, m);
    gl.uniformMatrix4fv(loc.uBones, false, boneMatrices);
    this._bindLitSurface(loc, opts);
    if (alpha < 0.99) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
  }

  drawDynamicFan(floatData, floatCount, { color = '#ff8a4c', emissive = '#ff8a4c', emissiveMult = 0.55, alpha = 0.24 } = {}) {
    const gl = this.gl;
    if (!gl || !this.dynFanBuf || floatCount <= 0) return;

    this._disableSkinAttribs();
    if (this._activeProg !== this.litProg) {
      gl.useProgram(this.litProg);
      this._activeProg = this.litProg;
    }

    const vertCount = Math.floor(floatCount / 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFanBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, floatData.subarray(0, floatCount));
    const stride = 32;
    gl.enableVertexAttribArray(this.litLoc.aPos);
    gl.vertexAttribPointer(this.litLoc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.litLoc.aNorm);
    gl.vertexAttribPointer(this.litLoc.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(this.litLoc.aUv);
    gl.vertexAttribPointer(this.litLoc.aUv, 2, gl.FLOAT, false, stride, 24);
    this._boundMesh = null;
    this._activeLoc = this.litLoc;

    mat4Compose(this.modelMat, 0, 0, 0, 0, 0, 0, 1, 1, 1);
    gl.uniformMatrix4fv(this.litLoc.uModel, false, this.modelMat);
    this._bindLitSurface(this.litLoc, { color, emissive, emissiveMult, alpha, roughness: 0.8, metallic: 0.0 });

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, vertCount);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  beginGlowPass() {
    const gl = this.gl;
    if (!gl || this.contextLost || this.disposed) return;
    this._disableSkinAttribs();
    gl.useProgram(this.glowProg);
    gl.uniformMatrix4fv(this.glowLoc.uVP, false, this.vpMat);
    gl.uniform3fv(this.glowLoc.uRight, this.camRight);
    gl.uniform3fv(this.glowLoc.uUp, this.camUp);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    this._activeProg = this.glowProg;
    this._activeLoc = null;
    this._boundMesh = null;
  }

  drawGlowSprite(x, y, z, size, colorHex, alpha = 0.85) {
    const gl = this.gl;
    const mesh = this.meshes.quad;
    if (!gl || !mesh) return;
    this._bindMesh(mesh, this.glowLoc);
    gl.uniform3f(this.glowLoc.uCenter, x, y, z);
    gl.uniform1f(this.glowLoc.uSize, size);
    hexToRgbNorm(colorHex, this.colorScratch);
    gl.uniform3fv(this.glowLoc.uColor, this.colorScratch);
    gl.uniform1f(this.glowLoc.uAlpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  drawShadowBlob(x, z, radius = 0.65, alpha = 0.45) {
    const gl = this.gl;
    const mesh = this.meshes.quad;
    if (!gl || !mesh) return;
    gl.useProgram(this.glowProg);
    this._bindMesh(mesh, this.glowLoc);
    gl.uniformMatrix4fv(this.glowLoc.uVP, false, this.vpMat);
    gl.uniform3f(this.glowLoc.uRight, 1, 0, 0);
    gl.uniform3f(this.glowLoc.uUp, 0, 0, 1);
    gl.uniform3f(this.glowLoc.uCenter, x, 0.028, z);
    gl.uniform1f(this.glowLoc.uSize, radius);
    gl.uniform3f(this.glowLoc.uColor, 0.015, 0.01, 0.035);
    gl.uniform1f(this.glowLoc.uAlpha, alpha);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.litProg);
    this._activeProg = this.litProg;
    this._activeLoc = null;
    this._boundMesh = null;
  }

  endGlowPass() {
    const gl = this.gl;
    if (!gl) return;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  _releaseGpuObjects() {
    const gl = this.gl;
    if (!gl) return;
    for (const b of this.buffers) gl.deleteBuffer(b);
    for (const t of this.textures) gl.deleteTexture(t);
    for (const p of this.programs) gl.deleteProgram(p);
    for (const f of this.framebuffers) gl.deleteFramebuffer(f);
    for (const r of this.renderbuffers) gl.deleteRenderbuffer(r);
    this._disposeTarget(this.sceneTarget);
    this._disposeTarget(this.bloomTargetA);
    this._disposeTarget(this.bloomTargetB);
    this.sceneTarget = null;
    this.bloomTargetA = null;
    this.bloomTargetB = null;
    this.buffers.length = 0;
    this.textures.length = 0;
    this.programs.length = 0;
    this.framebuffers.length = 0;
    this.renderbuffers.length = 0;
    this.meshes = {};
    this.skinnedMeshes = {};
    this.texMap = {};
    this.pbrMap = {};
    this.floorTex = null;
    this.metalTex = null;
    this.shadowFbo = null;
    this.shadowTex = null;
    this.shadowRbo = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this._onLost);
      this.canvas.removeEventListener('webglcontextrestored', this._onRestored);
    }
    this._releaseGpuObjects();
    this.gl = null;
  }
}
