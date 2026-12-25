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

// Player rig
const player = new THREE.Group();
player.position.set(0, 0, 2.4);
scene.add(player);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.6, 0);
player.add(camera);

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

// Lighting
const hemi = new THREE.HemisphereLight(0x8090ff, 0x1a0a14, 0.6);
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
const rimLight = new THREE.DirectionalLight(0xff2a6d, 1.2);
rimLight.position.set(-3, 2, -3);
const fillLight = new THREE.PointLight(0x88aaff, 1.5, 10, 2);
fillLight.position.set(0, 2, 2.5);
scene.add(hemi, keyLight, rimLight, fillLight);

function setLighting(preset) {
  if (preset === 'warm') {
    hemi.color.setHex(0x8090ff); hemi.groundColor.setHex(0x1a0a14); hemi.intensity = 0.6;
    keyLight.color.setHex(0xffd7e6); keyLight.intensity = 2.4;
    rimLight.color.setHex(0xff2a6d); rimLight.intensity = 1.2;
    fillLight.color.setHex(0x88aaff); fillLight.intensity = 1.5;
    scene.fog.color.setHex(0x05060a); scene.background.setHex(0x05060a);
  } else if (preset === 'cool') {
    hemi.color.setHex(0x4060ff); hemi.groundColor.setHex(0x050810); hemi.intensity = 0.8;
    keyLight.color.setHex(0x9ecfff); keyLight.intensity = 2.6;
    rimLight.color.setHex(0xff00aa); rimLight.intensity = 1.6;
    fillLight.color.setHex(0x00ffff); fillLight.intensity = 1.8;
    scene.fog.color.setHex(0x050810); scene.background.setHex(0x050810);
  } else {
    hemi.color.setHex(0x302040); hemi.groundColor.setHex(0x050308); hemi.intensity = 0.3;
    keyLight.color.setHex(0xff6aaa); keyLight.intensity = 1.6;
    rimLight.color.setHex(0x6a2aff); rimLight.intensity = 1.4;
    fillLight.color.setHex(0xff88cc); fillLight.intensity = 0.6;
    scene.fog.color.setHex(0x050308); scene.background.setHex(0x050308);
  }
}

