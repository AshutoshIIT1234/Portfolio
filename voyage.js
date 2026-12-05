/* The voyage.
   A sheet of paper folds into a boat, the first rain makes a puddle, the puddle spills
   into a river, and the river runs past four ports to the sea. Projects are cargo the
   boat picks up on the way. Scroll position scrubs everything. Three.js, no build step. */

import * as THREE from 'three';
import { sound } from './voyage-audio.js';

const root = document.documentElement;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const span = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (t) => t * t * (3 - 2 * t);
const backOut = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const rand = (a, b) => a + Math.random() * (b - a);

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* Smooth interpolation through points that never overshoots (monotone cubic). */
function monotone(xs, ys) {
  const n = xs.length;
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 / h) * a * d[i];
      m[i + 1] = (3 / h) * b * d[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return ys[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t)
      + ys[i + 1] * (-2 * t3 + 3 * t2) + m[i + 1] * h * (t3 - t2);
  };
}

/* ───────────── The route ─────────────
   Scroll is measured in screens. The opening (fold, boat, first rain) takes OPEN screens;
   after that each stop gets a stretch of scroll. `d` is distance downstream. */

const OPEN = 6.6;
const SEA = 174;        // where the banks open out
const RAPIDS = 130;

const STOPS = [
  { id: 'iit', kind: 'port', d: 24, bank: -1, card: 1, tag: 'Port 01', name: 'IIT Patna' },
  { id: 'first', kind: 'cargo', d: 43, card: -1, tag: 'Cargo 01', name: 'Learning by building' },
  { id: 'nextute', kind: 'port', d: 62, bank: -1, card: 1, tag: 'Port 02', name: 'Nextute' },
  { id: 'tracketask', kind: 'cargo', d: 77, card: -1, tag: 'Cargo 02', name: 'Tracketask' },
  { id: 'bharat', kind: 'cargo', d: 90, card: 1, tag: 'Cargo 03', name: 'Built for Bharat' },
  { id: 'vasudev', kind: 'port', d: 104, bank: 1, card: -1, tag: 'Port 03', name: 'Vasudev AI' },
  { id: 'learnivo', kind: 'cargo', d: 117, card: 1, tag: 'Cargo 04', name: 'Learnivo AI' },
  { id: 'rapids', kind: 'rapids', d: RAPIDS, card: -1, tag: 'Rapids', name: 'Hackathons', reach: 3.4 },
  { id: 'proctor', kind: 'cargo', d: 143, card: 1, tag: 'Cargo 05', name: 'Medication Proctor' },
  { id: 'upstream', kind: 'cargo', d: 154, card: -1, tag: 'Cargo 06', name: 'Tools and upstream' },
  { id: 'mondee', kind: 'port', d: 168, bank: 1, card: -1, tag: 'Port 04', name: 'Mondee', wide: 1.25 },
  { id: 'sea', kind: 'sea', d: 192, card: 1, tag: 'Open water', name: 'The manifest' },
  { id: 'hello', kind: 'end', d: 210, card: -1, tag: 'Open water', name: 'Say hello', dwell: 1.1 },
];

{
  let cursor = 0.5;
  for (const stop of STOPS) {
    stop.v0 = cursor;
    stop.v1 = cursor + (stop.dwell || 0.8);
    cursor = stop.v1 + 0.36;
  }
}
const VOYAGE = STOPS[STOPS.length - 1].v1 + 0.05;
const TOTAL = OPEN + VOYAGE;

/* Distance downstream for a given point in the voyage: slow past each stop, quicker between. */
const distanceAt = (() => {
  const vs = [-0.462, 0];
  const ds = [0, 1.4];
  for (const stop of STOPS) {
    const r = stop.reach || 1.3;
    vs.push(stop.v0, stop.v1);
    ds.push(stop.d - r, stop.d + r);
  }
  return monotone(vs, ds);
})();

/* The river's centre line and width. The same formulas live in the ground shader. */
const riverCentre = (z) => -(1.7 * Math.sin(z * 0.21) + 0.55 * (Math.sin(z * 0.52 + 1.3) - Math.sin(1.3)));
const riverSlope = (z) => -(1.7 * 0.21 * Math.cos(z * 0.21) + 0.55 * 0.52 * Math.cos(z * 0.52 + 1.3));
const riverWidth = (z) => 1.05 + 0.22 * Math.sin(z * 0.37 + 0.6) + 0.012 * Math.abs(z)
  + Math.pow(Math.max(0, (-z - SEA) / 9), 2.2);

/* At a port the boat leaves mid-stream and pulls in beside the dock. */
const BERTH_GAP = 1.3;   // from the bank to the middle of the boat, measured square to the bank
const BERTHS = STOPS.filter((s) => s.kind === 'port').map((s) => ({
  d: s.d,
  x: s.bank * (riverWidth(-s.d) - BERTH_GAP * Math.hypot(1, riverSlope(-s.d))),
}));
function berth(dist) {
  let x = 0;
  for (const b of BERTHS) {
    const t = (dist - b.d) / 9;
    if (t > -1 && t < 1) x += b.x * (1 - t * t) * (1 - t * t);
  }
  return x;
}

