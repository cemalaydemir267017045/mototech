import { BIKES } from './data/bikes.js';
import { ShowroomUI } from './ui/app.js';

const container = document.getElementById('canvas-container');
const loaderEl = document.getElementById('loader');
const sketchfabStage = document.getElementById('sketchfab-stage');
const sketchfabIframe = document.getElementById('sketchfab-iframe');
const glbLoadingEl = document.getElementById('glb-loading');
const glbLoadingText = document.getElementById('glb-loading-text');

// Let the browser paint the HTML/CSS shell and loader before app startup.
await new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
});

// The current catalogue uses Sketchfab embeds. Load the Three.js showroom
// only if a local GLB model is selected.
let THREE = null;
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let composer = null;
let showroom = null;
let bikeContainer = null;
let gltfLoader = null;
let glbScenePromise = null;

// Audio Synthesizer & GLB Loader
let audio = null;
let audioModulePromise = null;
function startBikeAudio(profile, soundUrl, bikeId, requestToken) {
  if (audio) {
    audio.start(profile, soundUrl);
    return;
  }

  // Load the sound engine only after the visitor starts Dyno; MP3 fetches
  // are then initiated by EngineAudio.setSound(), never during page startup.
  audioModulePromise ??= import('./scene/audio.js').then(({ EngineAudio }) => {
    audio = new EngineAudio();
    return audio;
  });
  audioModulePromise.then((engineAudio) => {
    if (state.dynoOn && state.bike.id === bikeId && loadToken === requestToken) {
      engineAudio.start(profile, soundUrl);
    }
  }).catch((error) => console.warn('Engine audio module could not be loaded:', error));
}
const glbCache = new Map();

// Camera Presets
const CAMERA_PRESETS = {
  hero: { pos: [2.85, 1.28, 2.75], target: [0.0, 0.56, 0] },
  side: { pos: [0.0, 0.80, 3.65], target: [0.0, 0.55, 0] },
  front: { pos: [3.20, 0.86, 0.02], target: [0.0, 0.60, 0] },
  rear: { pos: [-3.10, 0.88, 0.02], target: [0.0, 0.56, 0] },
  cockpit: { pos: [-0.36, 1.38, 0.22], target: [0.55, 0.86, 0] },
  top: { pos: [0.20, 3.90, 0.90], target: [0.0, 0.40, 0] },
};

// Shared Showroom State
const state = {
  bikeIndex: 0,
  bike: BIKES[0],
  paintIndex: 0,
  engineOn: false,
  revving: false,
  dynoOn: false,
  suspPulse: 0,
  suspOffset: 0,
  lightsOn: true,
  highBeam: false,
  hazardsOn: false,
  xray: false,
  exploded: false,
  showHotspots: false,
  autoRotate: true,
  usingCustomGLB: false,
  mode: 'sketchfab', // 'glb' | 'sketchfab'
  rpm: 0,
  speed: 0,
  gear: 0,
  activeHotspot: null,
};

let activeGLBRoot = null;
let sketchfabApiPromise = null;
function loadSketchfabApi() {
  if (window.Sketchfab) return Promise.resolve(window.Sketchfab);
  if (!sketchfabApiPromise) {
    sketchfabApiPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js';
      script.onload = () => resolve(window.Sketchfab);
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  return sketchfabApiPromise;
}

function ensureGLBScene() {
  if (!glbScenePromise) {
    glbScenePromise = Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('./scene/showroom.js'),
    ]).then(([three, orbit, gltf, composerModule, renderPassModule, bloomModule, showroomModule]) => {
      THREE = three;
      const { OrbitControls } = orbit;
      const { GLTFLoader } = gltf;
      const { EffectComposer } = composerModule;
      const { RenderPass } = renderPassModule;
      const { UnrealBloomPass } = bloomModule;
      const { buildStudioEnvironment, buildShowroom } = showroomModule;

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.environment = buildStudioEnvironment(renderer);
      showroom = buildShowroom(scene);

      camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.08, 60);
      camera.position.set(2.85, 1.28, 2.75);
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0.56, 0);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.minDistance = 0.85;
      controls.maxDistance = 9.0;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.minPolarAngle = 0.08;
      controls.update();
      controls.addEventListener('start', () => { camLerp = null; });

      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.36, 2.2));

      gltfLoader = new GLTFLoader();
      bikeContainer = new THREE.Group();
      bikeContainer.position.y = showroom.turntableTopY;
      showroom.turntable.add(bikeContainer);
    }).catch((error) => {
      glbScenePromise = null;
      throw error;
    });
  }
  return glbScenePromise;
}

