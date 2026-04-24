import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createIcons, Pause, Play, RotateCcw } from "lucide";
import earthMapUrl from "./assets/textures/earth_atmos_2048.jpg";
import earthNormalUrl from "./assets/textures/earth_normal_2048.jpg";
import earthSpecularUrl from "./assets/textures/earth_specular_2048.jpg";
import earthCloudsUrl from "./assets/textures/earth_clouds_1024.png";

createIcons({ icons: { Pause, Play, RotateCcw } });

const canvas = document.querySelector("#globe-canvas");
const statusEl = document.querySelector("#region-status");
const nameEl = document.querySelector("#continent-name");
const detailEl = document.querySelector("#continent-detail");
const spinButton = document.querySelector("#toggle-spin");
const resetButton = document.querySelector("#reset-view");
const continentButtons = [...document.querySelectorAll(".continent-button")];

const continents = [
  {
    name: "North America",
    lat: 44,
    lon: -103,
    color: 0xef476f,
    detail: "Arctic coasts, broad plains, mountain chains, islands, and tropical edges."
  },
  {
    name: "South America",
    lat: -18,
    lon: -62,
    color: 0xf78c2b,
    detail: "The Andes, Amazon Basin, Atlantic coastlines, and the long taper to Patagonia."
  },
  {
    name: "Europe",
    lat: 52,
    lon: 15,
    color: 0xffd166,
    detail: "A compact, highly indented continent stretching from the Atlantic to the Urals."
  },
  {
    name: "Africa",
    lat: 3,
    lon: 21,
    color: 0x06d6a0,
    detail: "Sahara, savannas, rift valleys, rainforests, and coasts on two oceans."
  },
  {
    name: "Asia",
    lat: 34,
    lon: 91,
    color: 0x118ab2,
    detail: "The largest continent, spanning tundra, deserts, high plateaus, and archipelagos."
  },
  {
    name: "Australia",
    lat: -25,
    lon: 134,
    color: 0x8e5cf7,
    detail: "Australia and nearby island regions, surrounded by the Indian and Pacific Oceans."
  },
  {
    name: "Antarctica",
    lat: -82,
    lon: 18,
    color: 0xd7f9ff,
    detail: "The southern polar continent, ringed by ocean and covered by immense ice sheets."
  }
];

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x07111f, 8, 18);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 0.9, 6.3);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3.35;
controls.maxDistance = 8.6;
controls.rotateSpeed = 0.65;
controls.zoomSpeed = 0.72;
controls.enablePan = false;

const globeGroup = new THREE.Group();
scene.add(globeGroup);

const textureLoader = new THREE.TextureLoader();

const earthTexture = textureLoader.load(earthMapUrl);
earthTexture.colorSpace = THREE.SRGBColorSpace;
const bumpTexture = textureLoader.load(earthNormalUrl);
const specTexture = textureLoader.load(earthSpecularUrl);

const earth = new THREE.Mesh(
  new THREE.SphereGeometry(2, 96, 96),
  new THREE.MeshStandardMaterial({
    map: earthTexture,
    bumpMap: bumpTexture,
    bumpScale: 0.065,
    roughnessMap: specTexture,
    roughness: 0.62,
    metalness: 0.05
  })
);
globeGroup.add(earth);

const atmosphere = new THREE.Mesh(
  new THREE.SphereGeometry(2.045, 96, 96),
  new THREE.MeshBasicMaterial({
    color: 0x9be7ff,
    transparent: true,
    opacity: 0.16,
    side: THREE.BackSide
  })
);
globeGroup.add(atmosphere);

const cloudTexture = textureLoader.load(earthCloudsUrl);
cloudTexture.colorSpace = THREE.SRGBColorSpace;
const clouds = new THREE.Mesh(
  new THREE.SphereGeometry(2.025, 96, 96),
  new THREE.MeshLambertMaterial({
    map: cloudTexture,
    transparent: true,
    opacity: 0.38,
    depthWrite: false
  })
);
globeGroup.add(clouds);

const starField = createStarField();
scene.add(starField);

const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
scene.add(ambientLight);

const sun = new THREE.DirectionalLight(0xffffff, 3.2);
sun.position.set(4.5, 2.8, 4);
scene.add(sun);

const rim = new THREE.DirectionalLight(0x86f7ff, 1.2);
rim.position.set(-3, 1, -4);
scene.add(rim);

const markerGroup = new THREE.Group();
globeGroup.add(markerGroup);
const markers = new Map();
const labels = new Map();

