// Interactive 3D Three.js Street Escape / Racing / Turf Defense Mini-Game inside Phone Shell

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { t } from '../data/i18n.js';
import { formatMoney } from '../engine/money.js';
import { getVehicleRaceProfile } from '../engine/economy.js';
import { icon } from '../icons.js';
import {
  playCoinChime,
  playCrashHit,
  playEngineRev,
  playNitroBoost,
  playPoliceSirenBlip,
  playTap,
} from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../haptics.js';

const BIOME_PALETTES = {
  vice_beach: {
    sky: '#140c28',
    fog: '#170f2e',
    roadBase: '#131626',
    railLeft: '#ff4d8d',
    railRight: '#00e5c3',
    palmTint: '#ff4d8d',
    skylineTint: '#1f163b',
    sunColor: '#ff7eb6',
  },
  grassrivers: {
    sky: '#061a17',
    fog: '#09221d',
    roadBase: '#111b19',
    railLeft: '#34d399',
    railRight: '#fbbf24',
    palmTint: '#34d399',
    skylineTint: '#0d2b24',
    sunColor: '#34d399',
  },
  starfish: {
    sky: '#110a24',
    fog: '#180f33',
    roadBase: '#14152b',
    railLeft: '#a855f7',
    railRight: '#00e5c3',
    palmTint: '#a855f7',
    skylineTint: '#251a4a',
    sunColor: '#c084fc',
  },
  keys: {
    sky: '#071b2b',
    fog: '#092338',
    roadBase: '#141c2c',
    railLeft: '#38bdf8',
    railRight: '#00e5c3',
    palmTint: '#38bdf8',
    skylineTint: '#0e2d47',
    sunColor: '#38bdf8',
  },
  gellhorn: {
    sky: '#1c0b16',
    fog: '#240f1d',
    roadBase: '#18141e',
    railLeft: '#f43f5e',
    railRight: '#fb923c',
    palmTint: '#f43f5e',
    skylineTint: '#2e1624',
    sunColor: '#fb7185',
  },
};

function makeAsphaltTexture(railLeftHex, railRightHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');

  g.fillStyle = '#141827';
  g.fillRect(0, 0, 256, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 512;
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.18)';
    g.fillRect(x, y, 2, 4);
  }

  // Wet neon shoulder strips
  g.fillStyle = railLeftHex;
  g.fillRect(0, 0, 6, 512);
  g.fillStyle = railRightHex;
  g.fillRect(250, 0, 6, 512);

  // Dashed lane dividers (3 lanes -> x at 85 and 171)
  g.fillStyle = 'rgba(248, 250, 252, 0.42)';
  for (let y = 16; y < 512; y += 64) {
    g.fillRect(83, y, 4, 34);
    g.fillRect(169, y, 4, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlayerVehicleMesh(vehicleItem, profile) {
  const group = new THREE.Group();
  const [c1, c2] = profile.colors || ['#ff4d8d', '#00e5c3'];
  const sub = vehicleItem?.subcategory || 'car';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: c1,
    metalness: 0.65,
    roughness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: c2,
    metalness: 0.5,
    roughness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0b1020',
    metalness: 0.9,
    roughness: 0.12,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.7,
    metalness: 0.2,
  });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff3b5c' });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  if (sub === 'bike') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 1.9), bodyMat);
    frame.position.set(0, 0.42, 0);
    group.add(frame);

    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.85), accentMat);
    fairing.position.set(0, 0.58, -0.35);
    group.add(fairing);

    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wF = new THREE.Mesh(wheelGeo, wheelMat);
    wF.position.set(0, 0.3, -0.75);
    const wR = new THREE.Mesh(wheelGeo, wheelMat);
    wR.position.set(0, 0.3, 0.75);
    group.add(wF, wR);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bodyMat);
    helmet.position.set(0, 0.92, 0.05);
    group.add(helmet);
  } else if (sub === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 2.35), bodyMat);
    hull.position.set(0, 0.32, 0);
    group.add(hull);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.9), glassMat);
    cabin.position.set(0, 0.62, -0.2);
    group.add(cabin);

    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 16), accentMat);
    shroud.position.set(0, 0.72, 0.92);
    group.add(shroud);
  } else {
    // Cars, supercars, muscle, SUVs, hypercars
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.42, 2.55), bodyMat);
    chassis.position.set(0, 0.36, 0);
    group.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.95), accentMat);
    hood.position.set(0, 0.56, -0.68);
    group.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.38, 1.15), glassMat);
    cabin.position.set(0, 0.72, 0.1);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.85), bodyMat);
    roof.position.set(0, 0.92, 0.14);
    group.add(roof);

    const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.22, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelOffsets = [
      [-0.68, 0.26, -0.8],
      [0.68, 0.26, -0.8],
      [-0.68, 0.26, 0.8],
      [0.68, 0.26, 0.8],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    }

    if (profile.turboLvl >= 1 || sub === 'super' || sub === 'hyper') {
      const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.28), accentMat);
      wingDeck.position.set(0, 0.84, 1.12);
      const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), wheelMat);
      strutL.position.set(-0.42, 0.68, 1.12);
      const strutR = strutL.clone();
      strutR.position.set(0.42, 0.68, 1.12);
      group.add(wingDeck, strutL, strutR);
    }
  }

  // Taillights & Headlights
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.06), tailMat);
  tlL.position.set(-0.42, 0.44, 1.28);
  const tlR = tlL.clone();
  tlR.position.set(0.42, 0.44, 1.28);
  group.add(tlL, tlR);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.06), headMat);
  hlL.position.set(-0.44, 0.4, -1.28);
  const hlR = hlL.clone();
  hlR.position.set(0.44, 0.4, -1.28);
  group.add(hlL, hlR);

  // Underglow neon strip + point light when tuned
  if (profile.underglow) {
    const neonMat = new THREE.MeshBasicMaterial({
      color: profile.underglow,
      transparent: true,
      opacity: 0.72,
    });
    const underStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4), neonMat);
    underStrip.rotation.x = -Math.PI / 2;
    underStrip.position.set(0, 0.03, 0);
    group.add(underStrip);
  }

  // Twin NOS flame cones
  const flameGeo = new THREE.ConeGeometry(0.14, 0.85, 8);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#00e5c3',
    transparent: true,
    opacity: 0.9,
  });
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.3, 0.34, 1.65);
  flameL.visible = false;
  const flameR = flameL.clone();
  flameR.position.set(0.3, 0.34, 1.65);
  flameR.visible = false;
  group.add(flameL, flameR);

  group.userData.flames = [flameL, flameR];
  return group;
}