// Smooth Camera Transition
let camLerp = null;
function moveCamera(pos, target, duration = 0.8) {
  camLerp = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...pos),
    startTarget: controls.target.clone(),
    endTarget: new THREE.Vector3(...target),
    t: 0,
    duration,
  };
}
function clearGLB() {
  if (activeGLBRoot) {
    bikeContainer.remove(activeGLBRoot);
    activeGLBRoot = null;
  }
}

function normalizeAndMountGLB(rawScene, bike, isCustomUpload = false) {
  const wrapper = new THREE.Group();
  const model = rawScene;

  // Measure bounding box first
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  // If the bike's longest horizontal dimension is along Z instead of X, rotate 90° so side profile aligns with X
  if (size.z > size.x * 1.15) {
    model.rotation.y = Math.PI / 2;
  }
  if (bike?.glbRotY) {
    model.rotation.y += bike.glbRotY;
  }

  model.updateMatrixWorld(true);
  const boxR = new THREE.Box3().setFromObject(model);
  const sizeR = new THREE.Vector3();
  boxR.getSize(sizeR);
  const maxDim = Math.max(sizeR.x, sizeR.y, sizeR.z) || 1;
  const targetLen = bike?.glbScaleLen || 2.08;
  const scale = targetLen / maxDim;
  model.scale.setScalar(scale);

  model.updateMatrixWorld(true);
  const boxFinal = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  boxFinal.getCenter(center);

  // Center X/Z on turntable and sit tires cleanly on turntable floor (y = 0)
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= boxFinal.min.y;

  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('envMapIntensity' in m) m.envMapIntensity = 1.25;
        });
      }
    }
  });

  wrapper.add(model);
  clearGLB();
  activeGLBRoot = wrapper;
  bikeContainer.add(wrapper);
  state.usingCustomGLB = isCustomUpload;
}

let loadToken = 0;