continents.forEach((continent) => {
  const marker = createMarker(continent);
  markerGroup.add(marker.root);
  markers.set(continent.name, marker);

  const label = document.createElement("div");
  label.className = "continent-label";
  label.textContent = continent.name;
  document.body.append(label);
  labels.set(continent.name, label);
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let selected = continents[0];
let spinning = true;
let targetQuaternion = null;
let userMoved = false;

selectContinent(selected.name, false);

spinButton.addEventListener("click", () => {
  spinning = !spinning;
  setSpinButtonIcon();
});

resetButton.addEventListener("click", () => {
  spinning = true;
  setSpinButtonIcon();
  userMoved = false;
  controls.reset();
  globeGroup.quaternion.identity();
  selectContinent("North America", false);
});

continentButtons.forEach((button) => {
  button.addEventListener("click", () => selectContinent(button.dataset.continent, true));
});

canvas.addEventListener("pointerdown", () => {
  userMoved = true;
  targetQuaternion = null;
});

canvas.addEventListener("pointermove", (event) => {
  const hit = pickMarker(event);
  canvas.style.cursor = hit ? "pointer" : controls.dragging ? "grabbing" : "grab";
});

canvas.addEventListener("click", (event) => {
  const hit = pickMarker(event);
  if (hit) {
    selectContinent(hit.name, true);
  }
});

window.addEventListener("resize", resize);
resize();
renderer.setAnimationLoop(animate);

function createMarker(continent) {
  const root = new THREE.Group();
  root.name = continent.name;
  root.position.copy(latLonToVector3(continent.lat, continent.lon, 2.075));
  root.lookAt(root.position.clone().multiplyScalar(2));

  const color = continent.color;
  const pin = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 24, 24),
    new THREE.MeshBasicMaterial({ color })
  );
  pin.userData.continent = continent.name;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.12, 36),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    })
  );
  ring.userData.continent = continent.name;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.18, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    })
  );
  halo.userData.continent = continent.name;

  root.add(halo, ring, pin);
  return { root, pin, ring, halo, continent };
}

function createStarField() {
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  for (let i = 0; i < 900; i += 1) {
    const radius = THREE.MathUtils.randFloat(11, 17);
    const theta = THREE.MathUtils.randFloat(0, Math.PI * 2);
    const phi = Math.acos(THREE.MathUtils.randFloatSpread(2));
    positions.push(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi)
    );
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xf7f3e8,
    size: 0.018,
    transparent: true,
    opacity: 0.74
  });
  return new THREE.Points(geometry, material);
}

function pickMarker(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([...markers.values()].flatMap((item) => [item.pin, item.ring, item.halo]));
  const continentName = hits[0]?.object?.userData?.continent;
  return continents.find((continent) => continent.name === continentName);
}

function selectContinent(name, rotateTo) {
  selected = continents.find((continent) => continent.name === name) ?? continents[0];
  statusEl.textContent = `Viewing ${selected.name}`;
  nameEl.textContent = selected.name;
  detailEl.textContent = selected.detail;

  continentButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.continent === selected.name);
  });

  if (rotateTo) {
    spinning = false;
    setSpinButtonIcon();
    targetQuaternion = quaternionForContinent(selected);
  }
}

function setSpinButtonIcon() {
  spinButton.innerHTML = spinning ? '<i data-lucide="pause"></i>' : '<i data-lucide="play"></i>';
  spinButton.setAttribute("aria-label", spinning ? "Pause rotation" : "Play rotation");
  spinButton.setAttribute("title", spinning ? "Pause rotation" : "Play rotation");
  createIcons({ icons: { Pause, Play, RotateCcw } });
}

function quaternionForContinent(continent) {
  const position = latLonToVector3(continent.lat, continent.lon, 1).normalize();
  const targetDirection = new THREE.Vector3(0, 0, 1);
  return new THREE.Quaternion().setFromUnitVectors(position, targetDirection).multiply(
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.18)
  );
}

function latLonToVector3(lat, lon, radius) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function updateLabels() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const cameraDirection = new THREE.Vector3();
  camera.getWorldDirection(cameraDirection);

  markers.forEach((marker, name) => {
    const worldPosition = new THREE.Vector3();
    marker.root.getWorldPosition(worldPosition);
    const facing = worldPosition.clone().normalize().dot(cameraDirection.clone().negate());
    const projected = worldPosition.clone().project(camera);
    const visible = facing > 0.18 && projected.z < 1;
    const label = labels.get(name);
    label.classList.toggle("visible", visible);
    label.style.left = `${(projected.x * 0.5 + 0.5) * width}px`;
    label.style.top = `${(-projected.y * 0.5 + 0.5) * height}px`;
  });
}

function animate(time) {
  const seconds = time * 0.001;

  if (spinning && !userMoved) {
    globeGroup.rotation.y += 0.0018;
  } else if (spinning) {
    globeGroup.rotation.y += 0.0008;
  }

  if (targetQuaternion) {
    globeGroup.quaternion.slerp(targetQuaternion, 0.055);
    if (globeGroup.quaternion.angleTo(targetQuaternion) < 0.002) {
      targetQuaternion = null;
    }
  }

  clouds.rotation.y += 0.00042;
  atmosphere.scale.setScalar(1 + Math.sin(seconds * 1.15) * 0.008);
  starField.rotation.y -= 0.00012;

  markers.forEach((marker, name) => {
    const isActive = name === selected.name;
    const pulse = 1 + Math.sin(seconds * 3.2) * (isActive ? 0.22 : 0.08);
    marker.ring.scale.setScalar(isActive ? pulse * 1.36 : pulse);
    marker.halo.scale.setScalar(isActive ? 1.9 + Math.sin(seconds * 2.2) * 0.22 : 1.2);
    marker.pin.scale.setScalar(isActive ? 1.45 : 1);
    marker.halo.material.opacity = isActive ? 0.34 : 0.15;
  });

  controls.update();
  updateLabels();
  renderer.render(scene, camera);
}
