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

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0x8090ff, 0x1a0a14, 0.6));

const keyLight = new THREE.DirectionalLight(0xffd7e6, 2.4);
keyLight.position.set(2.5, 4.5, 2.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 15;
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -4;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xff2a6d, 1.2);
rimLight.position.set(-3, 2, -3);
scene.add(rimLight);

const fillLight = new THREE.PointLight(0x88aaff, 1.5, 10, 2);
fillLight.position.set(0, 2, 2.5);
scene.add(fillLight);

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

const MODEL_URLS = [
  'https://threejs.org/examples/models/gltf/Michelle.glb',
  'https://threejs.org/examples/models/gltf/Xbot.glb',
  'https://threejs.org/examples/models/gltf/Soldier.glb',
];

const draco = new DRACOLoader();
draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

let npc = null;
let mixer = null;
let clips = {};
let pelvisTarget = null;
let restPose = null;
let hipsRestPos = null;

function tryLoad(index) {
  if (index >= MODEL_URLS.length) {
    loaderText.textContent = 'All model URLs failed';
    statusEl.textContent = 'Model load failed — check console';
    return;
  }
  const url = MODEL_URLS[index];
  loaderText.textContent = `Loading ${url.split('/').pop()}…`;
  loader.load(
    url,
    (gltf) => onModelLoaded(gltf, url),
    (xhr) => {
      if (xhr.total) {
        loaderText.textContent =
          `Loading ${url.split('/').pop()}… ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
      }
    },
    (err) => {
      console.warn(`[model] ${url} failed:`, err);
      tryLoad(index + 1);
    }
  );
}

function onModelLoaded(gltf, url) {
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
    const idleName =
      Object.keys(clips).find(n => /idle|stand/i.test(n)) ||
      Object.keys(clips)[0];
    if (idleName) clips[idleName].play();
  }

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
  }

  restPose = pelvisTarget.position.clone();
  hipsRestPos = npc.position.clone();

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xff4488, transparent: true, opacity: 0.65 })
  );
  marker.position.set(0, 0, 0.12);
  pelvisTarget.add(marker);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.11, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff9ec7, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = Math.PI / 2;
  pelvisTarget.add(ring);

  statusEl.textContent = `Model loaded (${url.split('/').pop()}) — pelvis bone ready`;
  loaderEl.classList.add('hidden');
  setTimeout(() => loaderEl.remove(), 500);
}

tryLoad(0);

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

let last = performance.now();
let frames = 0;
let fpsTime = 0;
let thrustPhase = 0;
let reachedClimax = false;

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
  if (npc && !input.active) {
    npc.rotation.y = Math.sin(t * 0.0003) * 0.12;
  }

  if (pelvisTarget) {
    let hit = false;
    for (const c of controllers) {
      if (hitTarget(c)) { hit = true; break; }
    }

    if (input.active && hit) {
      input.heat = Math.min(1, input.heat + dt * 0.85);
      thrustPhase += dt * (2.0 + input.heat * 4.0);
      const thrust = Math.sin(thrustPhase * Math.PI * 2);
      pelvisTarget.scale.setScalar(1 + thrust * 0.12 * (0.5 + input.heat));
      if (npc) {
        npc.position.copy(hipsRestPos);
        npc.position.z += thrust * 0.05 * input.heat;
        npc.rotation.y = Math.sin(t * 0.0004) * 0.05 + thrust * 0.06;
      }
      if (mixer && input.thrust) {
        const thrustClipName = Object.keys(clips).find(n => /dance|punch|thrust|wave|run/i.test(n));
        if (thrustClipName && !clips[thrustClipName].isRunning()) {
          clips[thrustClipName].play();
        }
      }

      input.moanTimer -= dt;
      if (input.moanTimer <= 0) {
        input.moanTimer = Math.max(0.5, 1.1 - input.heat * 0.6);
        playMoan();
      }

      if (input.heat >= 1 && !reachedClimax) {
        reachedClimax = true;
        playMoan();
        setTimeout(playMoan, 250);
        setTimeout(playMoan, 500);
        statusEl.textContent = 'Climax reached';
      }
    } else {
      input.heat = Math.max(0, input.heat - dt * 0.4);
      pelvisTarget.scale.setScalar(1);
      if (reachedClimax && input.heat <= 0.05) reachedClimax = false;
      if (npc) npc.position.copy(hipsRestPos);
    }

    hudTargetEl.textContent = hit ? 'HIT' : '—';
    hudTargetEl.style.color = hit ? '#3fb950' : '#ff2a6d';
    heatBarEl.style.width = `${input.heat * 100}%`;
  }

  renderer.render(scene, camera);
});

const vrButton = VRButton.createButton(renderer);
vrButton.textContent = 'Enter VR';
document.body.appendChild(vrButton);
vrButton.addEventListener('click', ensureAudio);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

if (!navigator.xr) {
  statusEl.textContent = 'WebXR unavailable — use Quest Browser or Chrome with XR extension.';
} else {
  navigator.xr.isSessionSupported('immersive-vr').then(ok => {
    statusEl.textContent = ok ? 'WebXR ready' : 'Immersive VR not supported on this device';
  });
}