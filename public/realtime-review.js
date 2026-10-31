/* Realtime GLB comparison prototype: continuous 360° yaw plus baked relative gaits.
   Evidence page only — the formal 2.5D game and its atlases are untouched. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GLB_URL = '../references/silverwolf/model3d/realtime_v1/silverwolf.glb';
const REPORT_URL = '../references/silverwolf/model3d/realtime_v1/export_report.json';
const IDLE_ATLAS = './assets/sprites/silverwolf/3d_hd_v1/idle_armed_primary/right.png';
const FRAME_SIZE = 768;
const SOURCE_FPS = 24;

const dom = {
  root: document.querySelector('#realtime-root'),
  notice: document.querySelector('#realtime-notice'),
  noticeTitle: document.querySelector('#notice-title'),
  noticeText: document.querySelector('#notice-text'),
  comparePanel: document.querySelector('#compare-panel'),
  compareSprite: document.querySelector('#compare-sprite'),
  compareLabel: document.querySelector('#compare-label'),
  compareMetric: document.querySelector('#compare-metric'),
  clip: document.querySelector('#hud-clip'),
  aim: document.querySelector('#hud-aim'),
  body: document.querySelector('#hud-body'),
  pos: document.querySelector('#hud-pos'),
  fps: document.querySelector('#hud-fps'),
  render: document.querySelector('#hud-render'),
  assets: document.querySelector('#hud-assets'),
  toggleCompare: document.querySelector('#toggle-compare'),
  reset: document.querySelector('#reset'),
};

const state = {
  ready: false,
  error: null,
  clip: 'idle',
  aimYaw: 0,
  bodyYawDeg: 0,
  fps: 60,
  compare: false,
  keys: new Set(),
  pointer: { x: 0, y: 0 },
};

let renderer, camera, scene, clockLast = 0;
let charRoot, modelScene, mixer, actions = new Map(), currentAction = null;
let sourceClip, clipReport = [], info = null;
let muzzleNode, barrelNode, muzzleMarker, aimLine, aimLineGeo;
let occluder, gradientMap, camTarget = new THREE.Vector3(), camOffset = new THREE.Vector3();
let charHeight = 1.4, viewHeight = 2.6, pointerWorld = new THREE.Vector3(0, 0, 2);
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let spriteReady = false, spriteBBox = null, spriteDirection = null, manifestPromise;
function loadManifest() {
  manifestPromise ??= fetch('./assets/data/silverwolf_3d_actions.json')
    .then(response => response.ok ? response.json() : null).catch(() => null);
  return manifestPromise;
}
let hudTimer = 0;

function showNotice(title, text) {
  dom.noticeTitle.textContent = title;
  dom.noticeText.textContent = text;
  dom.notice.hidden = false;
}

function makeGradientMap() {
  const data = new Uint8Array([92, 148, 204, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function auditedMaterials(gltf) {
  const source = gltf.parser?.json?.materials || [];
  const seen = new Map();
  for (const entry of source) {
    const base = entry.pbrMetallicRoughness || {};
    seen.set(entry.name, {
      name: entry.name,
      alphaMode: entry.alphaMode || 'OPAQUE',
      hasBaseTexture: base.baseColorTexture !== undefined,
      baseColor: base.baseColorFactor || [1, 1, 1, 1],
      doubleSided: entry.doubleSided === true,
    });
  }
  return seen;
}

function toonify(material, audit) {
  const map = material.map || null;
  const opacity = material.opacity;
  const invisible = audit?.baseColor?.[3] === 0 || material.name === '匕首';
  const mat = new THREE.MeshToonMaterial({
    name: material.name,
    color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
    map,
    gradientMap,
    side: THREE.DoubleSide,
    alphaTest: invisible ? 0 : (map ? 0.15 : (material.alphaTest > 0 ? material.alphaTest : 0)),
    transparent: false,
    opacity: invisible ? 0 : 1,
  });
  if (invisible) mat.colorWrite = false;
  return mat;
}

function loadGLB() {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(GLB_URL, resolve, undefined,
      error => reject(new Error(`GLB 加载失败：${GLB_URL}（${error?.message || error}）`)));
  });
}

async function loadReport() {
  const fallback = {
    clips: ['idle', 'run_0', 'run_1', 'run_2', 'run_3', 'run_4', 'run_5', 'run_6', 'run_7']
      .map((name, i) => ({ name, start: i * 25 / 24 })),
  };
  try {
    const response = await fetch(REPORT_URL);
    if (!response.ok) return fallback;
    return await response.json();
  } catch { return fallback; }
}

function resampleClip(source, name, startFrame, frames = 24, fps = SOURCE_FPS) {
  // Export optimization removed redundant keys, so subclip windows drift.
  // Resample the baked timeline at exact frame times to keep every loop at 1.0 s.
  const startTime = startFrame / fps;
  const times = new Float32Array(frames + 1);
  for (let i = 0; i <= frames; i++) times[i] = i / fps;
  const tracks = [];
  for (const track of source.tracks) {
    const interpolant = track.createInterpolant();
    const size = track.getValueSize();
    const values = new Float32Array((frames + 1) * size);
    for (let i = 0; i <= frames; i++) {
      const sample = interpolant.evaluate(startTime + times[i]);
      for (let k = 0; k < size; k++) values[i * size + k] = sample[k];
    }
    tracks.push(new track.constructor(track.name, times.slice(), values));
  }
  return new THREE.AnimationClip(name, frames / fps, tracks);
}

function play(name, fade = 0.08) {
  if (state.clip === name || !actions.has(name)) return;
  const next = actions.get(name);
  next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play();
  if (currentAction) currentAction.fadeOut(fade);
  currentAction = next;
  state.clip = name;
}

function nearestRunIndex(lx, lz) {
  const sector = Math.round(Math.atan2(lx, lz) / (Math.PI / 4));
  return (sector + 8) % 8;
}

async function boot() {
  if (location.protocol === 'file:') return;
  const [gltf, report] = await Promise.all([loadGLB(), loadReport()]);
  clipReport = Array.isArray(report.clips) ? report.clips : [];
  modelScene = gltf.scene;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b11);
  scene.fog = new THREE.Fog(0x070b11, 10, 26);

  gradientMap = makeGradientMap();
  const audit = auditedMaterials(gltf);
  modelScene.traverse(object => {
    if (!object.isMesh) return;
    object.frustumCulled = false;
    const convert = material => toonify(material, audit.get(material.name));
    object.material = Array.isArray(object.material) ? object.material.map(convert) : convert(object.material);
  });

  charRoot = new THREE.Group();
  charRoot.add(modelScene);
  scene.add(charRoot);

  const bbox = new THREE.Box3().setFromObject(modelScene);
  const size = bbox.getSize(new THREE.Vector3());
  charHeight = Math.max(size.y, 0.4);
  viewHeight = charHeight * 1.9;
  camOffset.set(0, charHeight * 1.9, charHeight * 2.6);

  const bounds = new THREE.Box2(
    new THREE.Vector2(-charHeight * 4, -charHeight * 4),
    new THREE.Vector2(charHeight * 4, charHeight * 4));

  // Ground and cover for depth/occlusion readability.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(charHeight * 30, charHeight * 30),
    new THREE.MeshBasicMaterial({ color: 0x0b1119 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  scene.add(ground);

  const grid = new THREE.GridHelper(charHeight * 12, 24, 0x1b3b4d, 0x102532);
  grid.position.y = 0;
  scene.add(grid);

  occluder = new THREE.Mesh(
    new THREE.BoxGeometry(charHeight * 0.34, charHeight * 1.05, charHeight * 0.34),
    new THREE.MeshToonMaterial({ color: 0x2a3f52, gradientMap }));
  occluder.position.set(charHeight * 0.95, charHeight * 0.52, charHeight * 0.35);
  occluder.name = 'occluder';
  scene.add(occluder);

  const hemi = new THREE.HemisphereLight(0xfff2e0, 0x40506b, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(charHeight * 1.5, charHeight * 3, charHeight * 2.5);
  sun.target.position.copy(charRoot.position);
  scene.add(sun, sun.target);
  scene.userData.sun = sun;

  muzzleNode = modelScene.getObjectByName('Muzzle') || modelScene.getObjectByName('SW_RifleMuzzleOpening');
  barrelNode = modelScene.getObjectByName('BarrelBase');
  if (muzzleNode) {
    muzzleMarker = new THREE.Mesh(
      new THREE.SphereGeometry(charHeight * 0.012, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x61e6ff }));
    muzzleMarker.name = 'muzzle-marker';
    muzzleNode.add(muzzleMarker);
  }
  aimLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  aimLine = new THREE.Line(aimLineGeo, new THREE.LineBasicMaterial({ color: 0x61e6ff, transparent: true, opacity: 0.6 }));
  aimLine.frustumCulled = false;
  scene.add(aimLine);

  // The export is one baked timeline; slice named 1 s clips from the report.
  if (!gltf.animations.length) throw new Error('GLB 中没有动画轨道');
  sourceClip = gltf.animations[0];
  mixer = new THREE.AnimationMixer(modelScene);
  const clips = (clipReport.length ? clipReport : [{ name: 'idle', start: 0 }])
    .map(entry => resampleClip(sourceClip, entry.name, Math.round(entry.start * SOURCE_FPS)));
  for (const clip of clips) actions.set(clip.name, mixer.clipAction(clip));
  currentAction = actions.get('idle');
  currentAction.play();
  state.clip = 'idle';

  const joints = (() => {
    let count = 0;
    modelScene.traverse(object => { if (object.isSkinnedMesh) count = Math.max(count, object.skeleton.bones.length); });
    return count;
  })();
  const images = [];
  const seenImages = new Set();
  modelScene.traverse(object => {
    const map = object.material && object.material.map;
    if (!map || !map.image || seenImages.has(map.image)) return;
    seenImages.add(map.image);
    images.push({ name: map.image.name || map.name, width: map.image.width, height: map.image.height });
  });
  info = {
    animations: gltf.animations.map(a => ({ name: a.name, duration: a.duration, tracks: a.tracks.length })),
    clips: clips.map(c => ({ name: c.name, duration: c.duration })),
    reportClips: clipReport.map(c => ({ name: c.name, start: c.start, localMove: c.localMove || null })),
    joints,
    meshes: [...new Set((() => { const out = []; modelScene.traverse(o => { if (o.isMesh) out.push(o.geometry?.uuid); }); return out; })())].length,
    materials: modelScene.userData.materials = (() => {
      const out = [], seen = new Set();
      modelScene.traverse(object => {
        if (object.name === 'muzzle-marker') return;
        for (const mat of [].concat(object.material || [])) {
          if (seen.has(mat.name)) continue;
          seen.add(mat.name);
          const original = audit.get(mat.name) || {};
          out.push({
            name: mat.name,
            type: mat.type,
            hasMap: Boolean(mat.map),
            mapImage: mat.map?.image?.name || null,
            alphaMode: original.alphaMode || null,
            alphaTest: mat.alphaTest,
            colorWrite: mat.colorWrite,
          });
        }
      });
      return out;
    })(),
    images,
    bbox: { width: size.x, height: size.y, depth: size.z },
    muzzleNode: Boolean(muzzleNode),
    barrelNode: Boolean(barrelNode),
    clipSource: { name: sourceClip.name, duration: sourceClip.duration, tracks: sourceClip.tracks.length },
    bounds: { minX: bounds.min.x, maxX: bounds.max.x, minZ: bounds.min.y, maxZ: bounds.max.y },
  };

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  dom.root.appendChild(renderer.domElement);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  resize();
  new ResizeObserver(resize).observe(dom.root);

  charRoot.position.set(0, 0, 0);
  camTarget.copy(charRoot.position);
  camera.position.copy(camTarget).add(camOffset);
  camera.lookAt(camTarget.x, charHeight * 0.55, camTarget.z);
  pointerWorld.set(0, charHeight * 0.45, charHeight);
  aimPlane.constant = -charHeight * 0.45;

  window.addEventListener('pointermove', event => {
    state.pointer.x = event.clientX;
    state.pointer.y = event.clientY;
  });
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyC') { setCompare(!state.compare); return; }
    if (event.code === 'KeyR') { reset(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) state.keys.add(event.code);
  });
  window.addEventListener('keyup', event => { state.keys.delete(event.code); });
  window.addEventListener('blur', () => state.keys.clear());
  dom.toggleCompare.addEventListener('click', () => setCompare(!state.compare));
  dom.reset.addEventListener('click', reset);

  dom.assets.innerHTML = `<b>${clips.length}</b> 剪辑 · <b>${joints}</b> 骨骼 · ` +
    `<b>${info.materials.length}</b> 材质 · <b>${images.length}</b> 贴图图集 · ` +
    `源动画 <b>${sourceClip.name}</b> ${sourceClip.duration.toFixed(2)}s（单条烘焙）`;

  state.ready = true;
  clockLast = performance.now();
  requestAnimationFrame(frame);
}

function resize() {
  if (!renderer) return;
  const width = Math.max(1, dom.root.clientWidth);
  const height = Math.max(1, dom.root.clientHeight);
  renderer.setSize(width, height, false);
  const aspect = width / height;
  const halfH = viewHeight / 2;
  camera.left = -halfH * aspect;
  camera.right = halfH * aspect;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
}

function pointerToWorld(out) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((state.pointer.x - rect.left) / rect.width) * 2 - 1,
    -((state.pointer.y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(aimPlane, out)) out.set(charRoot.position.x, charHeight * 0.45, charRoot.position.z + 1);
  return out;
}

function reset() {
  if (!charRoot) return;
  charRoot.position.set(0, 0, 0);
  camTarget.set(0, 0, 0);
  state.keys.clear();
}

function setCompare(on) {
  state.compare = Boolean(on);
  document.body.classList.toggle('compare-on', state.compare);
  dom.comparePanel.hidden = !state.compare;
  if (state.compare && !spriteReady) void loadSprite();
  if (state.compare) updateCompareLayout();
  dom.toggleCompare.textContent = state.compare ? '关闭对照 (C)' : '2D 对照 (C)';
  requestAnimationFrame(resize);
}

async function loadSprite() {
  const manifest = await loadManifest();
  const clip = manifest?.clips?.idle_armed_primary;
  const screenAngle = (90 - state.bodyYawDeg + 360) % 360;
  const direction = ['right', 'down_right', 'down', 'down_left', 'left', 'up_left', 'up', 'up_right']
    [Math.round(screenAngle / 45) % 8];
  const entry = clip?.[direction];
  const packed = entry?.packedFrame || { width: FRAME_SIZE, height: FRAME_SIZE };
  const image = new Image();
  image.src = entry?.path || IDLE_ATLAS;
  await image.decode();
  const crop = document.createElement('canvas');
  crop.width = packed.width;
  crop.height = packed.height;
  const ctx = crop.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, packed.width, packed.height, 0, 0, packed.width, packed.height);
  const data = ctx.getImageData(0, 0, packed.width, packed.height).data;
  let top = packed.height, bottom = 0;
  for (let y = 0; y < packed.height; y++) {
    let rowHas = false;
    for (let x = 0; x < packed.width; x++) {
      if (data[(y * packed.width + x) * 4 + 3] > 8) { rowHas = true; break; }
    }
    if (rowHas) { if (y < top) top = y; if (y > bottom) bottom = y; }
  }
  spriteBBox = { top, bottom, height: Math.max(1, bottom - top + 1), width: packed.width, cellHeight: packed.height };
  spriteDirection = direction;
  const target = dom.compareSprite;
  target.width = packed.width;
  target.height = packed.height;
  const paint = target.getContext('2d');
  paint.clearRect(0, 0, packed.width, packed.height);
  paint.drawImage(crop, 0, 0);
  dom.compareLabel.textContent = `${direction} · idle_armed_primary`;
  spriteReady = true;
  updateCompareLayout();
}

function modelScreenHeight() {
  if (!modelScene || !camera) return 0;
  const box = new THREE.Box3().setFromObject(modelScene);
  const corners = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).project(camera));
    }
  }
  const ys = corners.map(p => (-p.y * 0.5 + 0.5) * renderer.domElement.clientHeight);
  return Math.abs(Math.max(...ys) - Math.min(...ys));
}

function updateCompareLayout() {
  if (!state.compare || !spriteReady) return;
  const modelPx = modelScreenHeight();
  const cssHeight = modelPx * spriteBBox.cellHeight / spriteBBox.height;
  const cssWidth = cssHeight * (spriteBBox.width / spriteBBox.cellHeight);
  dom.compareSprite.style.height = `${cssHeight}px`;
  dom.compareSprite.style.width = `${cssWidth}px`;
  dom.compareMetric.textContent = `3D ${modelPx.toFixed(0)}px · 2D 对齐 ${cssHeight.toFixed(0)}px`;
}

function frame(now) {
  const dt = Math.min((now - clockLast) / 1000, 0.05);
  clockLast = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function update(dt) {
  pointerToWorld(pointerWorld);
  const dx = pointerWorld.x - charRoot.position.x;
  const dz = pointerWorld.z - charRoot.position.z;
  if (Math.hypot(dx, dz) > 1e-4) {
    state.aimYaw = Math.atan2(dx, dz);
    charRoot.rotation.y = state.aimYaw;
  }

  let ix = (state.keys.has('KeyD') ? 1 : 0) - (state.keys.has('KeyA') ? 1 : 0);
  let iz = (state.keys.has('KeyS') ? 1 : 0) - (state.keys.has('KeyW') ? 1 : 0);
  if (ix || iz) {
    const magnitude = Math.hypot(ix, iz);
    ix /= magnitude;
    iz /= magnitude;
    const speed = charHeight * 0.95;
    const bounds = info.bounds;
    charRoot.position.x = THREE.MathUtils.clamp(charRoot.position.x + ix * speed * dt, bounds.minX, bounds.maxX);
    charRoot.position.z = THREE.MathUtils.clamp(charRoot.position.z + iz * speed * dt, bounds.minZ, bounds.maxZ);
    const cos = Math.cos(state.aimYaw), sin = Math.sin(state.aimYaw);
    const lx = ix * cos - iz * sin;
    const lz = ix * sin + iz * cos;
    play(`run_${nearestRunIndex(lx, lz)}`);
  } else {
    play('idle');
  }

  mixer.update(dt);
  modelScene.updateMatrixWorld(true);

  camTarget.lerp(charRoot.position, 1 - Math.exp(-8 * dt));
  camera.position.copy(camTarget).add(camOffset);
  camera.lookAt(camTarget.x, charHeight * 0.55, camTarget.z);
  const sun = scene.userData.sun;
  sun.position.set(camTarget.x + charHeight * 1.5, charHeight * 3, camTarget.z + charHeight * 2.5);
  sun.target.position.copy(camTarget);

  if (muzzleNode) {
    const muzzleWorld = muzzleNode.getWorldPosition(new THREE.Vector3());
    const target = pointerWorld.clone().setY(muzzleWorld.y);
    aimLineGeo.setFromPoints([muzzleWorld, target]);
    aimLineGeo.computeBoundingSphere();
  }

  state.fps += (1 / Math.max(dt, 1e-4) - state.fps) * 0.05;
  state.bodyYawDeg = ((THREE.MathUtils.radToDeg(state.aimYaw) % 360) + 360) % 360;
  hudTimer += dt * 1000;
  if (hudTimer > 120) {
    hudTimer = 0;
    updateHud();
    if (state.compare) updateCompareLayout();
  }
}

function updateHud() {
  dom.clip.textContent = state.clip;
  dom.aim.textContent = `${state.bodyYawDeg.toFixed(1)}°`;
  dom.body.textContent = `${state.bodyYawDeg.toFixed(1)}°`;
  dom.pos.textContent = `${charRoot.position.x.toFixed(2)}, ${charRoot.position.z.toFixed(2)}`;
  dom.fps.textContent = state.fps.toFixed(0);
  dom.render.textContent = `${renderer.info.render.calls} / ${(renderer.info.render.triangles / 1000).toFixed(1)}k`;
}

function getState() {
  const muzzle = muzzleNode
    ? muzzleNode.getWorldPosition(new THREE.Vector3())
    : new THREE.Vector3(NaN, NaN, NaN);
  return {
    ready: state.ready,
    clip: state.clip,
    aimDeg: state.bodyYawDeg,
    bodyYawDeg: state.bodyYawDeg,
    position: { x: charRoot?.position.x ?? NaN, z: charRoot?.position.z ?? NaN },
    pointerWorld: { x: pointerWorld.x, z: pointerWorld.z },
    muzzle: { x: muzzle.x, y: muzzle.y, z: muzzle.z },
    fps: state.fps,
    render: {
      calls: renderer?.info.render.calls ?? 0,
      triangles: renderer?.info.render.triangles ?? 0,
      textures: renderer?.info.memory.textures ?? 0,
      geometries: renderer?.info.memory.geometries ?? 0,
    },
    compare: state.compare,
    errors: [],
  };
}

function occlusionProbe() {
  const point = new THREE.Vector3(charRoot.position.x, charHeight * 0.5, charRoot.position.z);
  const direction = point.clone().sub(camera.position).normalize();
  raycaster.set(camera.position, direction);
  const hits = raycaster.intersectObject(occluder, true);
  const characterDistance = camera.position.distanceTo(point);
  const occluderDistance = hits.length ? hits[0].distance : Infinity;
  return { blocked: occluderDistance < characterDistance, occluderDistance, characterDistance };
}

window.realtimeReview = {
  get ready() { return state.ready; },
  get error() { return state.error; },
  info: () => info,
  state: getState,
  warp(x, z) {
    charRoot.position.set(x, 0, z);
    camTarget.set(x, 0, z);
  },
  occlusionProbe,
  setCompare,
  compareMetrics() {
    const modelPx = modelScreenHeight();
    const cssHeight = parseFloat(dom.compareSprite.style.height) || 0;
    return {
      modelHeightPx: modelPx,
      spriteBBoxHeight: spriteBBox?.height ?? 0,
      spriteDisplayHeightPx: spriteBBox ? cssHeight * spriteBBox.height / spriteBBox.cellHeight : 0,
      spriteLoaded: spriteReady,
      direction: spriteDirection,
    };
  },
  reset,
};

boot().catch(error => {
  state.error = String(error?.stack || error);
  console.error(error);
  showNotice('加载失败', String(error?.message || error));
});