async function loadBike(index) {
  if ((state.engineOn || state.dynoOn) && audio) audio.stop();
  state.engineOn = false;
  state.dynoOn = false;
  state.revving = false;
  const token = ++loadToken;
  state.bikeIndex = index;
  state.bike = BIKES[index];
  state.paintIndex = 0;
  state.activeHotspot = null;
  state.rpm = 0;
  state.speed = 0;
  state.gear = 0;
  state.usingCustomGLB = false;

  if (showroom) showroom.setAccent(state.bike.accent);
  document.documentElement.style.setProperty('--accent', state.bike.accent);


  if (state.bike.sourceType === 'sketchfab') {
    stopAnimationLoopIfIdle();
    state.mode = 'sketchfab';
    clearGLB();
    glbLoadingEl.classList.add('hidden');
    sketchfabStage.classList.remove('hidden');
    const embedUrl = new URL(state.bike.sketchfabUrl);
    embedUrl.searchParams.set('ui_infos', '0');
    embedUrl.searchParams.set('ui_watermark_link', '0');
    embedUrl.searchParams.set('ui_hint', '0');
    embedUrl.searchParams.set('autospin', '0.15');
    embedUrl.searchParams.set('max_texture_size', '4096');
    const embedSrc = embedUrl.toString();
    sketchfabIframe.title = `${state.bike.brand} ${state.bike.name} 3D Model`;
    if (state.bike.id === 'yamaha-r1m-2017') {
      // Ask Sketchfab to recenter this model after its scene has loaded.
      loadSketchfabApi().then((Sketchfab) => {
        if (token !== loadToken || state.bike.id !== 'yamaha-r1m-2017') return;
        const client = new Sketchfab('1.12.1', sketchfabIframe);
        client.init(state.bike.sketchfabId, {
          autostart: 1,
          autospin: 0.15,
          ui_infos: 0,
          ui_watermark_link: 0,
          ui_hint: 0,
          max_texture_size: 4096,
          success: (api) => {
            api.start();
            api.addEventListener('viewerready', () => api.recenterCamera());
          },
          error: (err) => console.error('Sketchfab R1M viewer failed:', err),
        });
      }).catch((err) => {
        console.error('Sketchfab Viewer API failed to load:', err);
        sketchfabIframe.src = embedSrc;
      });
    } else if (sketchfabIframe.src !== embedSrc) {
      sketchfabIframe.src = embedSrc;
    }
    ui.renderAll();
    return;
  }

  // Local .GLB mode inside our Three.js ForzaVista showroom
  state.mode = 'glb';
  sketchfabStage.classList.add('hidden');
  sketchfabIframe.src = '';
  glbLoadingEl.classList.remove('hidden');
  glbLoadingText.textContent = `${state.bike.brand} ${state.bike.name} (.GLB) yükleniyor...`;
  ui.renderAll();

  try {
    await ensureGLBScene();
  } catch (err) {
    if (token !== loadToken) return;
    console.error('GLB scene failed to initialize:', err);
    glbLoadingText.textContent = '3D sahnesi başlatılamadı.';
    return;
  }
  if (token !== loadToken) return;
  showroom.setAccent(state.bike.accent);
  moveCamera(CAMERA_PRESETS.hero.pos, CAMERA_PRESETS.hero.target, 0.72);
  startAnimationLoop();

  const url = state.bike.glbUrl;
  if (glbCache.has(url)) {
    clearGLB();
    activeGLBRoot = glbCache.get(url);
    bikeContainer.add(activeGLBRoot);
    glbLoadingEl.classList.add('hidden');
    return;
  }

  glbLoadingEl.classList.remove('hidden');
  glbLoadingText.textContent = `${state.bike.brand} ${state.bike.name} (.GLB) yükleniyor...`;
  clearGLB();

  gltfLoader.load(
    url,
    (gltf) => {
      if (token !== loadToken) return;
      normalizeAndMountGLB(gltf.scene, state.bike, false);
      glbCache.set(url, activeGLBRoot);
      glbLoadingEl.classList.add('hidden');
    },
    (xhr) => {
      if (token !== loadToken) return;
      if (xhr.total) {
        const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
        glbLoadingText.textContent = `${state.bike.name} yükleniyor... %${pct}`;
      }
    },
    (err) => {
      if (token !== loadToken) return;
      console.error('GLB loading failed:', err);
      glbLoadingText.textContent = `Model yüklenemedi: ${url}`;
    }
  );
}

// Actions passed to UI
const actions = {
  selectBike: (idx) => loadBike(idx),
  selectPaint: () => {},
  setCamera: (presetKey) => {
    const p = CAMERA_PRESETS[presetKey];
    if (p && state.mode === 'glb') moveCamera(p.pos, p.target, 0.78);
  },
  focusHotspot: () => {},
  toggleDyno: () => {
    state.dynoOn = !state.dynoOn;
    if (state.dynoOn) {
      state.engineOn = true;
      state.rpm = 1250;
      startBikeAudio(state.bike.audioProfile, state.bike.audioUrl, state.bike.id, loadToken);
      startAnimationLoop();
    } else {
      state.engineOn = false;
      state.revving = false;
      state.rpm = 0;
      state.speed = 0;
      state.gear = 0;
      audio?.stop();
      stopAnimationLoopIfIdle();
    }
    ui.syncButtons();
  },
  triggerSuspension: () => {
    state.suspPulse = 1.0;
  },
  toggleLights: () => {
    state.lightsOn = !state.lightsOn;
    ui.syncButtons();
  },
  toggleHighBeam: () => {
    state.highBeam = !state.highBeam;
    ui.syncButtons();
  },
  toggleHazards: () => {
    state.hazardsOn = !state.hazardsOn;
    ui.syncButtons();
  },
  toggleXray: () => {
    state.xray = !state.xray;
    ui.syncButtons();
  },
  toggleExplode: () => {
    state.exploded = !state.exploded;
    ui.syncButtons();
  },
  toggleHotspots: () => {
    state.showHotspots = !state.showHotspots;
    ui.syncButtons();
  },
  toggleAutoRotate: () => {
    state.autoRotate = !state.autoRotate;
    ui.syncButtons();
  },
};

