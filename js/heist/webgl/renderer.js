// Zero-dependency WebGL2/WebGL1 PBR-style 3D Renderer
// Features: Sky/Dusk Horizon Dome, Real-Time RGBA-packed Directional Shadow Map (4-tap PCF),
// GGX-inspired Roughness/Metallic lighting + micro-bump, 6 Dynamic Point Lights, ACES Filmic Tone Mapping,
// Dynamic Occluded Vision Fans, Additive Glow Sprites, Adaptive Scaling, & Context-Loss Recovery.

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

const MAX_POINT_LIGHTS = 6;
const SHADOW_RES = 1536;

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
  uniform float uTime;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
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

    float dayFactor = smoothstep(0.28, 0.72, dot(uFogColor, vec3(0.3, 0.59, 0.11)));

    // Blend smoothly between crisp natural daylight sky and golden-hour dusk sky
    vec3 duskHorizon = mix(uFogColor, vec3(0.68, 0.42, 0.28), 0.56);
    vec3 duskMid = vec3(0.08, 0.14, 0.28);
    vec3 duskZenith = vec3(0.02, 0.04, 0.10);

    vec3 dayHorizon = mix(uFogColor, vec3(0.82, 0.89, 0.95), 0.45);
    vec3 dayMid = vec3(0.46, 0.67, 0.89);
    vec3 dayZenith = vec3(0.24, 0.46, 0.78);

    vec3 horizonCol = mix(duskHorizon, dayHorizon, dayFactor);
    vec3 midSky = mix(duskMid, dayMid, dayFactor);
    vec3 zenith = mix(duskZenith, dayZenith, dayFactor);

    vec3 col = mix(horizonCol, midSky, smoothstep(0.0, 0.30, max(0.0, h)));
    col = mix(col, zenith, smoothstep(0.26, 0.85, max(0.0, h)));

    if (h < 0.0) {
      col = mix(horizonCol, uFogColor * mix(0.72, 0.9, dayFactor), smoothstep(0.0, -0.25, h));
    }

    // Sun disc + Rayleigh scatter (warm dusk low sun vs crisp daylight sun)
    vec3 sunDir = normalize(mix(vec3(-0.34, 0.14, -0.93), vec3(0.36, 0.62, 0.32), dayFactor));
    float sunDot = max(dot(dir, sunDir), 0.0);
    col += mix(vec3(1.0, 0.66, 0.38), vec3(1.0, 0.96, 0.86), dayFactor) * pow(sunDot, 7.0) * mix(0.42, 0.24, dayFactor);
    col += mix(vec3(0.95, 0.54, 0.34), vec3(0.92, 0.96, 1.0), dayFactor) * pow(sunDot, 2.5) * 0.12;
    col += vec3(1.0, 0.95, 0.84) * smoothstep(0.9965, 0.9992, sunDot) * 1.1;

    // Cumulus clouds
    if (h > 0.02) {
      vec2 cloudUv = dir.xz / (h + 0.16) * 0.9 + vec2(uTime * 0.008, uTime * 0.004);
      float c = fbm(cloudUv * 2.1);
      float density = smoothstep(0.42, 0.78, c) * smoothstep(0.02, 0.16, h) * (1.0 - smoothstep(0.45, 0.9, h));
      vec3 duskCloudDark = vec3(0.11, 0.14, 0.22);
      vec3 duskCloudLit = mix(vec3(0.66, 0.52, 0.46), vec3(1.0, 0.74, 0.48), pow(sunDot, 3.0));
      vec3 duskCloud = mix(duskCloudDark, duskCloudLit, 0.42 + 0.58 * pow(sunDot, 1.5));

      vec3 dayCloud = mix(vec3(0.80, 0.85, 0.91), vec3(1.0, 0.99, 0.97), 0.5 + 0.5 * pow(sunDot, 1.4));
      vec3 cloudCol = mix(duskCloud, dayCloud, dayFactor);
      col = mix(col, cloudCol, density * mix(0.7, 0.55, dayFactor));
    }

    // Subtle stars (only visible at night/dusk)
    if (h > 0.18 && dayFactor < 0.6) {
      vec2 starUv = floor(vec2(atan(dir.x, dir.z) * 54.0, dir.y * 108.0));
      float st = hash21(starUv);
      if (st > 0.993) {
        float twinkle = 0.5 + 0.5 * sin(uTime * 2.5 + st * 90.0);
        col += vec3(0.8, 0.88, 1.0) * smoothstep(0.18, 0.5, h) * twinkle * 0.6 * (1.0 - dayFactor);
      }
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

const LIT_FRAG = `
  precision highp float;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;
  varying vec4 vLightPos;

  uniform sampler2D uTex;
  uniform sampler2D uShadowMap;
  uniform float uUseTex;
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
  uniform float uUseShadows;
  uniform float uShadowTexel;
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
    float bias = max(0.0028 * (1.0 - max(dot(N, L), 0.0)), 0.0012);
    float lit = 0.0;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        float sd = unpackDepth(texture2D(uShadowMap, uv + vec2(float(x), float(y)) * uShadowTexel));
        lit += (depth - bias <= sd) ? 1.0 : 0.0;
      }
    }
    return mix(0.18, 1.0, lit / 9.0);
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

  vec3 sampleSkyEnv(vec3 R, vec3 fogCol, float dayFactor) {
    float skyFac = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 groundEnv = mix(vec3(0.07, 0.08, 0.11), vec3(0.24, 0.24, 0.23), dayFactor);
    vec3 skyDome = mix(vec3(0.28, 0.36, 0.52), vec3(0.54, 0.72, 0.92), dayFactor);
    vec3 baseEnv = mix(groundEnv, mix(fogCol * 1.05, skyDome, 0.58), skyFac);
    vec3 sunDir = normalize(mix(vec3(-0.34, 0.14, -0.93), vec3(0.42, 0.84, 0.34), dayFactor));
    float sunRef = max(dot(normalize(R), sunDir), 0.0);
    baseEnv += mix(vec3(1.0, 0.76, 0.48), vec3(1.0, 0.98, 0.92), dayFactor) * pow(sunRef, 16.0) * 0.62;
    baseEnv += vec3(0.45, 0.68, 0.92) * pow(max(dot(normalize(R), normalize(vec3(0.5, 0.25, -0.7))), 0.0), 8.0) * 0.18;
    return baseEnv;
  }

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec3 N = normalize(vNorm);
    vec3 V = normalize(uEyePos - vWorldPos);
    vec2 uv = vUv * max(0.01, uTexTile) + uTexScroll;
    float dayFactor = smoothstep(0.28, 0.72, dot(uFogColor, vec3(0.3, 0.59, 0.11)));

    float rough = clamp(uRoughness, 0.035, 0.96);

    vec3 albedo = uColor;
    float effAlpha = uAlpha;
    if (uUseTex > 0.5) {
      vec4 texel = texture2D(uTex, uv);
      vec3 texSample = texel.rgb;
      albedo *= texSample;
      effAlpha *= texel.a;
      if (effAlpha < 0.015) discard;

      // Full 3D orthonormal tangent-space micro-bump detail across all vertical & angled surfaces
      float hC = dot(texSample, vec3(0.3, 0.59, 0.11));
      float hX = dot(texture2D(uTex, uv + vec2(0.004, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
      float hY = dot(texture2D(uTex, uv + vec2(0.0, 0.004)).rgb, vec3(0.3, 0.59, 0.11));
      vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      vec3 T = normalize(cross(upRef, N));
      vec3 B = cross(N, T);
      float bumpAmt = (1.0 - rough * 0.45) * 0.62;
      N = normalize(N + (T * (hC - hX) + B * (hC - hY)) * 2.2 * bumpAmt);

      // Subtle damp sheen breakup on road surfaces (toned down cleanly in daylight)
      if (vNorm.y > 0.88 && rough < 0.42) {
        float pn = puddleNoise(vWorldPos.xz * 0.28 + uTexScroll * 6.0);
        float wetPuddle = smoothstep(0.52, 0.78, pn) * (1.0 - dayFactor * 0.65);
        rough = mix(rough + 0.08, 0.06, wetPuddle);
        albedo *= mix(1.0, 0.80, wetPuddle);
      }
    }

    // Key sun direction matches shadow ortho camera + cool sky fill bounce
    vec3 L1 = normalize(vec3(0.42, 0.84, 0.34));
    vec3 L2 = normalize(vec3(-0.62, 0.38, -0.55));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    float shadow = calcShadow(N, L1);

    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 4.5);
    vec3 F0 = mix(vec3(0.045), albedo, uMetallic);
    vec3 specTint = mix(F0, vec3(1.0), fresnel * 0.72);

    // Cook-Torrance GGX specular on key light
    vec3 H1 = normalize(L1 + V);
    float spec1 = ggxNdf(max(dot(N, H1), 0.0), rough) * 0.32;

    // Sky/IBL reflection
    vec3 R = reflect(-V, N);
    vec3 envCol = sampleSkyEnv(R, uFogColor, dayFactor);
    float envStrength = (1.0 - rough) * (0.34 + uMetallic * 0.55) * (0.3 + fresnel * 0.7);

    // Hemisphere ambient with natural ground-contact AO
    float hemi = 0.5 + 0.5 * N.y;
    float groundAo = vNorm.y > 0.9 ? 1.0 : mix(0.66, 1.0, smoothstep(0.0, 0.42, max(0.0, vWorldPos.y)));
    vec3 ambBot = mix(vec3(0.08, 0.09, 0.13), vec3(0.24, 0.25, 0.27), dayFactor);
    vec3 ambTop = mix(vec3(0.26, 0.29, 0.36), vec3(0.46, 0.52, 0.62), dayFactor);
    vec3 ambient = mix(ambBot, ambTop, hemi) * groundAo;

    vec3 sunCol = mix(vec3(1.10, 0.96, 0.84) * 0.96, vec3(1.18, 1.14, 1.06) * 1.22, dayFactor);
    vec3 fillCol = mix(vec3(0.45, 0.62, 0.88) * 0.36, vec3(0.62, 0.76, 0.94) * 0.42, dayFactor);

    vec3 diffWeight = albedo * (1.0 - uMetallic * 0.62);
    vec3 lit = diffWeight * (
      ambient +
      diff1 * sunCol * shadow +
      diff2 * fillCol
    );
    lit += specTint * spec1 * sunCol * shadow;
    lit += envCol * envStrength * mix(vec3(1.0), albedo, uMetallic);

    // Dynamic point lights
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
          float pSpec = ggxNdf(max(dot(N, pH), 0.0), max(0.12, rough)) * 0.28;
          lit += (diffWeight * pDiff + specTint * pSpec) * uPointCol[i] * atten;
        }
      }
    }

    // Subtle rim silhouette separation (much gentler in daylight to prevent plastic glow)
    vec3 rimCol = mix(vec3(0.95, 0.72, 0.55), vec3(0.55, 0.72, 0.95), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));
    lit += rimCol * pow(1.0 - ndotv, 4.0) * (0.06 + (1.0 - rough) * 0.09) * (1.0 - dayFactor * 0.78);
    lit += uEmissive;

    // Distance atmospheric fog
    float dist = length(uEyePos - vWorldPos);
    float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.5));
    vec3 finalCol = mix(lit, uFogColor, clamp(fog, 0.0, 0.92));

    // ACES filmic tone mapping
    finalCol = acesFilm(finalCol);
    gl_FragColor = vec4(finalCol, effAlpha);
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
    float core = exp(-r2 * 14.0) * 0.9;
    float mask = clamp(1.0 - r2, 0.0, 1.0);
    float alpha = (halo + core) * mask * uAlpha;
    vec3 col = mix(uColor, vec3(1.0), core * 0.45) * (halo + core) * mask;
    gl_FragColor = vec4(col, alpha);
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
  constructor(canvas, { onContextLost, onContextRestored } = {}) {
    this.canvas = canvas;
    this.onContextLost = onContextLost;
    this.onContextRestored = onContextRestored;
    this.gl = null;
    this.disposed = false;
    this.contextLost = false;
    this.softwareRenderer = false;

    this.buffers = [];
    this.textures = [];
    this.programs = [];
    this.framebuffers = [];
    this.renderbuffers = [];
    this.meshes = {};
    this.texMap = {};

    this.renderScale = 1.0;
    this.reducedEffects = false;
    this.shadowsEnabled = true;
    this.shadowActiveThisFrame = false;
    this.width = 360;
    this.height = 480;
    this.aspect = 360 / 480;
    this.timeSec = 0;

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
    this.fogColor = [0.09, 0.05, 0.19];
    this.fogDensity = 0.019;
    this.camRight = [1, 0, 0];
    this.camUp = [0, 1, 0];
    this.camFwd = [0, 0, -1];
    this.tanHalfFov = Math.tan(52 * Math.PI / 360);

    // Dynamic point lights scratch arrays
    this.pointLightCount = 0;
    this.pointPosBuf = new Float32Array(MAX_POINT_LIGHTS * 4);
    this.pointColBuf = new Float32Array(MAX_POINT_LIGHTS * 3);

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
      gl = this.canvas.getContext('webgl2', opts) ||
           this.canvas.getContext('webgl', opts) ||
           this.canvas.getContext('experimental-webgl', opts);
    } catch {
      gl = null;
    }
    if (!gl) return false;
    this.gl = gl;

    try {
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

  _initResources() {
    const gl = this.gl;
    if (!gl) return false;
    this._releaseGpuObjects();

    try {
      this.skyProg = createProgram(gl, SKY_VERT, SKY_FRAG);
      this.shadowProg = createProgram(gl, SHADOW_VERT, SHADOW_FRAG);
      this.litProg = createProgram(gl, LIT_VERT, LIT_FRAG);
      this.glowProg = createProgram(gl, GLOW_VERT, GLOW_FRAG);
      this.programs.push(this.skyProg, this.shadowProg, this.litProg, this.glowProg);

      this.skyLoc = {
        aQuad: gl.getAttribLocation(this.skyProg, 'aQuad'),
        uCamRight: gl.getUniformLocation(this.skyProg, 'uCamRight'),
        uCamUp: gl.getUniformLocation(this.skyProg, 'uCamUp'),
        uCamFwd: gl.getUniformLocation(this.skyProg, 'uCamFwd'),
        uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
        uTanHalfFov: gl.getUniformLocation(this.skyProg, 'uTanHalfFov'),
        uFogColor: gl.getUniformLocation(this.skyProg, 'uFogColor'),
        uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
      };

      this.shadowLoc = {
        aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
        uModel: gl.getUniformLocation(this.shadowProg, 'uModel'),
        uLightVP: gl.getUniformLocation(this.shadowProg, 'uLightVP'),
      };

      this.litLoc = {
        aPos: gl.getAttribLocation(this.litProg, 'aPos'),
        aNorm: gl.getAttribLocation(this.litProg, 'aNorm'),
        aUv: gl.getAttribLocation(this.litProg, 'aUv'),
        uModel: gl.getUniformLocation(this.litProg, 'uModel'),
        uVP: gl.getUniformLocation(this.litProg, 'uVP'),
        uLightVP: gl.getUniformLocation(this.litProg, 'uLightVP'),
        uTex: gl.getUniformLocation(this.litProg, 'uTex'),
        uShadowMap: gl.getUniformLocation(this.litProg, 'uShadowMap'),
        uUseTex: gl.getUniformLocation(this.litProg, 'uUseTex'),
        uTexScroll: gl.getUniformLocation(this.litProg, 'uTexScroll'),
        uTexTile: gl.getUniformLocation(this.litProg, 'uTexTile'),
        uColor: gl.getUniformLocation(this.litProg, 'uColor'),
        uEmissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
        uAlpha: gl.getUniformLocation(this.litProg, 'uAlpha'),
        uEyePos: gl.getUniformLocation(this.litProg, 'uEyePos'),
        uFogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
        uFogDensity: gl.getUniformLocation(this.litProg, 'uFogDensity'),
        uRoughness: gl.getUniformLocation(this.litProg, 'uRoughness'),
        uMetallic: gl.getUniformLocation(this.litProg, 'uMetallic'),
        uUseShadows: gl.getUniformLocation(this.litProg, 'uUseShadows'),
        uShadowTexel: gl.getUniformLocation(this.litProg, 'uShadowTexel'),
        uPointPos: gl.getUniformLocation(this.litProg, 'uPointPos[0]'),
        uPointCol: gl.getUniformLocation(this.litProg, 'uPointCol[0]'),
      };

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

      // Sky quad
      const skyQuadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      this.buffers.push(skyQuadBuf);
      this.skyQuadBuf = skyQuadBuf;

      // Dynamic vision fan buffer (26 tris * 3 verts * 8 floats)
      this.dynFanBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFanBuf);
      gl.bufferData(gl.ARRAY_BUFFER, 26 * 3 * 8 * 4, gl.DYNAMIC_DRAW);
      this.buffers.push(this.dynFanBuf);

      this.meshes = {
        box: this._uploadMesh(buildBoxGeometry(1, 1, 1)),
        wedge: this._uploadMesh(buildWedgeGeometry(1, 1, 1)),
        cyl: this._uploadMesh(buildCylinderGeometry(0.5, 0.5, 1, 14)),
        cone: this._uploadMesh(buildCylinderGeometry(0.06, 0.5, 1, 12)),
        sphere: this._uploadMesh(buildOctaSphereGeometry(0.5)),
        limb: this._uploadMesh(buildTaperedLimbGeometry(0.54, 0.38, 14)),
        torus: this._uploadMesh(buildTorusGeometry(0.36, 0.14, 16, 8)),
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

      // Procedural PBR-ready textures
      this.texMap = {
        floor: this._uploadTexture(createFloorCanvasTexture('#ff4d8d', '#00e5c3'), true),
        asphalt: this._uploadTexture(createAsphaltRoadTexture(), true),
        metal: this._uploadTexture(createMetalCanvasTexture('#00e5c3'), true),
        concrete: this._uploadTexture(createConcreteCoverTexture(), true),
        barrel: this._uploadTexture(createHazardBarrelTexture(), true),
        facade: this._uploadTexture(createFacadeTexture('#ff4d8d', '#00e5c3'), true),
        water: this._uploadTexture(createWaterTexture(), true),
        wood: this._uploadTexture(createWoodTexture(), true),
        marble: this._uploadTexture(createMarbleTexture(), true),
        kevlar: this._uploadTexture(createKevlarTexture(), true),
        cobble: this._uploadTexture(createCobblestoneTexture(), true),
        brick: this._uploadTexture(createBrickFacadeTexture(), true),
        plaster: this._uploadTexture(createPlasterFacadeTexture(), true),
        policeLivery: this._uploadTexture(createPoliceLiveryTexture(), false),
        uniform: this._uploadTexture(createUniformTexture(), true),
        pants: this._uploadTexture(createPantsTexture(), true),
        skin: this._uploadTexture(createSkinTexture(), true),
        gunmetal: this._uploadTexture(createGunmetalTexture(), true),
        bark: this._uploadTexture(createTreeBarkTexture(), true),
        foliage: this._uploadTexture(createFoliageTexture(), true),
        face: this._uploadTexture(createFaceTexture(), false),
        armSkin: this._uploadTexture(createArmSkinTexture(), true),
        bloodDecal: this._uploadTexture(createBloodDecalTexture(), false),
        bloodMist: this._uploadTexture(createBloodMistTexture(), false),
        smokePuff: this._uploadTexture(createSmokePuffTexture(), false),
        alloyWheel: this._uploadTexture(createAlloyWheelTexture(), false),
        highwaySign: this._uploadTexture(createHighwaySignTexture(), false),
        vaultWall: this._uploadTexture(createVaultWallTexture(), true),
      };
      this.floorTex = this.texMap.floor;
      this.metalTex = this.texMap.metal;

      // Shadow map FBO (RGBA8 packed depth + DEPTH_COMPONENT16 renderbuffer)
      this._initShadowTarget();
      return true;
    } catch {
      this._releaseGpuObjects();
      return false;
    }
  }

  _initShadowTarget() {
    const gl = this.gl;
    try {
      const fbo = gl.createFramebuffer();
      const tex = gl.createTexture();
      const rbo = gl.createRenderbuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_RES, SHADOW_RES, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_RES, SHADOW_RES);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);

      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        gl.deleteRenderbuffer(rbo);
        this.shadowFbo = null;
        this.shadowTex = null;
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
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    this.textures.push(tex);
    return tex;
  }

  resize(cssWidth, cssHeight) {
    if (!this.gl || this.disposed) return;
    const baseDpr = this.softwareRenderer ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const scale = this.reducedEffects ? Math.min(0.8, this.renderScale) : this.renderScale;
    const dpr = Math.max(0.65, baseDpr * scale);
    const w = Math.max(160, Math.round(cssWidth * dpr));
    const h = Math.max(160, Math.round(cssHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = w;
    this.height = h;
    this.aspect = cssWidth / Math.max(1, cssHeight);
    this.gl.viewport(0, 0, w, h);
  }

  setAtmosphere(fogHex, fogDensity = 0.018) {
    hexToRgbNorm(fogHex, this.fogColor);
    this.fogDensity = fogDensity;
  }

  clearPointLights() {
    this.pointLightCount = 0;
    this.pointPosBuf.fill(0);
    this.pointColBuf.fill(0);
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
  }

  canCastShadows() {
    return Boolean(this.shadowFbo && this.shadowsEnabled && !this.reducedEffects && !this.softwareRenderer);
  }

  beginShadowPass(centerX = 0, centerZ = 0, halfSpan = 20) {
    const gl = this.gl;
    if (!gl || !this.canCastShadows() || this.contextLost || this.disposed) {
      this.shadowActiveThisFrame = false;
      return false;
    }
    // Snap center to shadow texel steps to minimize swimming
    const snap = (halfSpan * 2) / SHADOW_RES;
    const cx = Math.round(centerX / snap) * snap;
    const cz = Math.round(centerZ / snap) * snap;

    mat4Ortho(this.lightProjMat, -halfSpan, halfSpan, -halfSpan, halfSpan, 1, 68);
    // Light direction matches L1 = normalize(0.42, 0.84, 0.34)
    mat4LookAt(this.lightViewMat, cx + 14, 28, cz + 11.5, cx, 0, cz, 0, 1, 0);
    mat4Multiply(this.lightVpMat, this.lightProjMat, this.lightViewMat);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, SHADOW_RES, SHADOW_RES);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.shadowLoc.uLightVP, false, this.lightVpMat);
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

  beginFrame(camera, timeSec = 0) {
    const gl = this.gl;
    if (!gl || this.contextLost || this.disposed) return false;
    this.timeSec = timeSec;

    const eye = camera.getShakenEye(this.eyeScratch);
    mat4Perspective(this.projMat, camera.fov, this.aspect, 0.08, 140);
    mat4LookAt(this.viewMat, eye[0], eye[1], eye[2], camera.tx, camera.ty, camera.tz);
    mat4Multiply(this.vpMat, this.projMat, this.viewMat);

    // Camera basis vectors in world space
    this.camRight[0] = this.viewMat[0]; this.camRight[1] = this.viewMat[4]; this.camRight[2] = this.viewMat[8];
    this.camUp[0] = this.viewMat[1]; this.camUp[1] = this.viewMat[5]; this.camUp[2] = this.viewMat[9];
    this.camFwd[0] = -this.viewMat[2]; this.camFwd[1] = -this.viewMat[6]; this.camFwd[2] = -this.viewMat[10];
    this.tanHalfFov = Math.tan(camera.fov * 0.5);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky/Dusk Horizon Dome Pass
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
    gl.uniform1f(this.skyLoc.uTime, this.timeSec);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Setup Main Lit Pass
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.litLoc.uVP, false, this.vpMat);
    gl.uniformMatrix4fv(this.litLoc.uLightVP, false, this.lightVpMat);
    gl.uniform3fv(this.litLoc.uEyePos, eye);
    gl.uniform3fv(this.litLoc.uFogColor, this.fogColor);
    gl.uniform1f(this.litLoc.uFogDensity, this.fogDensity);
    gl.uniform1f(this.litLoc.uUseShadows, this.shadowActiveThisFrame ? 1.0 : 0.0);
    gl.uniform1f(this.litLoc.uShadowTexel, 1.0 / SHADOW_RES);
    gl.uniform4fv(this.litLoc.uPointPos, this.pointPosBuf);
    gl.uniform3fv(this.litLoc.uPointCol, this.pointColBuf);

    if (this.shadowActiveThisFrame && this.shadowTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(this.litLoc.uShadowMap, 1);
    }

    this._boundMesh = null;
    this.shadowActiveThisFrame = false;
    return true;
  }

  _bindMesh(mesh, loc) {
    if (this._boundMesh === mesh) return;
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
  }

  drawMesh(
    meshKey,
    {
      model = null,
      x = 0, y = 0, z = 0,
      rx = 0, ry = 0, rz = 0,
      sx = 1, sy = 1, sz = 1,
      color = '#ffffff',
      emissive = '#000000',
      emissiveMult = 0,
      alpha = 1,
      tex = null,
      texTile = 1.0,
      scrollU = 0,
      scrollV = 0,
      reflective = 0,
      roughness = null,
      metallic = 0,
      billboard = false,
    }
  ) {
    const gl = this.gl;
    const mesh = this.meshes[meshKey];
    if (!gl || !mesh) return;

    this._bindMesh(mesh, this.litLoc);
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

    hexToRgbNorm(color, this.colorScratch);
    gl.uniform3fv(this.litLoc.uColor, this.colorScratch);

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
    gl.uniform3fv(this.litLoc.uEmissive, this.emissiveScratch);
    gl.uniform1f(this.litLoc.uAlpha, alpha);

    // Map legacy reflective param gracefully onto roughness if explicit roughness isn't provided
    const effRough = roughness !== null ? roughness : Math.max(0.14, 0.72 - reflective * 0.56);
    gl.uniform1f(this.litLoc.uRoughness, effRough);
    gl.uniform1f(this.litLoc.uMetallic, metallic);
    gl.uniform1f(this.litLoc.uTexTile, texTile);
    gl.uniform2f(this.litLoc.uTexScroll, scrollU, scrollV);

    const boundTex = tex ? this.texMap[tex] : null;
    if (boundTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, boundTex);
      gl.uniform1i(this.litLoc.uTex, 0);
      gl.uniform1f(this.litLoc.uUseTex, 1);
    } else {
      gl.uniform1f(this.litLoc.uUseTex, 0);
    }

    const useAlphaBlend = alpha < 0.99 || tex === 'bloodDecal' || tex === 'bloodMist' || tex === 'smokePuff';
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
   * Uploads and renders a dynamic occluded triangle fan (already in world space) with zero allocations.
   */
  drawDynamicFan(floatData, floatCount, { color = '#ff8a4c', emissive = '#ff8a4c', emissiveMult = 0.55, alpha = 0.24 } = {}) {
    const gl = this.gl;
    if (!gl || !this.dynFanBuf || floatCount <= 0) return;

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

    mat4Compose(this.modelMat, 0, 0, 0, 0, 0, 0, 1, 1, 1);
    gl.uniformMatrix4fv(this.litLoc.uModel, false, this.modelMat);
    hexToRgbNorm(color, this.colorScratch);
    gl.uniform3fv(this.litLoc.uColor, this.colorScratch);
    hexToRgbNorm(emissive, this.emissiveScratch);
    this.emissiveScratch[0] *= emissiveMult;
    this.emissiveScratch[1] *= emissiveMult;
    this.emissiveScratch[2] *= emissiveMult;
    gl.uniform3fv(this.litLoc.uEmissive, this.emissiveScratch);
    gl.uniform1f(this.litLoc.uAlpha, alpha);
    gl.uniform1f(this.litLoc.uRoughness, 0.8);
    gl.uniform1f(this.litLoc.uMetallic, 0.0);
    gl.uniform1f(this.litLoc.uUseTex, 0);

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
    gl.useProgram(this.glowProg);
    gl.uniformMatrix4fv(this.glowLoc.uVP, false, this.vpMat);
    gl.uniform3fv(this.glowLoc.uRight, this.camRight);
    gl.uniform3fv(this.glowLoc.uUp, this.camUp);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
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
    this._bindMesh(mesh, this.glowLoc);
    gl.useProgram(this.glowProg);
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
    this.buffers.length = 0;
    this.textures.length = 0;
    this.programs.length = 0;
    this.framebuffers.length = 0;
    this.renderbuffers.length = 0;
    this.meshes = {};
    this.texMap = {};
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