// Floor + Bed
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 64),
  new THREE.MeshStandardMaterial({ color: 0x0c0e18, roughness: 0.35, metalness: 0.6, envMapIntensity: 0.6 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const bed = new THREE.Group();
const frame = new THREE.Mesh(
  new THREE.BoxGeometry(1.6, 0.32, 2.1),
  new THREE.MeshStandardMaterial({ color: 0x2a1a24, roughness: 0.6, metalness: 0.2 })
);
frame.position.y = 0.16;
frame.castShadow = true;
frame.receiveShadow = true;
bed.add(frame);

const mattress = new THREE.Mesh(
  new THREE.BoxGeometry(1.54, 0.18, 2.04),
  new THREE.MeshStandardMaterial({ color: 0xd9c8d4, roughness: 0.85 })
);
mattress.position.y = 0.41;
mattress.castShadow = true;
mattress.receiveShadow = true;
bed.add(mattress);

const pillow = new THREE.Mesh(
  new THREE.BoxGeometry(1.1, 0.12, 0.42),
  new THREE.MeshStandardMaterial({ color: 0xf2e6ee, roughness: 0.9 })
);
pillow.position.set(0, 0.55, -0.75);
pillow.castShadow = true;
bed.add(pillow);

bed.position.set(0, 0, -1.4);
scene.add(bed);

// ---------- Character Model ----------
const MODEL_URLS = [
  'https://threejs.org/examples/models/gltf/Michelle.glb',
  'https://threejs.org/examples/models/gltf/Xbot.glb',
  'https://threejs.org/examples/models/gltf/Soldier.glb'
];
const draco = new DRACOLoader();
draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

let npc = null, mixer = null, clips = {}, pelvisTarget = null;
let originalMaterials = new Map();
let currentOutfit = 'clothed';
let fallbackPoses = {};
let bones = {};

function tryLoad(i) {
  if (i >= MODEL_URLS.length) {
    loaderText.textContent = 'All model URLs failed';
    return;
  }
  loaderText.textContent = `Loading ${MODEL_URLS[i].split('/').pop()}…`;
  loader.load(MODEL_URLS[i], onModelLoaded, (xhr) => {
    if (xhr.total) loaderText.textContent = `Loading… ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
  }, () => tryLoad(i + 1));
}

function onModelLoaded(gltf) {
  npc = gltf.scene;
  npc.position.set(0, 0, 0.15);
  npc.scale.setScalar(1.0);
  npc.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (!originalMaterials.has(o.name)) originalMaterials.set(o.name, o.material);
    }
    if (o.isBone) {
      const n = o.name.toLowerCase();
      if (/pelvis|hips/i.test(n)) pelvisTarget = o;
      if (/spine/i.test(n) && !bones.spine) bones.spine = o;
      if (/thigh|upleg/i.test(n)) bones.thigh = o;
      if (/shin|calf|leg/i.test(n)) bones.shin = o;
      if (/arm.*upper|upperarm/i.test(n)) bones.arm = o;
      if (/forearm|elbow/i.test(n)) bones.forearm = o;
    }
  });
  scene.add(npc);

  if (gltf.animations?.length) {
    mixer = new THREE.AnimationMixer(npc);
    for (const clip of gltf.animations) clips[clip.name] = mixer.clipAction(clip);
    const idle = Object.keys(clips).find(n => /idle|stand/i.test(n)) || Object.keys(clips)[0];
    if (idle) clips[idle].play();
  }

  npc.traverse(o => { if (o.isBone) fallbackPoses[o.uuid] = o.rotation.clone(); });

  if (!pelvisTarget) {
    const box = new THREE.Box3().setFromObject(npc);
    const c = box.getCenter(new THREE.Vector3());
    pelvisTarget = new THREE.Object3D();
    pelvisTarget.position.copy(c);
    npc.add(pelvisTarget);
  }

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xff4488, transparent: true, opacity: 0.65 })
  );
  marker.position.set(0, 0, 0.1);
  pelvisTarget.add(marker);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.075, 0.1, 32),
    new THREE.MeshBasicMaterial({ color: 0xff9ec7, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  ring.rotation.x = Math.PI / 2;
  pelvisTarget.add(ring);

  loaderEl.classList.add('hidden');
  setTimeout(() => loaderEl.remove(), 500);
  statusEl.textContent = 'Model loaded — pelvis bone found';
}

function setOutfit(mode) {
  currentOutfit = mode;
  if (!npc) return;
  npc.traverse(o => {
    if (!o.isMesh) return;
    const name = (o.name || '').toLowerCase();
    const isClothing = /cloth|shirt|pant|dress|skirt|jacket|hat|shoe|belt|bra|underwear/i.test(name);
    if (mode === 'topless') {
      if (isClothing) o.visible = false;
      else if (o.material?.color) o.material.color.setHex(0xe8b89a);
    } else {
      o.visible = true;
      if (originalMaterials.has(o.name)) o.material = originalMaterials.get(o.name);
    }
  });
  statusEl.textContent = `Outfit: ${mode}`;
}

function resetPose() {
  if (!npc) return;
  npc.traverse(o => {
    if (o.isBone && fallbackPoses[o.uuid]) o.rotation.copy(fallbackPoses[o.uuid]);
  });
}

function setPose(pose) {
  if (!npc) return;
  resetPose();
  if (mixer) for (const a of Object.values(clips)) a.stop();

  if (pose === 'sit' || pose === 'sit_lap') {
    // Sit character on edge of bed
    npc.position.set(0, -0.28, 0.25);
    if (bones.thigh) {
      bones.thigh.rotation.x = -1.35;
    }
    if (bones.shin) {
      bones.shin.rotation.x = 0.9;
    }
    if (bones.spine) {
      bones.spine.rotation.x = 0.15;
    }
    if (pose === 'sit_lap' && bones.arm) {
      bones.arm.rotation.x = -0.5;
      if (bones.forearm) bones.forearm.rotation.x = -0.4;
    }
  } else if (pose === 'lean') {
    npc.position.set(0, -0.28, 0.1);
    if (bones.spine) bones.spine.rotation.x = -0.35;
    if (bones.thigh) bones.thigh.rotation.x = -1.1;
  } else if (pose === 'action') {
    npc.position.set(0, -0.28, 0.1);
    if (bones.thigh) bones.thigh.rotation.x = -1.3;
    if (bones.spine) {
      const t = performance.now() * 0.01;
      bones.spine.rotation.x = 0.15 + Math.sin(t) * 0.1;
    }
  } else {
    npc.position.set(0, 0, 0.15);
  }
  statusEl.textContent = `Pose: ${pose}`;
}

// ---------- XR Controllers ----------
const controllerModelFactory = new XRControllerModelFactory();
const controllers = [];

for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(controllerModelFactory.createControllerModel(grip));
  player.add(grip);
  player.add(c);

  const ray = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -4)]),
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

  c.addEventListener('connected', (e) => {
    c.userData.gamepad = e.data.gamepad;
    c.userData.handedness = e.data.handedness || (i === 0 ? 'left' : 'right');
  });
  c.addEventListener('disconnected', () => { c.userData.gamepad = null; });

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

// ---------- Audio ----------
let audioCtx = null, masterGain = null;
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

// ---------- Menu wiring ----------
const menuEl = document.getElementById('menu');
document.getElementById('menu-toggle').addEventListener('click', () => menuEl.classList.toggle('open'));
document.querySelectorAll('[data-outfit]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-outfit]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setOutfit(btn.dataset.outfit);
  });
});
document.querySelectorAll('[data-pose]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-pose]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setPose(btn.dataset.pose);
  });
});
document.querySelectorAll('[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (btn.dataset.view === 'sit') {
      player.position.set(0, 0, 0.85);
      camera.position.set(0, 1.15, 0);
    } else if (btn.dataset.view === 'bed') {
      player.position.set(0, 0, 1.2);
      camera.position.set(0, 1.35, 0);
    } else {
      camera.position.set(0, 1.6, 0);
    }
  });
});
document.querySelectorAll('[data-light]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-light]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setLighting(btn.dataset.light);
  });
});

// ---------- Locomotion + Loop ----------
let last = performance.now(), frames = 0, fpsTime = 0;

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

  // VR Thumbstick locomotion
  let moveX = 0, moveZ = 0, turnY = 0;
  for (const c of controllers) {
    const gp = c.userData.gamepad;
    if (!gp) continue;
    const ax = gp.axes[2] || 0;
    const ay = gp.axes[3] || 0;
    if (c.userData.handedness === 'left') {
      if (Math.abs(ax) > 0.15) moveX = ax;
      if (Math.abs(ay) > 0.15) moveZ = ay;
    } else if (c.userData.handedness === 'right') {
      if (Math.abs(ax) > 0.15) turnY = ax;
    }
  }

  if (moveX !== 0 || moveZ !== 0) {
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    camDir.y = 0;
    camDir.normalize();
    const camRight = new THREE.Vector3().crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();
    const speed = 2.2 * dt;
    player.position.addScaledVector(camDir, -moveZ * speed);
    player.position.addScaledVector(camRight, moveX * speed);
    const r = Math.hypot(player.position.x, player.position.z);
    if (r > 8) {
      player.position.x *= 8 / r;
      player.position.z *= 8 / r;
    }
  }
  if (turnY !== 0) player.rotation.y -= turnY * 1.8 * dt;

  if (mixer) mixer.update(dt);
  if (npc && !['sit', 'sit_lap', 'lean', 'action'].includes(currentPose)) {
    npc.rotation.y = Math.sin(t * 0.0003) * 0.08;
  }

  if (pelvisTarget) {
    let hit = false;
    for (const c of controllers) if (hitTarget(c)) { hit = true; break; }

    if (input.active && hit) {
      input.heat = Math.min(1, input.heat + dt * 0.85);
      if (input.thrust) pelvisTarget.scale.setScalar(1 + Math.sin(t * 0.02) * 0.08);
      input.moanTimer -= dt;
      if (input.moanTimer <= 0) { input.moanTimer = 1.1; playMoan(); }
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
    statusEl.textContent = ok ? 'WebXR ready' : 'Immersive VR not supported';
  });
}

let currentPose = 'idle';
// expose pose state for the sway check
const origSetPose = setPose;
setPose = function(p) { currentPose = p; origSetPose(p); };

tryLoad(0);