// Initialize UI
const ui = new ShowroomUI(BIKES, state, actions);
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
  event.preventDefault();
  actions.toggleDyno();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.dynoOn) actions.toggleDyno();
});

// Load the initial Ducati Panigale V4 R Sketchfab embed.
loadBike(0);

// Dismiss splash loader gracefully
setTimeout(() => loaderEl.classList.add('hidden'), 500);

// Resize handler
window.addEventListener('resize', () => {
  if (!renderer || !camera || !composer) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// Keep the loop stopped on the default Sketchfab route until a user runs Dyno.
let lastFrameTime = 0;
let elapsed = 0;

let animationFrameId = 0;
const lerp = (a, b, t) => a + (b - a) * t;
function startAnimationLoop() {
  if (!animationFrameId && !document.hidden) {
    lastFrameTime = performance.now();
    animationFrameId = requestAnimationFrame(animate);
  }
}
function stopAnimationLoopIfIdle() {
  if (state.mode !== 'glb' && !state.dynoOn && animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = 0;
  }
}
function animate() {
  if (document.hidden || (state.mode !== 'glb' && !state.dynoOn)) {
    animationFrameId = 0;
    return;
  }
  animationFrameId = requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  elapsed += dt;

  // Engine RPM, Dyno speed & Gear simulation (works for both GLB & Sketchfab!)
  const maxRpm = state.bike.geo.maxRpm || 12000;
  const idleRpm = 1250;
  if (state.engineOn) {
    const targetRpm = state.revving
      ? maxRpm * 0.96
      : state.dynoOn
      ? maxRpm * 0.68 + Math.sin(elapsed * 1.8) * (maxRpm * 0.08)
      : idleRpm + Math.sin(elapsed * 6.5) * 45;
    state.rpm = lerp(state.rpm, targetRpm, dt * (state.revving ? 7.5 : 3.4));
    audio?.update(state.rpm, maxRpm);
  } else {
    state.rpm = lerp(state.rpm, 0, dt * 4);
  }

  if (state.dynoOn || (state.revving && state.speed > 2)) {
    const targetSpeed = state.dynoOn ? (state.revving ? 295 : 165) : 0;
    state.speed = lerp(state.speed, targetSpeed, dt * (state.dynoOn ? 1.8 : 2.5));
  } else {
    state.speed = lerp(state.speed, 0, dt * 2.5);
  }
  state.gear = state.speed < 2 ? 0 : Math.min(6, Math.max(1, Math.ceil(state.speed / 48)));
  ui.updateTelemetry();

  if (state.mode !== 'glb') return;

  // Smooth camera transitions
  if (camLerp) {
    camLerp.t += dt / camLerp.duration;
    const k = 1 - Math.pow(1 - Math.min(camLerp.t, 1), 3);
    camera.position.lerpVectors(camLerp.startPos, camLerp.endPos, k);
    controls.target.lerpVectors(camLerp.startTarget, camLerp.endTarget, k);
    if (camLerp.t >= 1) camLerp = null;
  }

  // Turntable gentle auto-rotation
  if (state.autoRotate) {
    showroom.turntable.rotation.y += dt * 0.14;
  }

  // Engine vibration & suspension pulse on real GLB models!
  if (state.suspPulse > 0.005) {
    state.suspPulse = Math.max(0, state.suspPulse - dt * 0.85);
    state.suspOffset = -Math.sin(state.suspPulse * Math.PI * 3.5) * 0.045 * state.suspPulse;
  } else {
    state.suspOffset = 0;
  }

  if (activeGLBRoot) {
    const vibAmp = state.engineOn
      ? (state.bike.geo.engineType === 'vtwin-45' ? 0.003 : 0.0012) * (state.revving ? 1.6 : 1)
      : 0;
    const freq = 28 + (state.rpm / maxRpm) * 40;
    activeGLBRoot.position.y = state.suspOffset + (state.engineOn ? Math.sin(elapsed * freq) * vibAmp : 0);
  }

  showroom.particles.rotation.y += dt * 0.015;
  controls.update();
  composer.render();
}

function syncAnimationWithVisibility() {
  if (document.hidden) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = 0;
  } else if (state.mode === 'glb' || state.dynoOn) {
    startAnimationLoop();
  }
}
document.addEventListener('visibilitychange', syncAnimationWithVisibility);
