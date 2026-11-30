// Zero-dependency raw WebGL2/WebGL1 3D Neon-Sunset Renderer
// Features: Rim lighting, wet reflective specular floor, distance fog, additive glow sprites,
// blob contact shadows, adaptive resolution scaling, context-loss recovery, and strict GPU dispose().

import {
  buildBoxGeometry,
  buildConeWedgeGeometry,
  buildCylinderGeometry,
  buildOctaSphereGeometry,
  buildPlaneGeometry,
  createFloorCanvasTexture,
  createMetalCanvasTexture,
} from './meshes.js';
import {
  hexToRgbNorm,
  mat4Compose,
  mat4Create,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
} from './math.js';

const LIT_VERT = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;

  uniform mat4 uModel;
  uniform mat4 uVP;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;

  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    vNorm = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm;
    vUv = aUv;
    gl_Position = uVP * wp;
  }
`;

const LIT_FRAG = `
  precision mediump float;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform float uUseTex;
  uniform vec3 uColor;
  uniform vec3 uEmissive;
  uniform float uAlpha;
  uniform vec3 uEyePos;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uReflective;

  void main() {
    vec3 N = normalize(vNorm);
    vec3 V = normalize(uEyePos - vWorldPos);

    // Key light (warm sunset orange-pink overhead-left) + Fill light (cool teal right)
    vec3 L1 = normalize(vec3(0.45, 0.85, 0.35));
    vec3 L2 = normalize(vec3(-0.6, 0.4, -0.5));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    // Hemisphere + stylized rim fresnel glow
    float hemi = 0.5 + 0.5 * N.y;
    vec3 ambient = mix(vec3(0.08, 0.06, 0.16), vec3(0.24, 0.16, 0.34), hemi);

    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
    vec3 rimCol = mix(vec3(1.0, 0.3, 0.55), vec3(0.0, 0.9, 0.76), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));

    vec3 base = uColor;
    if (uUseTex > 0.5) {
      base *= texture2D(uTex, vUv).rgb;
    }

    // Wet neon floor specular reflection
    float spec = 0.0;
    if (uReflective > 0.1) {
      vec3 H = normalize(L1 + V);
      spec = pow(max(dot(N, H), 0.0), 24.0) * 0.55 * uReflective;
    }

    vec3 lit = base * (ambient + diff1 * vec3(1.0, 0.84, 0.78) * 0.85 + diff2 * vec3(0.18, 0.82, 0.88) * 0.45);
    lit += rimCol * rim * (0.36 + uReflective * 0.25);
    lit += vec3(0.95, 0.55, 0.85) * spec;
    lit += uEmissive;

    float dist = length(uEyePos - vWorldPos);
    float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.65));
    vec3 finalCol = mix(lit, uFogColor, clamp(fog, 0.0, 0.92));

    gl_FragColor = vec4(finalCol, uAlpha);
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
    float r = length(d) * 2.0;
    float falloff = pow(max(0.0, 1.0 - r), 2.2);
    gl_FragColor = vec4(uColor * falloff, falloff * uAlpha);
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
    this.meshes = {};

    this.renderScale = 1.0;
    this.reducedEffects = false;
    this.width = 360;
    this.height = 480;
    this.aspect = 360 / 480;

    // Pre-allocated scratch matrices & arrays (zero per-frame allocations)
    this.projMat = mat4Create();
    this.viewMat = mat4Create();
    this.vpMat = mat4Create();
    this.modelMat = mat4Create();
    this.eyeScratch = new Float32Array(3);
    this.colorScratch = [1, 1, 1];
    this.emissiveScratch = [0, 0, 0];
    this.fogColor = [0.09, 0.05, 0.19];
    this.fogDensity = 0.022;
    this.camRight = [1, 0, 0];
    this.camUp = [0, 1, 0];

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
      this.litProg = createProgram(gl, LIT_VERT, LIT_FRAG);
      this.glowProg = createProgram(gl, GLOW_VERT, GLOW_FRAG);
      this.programs.push(this.litProg, this.glowProg);

      this.litLoc = {
        aPos: gl.getAttribLocation(this.litProg, 'aPos'),
        aNorm: gl.getAttribLocation(this.litProg, 'aNorm'),
        aUv: gl.getAttribLocation(this.litProg, 'aUv'),
        uModel: gl.getUniformLocation(this.litProg, 'uModel'),
        uVP: gl.getUniformLocation(this.litProg, 'uVP'),
        uTex: gl.getUniformLocation(this.litProg, 'uTex'),
        uUseTex: gl.getUniformLocation(this.litProg, 'uUseTex'),
        uColor: gl.getUniformLocation(this.litProg, 'uColor'),
        uEmissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
        uAlpha: gl.getUniformLocation(this.litProg, 'uAlpha'),
        uEyePos: gl.getUniformLocation(this.litProg, 'uEyePos'),
        uFogColor: gl.getUniformLocation(this.litProg, 'uFogColor'),
        uFogDensity: gl.getUniformLocation(this.litProg, 'uFogDensity'),
        uReflective: gl.getUniformLocation(this.litProg, 'uReflective'),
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

      this.meshes = {
        box: this._uploadMesh(buildBoxGeometry(1, 1, 1)),
        cyl: this._uploadMesh(buildCylinderGeometry(0.5, 0.5, 1, 10)),
        cone: this._uploadMesh(buildCylinderGeometry(0.08, 0.5, 1, 10)),
        sphere: this._uploadMesh(buildOctaSphereGeometry(0.5)),
        floor: this._uploadMesh(buildPlaneGeometry(1, 1, 12)),
        quad: this._uploadMesh(buildPlaneGeometry(1, 1, 1)),
        visionCone: this._uploadMesh(buildConeWedgeGeometry(0.46, 1, 12)),
      };

      this.floorTex = this._uploadTexture(createFloorCanvasTexture('#ff4d8d', '#00e5c3'), true);
      this.metalTex = this._uploadTexture(createMetalCanvasTexture('#00e5c3'), true);
      return true;
    } catch {
      this._releaseGpuObjects();
      return false;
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvasOrImg);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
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

  setAtmosphere(fogHex, fogDensity = 0.022) {
    hexToRgbNorm(fogHex, this.fogColor);
    this.fogDensity = fogDensity;
  }

  beginFrame(camera) {
    const gl = this.gl;
    if (!gl || this.contextLost || this.disposed) return false;

    const eye = camera.getShakenEye(this.eyeScratch);
    mat4Perspective(this.projMat, camera.fov, this.aspect, 0.3, 120);
    mat4LookAt(this.viewMat, eye[0], eye[1], eye[2], camera.tx, camera.ty, camera.tz);
    mat4Multiply(this.vpMat, this.projMat, this.viewMat);

    // Extract camera right & up vectors for billboarded glow sprites
    this.camRight[0] = this.viewMat[0];
    this.camRight[1] = this.viewMat[4];
    this.camRight[2] = this.viewMat[8];
    this.camUp[0] = this.viewMat[1];
    this.camUp[1] = this.viewMat[5];
    this.camUp[2] = this.viewMat[9];

    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.litLoc.uVP, false, this.vpMat);
    gl.uniform3fv(this.litLoc.uEyePos, eye);
    gl.uniform3fv(this.litLoc.uFogColor, this.fogColor);
    gl.uniform1f(this.litLoc.uFogDensity, this.fogDensity);
    this._boundMesh = null;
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
      tex = null, // 'floor' | 'metal' | null
      reflective = 0,
    }
  ) {
    const gl = this.gl;
    const mesh = this.meshes[meshKey];
    if (!gl || !mesh) return;

    this._bindMesh(mesh, this.litLoc);
    const m = model || mat4Compose(this.modelMat, x, y, z, rx, ry, rz, sx, sy, sz);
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
    gl.uniform1f(this.litLoc.uReflective, reflective);

    if (tex === 'floor' && this.floorTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.floorTex);
      gl.uniform1i(this.litLoc.uTex, 0);
      gl.uniform1f(this.litLoc.uUseTex, 1);
    } else if (tex === 'metal' && this.metalTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.metalTex);
      gl.uniform1i(this.litLoc.uTex, 0);
      gl.uniform1f(this.litLoc.uUseTex, 1);
    } else {
      gl.uniform1f(this.litLoc.uUseTex, 0);
    }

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
    gl.uniform3f(this.glowLoc.uCenter, x, 0.03, z);
    gl.uniform1f(this.glowLoc.uSize, radius);
    gl.uniform3f(this.glowLoc.uColor, 0.02, 0.01, 0.05);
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
    this.buffers.length = 0;
    this.textures.length = 0;
    this.programs.length = 0;
    this.meshes = {};
    this.floorTex = null;
    this.metalTex = null;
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