function boot() {
  const canvas = $('#scene');
  const stage = $('#stage');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  $('#track').style.height = `${((TOTAL + 1) * 100).toFixed(0)}vh`;

  const PAPER = new THREE.Color('#f3f0e8');
  const WET = new THREE.Color('#dde4e2');
  const DUSK = new THREE.Color('#f8dcc0');
  const INK = new THREE.Color('#15140f');
  const ACCENT = new THREE.Color('#e2401b');
  const SHEET = '#fffdf7';
  const WATER_DAY = new THREE.Color('#a9cdd2');
  const WATER_DUSK = new THREE.Color('#9fc4c4');
  const DEEP_DAY = new THREE.Color('#6da3ae');
  const DEEP_DUSK = new THREE.Color('#4d8d9c');
  const FOG_NEAR = 16;
  const FOG_FAR = 58;

  const bg = PAPER.clone();
  const scene = new THREE.Scene();
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, FOG_NEAR, FOG_FAR);

  const FOV = 35;
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 900);

  // Warm bounce light from below keeps the undersides of the folds from going grey.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cdb6, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.position.set(0.4, 0.9, 1.0);
  scene.add(sun);

  /* ───────────── The sheet ─────────────
     A grid of small cells. Diagonals are oriented per quadrant so every crease of the
     boat pattern runs along mesh edges and each fold is a clean rigid rotation. */

  const SHEET_W = 2.0;
  const SHEET_H = 2.8;
  const NX = 40;
  const NY = 56;
  const CELL = 0.05;
  const VX = NX + 1;
  const VY = NY + 1;
  const COUNT = VX * VY;
  const HALF = 20;   // column of the vertical centre line
  const MID = 28;    // row of the first crease (y = 1.4)
  const BRIM = 8;    // row of the brim crease (y = 0.4)
  const EPS = 0.004; // gap between stacked layers
  const EPS_BOAT = 0.0015;

  const MAIN = 0;
  const FLAP_R = 1;
  const FLAP_L = 2;
  const STRIP = 3;

  const idx = (i, j) => j * VX + i;

  const flat = new Float32Array(COUNT * 2);
  const kind = new Uint8Array(COUNT);
  const upper = new Uint8Array(COUNT);
  const lift = new Uint8Array(COUNT);
  const shade = new Float32Array(COUNT);   // 1 on the strips that become the hull
  const hat = new Float32Array(COUNT * 3);
  const boat = new Float32Array(COUNT * 3);
  const positions = new Float32Array(COUNT * 3);
  const uvs = new Float32Array(COUNT * 2);

  for (let j = 0; j < VY; j++) {
    for (let i = 0; i < VX; i++) {
      const k = idx(i, j);
      flat[k * 2] = (i - HALF) * CELL;
      flat[k * 2 + 1] = j * CELL;
      uvs[k * 2] = i / NX;
      uvs[k * 2 + 1] = j / NY;
      const isUpper = j > MID;
      const fj = isUpper ? NY - j : j;   // row once the sheet is folded in half
      const xi = i - HALF;
      upper[k] = isUpper ? 1 : 0;
      shade[k] = fj <= BRIM ? 1 : 0;
      kind[k] = fj < BRIM ? STRIP : xi + fj > MID ? FLAP_R : -xi + fj > MID ? FLAP_L : MAIN;
      // Crease vertices that ride up as a fold closes, so the outer layer wraps the
      // inner one instead of cutting through it.
      if (!isUpper && fj >= BRIM && (xi + fj === MID || -xi + fj === MID)) lift[k] = 2;
      else if (isUpper && fj === BRIM) lift[k] = 3;
    }
  }

  const S2 = Math.SQRT1_2;

  /* Position of vertex k after folds a1, a2, a3 (each 0 to 1), written to out[o..o+2].
     Fold 1: top half comes down over the bottom half.
     Fold 2: both top corners come down to the centre line.
     Fold 3: the two bottom strips fold up, one to the front and one to the back. */
  function fold(k, a1, a2, a3, out, o) {
    let x = flat[k * 2];
    let y = flat[k * 2 + 1];
    let z = 0;
    const isUpper = upper[k] === 1;

    if (isUpper && a1 > 0) {
      const t = a1 * Math.PI;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const az = 0.5 * EPS;
      const dy = y - 1.4;
      const dz = z - az;
      y = 1.4 + dy * c - dz * s;
      z = az + dy * s + dz * c;
    }

    const kd = kind[k];
    if ((kd === FLAP_R || kd === FLAP_L) && a2 > 0) {
      const kx = S2;
      const ky = kd === FLAP_R ? -S2 : S2;
      const t = a2 * Math.PI;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const az = 1.5 * EPS;
      const vx = x;
      const vy = y - 1.4;
      const vz = z - az;
      const dot = kx * vx + ky * vy;
      const cx = ky * vz;
      const cy = -kx * vz;
      const cz = kx * vy - ky * vx;
      x = vx * c + cx * s + kx * dot * (1 - c);
      y = 1.4 + vy * c + cy * s + ky * dot * (1 - c);
      z = az + vz * c + cz * s;
    } else if (kd === STRIP && a3 > 0) {
      const t = a3 * Math.PI;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const dy = y - 0.4;
      if (isUpper) {
        const az = 2.5 * EPS;
        const dz = z - az;
        y = 0.4 + dy * c + dz * s;
        z = az - dy * s + dz * c;
      } else {
        const az = -0.5 * EPS;
        const dz = z - az;
        y = 0.4 + dy * c - dz * s;
        z = az + dy * s + dz * c;
      }
    }

    if (lift[k] === 2) z += 1.5 * EPS * a2;
    else if (lift[k] === 3) z += 2.5 * EPS * a3;

    out[o] = x;
    out[o + 1] = y;
    out[o + 2] = z;
  }

  /* The folded "hat", and the boat it opens into. */
  const LENGTH = 1.2;   // half length at the gunwale
  const KEEL = 0.74;    // keel length as a share of the gunwale
  const HULL = 0.5;     // hull height at bow and stern
  const SAG = 0.66;     // hull height amidships, as a share of HULL
  const BEAM = 0.36;    // half width amidships
  const PEAK = 0.66;    // height of the sail

  for (let k = 0; k < COUNT; k++) {
    fold(k, 1, 1, 1, hat, k * 3);
    const u = clamp(hat[k * 3], -1, 1);
    const au = Math.abs(u);
    const v = clamp(hat[k * 3 + 1] - 0.4, 0, 1);
    const isUpper = upper[k] === 1;
    let layer;
    let X;
    let Y;
    let Z;
    if (kind[k] === STRIP) {
      const t = v / 0.4;
      const side = isUpper ? 1 : -1;
      layer = isUpper ? 4 : -1;
      X = u * LENGTH * (KEEL + (1 - KEEL) * t);
      Y = HULL * t * (SAG + (1 - SAG) * Math.pow(au, 1.4));
      Z = side * BEAM * Math.pow(1 - au, 0.85) * t;
    } else {
      layer = kind[k] === MAIN ? (isUpper ? 1 : 0) : isUpper ? 2 : 3;
      X = u * LENGTH * KEEL;
      Y = v * PEAK;
      Z = 0;
    }
    if (lift[k] === 2) layer = 1.5;
    else if (lift[k] === 3) layer = 3.5;
    boat[k * 3] = X;
    boat[k * 3 + 1] = Y + 0.4;
    boat[k * 3 + 2] = Z + EPS_BOAT * layer;
  }

  const triangles = [];
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const a = idx(i, j);
      const b = idx(i + 1, j);
      const c = idx(i + 1, j + 1);
      const d = idx(i, j + 1);
      const rising = (i + 0.5 - HALF) * (j + 0.5 - MID) > 0;
      if (rising) triangles.push(a, b, c, a, c, d);
      else triangles.push(a, b, d, b, c, d);
    }
  }

  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);

  const paperGeo = new THREE.BufferGeometry();
  paperGeo.setAttribute('position', posAttr);
  paperGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  paperGeo.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  paperGeo.setIndex(new THREE.BufferAttribute(new Uint16Array(triangles), 1));

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = 4;
  sheetCanvas.height = 4;
  const sheetTex = new THREE.CanvasTexture(sheetCanvas);
  sheetTex.colorSpace = THREE.SRGBColorSpace;
  sheetTex.wrapS = THREE.ClampToEdgeWrapping;
  sheetTex.wrapT = THREE.ClampToEdgeWrapping;
  sheetTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  // No polygon offset on the sheet: its slope-scaled part reorders layers that meet at
  // different angles (the hull wall against the sail, along the keel). The ink lines
  // are pulled towards the camera instead.
  const faceMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: sheetTex, flatShading: true, side: THREE.FrontSide });
  const backMat = new THREE.MeshLambertMaterial({ color: ACCENT, flatShading: true, side: THREE.BackSide });
  // Once it is a boat, the inside of the hull sits a shade darker than the sail,
  // so the two read apart from any angle.
  const hullShade = { value: 0 };
  backMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHull = hullShade;
    shader.vertexShader = 'attribute float shade;\nvarying float vShade;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n\tvShade = shade;',
    );
    shader.fragmentShader = 'uniform float uHull;\nvarying float vShade;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n\tdiffuseColor.rgb *= 1.0 - 0.24 * uHull * vShade;',
    );
  };

  const nudgeAmount = { value: 0.00004 };
  const nudge = (shader) => {
    shader.uniforms.uNudge = nudgeAmount;
    shader.vertexShader = 'uniform float uNudge;' + String.fromCharCode(10) + shader.vertexShader.replace(
      '#include <fog_vertex>',
      '#include <fog_vertex>\n\tgl_Position.z -= uNudge * gl_Position.w;',
    );
  };

  const paper = new THREE.Group();
  paper.rotation.order = 'YXZ';
  scene.add(paper);

  for (const mat of [faceMat, backMat]) {
    const mesh = new THREE.Mesh(paperGeo, mat);
    mesh.frustumCulled = false;
    paper.add(mesh);
  }

  /* The hull rides a little below the waterline, so without help the water surface would
     show inside the boat along the keel. An unseen lid across the hull, half way up its
     walls, marks those pixels in the stencil buffer and the water skips them. */
  const lidRow = BRIM / 2;
  const lidPos = [];
  const lidIndex = [];
  for (let i = 0; i < VX; i++) {
    for (const k of [idx(i, lidRow), idx(i, NY - lidRow)]) lidPos.push(boat[k * 3], boat[k * 3 + 1], boat[k * 3 + 2]);
    if (i < NX) lidIndex.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const lidGeo = new THREE.BufferGeometry();
  lidGeo.setAttribute('position', new THREE.Float32BufferAttribute(lidPos, 3));
  lidGeo.setIndex(lidIndex);
  const lid = new THREE.Mesh(lidGeo, new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  }));
  lid.renderOrder = 1;
  lid.frustumCulled = false;
  lid.visible = false;
  paper.add(lid);

  /* Ink lines along the sheet edge and each crease, sharing the sheet's vertices. */
  function inkLines(pairs) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(pairs), 1));
    const mat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 1, depthWrite: false });
    mat.onBeforeCompile = nudge;
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    paper.add(lines);
    return mat;
  }

  const edgePairs = [];
  const crease1 = [];
  const crease2 = [];
  const crease3 = [];
  for (let i = 0; i < NX; i++) {
    edgePairs.push(idx(i, 0), idx(i + 1, 0), idx(i, NY), idx(i + 1, NY));
    crease1.push(idx(i, MID), idx(i + 1, MID));
    crease3.push(idx(i, BRIM), idx(i + 1, BRIM), idx(i, NY - BRIM), idx(i + 1, NY - BRIM));
  }
  for (let j = 0; j < NY; j++) {
    edgePairs.push(idx(0, j), idx(0, j + 1), idx(NX, j), idx(NX, j + 1));
  }
  for (let k = -HALF; k < HALF; k++) {
    crease2.push(idx(HALF + k, MID + k), idx(HALF + k + 1, MID + k + 1));
    crease2.push(idx(HALF + k, MID - k), idx(HALF + k + 1, MID - k - 1));
  }

  inkLines(edgePairs);
  const creaseMat1 = inkLines(crease1);
  const creaseMat2 = inkLines(crease2);
  const creaseMat3 = inkLines(crease3);

  let foldKey = '';
  function setPaper(a1, a2, a3, m) {
    const key = a1.toFixed(4) + a2.toFixed(4) + a3.toFixed(4) + m.toFixed(4);
    if (key === foldKey) return;
    foldKey = key;
    if (m > 0) {
      for (let i = 0; i < positions.length; i++) positions[i] = hat[i] + (boat[i] - hat[i]) * m;
    } else {
      for (let k = 0; k < COUNT; k++) fold(k, a1, a2, a3, positions, k * 3);
    }
    posAttr.needsUpdate = true;
  }

  /* The words on the sheet. Drawn to a canvas sized to what the first screen shows,
     so the type is sharp while the page fills the viewport. */
  let aspect = 1;

  function drawSheet(d0) {
    const visH = 2 * d0 * TAN;
    const visW = visH * aspect;
    const rw = Math.min(SHEET_W, visW * 1.06);
    const rh = Math.min(SHEET_H, visH * 1.06);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cap = Math.min(4096, renderer.capabilities.maxTextureSize);
    const ppu = Math.min((window.innerHeight * dpr) / visH, cap / Math.max(rw, rh));
    const tw = Math.max(2, Math.round(rw * ppu));
    const th = Math.max(2, Math.round(rh * ppu));
    if (sheetCanvas.width !== tw || sheetCanvas.height !== th) {
      sheetCanvas.width = tw;
      sheetCanvas.height = th;
      sheetTex.dispose();
    }

    const g = sheetCanvas.getContext('2d');
    g.fillStyle = SHEET;
    g.fillRect(0, 0, tw, th);

    const sans = (s) => `700 ${s}px "Bricolage Grotesque", system-ui, sans-serif`;
    const serif = (s) => `italic 400 ${s * 1.1}px "Instrument Serif", Georgia, serif`;
    const lines = [
      { text: 'Every product', font: sans, color: '#15140f', track: -0.045 },
      { text: 'starts as a', font: sans, color: '#15140f', track: -0.045 },
      { text: 'blank page.', font: serif, color: '#e2401b', track: -0.02 },
    ];
    const setFont = (line, size) => {
      g.font = line.font(size);
      if ('letterSpacing' in g) g.letterSpacing = `${(line.track * size).toFixed(2)}px`;
    };
    const widest = (size) => Math.max(...lines.map((line) => {
      setFont(line, size);
      return g.measureText(line.text).width;
    }));

    const LEADING = 0.95;
    const boxW = Math.min(visW, SHEET_W) * (aspect < 1 ? 0.86 : 0.8) * ppu;
    const boxH = Math.min(visH, SHEET_H) * 0.54 * ppu;
    const size = Math.floor(Math.min((boxW / widest(100)) * 100, boxH / (lines.length * LEADING)));

    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    let y = th / 2 - (lines.length * LEADING * size) / 2 + size * 0.78;
    for (const line of lines) {
      setFont(line, size);
      g.fillStyle = line.color;
      g.fillText(line.text, tw / 2, y);
      y += LEADING * size;
    }

    sheetTex.repeat.set(SHEET_W / rw, SHEET_H / rh);
    sheetTex.offset.set((rw / 2 - SHEET_W / 2) / rw, (rh / 2 - SHEET_H / 2) / rh);
    sheetTex.needsUpdate = true;
  }

  /* ───────────── Ground: paper land, a puddle, a river, the sea ───────────── */

  const U = {
    uLand: { value: bg },
    uWater: { value: WATER_DAY.clone() },
    uDeep: { value: DEEP_DAY.clone() },
    uInk: { value: INK },
    uGlow: { value: new THREE.Color('#ff8455') },
    uTime: { value: 0 },
    uPuddle: { value: 0 },
    uReach: { value: 0 },
    uMap: { value: 0 },
    uRain: { value: 0 },
    uSplash: { value: 0 },
    uLanded: { value: 0 },
    uShadow: { value: 0 },
    uOrigin: { value: new THREE.Vector2(0, 0) },
    uBoat: { value: new THREE.Vector3(0, 0, 0) },
    uRapids: { value: new THREE.Vector2(-RAPIDS, 9) },
    uSun: { value: new THREE.Vector3(0, -200, 0) },
    uFog: { value: new THREE.Vector2(FOG_NEAR, FOG_FAR) },
  };

  const groundMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform vec3 uLand;
      uniform vec3 uWater;
      uniform vec3 uDeep;
      uniform vec3 uInk;
      uniform vec3 uGlow;
      uniform float uTime;
      uniform float uPuddle;
      uniform float uReach;
      uniform float uMap;
      uniform float uRain;
      uniform float uSplash;
      uniform float uLanded;
      uniform float uShadow;
      uniform vec2 uOrigin;
      uniform vec3 uBoat;
      uniform vec2 uRapids;
      uniform vec3 uSun;
      uniform vec2 uFog;
      varying vec3 vWorld;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      vec2 hash2(vec2 p) {
        float n = hash(p);
        return vec2(n, hash(p + n + 17.17));
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }
      // A thin line wherever v crosses a half-integer, fading out where it gets too dense.
      float contour(float v) {
        float fw = fwidth(v);
        return (1.0 - smoothstep(0.0, fw * 1.4 + 0.0001, abs(fract(v) - 0.5)))
             * (1.0 - smoothstep(0.25, 0.6, fw));
      }

      float riverCentre(float z) {
        return -(1.7 * sin(z * 0.21) + 0.55 * (sin(z * 0.52 + 1.3) - sin(1.3)));
      }
      float riverSlope(float z) {
        return -(1.7 * 0.21 * cos(z * 0.21) + 0.55 * 0.52 * cos(z * 0.52 + 1.3));
      }
      float riverWidth(float z) {
        return 1.05 + 0.22 * sin(z * 0.37 + 0.6) + 0.012 * abs(z)
             + pow(max(0.0, (-z - ${SEA.toFixed(1)}) / 9.0), 2.2);
      }

      // Raindrop rings: each grid cell owns one drop that expands and fades on a loop.
      float rings(vec2 p, float t) {
        float acc = 0.0;
        for (int l = 0; l < 2; l++) {
          float fl = float(l);
          vec2 q = p * (1.15 + fl * 0.7) + fl * 13.7;
          vec2 cell = floor(q);
          vec2 f = fract(q);
          for (int i = -1; i <= 1; i++) {
            for (int j = -1; j <= 1; j++) {
              vec2 o = vec2(float(i), float(j));
              vec2 h = hash2(cell + o);
              float ph = fract(t * (0.55 + 0.3 * h.y) + h.x * 9.0);
              float d = length(o + 0.15 + 0.7 * h - f);
              float w = 0.012 + 0.014 * ph;
              acc += (1.0 - ph) * (1.0 - ph) * (1.0 - smoothstep(w * 0.4, w, abs(d - ph * 0.5)));
            }
          }
        }
        return acc;
      }

      void main() {
        vec2 p = vWorld.xz;

        // Puddle around the spot where the boat is set down.
        vec2 q0 = p - uOrigin;
        float ang = atan(q0.y, q0.x);
        float wob = 1.0 + 0.10 * sin(ang * 3.0 + 1.0) + 0.06 * sin(ang * 5.0 - 2.0) + 0.04 * sin(ang * 9.0 + 0.5);
        float sdP = length(q0) - uPuddle * 2.5 * wob + (1.0 - smoothstep(0.0, 0.02, uPuddle)) * 10.0;

        // River: a meandering channel that grows downstream (towards -z) and ends in the sea.
        float zEnd = -uReach;
        float tip = smoothstep(zEnd, zEnd + 5.0, p.y);
        float head = 1.0 - smoothstep(-1.0, 1.6, p.y);
        float wr = riverWidth(p.y) * tip * head * smoothstep(0.0, 1.0, uReach);
        float slope = riverSlope(p.y);
        float sdR = (abs(p.x - riverCentre(p.y)) - wr) / sqrt(1.0 + slope * slope)
                  + (1.0 - smoothstep(0.0, 0.06, wr)) * 10.0;

        float sd = smin(sdP, sdR, 0.6);
        float aa = max(fwidth(sd), 0.0001);
        float water = 1.0 - smoothstep(-aa, aa, sd);
        float hw = max(0.007, aa * 0.75);
        float shore = 1.0 - smoothstep(hw, hw + aa, abs(sd));

        // Water: two tones and drifting ink contour lines.
        float depth = smoothstep(0.0, -1.3, sd);
        vec3 wcol = mix(uWater, uDeep, depth * 0.55);
        float n = noise(p * vec2(0.55, 1.9) + vec2(uTime * 0.06, uTime * 0.24))
                + 0.5 * noise(p * vec2(1.3, 3.1) + vec2(-uTime * 0.05, uTime * 0.33));
        float dcam = distance(vWorld, cameraPosition);
        float detail = 1.0 - smoothstep(40.0, 110.0, dcam);   // far away, fine lines only shimmer
        wcol = mix(wcol, uInk, contour(n * 4.0) * 0.13 * detail);

        // Rain rings.
        if (uRain > 0.001) {
          wcol = mix(wcol, uInk, clamp(rings(p, uTime), 0.0, 1.0) * 0.42 * uRain);
        }

        // Rapids: streaks of white water.
        float rz = 1.0 - smoothstep(uRapids.y * 0.55, uRapids.y, abs(p.y - uRapids.x));
        if (rz > 0.001) {
          float st = noise(vec2(p.x * 4.5, p.y * 0.7 + uTime * 2.4)) * 0.65
                   + noise(vec2(p.x * 9.0, p.y * 1.6 + uTime * 3.4)) * 0.35;
          wcol = mix(wcol, vec3(1.0), smoothstep(0.56, 0.78, st) * rz * 0.85);
        }

        // Low sun on open water: a broken path of light towards the camera.
        if (uSun.z > 0.001) {
          float tt = clamp((cameraPosition.z - p.y) / max(cameraPosition.z - uSun.y, 1.0), 0.0, 1.0);
          float xg = mix(cameraPosition.x, uSun.x, tt);
          float band = 1.0 - smoothstep(0.4 + tt * 7.0, 1.3 + tt * 12.0, abs(p.x - xg));
          float dash = smoothstep(0.5, 0.58, noise(vec2(p.x * 1.5, p.y * 5.0 + uTime * 0.8)));
          wcol = mix(wcol, uGlow, band * dash * 0.7 * uSun.z);
        }

        // The boat: wake rings, the splash of setting it down, and its shadow.
        vec2 qb = p - uBoat.xy;
        float cs = cos(uBoat.z);
        float sn = sin(uBoat.z);
        vec2 lb = vec2(cs * qb.x - sn * qb.y, sn * qb.x + cs * qb.y);
        float de = length(vec2(lb.x * 0.6, lb.y));
        float gap = 0.5;
        float rr = abs(fract((de - uTime * 0.22) / gap) - 0.5) * gap;
        float aw = max(fwidth(de), 0.0001);
        float wake = (1.0 - smoothstep(0.006, 0.006 + aw * 1.5, rr))
                   * smoothstep(0.5, 0.75, de) * (1.0 - smoothstep(0.9, 2.1, de));
        wcol = mix(wcol, uInk, wake * 0.34 * uLanded);

        float sr = uSplash * 2.6;
        float splash = (1.0 - smoothstep(0.012, 0.012 + aw * 1.5, abs(de - sr)))
                     * (1.0 - uSplash) * step(0.001, uSplash);
        wcol = mix(wcol, uInk, splash * 0.6);

        // Land: a touch darker where the water has soaked in, with faint map contours.
        vec3 land = mix(uLand, uLand * 0.955, (1.0 - smoothstep(0.0, 0.55, sd)) * step(sd, 9.0));
        if (uMap > 0.001) {
          float ml = noise(p * 0.11) * 7.0 + noise(p * 0.33) * 1.1;
          land = mix(land, uInk, contour(ml) * 0.085 * uMap * detail * smoothstep(0.15, 1.1, sd));
        }

        vec3 col = mix(land, wcol, water);
        float sh = exp(-(lb.x * lb.x / 1.1 + lb.y * lb.y / 0.17) * 1.5);
        col = mix(col, col * 0.62, sh * uShadow);
        col = mix(col, uInk, shore * 0.85);

        float fog = smoothstep(uFog.x, uFog.y, dcam);
        col = mix(col, uLand, fog);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  // Drawn after the boat and its lid, and never where the lid marked the inside of the hull.
  groundMat.stencilWrite = true;
  groundMat.stencilRef = 1;
  groundMat.stencilFunc = THREE.NotEqualStencilFunc;

  const GROUND = 640;   // its far edge is the horizon once the fog lifts at sea
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND, GROUND), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.frustumCulled = false;
  ground.renderOrder = 2;
  scene.add(ground);

  /* ───────────── Rain ───────────── */

  const DROPS = 460;
  const SLANT = 0.16;
  const rainArr = new Float32Array(DROPS * 6);
  const drops = [];
  for (let i = 0; i < DROPS; i++) {
    drops.push({ x: rand(-11, 11), y: rand(0, 10), z: rand(-18, 8), v: rand(9, 14), l: rand(0.25, 0.5) });
  }
  const rainAttr = new THREE.BufferAttribute(rainArr, 3);
  rainAttr.setUsage(THREE.DynamicDrawUsage);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', rainAttr);
  const rainMat = new THREE.LineBasicMaterial({ color: '#40525a', transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  function stepRain(dt) {
    for (let i = 0; i < DROPS; i++) {
      const d = drops[i];
      d.y -= d.v * dt;
      d.x -= d.v * dt * SLANT;
      if (d.y < 0) {
        d.y += 10;
        d.x = rand(-11, 11);
        d.z = rand(-18, 8);
      }
      const o = i * 6;
      rainArr[o] = d.x;
      rainArr[o + 1] = d.y;
      rainArr[o + 2] = d.z;
      rainArr[o + 3] = d.x + d.l * SLANT;
      rainArr[o + 4] = d.y + d.l;
      rainArr[o + 5] = d.z;
    }
    rainAttr.needsUpdate = true;
  }
  stepRain(0);

  /* ───────────── Paper models: ports, cargo, scenery ───────────── */

  const paperMat = new THREE.MeshLambertMaterial({ color: SHEET, flatShading: true, ...offset });
  const accentMat = new THREE.MeshLambertMaterial({ color: ACCENT, flatShading: true, ...offset });
  const stoneMat = new THREE.MeshLambertMaterial({ color: '#cbc4b3', flatShading: true, ...offset });
  const wingMat = new THREE.MeshLambertMaterial({ color: SHEET, flatShading: true, side: THREE.DoubleSide, ...offset });
  const inkMat = new THREE.MeshBasicMaterial({ color: INK });
  const flagMat = new THREE.MeshBasicMaterial({ color: ACCENT, side: THREE.DoubleSide });
  const edgeMat = new THREE.LineBasicMaterial({ color: INK });

  // A paper solid with inked edges.
  function piece(parent, geo, mat, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
    parent.add(mesh);
    return mesh;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // A gable roof: ridge along x, base w by d, height h, sitting on y = 0.
  function prism(w, h, d) {
    const x = w / 2;
    const z = d / 2;
    const A = [-x, 0, -z];
    const B = [-x, 0, z];
    const C = [-x, h, 0];
    const D = [x, 0, -z];
    const E = [x, 0, z];
    const F = [x, h, 0];
    const tris = [A, B, C, D, F, E, B, E, F, B, F, C, A, C, F, A, F, D, A, D, E, A, E, B];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
    return geo;
  }

  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.56, -0.17, 0, 0, -0.34, 0]), 3));

  const BUILD = {
    // A college block: two wings, a taller centre, a pediment and a row of columns.
    iit(g) {
      piece(g, box(2.1, 0.55, 0.75), paperMat, 0, 0.275, 0);
      piece(g, box(0.75, 0.9, 0.9), paperMat, 0, 0.45, 0);
      piece(g, prism(0.9, 0.32, 0.95), accentMat, 0, 0.9, 0);
      piece(g, box(1.0, 0.08, 0.3), paperMat, 0, 0.04, 0.58);
      for (const x of [-0.82, -0.56, 0.56, 0.82]) piece(g, box(0.07, 0.42, 0.07), paperMat, x, 0.21, 0.43);
    },
    // A startup workshop: one shed with a bright roof and a lean-to.
    nextute(g) {
      piece(g, box(1.25, 0.6, 0.9), paperMat, 0, 0.3, 0);
      piece(g, prism(1.37, 0.32, 1.02), accentMat, 0, 0.6, 0);
      piece(g, box(0.6, 0.38, 0.6), paperMat, 0.94, 0.19, 0.12);
      piece(g, box(0.03, 0.62, 0.03), inkMat, -0.4, 1.05, 0);
    },
    // Something built from scratch: a lighthouse.
    vasudev(g) {
      piece(g, new THREE.CylinderGeometry(0.24, 0.37, 1.5, 6), paperMat, 0, 0.75, 0);
      piece(g, new THREE.CylinderGeometry(0.317, 0.343, 0.3, 6), accentMat, 0, 0.55, 0);
      piece(g, new THREE.CylinderGeometry(0.33, 0.33, 0.06, 6), paperMat, 0, 1.53, 0);
      piece(g, new THREE.CylinderGeometry(0.16, 0.16, 0.26, 6), paperMat, 0, 1.69, 0);
      piece(g, new THREE.ConeGeometry(0.25, 0.3, 6), accentMat, 0, 1.97, 0);
      piece(g, box(0.55, 0.32, 0.5), paperMat, 0.72, 0.16, 0.12);
    },
    // A travel company: a harbour with a control tower and a hangar.
    mondee(g) {
      piece(g, box(0.45, 1.5, 0.45), paperMat, -0.2, 0.75, 0);
      piece(g, box(0.8, 0.26, 0.8), accentMat, -0.2, 1.63, 0);
      piece(g, box(1.6, 0.5, 0.95), paperMat, 1.2, 0.25, 0.1);
      piece(g, prism(1.7, 0.28, 1.05), paperMat, 1.2, 0.5, 0.1);
      piece(g, box(0.9, 0.34, 0.7), paperMat, -1.25, 0.17, 0.2);
    },
  };

  const ports = STOPS.filter((s) => s.kind === 'port').map((stop) => {
    const z = -stop.d;
    const b = stop.bank;
    const turn = Math.atan(riverSlope(z));   // the bank is not square to the map; the port is square to the bank
    const across = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(b);   // from the water to this bank
    const berthX = riverCentre(z) + berth(stop.d);   // where the boat lies when it is here
    const group = new THREE.Group();
    group.position.set(berthX + across.x * BERTH_GAP, 0, z + across.z * BERTH_GAP);   // the water's edge, straight across from the boat
    group.rotation.y = turn;
    const inland = across.clone().multiplyScalar(2.5);

    piece(group, box(1.1, 0.07, 0.56), paperMat, -b * 0.27, 0.06, 0);       // dock, ending just short of the boat
    piece(group, box(0.035, 1.4, 0.035), inkMat, b * 0.45, 0.7, 0);         // flag pole
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(b * 0.45 + 0.018, 1.4, 0);
    group.add(flag);

    const landmark = new THREE.Group();
    landmark.position.set(b * 2.5, 0, 0);
    landmark.rotation.y = -b * 0.7;
    BUILD[stop.id](landmark);
    group.add(landmark);

    // A few small buildings around it, so the port reads as a place and not one building.
    const homes = [];
    for (let i = 0; i < 60 && homes.length < 6; i++) {
      const hx = b * rand(1.3, 6.2);
      const hz = rand(-4.6, 4.6);
      if (Math.abs(hx - b * 2.5) < 2.4 && Math.abs(hz) < 1.9) continue;   // the landmark's own ground
      if (Math.abs(hz) < 0.9 && Math.abs(hx) < 1.6) continue;              // the dock and its flag
      if (homes.some((h) => Math.hypot(h[0] - hx, h[1] - hz) < 0.95)) continue;
      homes.push([hx, hz]);
      const home = new THREE.Group();
      home.position.set(hx, 0, hz);
      home.rotation.y = rand(-0.5, 0.5);
      if (stop.id === 'mondee') {
        const h = rand(0.45, 1.05);   // a city: plain blocks of different heights
        piece(home, box(0.36, h, 0.36), paperMat, 0, h / 2, 0);
      } else {
        const k = rand(0.8, 1.2);
        piece(home, box(0.44 * k, 0.28 * k, 0.36 * k), paperMat, 0, 0.14 * k, 0);
        piece(home, prism(0.5 * k, 0.17 * k, 0.42 * k), Math.random() < 0.4 ? accentMat : paperMat, 0, 0.28 * k, 0);
      }
      group.add(home);
    }

    group.visible = false;
    scene.add(group);
    return {
      stop,
      group,
      centre: group.position.clone().add(inland),
      anchor: group.position.clone().add(inland).setY(stop.id === 'iit' || stop.id === 'nextute' ? 1.75 : 2.3),
      label: null,
    };
  });

  // A paper plane that circles the Mondee tower.
  const plane = new THREE.Group();
  plane.rotation.order = 'YXZ';
  {
    const N = [0, 0, -0.5];
    const L = [-0.32, 0.03, 0.32];
    const R = [0.32, 0.03, 0.32];
    const C = [0, 0, 0.32];
    const K = [0, -0.13, 0.32];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([N, L, C, N, C, R, N, C, K].flat()), 3));
    piece(plane, geo, wingMat);
  }
  plane.visible = false;
  scene.add(plane);
  const mondeePort = ports[ports.length - 1];

  /* Scenery on the banks. Real trees in three kinds that change as the river runs to the sea
     (conifers upstream, broad crowns in the middle, palms near the coast), bushes, reeds at the
     water's edge, and a soft shadow under each. All of it is merged into two meshes. */
  const shadowMat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  let trees;
  let shadows;
  {
    const pos = [];
    const col = [];
    const shadowPos = [];
    const plant = new THREE.Object3D();    // where the whole plant stands
    const part = new THREE.Object3D();     // one piece inside it
    const whole = new THREE.Matrix4();
    const tint = new THREE.Color();
    const v = new THREE.Vector3();

    const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1, true).toNonIndexed();
    const trunkGeo = new THREE.CylinderGeometry(0.72, 1, 1, 5, 1, true).toNonIndexed();
    const blobGeo = new THREE.IcosahedronGeometry(1, 0);
    const reedGeo = new THREE.ConeGeometry(1, 1, 3, 1, true).toNonIndexed();
    // A palm frond: a folded leaf that rises from the crown and droops at the tip.
    const frondGeo = new THREE.BufferGeometry();
    {
      const A = [0, 0, 0];
      const M = [0.22, 0.07, 0];
      const B = [0.46, -0.14, 0];
      const L = [0.2, 0.01, 0.085];
      const R = [0.2, 0.01, -0.085];
      frondGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([A, L, M, L, B, M, A, M, R, M, B, R].flat()), 3));
    }

    const BARK = new THREE.Color('#a8977d');
    const GREENS = ['#b4c4a2', '#c6d1b8', '#a5b897', '#d2d8bd'].map((c) => new THREE.Color(c));
    const pick = (list) => list[Math.floor(Math.random() * list.length)];

    // Adds one piece of the current plant.
    function put(geo, x, y, z, sx, sy, sz, colour, ry = 0, rz = 0, light = 0) {
      part.position.set(x, y, z);
      part.rotation.set(0, ry, rz);
      part.scale.set(sx, sy, sz);
      part.updateMatrix();
      whole.multiplyMatrices(plant.matrix, part.matrix);
      tint.copy(colour).offsetHSL(0, 0, light + rand(-0.025, 0.025));
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(whole);
        pos.push(v.x, v.y, v.z);
        col.push(tint.r, tint.g, tint.b);
      }
    }

    function conifer() {
      const green = pick(GREENS);
      put(trunkGeo, 0, 0.14, 0, 0.05, 0.28, 0.05, BARK);
      let y = 0.2;
      let r = 0.3;
      let h = 0.44;
      for (let i = 0; i < 3; i++) {
        put(coneGeo, 0, y + h / 2, 0, r, h, r, green, rand(0, 1), 0, (i - 2) * 0.03);
        y += h * 0.58;
        r *= 0.76;
        h *= 0.9;
      }
    }

    function broadleaf(inFlower) {
      const green = inFlower ? ACCENT : pick(GREENS);
      put(trunkGeo, 0, 0.2, 0, 0.055, 0.4, 0.055, BARK);
      put(blobGeo, 0, 0.62, 0, 0.3, 0.27, 0.3, green, rand(0, 3));
      put(blobGeo, rand(-0.17, 0.17), rand(0.5, 0.6), rand(-0.17, 0.17), 0.2, 0.18, 0.2, green, rand(0, 3), 0, -0.03);
      put(blobGeo, rand(-0.13, 0.13), 0.8, rand(-0.13, 0.13), 0.18, 0.16, 0.18, green, rand(0, 3), 0, 0.02);
    }

    function palm() {
      const green = pick(GREENS);
      put(trunkGeo, 0, 0.45, 0, 0.034, 0.9, 0.034, BARK);
      put(blobGeo, 0, 0.9, 0, 0.05, 0.05, 0.05, BARK);
      const n = 7;
      for (let i = 0; i < n; i++) {
        put(frondGeo, 0, 0.9, 0, 1, 1, 1, green, (i / n) * Math.PI * 2 + rand(-0.2, 0.2), rand(-0.3, 0.12), (i % 2) * 0.03);
      }
    }

    function bush() {
      const green = pick(GREENS);
      put(blobGeo, 0, 0.1, 0, 0.17, 0.13, 0.17, green, rand(0, 3));
      if (Math.random() < 0.6) put(blobGeo, rand(-0.15, 0.15), 0.07, rand(-0.15, 0.15), 0.11, 0.09, 0.11, green, rand(0, 3), 0, 0.02);
    }

    function reeds() {
      const green = pick(GREENS);
      const n = 4 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const h = rand(0.14, 0.32);
        put(reedGeo, rand(-0.1, 0.1), h / 2, rand(-0.1, 0.1), 0.011, h, 0.011, green, 0, rand(-0.12, 0.12), -0.04);
      }
    }

    // The sun sits to the front right, so shadows fall away to the back left.
    const SHADE_X = -0.371;
    const SHADE_Z = -0.928;
    function shade(x, z, along, across) {
      const cx = x + SHADE_X * along * 0.7;
      const cz = z + SHADE_Z * along * 0.7;
      const N = 12;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2;
        const a1 = ((i + 1) / N) * Math.PI * 2;
        shadowPos.push(cx, 0.012, cz);
        for (const a of [a1, a0]) {
          const u = Math.cos(a) * along;
          const w = Math.sin(a) * across;
          shadowPos.push(cx + SHADE_X * u - SHADE_Z * w, 0.012, cz + SHADE_Z * u + SHADE_X * w);
        }
      }
    }

    // Nothing tall may stand between the camera and the boat at a stop, or right beside the lens.
    // A phone's camera stands further back along the same line, so the lane is cleared that far.
    const sightlines = STOPS.map((stop) => {
      const view = pose(stop, 1, false);
      const back = stop.kind === 'port' ? 1.95 : 1.5;
      const bx = riverCentre(-stop.d) + berth(stop.d);
      const tx = bx + view.t[0];
      const tz = -stop.d + view.t[2];
      return {
        bx,
        bz: -stop.d,
        cx: tx + view.o[0],
        cz: tz + view.o[2],
        fx: tx + view.o[0] * back,
        fz: tz + view.o[2] * back,
      };
    });
    function inTheWay(x, z) {
      for (const s of sightlines) {
        const dx = s.bx - s.fx;
        const dz = s.bz - s.fz;
        const t = clamp(((x - s.fx) * dx + (z - s.fz) * dz) / (dx * dx + dz * dz));
        if (Math.hypot(x - (s.fx + dx * t), z - (s.fz + dz * t)) < 1.7) return true;
        if (Math.hypot(x - s.cx, z - s.cz) < 3.2 || Math.hypot(x - s.fx, z - s.fz) < 3.2) return true;
      }
      return false;
    }
    const nearPort = (d, side, reach) => ports.some((port) => port.stop.bank === side && Math.abs(port.stop.d - d) < reach);

    const stood = [];
    for (let n = 0, placed = 0; n < 12000 && placed < 300; n++) {
      const d = rand(5, SEA - 2);
      const z = -d;
      const side = Math.random() < 0.5 ? -1 : 1;
      if (nearPort(d, side, 5.5)) continue;
      const x = riverCentre(z) + side * (riverWidth(z) + 1.25 + Math.pow(Math.random(), 1.7) * 12);
      if (inTheWay(x, z)) continue;
      if (stood.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.7)) continue;
      stood.push([x, z]);
      placed++;

      const t = d / SEA;
      const palms = 0.55 * smooth(span(t, 0.42, 0.9));
      const conifers = lerp(0.7, 0.06, smooth(span(t, 0.1, 0.7)));
      const roll = Math.random();
      plant.position.set(x, 0, z);
      plant.rotation.set(0, rand(0, Math.PI * 2), 0);
      if (roll < palms) {
        const s = rand(1.3, 2.0);
        plant.rotation.z = rand(-0.14, 0.14);
        plant.scale.setScalar(s);
        plant.updateMatrix();
        palm();
        shade(x, z, 0.5 * s, 0.26 * s);
      } else if (roll < palms + conifers) {
        const s = rand(0.85, 1.6);
        plant.scale.set(s, s * rand(1, 1.3), s);
        plant.updateMatrix();
        conifer();
        shade(x, z, 0.52 * s, 0.3 * s);
      } else {
        const s = rand(0.9, 1.7);
        plant.scale.set(s, s * rand(0.9, 1.15), s);
        plant.updateMatrix();
        broadleaf(Math.random() < 0.07);
        shade(x, z, 0.5 * s, 0.36 * s);
      }
    }

    for (let n = 0; n < 150; n++) {
      const d = rand(4, SEA - 1);
      const z = -d;
      const side = Math.random() < 0.5 ? -1 : 1;
      if (nearPort(d, side, 4)) continue;
      const x = riverCentre(z) + side * (riverWidth(z) + 0.5 + Math.pow(Math.random(), 1.5) * 9);
      const s = rand(0.7, 1.5);
      plant.position.set(x, 0, z);
      plant.rotation.set(0, rand(0, Math.PI * 2), 0);
      plant.scale.setScalar(s);
      plant.updateMatrix();
      bush();
      shade(x, z, 0.2 * s, 0.17 * s);
    }

    for (let n = 0; n < 170; n++) {
      const d = rand(3, SEA + 4);
      const z = -d;
      const side = Math.random() < 0.5 ? -1 : 1;
      if (nearPort(d, side, 1.2)) continue;
      const x = riverCentre(z) + side * (riverWidth(z) + rand(-0.1, 0.3));
      plant.position.set(x, 0, z);
      plant.rotation.set(0, rand(0, Math.PI * 2), 0);
      plant.scale.setScalar(rand(0.8, 1.5));
      plant.updateMatrix();
      reeds();
    }

    // The landmarks get a shadow too.
    for (const port of ports) shade(port.centre.x, port.centre.z, 1.25, 1.0);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    trees = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    trees.frustumCulled = false;
    trees.visible = false;
    scene.add(trees);

    const shadowGeo = new THREE.BufferGeometry();
    shadowGeo.setAttribute('position', new THREE.Float32BufferAttribute(shadowPos, 3));
    shadows = new THREE.Mesh(shadowGeo, shadowMat);
    shadows.frustumCulled = false;
    shadows.visible = false;
    scene.add(shadows);
  }

  /* A few paper birds keep the boat company once the river is running. */
  const flock = new THREE.Group();
  const birds = [];
  {
    const wing = (dir) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.08, dir * 0.24, 0, 0.03, 0, 0, 0.1]), 3));
      return geo;
    };
    const rightGeo = wing(1);
    const leftGeo = wing(-1);
    const SPOTS = [[0, 0, 0], [-0.42, 0.06, 0.4], [0.42, 0.04, 0.42], [-0.86, 0.12, 0.82], [0.84, 0.09, 0.86]];
    SPOTS.forEach((spot, i) => {
      const bird = new THREE.Group();
      bird.position.set(spot[0], spot[1], spot[2]);
      const right = piece(bird, rightGeo, wingMat);
      const left = piece(bird, leftGeo, wingMat);
      flock.add(bird);
      birds.push({ left, right, phase: i * 1.3 });
    });
  }
  flock.rotation.order = 'YXZ';
  flock.visible = false;
  scene.add(flock);

  // Rocks in the rapids.
  {
    const rockGeo = new THREE.IcosahedronGeometry(0.3, 0);
    for (let i = 0; i < 9; i++) {
      const z = -(RAPIDS - 7 + i * 1.6 + rand(-0.4, 0.4));
      const side = i % 2 ? -1 : 1;
      const w = riverWidth(z);
      const rock = piece(scene, rockGeo, stoneMat, riverCentre(z) + side * rand(0.85, w - 0.2), 0.02, z);
      rock.scale.set(rand(0.6, 1.2), rand(0.4, 0.7), rand(0.6, 1.1));
      rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    }
  }

  // Cargo: paper crates and parcels that wait in the river, then ride on the boat.
  function crate(size, parcel) {
    const g = new THREE.Group();
    if (parcel) {
      piece(g, box(size * 1.25, size * 0.75, size), paperMat);
      piece(g, box(size * 1.27, size * 0.77, size * 0.16), accentMat);
      piece(g, box(size * 0.2, size * 0.77, size * 1.02), accentMat);
    } else {
      piece(g, box(size, size, size), paperMat);
      piece(g, box(size * 1.04, size * 0.24, size * 1.04), accentMat, 0, size * 0.16, 0);
    }
    return g;
  }

  const CARGO_SPECS = {
    first: { parcel: true, size: 0.13, slot: [0.78, 0.79, 0] },
    tracketask: { size: 0.16, slot: [-0.5, 0.81, 0.105] },
    bharat: { parcel: true, size: 0.13, slot: [-0.78, 0.79, 0] },
    learnivo: { size: 0.16, slot: [0.5, 0.81, 0.105] },
    proctor: { size: 0.16, slot: [0.5, 0.81, -0.105] },
    upstream: { parcel: true, size: 0.13, slot: [-0.5, 0.8, -0.105] },
  };

  const cargo = STOPS.filter((s) => s.kind === 'cargo').map((stop, i) => {
    const spec = CARGO_SPECS[stop.id];
    const mesh = crate(spec.size, spec.parcel);
    mesh.visible = false;
    scene.add(mesh);
    const z = -stop.d;
    return {
      stop,
      mesh,
      afloat: new THREE.Vector3(riverCentre(z) + (i % 2 ? -0.3 : 0.3), spec.size * 0.22, z),
      slot: new THREE.Vector3(...spec.slot),
      anchor: new THREE.Vector3(),
      phase: i * 1.7,
      label: null,
    };
  });

  // The low sun over open water.
  // It sits beyond the far edge of the water, so the horizon itself cuts it in half.
  const SUN_R = 28;
  const SUN_AWAY = 400;
  const SUN_SIDE = -108;
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(SUN_R, 96),
    new THREE.MeshBasicMaterial({ color: ACCENT, fog: false, transparent: true, opacity: 0, depthWrite: false }),
  );
  sunDisc.visible = false;
  scene.add(sunDisc);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  {
    const g = glowCanvas.getContext('2d');
    const fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    fade.addColorStop(0, 'rgba(255, 132, 85, 0.75)');
    fade.addColorStop(0.28, 'rgba(255, 132, 85, 0.42)');
    fade.addColorStop(0.6, 'rgba(255, 150, 105, 0.13)');
    fade.addColorStop(1, 'rgba(255, 160, 120, 0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 256, 256);
  }
  const glowMap = new THREE.CanvasTexture(glowCanvas);
  glowMap.colorSpace = THREE.SRGBColorSpace;
  const sunGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(SUN_R * 7, SUN_R * 7),
    new THREE.MeshBasicMaterial({ map: glowMap, fog: false, transparent: true, opacity: 0, depthWrite: false }),
  );
  sunGlow.visible = false;
  scene.add(sunGlow);

  /* ───────────── Camera path ───────────── */

  let keys = [];
  const camTarget = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  // How the camera frames a stop, relative to the boat. `shift` slides the picture
  // aside so the card has room: sideways on wide screens, upwards on tall ones.
  function pose(stop, sc, portrait) {
    const c = stop.card;
    const shift = portrait ? [0, -0.24] : [-c * 0.17, 0];
    const w = (stop.wide || 1) * sc;
    switch (stop.kind) {
      case 'port': {
        const b = stop.bank;
        const far = portrait ? 1.3 * w : w;   // a phone needs more distance to hold boat and landmark
        return { t: [b * (portrait ? 2.0 : 2.4), 0.5, -0.6], o: [-b * 6.9 * far, 3.5 * far, 6.3 * far], shift };
      }
      case 'cargo':
        return { t: [0, 0.45, -0.2], o: [c * 4.3 * sc, 2.3 * sc, 4.5 * sc], shift };
      case 'rapids':
        return { t: [0, 0.4, -1.4], o: [c * 5.0 * sc, 2.6 * sc, 6.0 * sc], shift };
      case 'sea':
        return { t: [-1.5, 0.8, -6], o: [5.5 * sc, (portrait ? 1.2 : 2.4) * sc, 16 * sc], shift };   // lower on a phone, to keep the horizon in view
      default:
        return { t: [-2.0, 1.4, -8], o: [5.0 * sc, 0.8 * sc, 17 * sc], shift };
    }
  }

  function buildKeys() {
    const d0 = Math.min((0.92 * SHEET_H) / (2 * TAN), (0.92 * SHEET_W) / (2 * TAN * aspect));
    const sc = Math.max(1, 0.68 / aspect);   // step back on tall screens
    const portrait = aspect < 0.8;
    const open = (p, t, o) => ({ u: p * OPEN, t, o, rel: false, shift: [0, 0] });
    keys = [
      open(0.0, [0, 1.9, 0], [0, 0, d0]),
      open(0.035, [0, 1.9, 0], [0, 0, d0]),
      open(0.11, [0, 1.9, 0], [0, 0, 7.2 * sc]),
      open(0.25, [0, 1.25, 0], [0, 0, 6.6 * sc]),
      open(0.39, [0, 1.25, 0], [0, 0.1 * sc, 6.0 * sc]),
      open(0.51, [0, 1.4, 0], [0, 0.3 * sc, 5.6 * sc]),
      open(0.64, [0, 1.2, 0], [0, 2.0 * sc, 5.6 * sc]),
      open(0.73, [0, 0.3, 0], [0.2 * sc, 2.3 * sc, 6.0 * sc]),
      open(0.88, [0, 0.3, 0], [2.8 * sc, 2.1 * sc, 5.3 * sc]),
      open(1.0, [0.8, 0, -4.0], [-1.3 * sc, 4.6 * sc, 12.0 * sc]),
    ];
    for (const stop of STOPS) {
      const ps = pose(stop, sc, portrait);
      keys.push({ u: OPEN + stop.v0, rel: true, ...ps }, { u: OPEN + stop.v1, rel: true, ...ps });
    }
    return d0;
  }

  function setCamera(u, bx, bz) {
    let i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].u) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const t = smooth(span(u, a.u, b.u));
    const ax = (a.rel ? bx : 0) + a.t[0];
    const az = (a.rel ? bz : 0) + a.t[2];
    const tx = (b.rel ? bx : 0) + b.t[0];
    const tz = (b.rel ? bz : 0) + b.t[2];
    camTarget.set(lerp(ax, tx, t), lerp(a.t[1], b.t[1], t), lerp(az, tz, t));
    const sway = span(u / OPEN, 0.05, 0.12);
    camera.position.set(
      camTarget.x + lerp(a.o[0], b.o[0], t) + pointer.sx * 0.4 * sway,
      camTarget.y + lerp(a.o[1], b.o[1], t) - pointer.sy * 0.22 * sway,
      camTarget.z + lerp(a.o[2], b.o[2], t),
    );
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.setViewOffset(w, h, -lerp(a.shift[0], b.shift[0], t) * w, -lerp(a.shift[1], b.shift[1], t) * h, w, h);
    camera.lookAt(camTarget);
  }

  /* ───────────── Captions, cards and chrome ───────────── */

  const FADE = 0.13;
  const panels = $$('.cap').map((el) => ({
    el,
    from: Number(el.dataset.from) * OPEN,
    to: Number(el.dataset.to) * OPEN,
    shown: -1,
  }));
  for (const stop of STOPS) {
    const el = $(`.card[data-stop="${stop.id}"]`);
    if (!el) continue;
    el.dataset.side = stop.card < 0 ? 'left' : 'right';
    const last = stop === STOPS[STOPS.length - 1];
    panels.push({ el, card: true, from: OPEN + stop.v0 - 0.12, to: last ? TOTAL + 1 : OPEN + stop.v1 + 0.12, shown: -1 });
  }

  // Labels pinned to points in the scene.
  const hintEl = $('#hint');
  function makeLabel(tag, name) {
    const el = document.createElement('div');
    el.className = 'port';
    el.setAttribute('aria-hidden', 'true');
    const b = document.createElement('b');
    b.textContent = tag;
    el.append(b, document.createTextNode(name));
    stage.insertBefore(el, hintEl);
    return { el, shown: -1 };
  }
  for (const port of ports) port.label = makeLabel(port.stop.tag, port.stop.name);
  for (const item of cargo) item.label = makeLabel(item.stop.tag, item.stop.name);

  // Labels fade out near the edges of the screen and under whichever card is open.
  const cover = { el: null, l: 0, r: 0, t: 0, b: 0, o: 0 };
  const projected = new THREE.Vector3();
  function pinLabel(label, anchor, opacity) {
    let o = 0;
    if (opacity > 0.01) {
      projected.copy(anchor).project(camera);
      if (projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const x = (projected.x * 0.5 + 0.5) * w;
        const y = (-projected.y * 0.5 + 0.5) * h;
        const left = w < 760 ? 84 : 130;     // half a label, plus a little air
        const right = w < 760 ? 90 : 128;    // the same, plus the jump list
        let clear = span(x, left - 44, left) * (1 - span(x, w - right, w - right + 44))
          * span(y, 70, 92) * (1 - span(y, h - 60, h - 30));
        if (cover.o > 0 && x > cover.l - 80 && x < cover.r + 80 && y > cover.t - 8 && y < cover.b + 44) {
          clear *= 1 - cover.o;
        }
        const fade = 1 - 0.8 * smooth(span(camera.position.distanceTo(anchor), FOG_NEAR, FOG_FAR));
        o = opacity * fade * clear;
        label.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
    const v = Math.round(o * 40) / 40;
    if (v !== label.shown) {
      label.shown = v;
      label.el.style.opacity = String(v);
    }
  }

  // Jump list down the side.
  const JUMPS = [
    { name: 'The fold', u: 0 },
    { name: 'First rain', u: OPEN * 0.78 },
    ...STOPS.filter((s) => s.kind === 'port').map((s) => ({ name: s.name, u: OPEN + (s.v0 + s.v1) / 2 })),
    { name: 'Say hello', u: TOTAL },
  ];
  const stopsEl = $('#stops');
  const jumpEls = JUMPS.map((jump) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '<span></span><i></i>';
    btn.firstChild.textContent = jump.name;
    btn.addEventListener('click', () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: (jump.u / TOTAL) * max, behavior: calm ? 'auto' : 'smooth' });
    });
    stopsEl.append(btn);
    return btn;
  });
  let jumpShown = -1;

  // Cargo count.
  const holdEl = $('#hold');
  const holdBoxes = cargo.map(() => {
    const i = document.createElement('i');
    holdEl.append(i);
    return i;
  });
  let holdShown = -1;

  const chapterEl = $('#chapter');
  const railEl = $('#rail');
  const OPENING = [
    [0, 'Blank page'],
    [0.105, 'The fold'],
    [0.52, 'It floats'],
    [0.66, 'First rain'],
    [0.89, 'The river'],
  ];
  let chapterShown = '';

  function setChrome(u, loaded) {
    let top = null;
    for (const c of panels) {
      const o = Math.min(span(u, c.from, c.from + FADE), 1 - span(u, c.to - FADE, c.to));
      const v = Math.round(clamp(o) * 50) / 50;
      if (c.card && v > 0 && (!top || v > top.shown)) top = c;
      if (v === c.shown) continue;
      c.shown = v;
      c.el.style.opacity = String(v);
      c.el.style.visibility = v > 0 ? 'visible' : 'hidden';
      c.el.style.setProperty('--y', `${((1 - v) * 18).toFixed(1)}px`);
      c.el.classList.toggle('is-on', v > 0.6);
    }

    if (top) {
      if (cover.el !== top.el) {
        const r = top.el.getBoundingClientRect();
        cover.el = top.el;
        cover.l = r.left;
        cover.r = r.right;
        cover.t = r.top;
        cover.b = r.bottom;
      }
      cover.o = top.shown;
    } else {
      cover.el = null;
      cover.o = 0;
    }

    const p = u / OPEN;
    const v = u - OPEN;
    let name = OPENING[0][1];
    for (const [at, label] of OPENING) if (p >= at) name = label;
    for (const stop of STOPS) if (v >= stop.v0 - 0.2) name = `${stop.tag} · ${stop.name}`;
    if (name !== chapterShown) {
      chapterShown = name;
      chapterEl.textContent = name;
    }

    let active = 0;
    for (let i = 0; i < JUMPS.length; i++) if (u >= JUMPS[i].u - 0.5) active = i;
    if (active !== jumpShown) {
      jumpShown = active;
      jumpEls.forEach((el, i) => {
        el.classList.toggle('is-active', i === active);
        el.classList.toggle('is-past', i < active);
      });
    }

    if (loaded !== holdShown) {
      holdShown = loaded;
      holdBoxes.forEach((el, i) => el.classList.toggle('is-full', i < loaded));
    }
    holdEl.classList.toggle('is-on', v > 0.2);

    hintEl.style.opacity = String(1 - span(p, 0.008, 0.035));
    railEl.style.transform = `scaleX(${(u / TOTAL).toFixed(4)})`;
  }

  /* ───────────── One frame ───────────── */

  let time = 0;
  const slotWorld = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  const spinEuler = new THREE.Euler();

  function update(u, dt) {
    const p = clamp(u / OPEN);
    const v = u - OPEN;
    const live = calm ? 0 : 1;

    const a1 = ease(span(p, 0.12, 0.24));
    const a2 = ease(span(p, 0.26, 0.38));
    const a3 = ease(span(p, 0.4, 0.5));
    const m = ease(span(p, 0.52, 0.64));
    setPaper(a1, a2, a3, m);
    nudgeAmount.value = lerp(0.00004, 0.00012, m);
    lid.visible = m > 0.999;
    hullShade.value = m;

    creaseMat1.opacity = lerp(0.2 * span(p, 0.05, 0.1), 0.9, a1);
    creaseMat2.opacity = lerp(0.2 * span(p, 0.225, 0.26), 0.9, a2);
    creaseMat3.opacity = lerp(0.2 * span(p, 0.365, 0.4), 0.9, a3);

    // Where the boat is on the river.
    const dist = distanceAt(v);
    const bz = -dist;
    const open = 1 - 0.65 * smooth(span(dist, SEA - 6, SEA + 24));   // the weave eases off at sea
    const bx = riverCentre(bz) * open + berth(dist);
    const pull = (berth(dist - 0.05) - berth(dist + 0.05)) / 0.1;    // sideways drift per unit of z
    const along = Math.atan2(-1, riverSlope(bz) * open + pull) - 0.12;
    const headingOpen = -0.55 * ease(span(p, 0.5, 0.64)) - 1.4 * ease(span(p, 0.88, 1.0));
    const heading = lerp(headingOpen, along, smooth(span(v, 0, 0.5)));

    const drop = ease(span(p, 0.64, 0.72));
    const landed = span(p, 0.7, 0.73);
    const hover = span(p, 0.54, 0.6) * (1 - landed);
    const rough = 1 - smooth(span(Math.abs(dist - RAPIDS), 4, 9));
    const swell = (1 + 2.6 * rough) * landed * live;
    const quick = 1 + 1.4 * rough;
    paper.position.set(
      bx,
      lerp(0.5, -0.44, drop) + Math.sin(time * 1.7 * quick) * 0.016 * swell + Math.sin(time * 1.1) * 0.035 * hover * live,
      bz,
    );
    paper.rotation.set(
      Math.sin(time * 1.25 * quick) * 0.045 * swell,
      heading + Math.sin(time * 0.7) * 0.03 * hover * live,
      Math.sin(time * 0.9 * quick + 1.0) * 0.022 * swell,
    );
    paper.updateMatrixWorld();

    setCamera(u, bx, bz);
    ground.position.set(camTarget.x, 0, camTarget.z);

    // Weather and light.
    const rainAmt = smooth(span(p, 0.615, 0.68)) * (1 - smooth(span(p, 0.9, 0.975)));
    const dusk = smooth(span(dist, SEA - 26, SEA + 14));
    const openSea = smooth(span(dist, SEA + 2, SEA + 16));   // past the last bank the haze lifts
    scene.fog.near = lerp(FOG_NEAR, 40, openSea);
    scene.fog.far = lerp(FOG_FAR, 700, openSea);
    U.uFog.value.set(scene.fog.near, scene.fog.far);
    bg.copy(PAPER).lerp(WET, rainAmt).lerp(DUSK, dusk);
    scene.fog.color.copy(bg);
    U.uWater.value.copy(WATER_DAY).lerp(WATER_DUSK, dusk);
    U.uDeep.value.copy(DEEP_DAY).lerp(DEEP_DUSK, dusk);

    const river = smooth(span(p, 0.865, 0.99));
    U.uTime.value = time;
    U.uPuddle.value = ease(span(p, 0.64, 0.73));
    U.uReach.value = Math.max(64 * river, (dist + 72 + 700 * openSea) * span(v, 0, 0.4));
    U.uMap.value = river;
    U.uRain.value = rainAmt;
    sound.mood(rainAmt, Math.max(river, U.uPuddle.value * 0.35), rough * landed, dusk);
    U.uSplash.value = span(p, 0.715, 0.8);
    U.uLanded.value = landed;
    U.uShadow.value = span(p, 0.6, 0.72);
    U.uBoat.value.set(bx, bz, heading);

    rain.visible = rainAmt > 0.001;
    if (rain.visible) {
      rainMat.opacity = 0.42 * rainAmt;
      if (!calm) stepRain(dt);
    }

    // The banks fold up out of the paper as the river is revealed.
    trees.visible = river > 0.001;
    shadows.visible = trees.visible;
    if (trees.visible) {
      trees.scale.y = Math.max(0.001, backOut(river));
      shadowMat.opacity = 0.085 * river;
    }

    for (const port of ports) {
      const near = port.stop.d - dist;
      const appear = span(-near, -17, -10);
      port.group.visible = appear > 0;
      if (appear > 0) port.group.scale.y = Math.max(0.001, backOut(appear));
      pinLabel(port.label, port.anchor, span(appear, 0.5, 1) * (1 - span(-near, 6, 11)));
    }

    // The paper plane over Mondee.
    plane.visible = mondeePort.group.visible && mondeePort.group.scale.y > 0.9;
    if (plane.visible) {
      const th = time * 0.55 + 0.6;
      plane.position.set(
        mondeePort.centre.x + Math.cos(th) * 2.3,
        2.75 + Math.sin(th * 2.0) * 0.18,
        mondeePort.centre.z + Math.sin(th) * 2.3,
      );
      plane.rotation.set(0.08, Math.PI - th, -0.45);
    }

    // The birds circle a point a little ahead of the boat.
    flock.visible = river > 0.6;
    if (flock.visible) {
      const th = time * 0.2 + 1.2;
      flock.position.set(bx + Math.cos(th) * 5.5, 1.8 + Math.sin(th * 1.7) * 0.2, bz - 5 + Math.sin(th) * 3.2);
      flock.rotation.set(0, Math.atan2(5.5 * Math.sin(th), -3.2 * Math.cos(th)), -0.22);
      for (const bird of birds) {
        const flap = Math.sin(time * 7 + bird.phase) * 0.6 + 0.1;
        bird.right.rotation.z = flap;
        bird.left.rotation.z = -flap;
      }
    }

    // Cargo waits in the river, hops aboard as the boat reaches it, then stays aboard.
    let loaded = 0;
    for (const item of cargo) {
      const near = item.stop.d - dist;
      const a = smooth(span(-near, -2.0, 0.5));
      item.mesh.visible = near < 46;
      if (a > 0.9) loaded++;
      if (!item.mesh.visible) {
        pinLabel(item.label, item.anchor, 0);
        continue;
      }
      slotWorld.copy(item.slot).applyMatrix4(paper.matrixWorld);
      const bobY = Math.sin(time * 1.5 + item.phase) * 0.025 * live;
      item.mesh.position.set(
        lerp(item.afloat.x, slotWorld.x, a),
        lerp(item.afloat.y + bobY, slotWorld.y, a) + Math.sin(Math.PI * a) * 0.95,
        lerp(item.afloat.z, slotWorld.z, a),
      );
      spinEuler.set(0.12 * Math.sin(time * 0.9 + item.phase) * live, time * 0.35 * live + item.phase, 0.1 * Math.cos(time * 1.1 + item.phase) * live);
      spin.setFromEuler(spinEuler);
      item.mesh.quaternion.copy(spin).slerp(paper.quaternion, a);
      item.anchor.copy(item.mesh.position);
      item.anchor.y += 0.42;
      pinLabel(item.label, item.anchor, span(-near, -26, -18) * (1 - span(a, 0.05, 0.4)));
    }

    // Sun on the horizon, always far ahead of the boat.
    sunDisc.visible = openSea > 0.005;
    sunGlow.visible = sunDisc.visible;
    const sunX = bx + SUN_SIDE;
    const sunZ = bz - SUN_AWAY;
    if (sunDisc.visible) {
      // Height of the horizon line where the sun stands, as this camera sees it.
      const edgeZ = camTarget.z - GROUND / 2;
      const horizon = camera.position.y * (1 - (camera.position.z - sunZ) / (camera.position.z - edgeZ));
      const sink = smooth(span(dist, SEA + 16, SEA + 36));   // it goes down as the voyage ends
      const sunY = horizon + SUN_R * lerp(0.3, -0.12, sink);
      sunDisc.position.set(sunX, sunY, sunZ);
      sunDisc.material.opacity = openSea;
      sunDisc.lookAt(camera.position.x, sunY, camera.position.z);
      sunGlow.position.set(sunX, sunY, sunZ - 4);
      sunGlow.material.opacity = openSea * 0.9;
      sunGlow.lookAt(camera.position.x, sunY, camera.position.z);
    }
    U.uSun.value.set(sunX, sunZ, openSea);

    setChrome(u, loaded);
  }

  /* ───────────── Loop, scroll, resize ───────────── */

  let target = 0;
  let current = 0;
  let last = performance.now();
  let dirty = true;
  let started = false;

  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    target = max > 0 ? clamp(window.scrollY / max) * TOTAL : 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!calm) time += dt;

    const before = current;
    current = calm ? target : current + (target - current) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - current) < 0.0004) current = target;

    const px = pointer.sx;
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 5));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 5));

    const moving = current !== before || Math.abs(pointer.sx - px) > 0.0002;
    const alive = !calm && current > OPEN * 0.5;   // hover, rain and water keep moving on their own
    if (!dirty && !moving && !alive) return;
    dirty = false;

    update(current, dt);
    renderer.render(scene, camera);

    if (!started) {
      started = true;
      root.classList.remove('no-gl');   // in case a slow start already showed the fallback
      root.classList.add('is-ready');
    }
  }

  let sheetW = 0;
  let sheetH = 0;
  function layout(force) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const d0 = buildKeys();
    if (force || w !== sheetW || Math.abs(h - sheetH) > sheetH * 0.15) {
      sheetW = w;
      sheetH = h;
      drawSheet(d0);
    }
    cover.el = null;
    readScroll();
    dirty = true;
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => layout(false), 120);
  });
  window.addEventListener('scroll', readScroll, { passive: true });

  if (finePointer && !calm) {
    window.addEventListener('pointermove', (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { dirty = true; });

  // Redraw the sheet once its fonts are in.
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('700 64px "Bricolage Grotesque"', 'Every product starts as a'),
      document.fonts.load('italic 400 64px "Instrument Serif"', 'blank page.'),
    ]).then(() => layout(true), () => {});
  }

  layout(true);
  current = target;
  requestAnimationFrame(frame);
}

try {
  boot();
  window.__voyage = true;   // built; a tab opened in the background may not draw for a while
} catch (err) {
  console.error('[voyage] could not start the scene:', err);
  root.classList.add('no-gl');
}
