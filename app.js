import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const statusEl = document.getElementById('status');
const fpsEl = document.getElementById('fps');
const hudTargetEl = document.getElementById('hud-target');
const heatBarEl = document.getElementById('heat-bar');
const loaderEl = document.getElementById('loader');
const loaderText = document.getElementById('loader-text');

// ---------- Renderer ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05060a);
scene.fog = new THREE.Fog(0x05060a, 8, 28);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.6, 2.6);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

// Environment reflections for PBR realism
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- Lighting ----------
const hemi = new THREE.HemisphereLight(0x8090ff, 0x1a0a14, 0.6);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffd7e6, 2.4);
key.position.set(2.5, 4.5, 2.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 15;
key.shadow.camera.left = -4;
key.shadow.camera.right = 4;
key.shadow.camera.top = 4;
key.shadow.camera.bottom = -4;
key.shadow.bias = -0.0005;
scene.add(key);

const rim = new THREE.DirectionalLight(0xff2a6d, 1.2);
rim.position.set(-3, 2, -3);
scene.add(rim);

const fill = new THREE.PointLight(0x88aaff, 1.5, 10, 2);
fill.position.set(0, 2, 2.5);
scene.add(fill);

// ---------- Floor ----------
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 64),
  new THREE.MeshStandardMaterial({
    color: 0x0c0e18,
    roughness: 0.35,
    metalness: 0.6,
    envMapIntensity: 0.6,
  })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(28, 56, 0xff2a6d, 0x1a1f30);
grid.material.transparent = true;
grid.material.opacity = 0.12;
grid.position.y = 0.001;
scene.add(grid);

// ---------- Model ----------
// Ready Player Me — realistic humanoid, CORS-open, HTTPS, pelvis bone named "Hips".
// Swap for your own adult humanoid .glb when ready.
const MODEL_URL = 'https://models.readyplayer.me/64bfa15f0e72c63d7c3934a6.glb';

const draco = new DRACOLoader();
draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

let npc = null;
let mixer = null;
let clips = {};
let pelvisTarget = null;

loader.load(
  MODEL_URL,
  (gltf) => {
    npc = gltf.scene;
    npc.position.set(0, 0, -1.2);
    npc.scale.setScalar(1.0);
    npc.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material && 'envMapIntensity' in o.material) {
          o.material.envMapIntensity = 0.8;
        }
      }
    });
    scene.add(npc);

    if (gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(npc);
      for (const clip of gltf.animations) {
        clips[clip.name] = mixer.clipAction(clip);
      }
      const idle = Object.keys(clips).find(n => /idle|stand/i.test(n)) || Object.keys(clips)[0];
      if (idle) clips[idle].play();
    }

    // Pelvis / hips bone
    npc.traverse(o => {
      if (!pelvisTarget && o.isBone && /pelvis|hips/i.test(o.name)) {
        pelvisTarget = o;
      }
    });

    if (!pelvisTarget) {
      const box = new THREE.Box3().setFromObject(npc);
      const c = box.getCenter(new THREE.Vector3());
      pelvisTarget = new THREE.Object3D();
      pelvisTarget.position.copy(c);
      npc.add(pelvisTarget);
      statusEl.textContent = 'Model loaded — center fallback';
    } else {
      statusEl.textContent = 'Model loaded — pelvis bone found';
    }

    // Target marker
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff4488, transparent: true, opacity: 0.65 })
    );
    marker.position.set(0, 0, 0.12);
    pelvisTarget.add(marker);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.11, 32),
      new THREE.MeshBasicMaterial({ color: 0xff9ec7, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    ring.rotation.x = Math.PI / 2;
    pelvisTarget.add(ring);

    loaderEl.classList.add('hidden');
    setTimeout(() => loaderEl.remove(), 500);
  },
  (xhr) => {
    if (xhr.total) {
      loaderText.textContent = `Loading model… ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
    }
  },
  (err) => {
    loaderText.textContent = 'Model failed to load';
    statusEl.textContent = `Load error: ${err.message || err}`;
    console.error(err);
  }
);

// ---------- Controllers ----------
const controllerModelFactory = new XRControllerModelFactory();
const controllers = [];

for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(controllerModelFactory.createControllerModel(grip));
  scene.add(grip);
  scene.add(c);

  const ray = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -4),
    ]),
    new THREE.LineBasicMaterial({ color: 0xff2a6d, transparent: true, opacity: 0.7 })
  );
  ray.visible = false;
  c.add(ray);
  c.userData.ray = ray;

  c.addEventListener('selectstart', () => {
    ensureAudio();
    c.userData.ray.visible = true;
    input.active = true;
    input.thrust = 1;
    playMoan();
  });
  c.addEventListener('selectend', () => {
    c.userData.ray.visible = false;
    input.thrust = 0;
  });
  controllers.push(c);
}

const input = { active: false, heat: 0, thrust: 0, moanTimer: 0 };

// ---------- Raycast ----------
const raycaster = new THREE.Raycaster();
const tempMatrix = new THREE.Matrix4();

function hitTarget(controller) {
  if (!pelvisTarget) return false;
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  raycaster.far = 6;
  return raycaster.intersectObject(pelvisTarget, true).length > 0;
}

// ---------- Audio ----------
let audioCtx = null;
let masterGain = null;

function ensureAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.55;
  masterGain.connect(audioCtx.destination);
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playMoan() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(200, now);
  osc.frequency.exponentialRampToValueAtTime(340, now + 0.4);
  osc.frequency.exponentialRampToValueAtTime(170, now + 0.9);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.35, now + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
  osc.connect(g).connect(masterGain);
  osc.start(now);
  osc.stop(now + 1.05);
}

// ---------- Animation loop ----------
let last = performance.now();
let frames = 0;
let fpsTime = 0;

renderer.setAnimationLoop((t) => {
  const dt = Math.min((t - last) / 1000, 0.05);
  last = t;

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fpsEl.textContent = `${Math.round(frames / fpsTime)} fps`;
    frames = 0;
    fpsTime = 0;
  }

  if (mixer) mixer.update(dt);
  if (npc) npc.rotation.y = Math.sin(t * 0.0003) * 0.12;

  if (pelvisTarget) {
    let hit = false;
    for (const c of controllers) {
      if (hitTarget(c)) { hit = true; break; }
    }

    if (input.active && hit) {
      input.heat = Math.min(1, input.heat + dt * 0.85);
      if (input.thrust) pelvisTarget.scale.setScalar(1 + Math.sin(t * 0.02) * 0.08);
      input.moanTimer -= dt;
      if (input.moanTimer <= 0) {
        input.moanTimer = 1.1;
        playMoan();
      }
    } else {
      input.heat = Math.max(0, input.heat - dt * 0.4);
      pelvisTarget.scale.setScalar(1);
    }

    hudTargetEl.textContent = hit ? 'HIT' : '—';
    hudTargetEl.style.color = hit ? '#3fb950' : '#ff2a6d';
    heatBarEl.style.width = `${input.heat * 100}%`;
  }

  renderer.render(scene, camera);
});

// ---------- VR button ----------
const vrButton = VRButton.createButton(renderer);
vrButton.textContent = 'Enter VR';
document.body.appendChild(vrButton);
vrButton.addEventListener('click', ensureAudio);

// ---------- Resize ----------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- XR check ----------
if (!navigator.xr) {
  statusEl.textContent = 'WebXR unavailable — use Quest Browser or Chrome with XR extension.';
} else {
  navigator.xr.isSessionSupported('immersive-vr').then(ok => {
    statusEl.textContent = ok ? 'WebXR ready' : 'Immersive VR not supported on this device';
  });
}