function buildCopCarMesh(shared) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(shared.copBodyGeo, shared.copBlackMat);
  body.position.set(0, 0.38, 0);
  const doors = new THREE.Mesh(shared.copDoorsGeo, shared.copWhiteMat);
  doors.position.set(0, 0.4, 0);
  const cabin = new THREE.Mesh(shared.copCabinGeo, shared.copWhiteMat);
  cabin.position.set(0, 0.74, 0.05);
  const lightL = new THREE.Mesh(shared.copLightGeo, shared.redSirenMat);
  lightL.position.set(-0.24, 0.98, 0.05);
  const lightR = new THREE.Mesh(shared.copLightGeo, shared.blueSirenMat);
  lightR.position.set(0.24, 0.98, 0.05);
  const headL = new THREE.Mesh(shared.copHeadGeo, shared.headlightMat);
  headL.position.set(-0.42, 0.38, 1.24);
  const headR = headL.clone();
  headR.position.set(0.42, 0.38, 1.24);

  g.add(body, doors, cabin, lightL, lightR, headL, headR);
  g.userData.sirenL = lightL;
  g.userData.sirenR = lightR;
  return g;
}

function disposeGroup(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export class StreetRaceModal {
  constructor({ phoneFrameEl, fxCanvas, onRunEnd, onReplayRequest }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fx = fxCanvas;
    this.onRunEnd = onRunEnd;
    this.onReplayRequest = onReplayRequest;
    this.rootEl = null;
    this.rafId = null;
    this.softTimer = null;
    this.keyHandler = null;
    this.resizeHandler = null;
    this.renderer = null;
    this.scene = null;
    this.pmrem = null;
    this.envRT = null;
    this.asphaltTex = null;
    this.closed = true;
  }

  open({ track, vehicleItem = null, tuning = null, mode = 'race', lang = 'hr' }) {
    this.close();
    this.closed = false;

    const profile = getVehicleRaceProfile(vehicleItem, tuning);
    const biome = BIOME_PALETTES[track.biome] || BIOME_PALETTES.vice_beach;
    const trackName = t(lang, `assets.race.tracks.${track.id}.name`);
    const vehicleName = vehicleItem ? t(lang, `items.${vehicleItem.id}.name`) : t(lang, 'assets.showroom.rentalTitle');

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'race-modal';
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.innerHTML = `
      <div class="race-hud">
        <div class="race-hud-left">
          <button type="button" class="btn btn-ghost tactile race-exit-btn" id="race-exit-btn" aria-label="${t(lang, 'assets.race.exitBtn')}">
            ${icon('close', 16)}
          </button>
          <div style="min-width:0">
            <div style="font-size:11px;font-weight:700;color:var(--accent-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${trackName}</div>
            <div style="font-size:10px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${vehicleName} · x${profile.payoutMult.toFixed(2)}</div>
          </div>
        </div>
        <div class="race-hud-right num">
          <div class="race-shields" id="race-shields"></div>
          <span class="chip text-pos" id="race-cash-pill" style="font-size:11px">+$0</span>
          <span class="chip" id="race-timer-pill" style="font-size:11px;min-width:46px;justify-content:center">${track.durationSec.toFixed(1)}s</span>
        </div>
      </div>

      <div class="race-stage" id="race-stage">
        <canvas class="race-canvas" id="race-canvas"></canvas>
        <div class="race-popup-layer" id="race-popup-layer" aria-hidden="true"></div>
        <div class="race-nos-bar-wrap" aria-hidden="true">
          <div class="race-nos-fill" id="race-nos-fill"></div>
        </div>
        <div class="race-summary is-hidden" id="race-summary"></div>
      </div>

      <div class="race-hint">${t(lang, 'assets.race.controlsHint')}</div>

      <div class="race-controls">
        <button type="button" class="btn btn-ghost tactile race-steer-btn" id="race-left-btn" aria-label="Left">◀</button>
        <button type="button" class="btn btn-primary tactile race-nos-btn" id="race-nos-btn" disabled>${t(lang, 'assets.race.nosBtn')}</button>
        <button type="button" class="btn btn-ghost tactile race-steer-btn" id="race-right-btn" aria-label="Right">▶</button>
      </div>
    `;

    this.phoneFrameEl.appendChild(this.rootEl);

    const stageEl = this.rootEl.querySelector('#race-stage');
    const canvas = this.rootEl.querySelector('#race-canvas');
    const shieldsEl = this.rootEl.querySelector('#race-shields');
    const cashPill = this.rootEl.querySelector('#race-cash-pill');
    const timerPill = this.rootEl.querySelector('#race-timer-pill');
    const nosFill = this.rootEl.querySelector('#race-nos-fill');
    const nosBtn = this.rootEl.querySelector('#race-nos-btn');
    const summaryEl = this.rootEl.querySelector('#race-summary');
    const popupLayer = this.rootEl.querySelector('#race-popup-layer');

    // Probe software WebGL on a disposable canvas so the primary canvas context stays clean
    let isSoftwareGL = false;
    try {
      const probe = document.createElement('canvas');
      const probeGl =
        probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        probe.getContext('webgl', { failIfMajorPerformanceCaveat: false });
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const rStr = String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rStr)) {
            isSoftwareGL = true;
          }
        }
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      isSoftwareGL = true;
    }

    let use2DFallback = false;
    let ctx2d = null;
    let renderer = null;
    let scene = null;
    let camera = null;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGL,
        powerPreference: isSoftwareGL ? 'low-power' : 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
      this.renderer = renderer;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGL ? 1 : Math.min(2, window.devicePixelRatio || 1));

      scene = new THREE.Scene();
      this.scene = scene;
      scene.background = new THREE.Color(biome.sky);
      scene.fog = new THREE.FogExp2(biome.fog, 0.017);

      camera = new THREE.PerspectiveCamera(58, 360 / 460, 0.2, 130);
      camera.position.set(0, 3.3, 6.4);
      camera.lookAt(0, 0.8, -10);
    } catch (err) {
      console.warn('WebGL race renderer unavailable, using 2D neon canvas fallback:', err);
      use2DFallback = true;
      this.renderer = null;
      this.scene = null;
      renderer = null;
      scene = null;
      camera = null;
      ctx2d = canvas.getContext('2d');
    }

    let stageW = 360;
    let stageH = 460;
    const updateSize = () => {
      if (!stageEl || this.closed) return { w: 360, h: 460 };
      const r = stageEl.getBoundingClientRect();
      const w = Math.max(240, Math.round(r.width));
      const h = Math.max(240, Math.round(r.height));
      stageW = w;
      stageH = h;
      if (renderer && camera) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      } else if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        if (ctx2d) ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { w, h };
    };

    this.resizeHandler = () => updateSize();
    window.addEventListener('resize', this.resizeHandler);
    if (typeof ResizeObserver !== 'undefined' && stageEl) {
      this.resizeObserver = new ResizeObserver(() => updateSize());
      this.resizeObserver.observe(stageEl);
    }
    updateSize();

    if (use2DFallback) {
      this._run2DFallback({
        ctx2d,
        canvas,
        getSize: () => ({ w: stageW, h: stageH }),
        track,
        biome,
        profile,
        vehicleItem,
        mode,
        lang,
        trackName,
        shieldsEl,
        cashPill,
        timerPill,
        nosFill,
        nosBtn,
        summaryEl,
        popupLayer,
      });
      return;
    }

    // Environment reflection lighting
    if (!isSoftwareGL) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envRT.texture;
        this.pmrem = pmrem;
        this.envRT = envRT;
      } catch {
        // Ignore PMREM failure on constrained mobile GPUs
      }
    }

    const hemi = new THREE.HemisphereLight(biome.sunColor, '#090b16', 1.15);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.45);
    keyLight.position.set(6, 12, 8);
    scene.add(hemi, keyLight);

    // Horizon sunset / synthwave disc
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(14, 24),
      new THREE.MeshBasicMaterial({ color: biome.sunColor, fog: false })
    );
    sunDisc.position.set(0, 12, -96);
    scene.add(sunDisc);

    // Asphalt highway mesh
    const asphaltTex = makeAsphaltTexture(biome.railLeft, biome.railRight);
    asphaltTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);
    this.asphaltTex = asphaltTex;

    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 120),
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        roughness: 0.38,
        metalness: 0.18,
      })
    );
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0, -45);
    scene.add(roadMesh);

    // Neon road guardrails
    const railGeo = new THREE.BoxGeometry(0.14, 0.25, 120);
    const railL = new THREE.Mesh(railGeo, new THREE.MeshBasicMaterial({ color: biome.railLeft }));
    railL.position.set(-4.0, 0.14, -45);
    const railR = new THREE.Mesh(railGeo, new THREE.MeshBasicMaterial({ color: biome.railRight }));
    railR.position.set(4.0, 0.14, -45);
    scene.add(railL, railR);

    // Instanced neon roadside palms & streetlamp posts (20 pairs)
    const poleCount = 24;
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 4.4, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const crownGeo = new THREE.ConeGeometry(1.15, 1.1, 6);
    const crownMat = new THREE.MeshBasicMaterial({ color: biome.palmTint });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, poleCount);
    scene.add(poleInst, crownInst);

    // Distant city towers (instanced)
    const bldgCount = 16;
    const bldgGeo = new THREE.BoxGeometry(3.2, 14, 3.2);
    const bldgMat = new THREE.MeshStandardMaterial({ color: biome.skylineTint, roughness: 0.75 });
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    scene.add(bldgInst);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < bldgCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hScale = 0.7 + ((i * 37) % 10) * 0.12;
      dummy.position.set(side * (12 + (i % 3) * 4.5), 7 * hScale - 0.5, -18 - i * 5.2);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(i, dummy.matrix);
    }
    bldgInst.instanceMatrix.needsUpdate = true;

    // Player vehicle
    const playerGroup = buildPlayerVehicleMesh(vehicleItem, profile);
    scene.add(playerGroup);

    // Shared geometries & materials for pooled entity spawning (zero per-spawn alloc overhead)
    const shared = {
      copBodyGeo: new THREE.BoxGeometry(1.36, 0.42, 2.45),
      copDoorsGeo: new THREE.BoxGeometry(1.38, 0.38, 0.95),
      copCabinGeo: new THREE.BoxGeometry(1.08, 0.36, 1.05),
      copLightGeo: new THREE.BoxGeometry(0.42, 0.12, 0.2),
      copHeadGeo: new THREE.BoxGeometry(0.24, 0.1, 0.06),
      copBlackMat: new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.4, roughness: 0.35 }),
      copWhiteMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.25, roughness: 0.35 }),
      redSirenMat: new THREE.MeshBasicMaterial({ color: '#ef4444' }),
      blueSirenMat: new THREE.MeshBasicMaterial({ color: '#3b82f6' }),
      headlightMat: new THREE.MeshBasicMaterial({ color: '#fde68a' }),
      coneGeo: new THREE.ConeGeometry(0.45, 0.9, 8),
      coneMat: new THREE.MeshStandardMaterial({ color: '#fb923c', roughness: 0.45 }),
      cashGeo: new THREE.CylinderGeometry(0.46, 0.46, 0.22, 12),
      cashMat: new THREE.MeshStandardMaterial({ color: '#2ee59d', emissive: '#065f46', metalness: 0.55, roughness: 0.2 }),
      nosGeo: new THREE.CylinderGeometry(0.24, 0.24, 0.88, 10),
      nosMat: new THREE.MeshStandardMaterial({ color: '#00e5c3', emissive: '#0891b2', metalness: 0.6, roughness: 0.2 }),
      sparkGeo: new THREE.BoxGeometry(0.14, 0.14, 0.14),
      sparkCrashMat: new THREE.MeshBasicMaterial({ color: '#ff5c77' }),
      sparkNosMat: new THREE.MeshBasicMaterial({ color: '#00e5c3' }),
    };
    shared.cashGeo.rotateX(Math.PI / 2);

    const LANE_X = [-2.25, 0, 2.25];

    // Game State
    let lane = 1;
    let carX = 0;
    let shields = profile.maxShield;
    let invulnTimer = 0;
    let nosTimer = 0;
    let nosEnergy = 35;
    let timeLeft = track.durationSec;
    let cashPickedCents = 0;
    let nearMisses = 0;
    let roadOffset = 0;
    let spawnCooldown = 0.42;
    let pickupCooldown = 0.62;
    let finished = false;
    let shakeTimer = 0;
    let sirenCooldown = 0;

    const entities = []; // { kind, lane, z, mesh, passedNearMiss }
    const sparks = []; // { mesh, vx, vy, vz, life }

    const spawnPopup = (text, color = '#2ee59d') => {
      if (!popupLayer) return;
      const el = document.createElement('div');
      el.className = 'race-float-tag num';
      el.style.color = color;
      el.textContent = text;
      popupLayer.appendChild(el);
      setTimeout(() => el.remove(), 750);
    };

    const spawnSparks = (x, y, z, isNos) => {
      const mat = isNos ? shared.sparkNosMat : shared.sparkCrashMat;
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(shared.sparkGeo, mat);
        m.position.set(x, y, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 9,
          vy: 2 + Math.random() * 5,
          vz: (Math.random() - 0.5) * 8,
          life: 0.45,
        });
      }
    };

    const renderShields = () => {
      if (!shieldsEl) return;
      let html = '';
      for (let i = 0; i < profile.maxShield; i++) {
        html += `<span class="race-shield-dot ${i < shields ? 'is-on' : ''}"></span>`;
      }
      shieldsEl.innerHTML = html;
    };
    renderShields();

    const updateHud = () => {
      if (cashPill) cashPill.textContent = `+${formatMoney(cashPickedCents, lang, { compact: true })}`;
      if (timerPill) timerPill.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
      if (nosFill) {
        const dur = 2.2 * (profile.nitroMult || 1);
        const pct = nosTimer > 0 ? nosTimer / dur : nosEnergy / 100;
        nosFill.style.transform = `scaleX(${Math.max(0, Math.min(1, pct)).toFixed(3)})`;
        nosFill.classList.toggle('is-active', nosTimer > 0);
      }
      if (nosBtn) {
        nosBtn.disabled = finished || nosTimer > 0 || nosEnergy < 45;
        nosBtn.textContent =
          nosTimer > 0
            ? '⚡ NOS!'
            : nosEnergy >= 45
              ? t(lang, 'assets.race.nosReady')
              : t(lang, 'assets.race.nosBtn');
      }
    };
    updateHud();

    const steer = (dir) => {
      if (finished) return;
      const next = Math.max(0, Math.min(2, lane + dir));
      if (next !== lane) {
        lane = next;
        playTap();
        hapticLight();
      }
    };

    const triggerNos = () => {
      if (finished || nosTimer > 0 || nosEnergy < 45) return;
      nosTimer = 2.2 * (profile.nitroMult || 1);
      nosEnergy = 0;
      playNitroBoost();
      hapticSuccess();
      spawnPopup('NOS BOOST!', '#00e5c3');
    };

    this.rootEl.querySelector('#race-left-btn')?.addEventListener('click', () => steer(-1));
    this.rootEl.querySelector('#race-right-btn')?.addEventListener('click', () => steer(1));
    nosBtn?.addEventListener('click', triggerNos);
    this.rootEl.querySelector('#race-exit-btn')?.addEventListener('click', () => {
      playTap();
      this.close();
    });

    let touchStartX = null;
    let touchStartY = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (finished) return;
      touchStartX = e.clientX;
      touchStartY = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (finished || touchStartX === null) return;
      const dx = e.clientX - touchStartX;
      const dy = e.clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 24) {
        steer(dx > 0 ? 1 : -1);
      } else if (dy < -32) {
        triggerNos();
      } else {
        const rect = canvas.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        if (relX < rect.width * 0.45) steer(-1);
        else if (relX > rect.width * 0.55) steer(1);
      }
    });

    this.keyHandler = (e) => {
      if (this.closed) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steer(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steer(1);
      } else if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerNos();
      } else if (e.key === 'Escape') {
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    playEngineRev(profile.power);

    const endRun = (won) => {
      if (finished || this.closed) return;
      finished = true;
      updateHud();

      const result = this.onRunEnd
        ? this.onRunEnd({
            trackId: track.id,
            vehicleId: vehicleItem?.id || null,
            mode,
            districtId: track.districtId || null,
            won,
            cashPickedCents,
            nearMisses,
          })
        : { payoutCents: cashPickedCents, heatGain: 0, heatCleared: 0, payoutMult: profile.payoutMult };

      if (won) {
        playCoinChime();
        hapticSuccess();
        if (this.fx && this.rootEl) {
          this.fx.burstAtElement(this.rootEl, ['#2ee59d', '#fbbf24', '#00e5c3'], 34);
        }
      } else {
        hapticHeavy();
      }

      if (summaryEl) {
        summaryEl.classList.remove('is-hidden');
        const heatStatHtml =
          mode === 'escape'
            ? `<div><span class="text-muted">${t(lang, 'assets.race.heatClearedLabel')}</span><strong class="text-pos">-${result.heatCleared || 0}%</strong></div>`
            : mode === 'turf_defense'
              ? `<div><span class="text-muted">${t(lang, 'assets.race.turfLabel')}</span><strong class="${won ? 'text-pos' : 'text-neg'}">${won ? t(lang, 'assets.race.turfDefended') : t(lang, 'assets.race.turfLost')}</strong></div>`
              : `<div><span class="text-muted">${t(lang, 'assets.race.heatLabel')}</span><strong class="text-neg">+${result.heatGain || 0}%</strong></div>`;

        const showRetry = mode === 'race' || (mode === 'escape' && !won && (result.heat || 0) > 0);

        summaryEl.innerHTML = `
          <div class="glass-card-raised race-summary-card ${won ? 'is-win' : 'is-bust'}">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:${won ? 'var(--positive)' : 'var(--negative)'}">
              ${trackName.toUpperCase()}
            </div>
            <h2 style="margin:0;font-size:var(--text-xl)">${t(lang, won ? 'assets.race.winTitle' : 'assets.race.bustTitle')}</h2>
            <div class="big-num ${result.payoutCents > 0 ? 'text-pos' : 'text-muted'}" style="font-size:var(--text-2xl)">
              +${formatMoney(result.payoutCents || 0, lang)}
            </div>
            <div class="race-summary-stats num">
              <div><span class="text-muted">${t(lang, 'assets.race.nearMissLabel')}</span><strong>${nearMisses}</strong></div>
              <div><span class="text-muted">${t(lang, 'assets.showroom.multLabel', { mult: profile.payoutMult.toFixed(2) })}</span><strong>x${profile.payoutMult.toFixed(2)}</strong></div>
              ${heatStatHtml}
            </div>
            <div class="${showRetry ? 'metric-grid-2' : ''}" style="width:100%;margin-top:var(--sp-1)">
              ${showRetry ? `<button type="button" class="btn btn-ghost tactile" id="race-retry-btn">${t(lang, 'assets.race.retryBtn')}</button>` : ''}
              <button type="button" class="btn btn-primary tactile" style="width:100%" id="race-collect-btn">${t(lang, 'assets.race.collectBtn')}</button>
            </div>
          </div>
        `;

        summaryEl.querySelector('#race-collect-btn')?.addEventListener('click', () => {
          playTap();
          this.close();
        });
        summaryEl.querySelector('#race-retry-btn')?.addEventListener('click', () => {
          playTap();
          if (this.onReplayRequest) {
            this.onReplayRequest(track.id, vehicleItem?.id || null, mode);
          } else {
            this.close();
          }
        });
      }
    };

    const scheduleNext = (fn) => {
      if (this.closed) return;
      if (isSoftwareGL) {
        try {
          const gl = renderer.getContext();
          if (gl && typeof gl.fenceSync === 'function') {
            gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
          }
        } catch {
          // Ignore sync fallback
        }
        this.softTimer = setTimeout(() => {
          if (!this.closed) this.rafId = requestAnimationFrame(fn);
        }, 55);
      } else {
        this.rafId = requestAnimationFrame(fn);
      }
    };

    let lastTs = performance.now();

    const frame = (now) => {
      if (this.closed) return;
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;

      if (!finished) {
        timeLeft -= dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (nosTimer > 0) nosTimer = Math.max(0, nosTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        if (sirenCooldown > 0) sirenCooldown = Math.max(0, sirenCooldown - dt);

        const speedMult = (nosTimer > 0 ? 1.62 : 1.0) * (track.trafficSpeed || 1.0);
        const unitsPerSec = 32 * speedMult;
        roadOffset = (roadOffset + unitsPerSec * dt) % 10;

        // Scroll wet neon road texture
        asphaltTex.offset.y = -(roadOffset / 20);

        // Scroll instanced palms
        for (let i = 0; i < poleCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const row = Math.floor(i / 2);
          const z = -90 + ((row * 9 + roadOffset * 0.9) % 104);
          dummy.position.set(side * 5.2, 2.2, z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poleInst.setMatrixAt(i, dummy.matrix);

          dummy.position.set(side * 5.2, 4.5, z);
          dummy.updateMatrix();
          crownInst.setMatrixAt(i, dummy.matrix);
        }
        poleInst.instanceMatrix.needsUpdate = true;
        crownInst.instanceMatrix.needsUpdate = true;

        // Smooth lane interpolation + bank tilt
        const targetX = LANE_X[lane];
        const prevX = carX;
        carX += (targetX - carX) * Math.min(1, dt * 13 * profile.handling);
        const vx = (carX - prevX) / dt;
        playerGroup.position.set(carX, vehicleItem?.subcategory === 'boat' ? Math.sin(now * 0.01) * 0.06 : 0, 0);
        playerGroup.rotation.z = THREE.MathUtils.clamp(-vx * 0.03, -0.22, 0.22);
        playerGroup.rotation.y = THREE.MathUtils.clamp(-vx * 0.025, -0.18, 0.18);

        // Blink during invulnerability
        playerGroup.visible = !(invulnTimer > 0 && Math.floor(now / 70) % 2 === 0);

        // NOS exhaust flames + FOV boost
        const flames = playerGroup.userData.flames || [];
        for (const f of flames) {
          f.visible = nosTimer > 0;
          if (nosTimer > 0) {
            f.scale.z = 0.8 + Math.random() * 0.65;
          }
        }
        const targetFov = nosTimer > 0 ? 70 : 58;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
          camera.updateProjectionMatrix();
        }

        // Camera follow + shake
        const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
        const shakeY = shakeTimer > 0 ? (Math.random() - 0.5) * 0.25 : 0;
        camera.position.set(carX * 0.45 + shakeX, 3.25 + shakeY, 6.4);
        camera.lookAt(carX * 0.35, 0.75, -10);

        // Spawn hazards
        spawnCooldown -= dt * speedMult;
        if (spawnCooldown <= 0) {
          spawnCooldown = 0.5 + Math.random() * 0.42;
          const l1 = Math.floor(Math.random() * 3);
          const isCop = mode === 'escape' ? Math.random() < 0.82 : Math.random() < 0.72;
          const kind = isCop ? 'cop' : 'cone';
          const mesh = isCop
            ? buildCopCarMesh(shared)
            : new THREE.Mesh(shared.coneGeo, shared.coneMat);
          mesh.position.set(LANE_X[l1], isCop ? 0 : 0.45, -72);
          scene.add(mesh);
          entities.push({ kind, lane: l1, z: -72, mesh, passedNearMiss: false });

          if (isCop && sirenCooldown <= 0) {
            sirenCooldown = 3.2;
            playPoliceSirenBlip();
          }

          if (track.trafficSpeed > 1.15 && Math.random() < 0.36) {
            const l2 = (l1 + 1 + Math.floor(Math.random() * 2)) % 3;
            const cMesh = new THREE.Mesh(shared.coneGeo, shared.coneMat);
            cMesh.position.set(LANE_X[l2], 0.45, -72);
            scene.add(cMesh);
            entities.push({ kind: 'cone', lane: l2, z: -72, mesh: cMesh, passedNearMiss: false });
          }
        }

        // Spawn pickups
        pickupCooldown -= dt * speedMult;
        if (pickupCooldown <= 0) {
          pickupCooldown = 0.68 + Math.random() * 0.55;
          const pLane = Math.floor(Math.random() * 3);
          const blocked = entities.some((en) => en.z < -56 && en.lane === pLane);
          if (!blocked) {
            const kind = Math.random() < 0.24 && nosEnergy < 90 ? 'nos' : 'cash';
            const mesh = new THREE.Mesh(
              kind === 'nos' ? shared.nosGeo : shared.cashGeo,
              kind === 'nos' ? shared.nosMat : shared.cashMat
            );
            mesh.position.set(LANE_X[pLane], 0.65, -72);
            scene.add(mesh);
            entities.push({ kind, lane: pLane, z: -72, mesh, passedNearMiss: false });
          }
        }

        // Flash siren material colors
        const flashBlue = Math.floor(now / 120) % 2 === 0;
        shared.redSirenMat.color.setHex(flashBlue ? 0xef4444 : 0x3b82f6);
        shared.blueSirenMat.color.setHex(flashBlue ? 0x3b82f6 : 0xef4444);

        // Update entities & collisions
        for (let i = entities.length - 1; i >= 0; i--) {
          const en = entities[i];
          const entSpeed = en.kind === 'cop' ? unitsPerSec * 1.12 : unitsPerSec * 0.94;
          en.z += entSpeed * dt;
          en.mesh.position.z = en.z;
          if (en.kind === 'cash' || en.kind === 'nos') {
            en.mesh.rotation.y += dt * 3.2;
          }

          const ex = LANE_X[en.lane];
          if ((en.kind === 'cop' || en.kind === 'cone') && !en.passedNearMiss && en.z > -1.0 && en.z < 2.2) {
            const distX = Math.abs(ex - carX);
            if (distX > 1.35 && distX < 3.0) {
              en.passedNearMiss = true;
              nearMisses++;
              nosEnergy = Math.min(100, nosEnergy + 28);
              spawnPopup('NEAR MISS!', '#fbbf24');
            }
          }

          const hitX = Math.abs(ex - carX) < 1.05;
          const hitZ = Math.abs(en.z) < 1.65;
          if (hitX && hitZ) {
            if (en.kind === 'cash') {
              const val = Math.round(track.cashPickupUnitCents * (nosTimer > 0 ? 2 : 1));
              cashPickedCents += val;
              playCoinChime();
              hapticLight();
              spawnPopup(`+${formatMoney(val, lang, { compact: true })}`, '#2ee59d');
              scene.remove(en.mesh);
              entities.splice(i, 1);
              continue;
            } else if (en.kind === 'nos') {
              nosEnergy = Math.min(100, nosEnergy + 48);
              playTap();
              hapticLight();
              spawnPopup('+NOS', '#00e5c3');
              scene.remove(en.mesh);
              entities.splice(i, 1);
              continue;
            } else if (nosTimer > 0) {
              spawnSparks(ex, 0.6, en.z, true);
              scene.remove(en.mesh);
              entities.splice(i, 1);
              continue;
            } else if (invulnTimer <= 0) {
              shields--;
              invulnTimer = 1.1;
              shakeTimer = 0.3;
              playCrashHit();
              hapticHeavy();
              renderShields();
              spawnSparks(carX, 0.5, 0, false);
              scene.remove(en.mesh);
              entities.splice(i, 1);
              if (shields <= 0) {
                endRun(false);
              }
              continue;
            }
          }

          if (en.z > 8) {
            scene.remove(en.mesh);
            entities.splice(i, 1);
          }
        }

        // Update sparks
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          sp.vy -= 14 * dt;
          sp.life -= dt;
          if (sp.life <= 0) {
            scene.remove(sp.mesh);
            sparks.splice(i, 1);
          }
        }

        if (!finished && timeLeft <= 0) {
          endRun(true);
        }
        updateHud();
      }

      renderer.render(scene, camera);
      if (!finished) {
        scheduleNext(frame);
      }
    };

    scheduleNext(frame);
  }

  _run2DFallback({
    ctx2d,
    canvas,
    getSize,
    track,
    biome,
    profile,
    vehicleItem,
    mode,
    lang,
    trackName,
    shieldsEl,
    cashPill,
    timerPill,
    nosFill,
    nosBtn,
    summaryEl,
    popupLayer,
  }) {
    let lane = 1;
    let carX = 0;
    let shields = profile.maxShield;
    let invulnTimer = 0;
    let nosTimer = 0;
    let nosEnergy = 35;
    let timeLeft = track.durationSec;
    let cashPickedCents = 0;
    let nearMisses = 0;
    let roadOffset = 0;
    let spawnCooldown = 0.42;
    let pickupCooldown = 0.62;
    let finished = false;
    let shakeTimer = 0;
    let sirenCooldown = 0;
    const entities = [];

    const spawnPopup = (text, color = '#2ee59d') => {
      if (!popupLayer) return;
      const el = document.createElement('div');
      el.className = 'race-float-tag num';
      el.style.color = color;
      el.textContent = text;
      popupLayer.appendChild(el);
      setTimeout(() => el.remove(), 750);
    };

    const renderShields = () => {
      if (!shieldsEl) return;
      let html = '';
      for (let i = 0; i < profile.maxShield; i++) {
        html += `<span class="race-shield-dot ${i < shields ? 'is-on' : ''}"></span>`;
      }
      shieldsEl.innerHTML = html;
    };
    renderShields();

    const updateHud = () => {
      if (cashPill) cashPill.textContent = `+${formatMoney(cashPickedCents, lang, { compact: true })}`;
      if (timerPill) timerPill.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
      if (nosFill) {
        const dur = 2.2 * (profile.nitroMult || 1);
        const pct = nosTimer > 0 ? nosTimer / dur : nosEnergy / 100;
        nosFill.style.transform = `scaleX(${Math.max(0, Math.min(1, pct)).toFixed(3)})`;
        nosFill.classList.toggle('is-active', nosTimer > 0);
      }
      if (nosBtn) {
        nosBtn.disabled = finished || nosTimer > 0 || nosEnergy < 45;
        nosBtn.textContent =
          nosTimer > 0
            ? '⚡ NOS!'
            : nosEnergy >= 45
              ? t(lang, 'assets.race.nosReady')
              : t(lang, 'assets.race.nosBtn');
      }
    };
    updateHud();

    const steer = (dir) => {
      if (finished) return;
      const next = Math.max(0, Math.min(2, lane + dir));
      if (next !== lane) {
        lane = next;
        playTap();
        hapticLight();
      }
    };

    const triggerNos = () => {
      if (finished || nosTimer > 0 || nosEnergy < 45) return;
      nosTimer = 2.2 * (profile.nitroMult || 1);
      nosEnergy = 0;
      playNitroBoost();
      hapticSuccess();
      spawnPopup('NOS BOOST!', '#00e5c3');
    };

    this.rootEl.querySelector('#race-left-btn')?.addEventListener('click', () => steer(-1));
    this.rootEl.querySelector('#race-right-btn')?.addEventListener('click', () => steer(1));
    nosBtn?.addEventListener('click', triggerNos);
    this.rootEl.querySelector('#race-exit-btn')?.addEventListener('click', () => {
      playTap();
      this.close();
    });

    let touchStartX = null;
    let touchStartY = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (finished) return;
      touchStartX = e.clientX;
      touchStartY = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (finished || touchStartX === null) return;
      const dx = e.clientX - touchStartX;
      const dy = e.clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 24) {
        steer(dx > 0 ? 1 : -1);
      } else if (dy < -32) {
        triggerNos();
      } else {
        const rect = canvas.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        if (relX < rect.width * 0.45) steer(-1);
        else if (relX > rect.width * 0.55) steer(1);
      }
    });

    this.keyHandler = (e) => {
      if (this.closed) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steer(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steer(1);
      } else if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerNos();
      } else if (e.key === 'Escape') {
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    playEngineRev(profile.power);

    const endRun = (won) => {
      if (finished || this.closed) return;
      finished = true;
      updateHud();

      const result = this.onRunEnd
        ? this.onRunEnd({
            trackId: track.id,
            vehicleId: vehicleItem?.id || null,
            mode,
            districtId: track.districtId || null,
            won,
            cashPickedCents,
            nearMisses,
          })
        : { payoutCents: cashPickedCents, heatGain: 0, heatCleared: 0, payoutMult: profile.payoutMult };

      if (won) {
        playCoinChime();
        hapticSuccess();
        if (this.fx && this.rootEl) {
          this.fx.burstAtElement(this.rootEl, ['#2ee59d', '#fbbf24', '#00e5c3'], 34);
        }
      } else {
        hapticHeavy();
      }

      if (summaryEl) {
        summaryEl.classList.remove('is-hidden');
        const heatStatHtml =
          mode === 'escape'
            ? `<div><span class="text-muted">${t(lang, 'assets.race.heatClearedLabel')}</span><strong class="text-pos">-${result.heatCleared || 0}%</strong></div>`
            : mode === 'turf_defense'
              ? `<div><span class="text-muted">${t(lang, 'assets.race.turfLabel')}</span><strong class="${won ? 'text-pos' : 'text-neg'}">${won ? t(lang, 'assets.race.turfDefended') : t(lang, 'assets.race.turfLost')}</strong></div>`
              : `<div><span class="text-muted">${t(lang, 'assets.race.heatLabel')}</span><strong class="text-neg">+${result.heatGain || 0}%</strong></div>`;

        const showRetry = mode === 'race' || (mode === 'escape' && !won && (result.heat || 0) > 0);
        summaryEl.innerHTML = `
          <div class="glass-card-raised race-summary-card ${won ? 'is-win' : 'is-bust'}">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:${won ? 'var(--positive)' : 'var(--negative)'}">
              ${trackName.toUpperCase()}
            </div>
            <h2 style="margin:0;font-size:var(--text-xl)">${t(lang, won ? 'assets.race.winTitle' : 'assets.race.bustTitle')}</h2>
            <div class="big-num ${result.payoutCents > 0 ? 'text-pos' : 'text-muted'}" style="font-size:var(--text-2xl)">
              +${formatMoney(result.payoutCents || 0, lang)}
            </div>
            <div class="race-summary-stats num">
              <div><span class="text-muted">${t(lang, 'assets.race.nearMissLabel')}</span><strong>${nearMisses}</strong></div>
              <div><span class="text-muted">${t(lang, 'assets.showroom.multLabel', { mult: profile.payoutMult.toFixed(2) })}</span><strong>x${profile.payoutMult.toFixed(2)}</strong></div>
              ${heatStatHtml}
            </div>
            <div class="${showRetry ? 'metric-grid-2' : ''}" style="width:100%;margin-top:var(--sp-1)">
              ${showRetry ? `<button type="button" class="btn btn-ghost tactile" id="race-retry-btn">${t(lang, 'assets.race.retryBtn')}</button>` : ''}
              <button type="button" class="btn btn-primary tactile" style="width:100%" id="race-collect-btn">${t(lang, 'assets.race.collectBtn')}</button>
            </div>
          </div>
        `;
        summaryEl.querySelector('#race-collect-btn')?.addEventListener('click', () => {
          playTap();
          this.close();
        });
        summaryEl.querySelector('#race-retry-btn')?.addEventListener('click', () => {
          playTap();
          if (this.onReplayRequest) {
            this.onReplayRequest(track.id, vehicleItem?.id || null, mode);
          } else {
            this.close();
          }
        });
      }
    };

    let lastTs = performance.now();
    const frame = (now) => {
      if (this.closed) return;
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;

      if (!finished) {
        timeLeft -= dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (nosTimer > 0) nosTimer = Math.max(0, nosTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        if (sirenCooldown > 0) sirenCooldown = Math.max(0, sirenCooldown - dt);

        const speedMult = (nosTimer > 0 ? 1.62 : 1.0) * (track.trafficSpeed || 1.0);
        roadOffset = (roadOffset + 260 * speedMult * dt) % 64;

        const targetLaneX = lane - 1;
        carX += (targetLaneX - carX) * Math.min(1, dt * 13 * profile.handling);

        spawnCooldown -= dt * speedMult;
        if (spawnCooldown <= 0) {
          spawnCooldown = 0.5 + Math.random() * 0.42;
          const l1 = Math.floor(Math.random() * 3);
          const isCop = mode === 'escape' ? Math.random() < 0.82 : Math.random() < 0.72;
          entities.push({ kind: isCop ? 'cop' : 'cone', lane: l1, y: -0.1, passedNearMiss: false });
          if (isCop && sirenCooldown <= 0) {
            sirenCooldown = 3.2;
            playPoliceSirenBlip();
          }
        }

        pickupCooldown -= dt * speedMult;
        if (pickupCooldown <= 0) {
          pickupCooldown = 0.68 + Math.random() * 0.55;
          const pLane = Math.floor(Math.random() * 3);
          const blocked = entities.some((en) => en.y < 0.25 && en.lane === pLane);
          if (!blocked) {
            const kind = Math.random() < 0.24 && nosEnergy < 90 ? 'nos' : 'cash';
            entities.push({ kind, lane: pLane, y: -0.1, passedNearMiss: false });
          }
        }

        for (let i = entities.length - 1; i >= 0; i--) {
          const en = entities[i];
          const entSpeed = en.kind === 'cop' ? 0.62 * speedMult : 0.52 * speedMult;
          en.y += entSpeed * dt;

          const laneDiff = Math.abs((en.lane - 1) - carX);
          if ((en.kind === 'cop' || en.kind === 'cone') && !en.passedNearMiss && en.y > 0.72 && en.y < 0.9) {
            if (laneDiff > 0.65 && laneDiff < 1.35) {
              en.passedNearMiss = true;
              nearMisses++;
              nosEnergy = Math.min(100, nosEnergy + 28);
              spawnPopup('NEAR MISS!', '#fbbf24');
            }
          }

          if (laneDiff < 0.42 && Math.abs(en.y - 0.82) < 0.085) {
            if (en.kind === 'cash') {
              const val = Math.round(track.cashPickupUnitCents * (nosTimer > 0 ? 2 : 1));
              cashPickedCents += val;
              playCoinChime();
              hapticLight();
              spawnPopup(`+${formatMoney(val, lang, { compact: true })}`, '#2ee59d');
              entities.splice(i, 1);
              continue;
            } else if (en.kind === 'nos') {
              nosEnergy = Math.min(100, nosEnergy + 48);
              playTap();
              hapticLight();
              spawnPopup('+NOS', '#00e5c3');
              entities.splice(i, 1);
              continue;
            } else if (nosTimer > 0) {
              entities.splice(i, 1);
              continue;
            } else if (invulnTimer <= 0) {
              shields--;
              invulnTimer = 1.1;
              shakeTimer = 0.3;
              playCrashHit();
              hapticHeavy();
              renderShields();
              entities.splice(i, 1);
              if (shields <= 0) endRun(false);
              continue;
            }
          }

          if (en.y > 1.12) entities.splice(i, 1);
        }

        if (!finished && timeLeft <= 0) endRun(true);
        updateHud();
      }

      if (ctx2d) {
        const { w, h } = getSize();
        const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 10 : 0;
        ctx2d.save();
        ctx2d.fillStyle = biome.sky;
        ctx2d.fillRect(0, 0, w, h);

        const horizonY = h * 0.22;
        const sunGrad = ctx2d.createRadialGradient(w / 2, horizonY, 4, w / 2, horizonY, w * 0.38);
        sunGrad.addColorStop(0, biome.sunColor);
        sunGrad.addColorStop(1, 'transparent');
        ctx2d.fillStyle = sunGrad;
        ctx2d.fillRect(0, 0, w, horizonY + 40);

        const roadTopW = w * 0.28;
        const roadBotW = w * 0.88;
        const roadLeftTop = (w - roadTopW) / 2 + shakeX;
        const roadLeftBot = (w - roadBotW) / 2 + shakeX;

        ctx2d.beginPath();
        ctx2d.moveTo(roadLeftTop, horizonY);
        ctx2d.lineTo(roadLeftTop + roadTopW, horizonY);
        ctx2d.lineTo(roadLeftBot + roadBotW, h);
        ctx2d.lineTo(roadLeftBot, h);
        ctx2d.closePath();
        ctx2d.fillStyle = biome.roadBase;
        ctx2d.fill();

        ctx2d.lineWidth = 3;
        ctx2d.strokeStyle = biome.railLeft;
        ctx2d.beginPath();
        ctx2d.moveTo(roadLeftTop, horizonY);
        ctx2d.lineTo(roadLeftBot, h);
        ctx2d.stroke();

        ctx2d.strokeStyle = biome.railRight;
        ctx2d.beginPath();
        ctx2d.moveTo(roadLeftTop + roadTopW, horizonY);
        ctx2d.lineTo(roadLeftBot + roadBotW, h);
        ctx2d.stroke();

        ctx2d.strokeStyle = 'rgba(248, 250, 252, 0.32)';
        ctx2d.setLineDash([18, 18]);
        ctx2d.lineDashOffset = -roadOffset;
        for (const frac of [1 / 3, 2 / 3]) {
          ctx2d.beginPath();
          ctx2d.moveTo(roadLeftTop + roadTopW * frac, horizonY);
          ctx2d.lineTo(roadLeftBot + roadBotW * frac, h);
          ctx2d.stroke();
        }
        ctx2d.setLineDash([]);

        const project = (laneNorm, yNorm) => {
          const t = Math.max(0, Math.min(1.2, yNorm));
          const py = horizonY + (h - horizonY) * t;
          const rw = roadTopW + (roadBotW - roadTopW) * t;
          const px = w / 2 + shakeX + (laneNorm * rw) / 3;
          const scale = 0.35 + 0.85 * t;
          return { px, py, scale };
        };

        for (const en of entities) {
          if (en.y < 0) continue;
          const { px, py, scale } = project(en.lane - 1, en.y);
          const ew = 44 * scale;
          const eh = 34 * scale;
          if (en.kind === 'cash') {
            ctx2d.fillStyle = '#2ee59d';
            ctx2d.beginPath();
            ctx2d.arc(px, py, 14 * scale, 0, Math.PI * 2);
            ctx2d.fill();
            ctx2d.fillStyle = '#062c22';
            ctx2d.font = `bold ${Math.max(10, Math.round(14 * scale))}px sans-serif`;
            ctx2d.textAlign = 'center';
            ctx2d.textBaseline = 'middle';
            ctx2d.fillText('$', px, py);
          } else if (en.kind === 'nos') {
            ctx2d.fillStyle = '#00e5c3';
            ctx2d.fillRect(px - 9 * scale, py - 15 * scale, 18 * scale, 30 * scale);
          } else if (en.kind === 'cone') {
            ctx2d.fillStyle = '#fb923c';
            ctx2d.beginPath();
            ctx2d.moveTo(px, py - 18 * scale);
            ctx2d.lineTo(px + 14 * scale, py + 12 * scale);
            ctx2d.lineTo(px - 14 * scale, py + 12 * scale);
            ctx2d.closePath();
            ctx2d.fill();
          } else {
            ctx2d.fillStyle = '#0f172a';
            ctx2d.fillRect(px - ew / 2, py - eh / 2, ew, eh);
            ctx2d.fillStyle = '#f8fafc';
            ctx2d.fillRect(px - ew * 0.36, py - eh * 0.36, ew * 0.72, eh * 0.38);
            const flash = Math.floor(now / 120) % 2 === 0;
            ctx2d.fillStyle = flash ? '#ef4444' : '#3b82f6';
            ctx2d.fillRect(px - ew * 0.32, py - eh * 0.54, ew * 0.28, eh * 0.14);
            ctx2d.fillStyle = flash ? '#3b82f6' : '#ef4444';
            ctx2d.fillRect(px + ew * 0.04, py - eh * 0.54, ew * 0.28, eh * 0.14);
          }
        }

        if (!(invulnTimer > 0 && Math.floor(now / 70) % 2 === 0)) {
          const { px, py } = project(carX, 0.82);
          const [c1, c2] = profile.colors || ['#ff4d8d', '#00e5c3'];
          if (profile.underglow || nosTimer > 0) {
            ctx2d.fillStyle = nosTimer > 0 ? 'rgba(0,229,195,0.45)' : `${profile.underglow}66`;
            ctx2d.beginPath();
            ctx2d.ellipse(px, py + 10, 36, 16, 0, 0, Math.PI * 2);
            ctx2d.fill();
          }
          ctx2d.fillStyle = c1;
          ctx2d.fillRect(px - 26, py - 24, 52, 44);
          ctx2d.fillStyle = c2;
          ctx2d.fillRect(px - 20, py - 20, 40, 12);
          ctx2d.fillStyle = '#0b1020';
          ctx2d.fillRect(px - 17, py - 8, 34, 16);
          ctx2d.fillStyle = '#ff3b5c';
          ctx2d.fillRect(px - 22, py + 14, 14, 5);
          ctx2d.fillRect(px + 8, py + 14, 14, 5);
        }
        ctx2d.restore();
      }

      if (!finished) {
        this.rafId = requestAnimationFrame(frame);
      }
    };

    this.rafId = requestAnimationFrame(frame);
  }

  close() {
    this.closed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.softTimer !== null) {
      clearTimeout(this.softTimer);
      this.softTimer = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.scene) {
      disposeGroup(this.scene);
      this.scene = null;
    }
    if (this.asphaltTex) {
      this.asphaltTex.dispose();
      this.asphaltTex = null;
    }
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    if (this.pmrem) {
      this.pmrem.dispose();
      this.pmrem = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
