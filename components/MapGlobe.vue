<template>
  <div class="map-globe" ref="containerRef">
    <canvas ref="canvasRef"></canvas>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const emits = defineEmits(['selectNode', 'selectPointUv']);

const props = defineProps({
  textureSrc: {
    type: String,
    required: true,
  },
  usePadding: {
    type: Boolean,
    default: false,
  },
  pointsEnabled: {
    type: Boolean,
    default: false,
  },
  pointsCount: {
    type: Number,
    default: 12000,
  },
  pointSize: {
    type: Number,
    default: 1.6,
  },
  pointsThreshold: {
    type: Number,
    default: 0.35,
  },
  pointsColor: {
    type: String,
    default: '#ffffff',
  },
  dataNodes: {
    type: Array,
    default: () => [],
  },
  dataLinks: {
    type: Array,
    default: () => [],
  },
  currentYear: {
    type: Number,
    default: null,
  },
  selectedNodeId: {
    type: String,
    default: null,
  },
  paintModeEnabled: {
    type: Boolean,
    default: false,
  },
  selectedPointUv: {
    type: Object,
    default: null,
  },
  selectedPointColor: {
    type: String,
    default: '#ffcc00',
  },
  selectedPointRadius: {
    type: Number,
    default: 0.004,
  },
  selectedRayLength: {
    type: Number,
    default: 0.2,
  },
  paintedRays: {
    type: Array,
    default: () => [],
  },
});

const canvasRef = ref(null);
const containerRef = ref(null);

let renderer;
let scene;
let camera;
let controls;
let sphere;
let points;
let animationId;
let resizeObserver;
let dataMeshes = [];
let dataLines = [];
let dataGroup;
let rayGroup;
let raycaster;
let pointer;
let hoveredNodeId = null;
let visibilityTexture;

function getSizeSource() {
  if (!containerRef.value) return null;
  const directWidth = containerRef.value.clientWidth;
  const directHeight = containerRef.value.clientHeight;
  if (directWidth > 0 && directHeight > 0) return containerRef.value;
  const parent = containerRef.value.parentElement;
  if (parent && parent.clientWidth > 0 && parent.clientHeight > 0) return parent;
  return containerRef.value;
}

function setRendererSize() {
  if (!renderer) return;
  const source = getSizeSource();
  if (!source) return;
  const width = source.clientWidth || 1;
  const height = source.clientHeight || 1;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function createPaddedTexture(image) {
  const width = 4096;
  const height = 2048;
  const latCoverage = 170 / 180;
  const drawHeight = height * latCoverage;
  const yOffset = (height - drawHeight) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const scale = Math.min(width / imageWidth, drawHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const scaledHeight = imageHeight * scale;
  const xOffset = (width - drawWidth) / 2;
  const yOffsetScaled = yOffset + (drawHeight - scaledHeight) / 2;

  ctx.drawImage(image, xOffset, yOffsetScaled, drawWidth, scaledHeight);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createVisibilityTexture(image) {
  if (props.usePadding) {
    return createPaddedTexture(image);
  }

  const canvas = document.createElement('canvas');
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function disposePoints() {
  if (!points) return;
  if (points.geometry) points.geometry.dispose();
  if (points.material) points.material.dispose();
  if (scene) scene.remove(points);
  points = null;
}

function disposeDataLayers() {
  dataMeshes.forEach((mesh) => {
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) mesh.material.dispose();
    if (mesh.parent) mesh.parent.remove(mesh);
  });
  dataLines.forEach((line) => {
    if (line.geometry) line.geometry.dispose();
    if (line.material) line.material.dispose();
    if (line.parent) line.parent.remove(line);
  });
  dataMeshes = [];
  dataLines = [];
}

function disposeRayLayers() {
  if (!rayGroup) return;
  rayGroup.children.forEach((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  });
  rayGroup.clear();
}

function createPointGeometryFromCount(count) {
  const target = Math.max(count, 100);
  const widthSegments = Math.max(32, Math.round(Math.sqrt(target * 2)));
  const heightSegments = Math.max(16, Math.round(widthSegments / 2));
  return new THREE.SphereGeometry(1.01, widthSegments, heightSegments);
}

function updatePointsUniforms() {
  if (!points?.material?.uniforms) return;
  points.material.uniforms.uColor.value.set(props.pointsColor);
  points.material.uniforms.uSize.value = props.pointSize;
  points.material.uniforms.uOpacity.value = 0.95;
  points.material.uniforms.uThreshold.value = props.pointsThreshold;
  const paintUv = props.selectedPointUv || { u: 0, v: 0 };
  points.material.uniforms.uPaintUv.value.set(1.0 - paintUv.u, 1.0 - paintUv.v);
  points.material.uniforms.uPaintColor.value.set(props.selectedPointColor);
  points.material.uniforms.uPaintRadius.value = props.selectedPointRadius;
  points.material.uniforms.uPaintEnabled.value =
    props.paintModeEnabled && props.selectedPointUv ? 1.0 : 0.0;
}

function createPointsFromTexture(texture) {
  if (!scene) return;
  disposePoints();
  visibilityTexture = texture;

  const geometry = createPointGeometryFromCount(props.pointsCount);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uVisibility: { value: texture },
      uColor: { value: new THREE.Color(props.pointsColor) },
      uSize: { value: props.pointSize },
      uOpacity: { value: 0.95 },
      uThreshold: { value: props.pointsThreshold },
      uPaintUv: { value: new THREE.Vector2(0, 0) },
      uPaintColor: { value: new THREE.Color(props.selectedPointColor) },
      uPaintRadius: { value: props.selectedPointRadius },
      uPaintEnabled: { value: 0.0 },
    },
    vertexShader: `
      uniform float uSize;
      varying vec2 vUv;
      void main() {
        vUv = vec2(1.0 - uv.x, 1.0 - uv.y);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = uSize;
      }
    `,
    fragmentShader: `
      uniform sampler2D uVisibility;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uThreshold;
      uniform vec2 uPaintUv;
      uniform vec3 uPaintColor;
      uniform float uPaintRadius;
      uniform float uPaintEnabled;
      varying vec2 vUv;
      void main() {
        vec4 sampleColor = texture2D(uVisibility, vUv);
        float luminance = dot(sampleColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        if (luminance < uThreshold || sampleColor.a < 0.1) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float dist = length(c);
        if (dist > 0.5) discard;
        vec3 finalColor = uColor;
        if (uPaintEnabled > 0.5) {
          float paintDist = distance(vUv, uPaintUv);
          if (paintDist < uPaintRadius) {
            finalColor = uPaintColor;
          }
        }
        gl_FragColor = vec4(finalColor, uOpacity);
      }
    `,
  });

  points = new THREE.Points(geometry, material);
  points.rotation.y = Math.PI;
  points.rotation.x = Math.PI;
  scene.add(points);
}

function isActiveByYear(item) {
  if (props.currentYear == null) return true;
  const start =
    typeof item.startYear === 'number' ? item.startYear : item.year;
  const end = typeof item.endYear === 'number' ? item.endYear : item.year;
  if (typeof start !== 'number' && typeof end !== 'number') return true;
  const safeStart = typeof start === 'number' ? start : end;
  const safeEnd = typeof end === 'number' ? end : start;
  return props.currentYear >= safeStart && props.currentYear <= safeEnd;
}

function getNodeColor(node) {
  if (node.color) return node.color;
  if (node.type === 'place') return '#ffd966';
  if (node.type === 'person') return '#9ad0ff';
  return '#ffffff';
}

function latLonToVector3(lat, lon, radius = 1.02) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function resolveCoords(nodeMap, nodeId) {
  const node = nodeMap.get(nodeId);
  if (!node) return null;
  if (typeof node.lat === 'number' && typeof node.lon === 'number') {
    return { lat: node.lat, lon: node.lon };
  }
  const refId = node.placeId || node.writtenIn || node.bornIn;
  if (!refId) return null;
  return resolveCoords(nodeMap, refId);
}

function createArcPoints(startVec, endVec, options = {}) {
  const segments = options.segments ?? 64;
  const height = options.height ?? 0.14;
  const radius = options.radius ?? 1.02;

  const startNorm = startVec.clone().normalize();
  const endNorm = endVec.clone().normalize();
  const angle = startNorm.angleTo(endNorm);
  const points = [];
  const sinAngle = Math.sin(angle) || 1e-6;

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const coeffA = Math.sin((1 - t) * angle) / sinAngle;
    const coeffB = Math.sin(t * angle) / sinAngle;
    const point = new THREE.Vector3()
      .addVectors(
        startNorm.clone().multiplyScalar(coeffA),
        endNorm.clone().multiplyScalar(coeffB)
      )
      .normalize();
    const altitude = Math.sin(Math.PI * t) * height;
    point.multiplyScalar(radius + altitude);
    points.push(point);
  }
  return points;
}

function createDataLayers() {
  if (!scene) return;
  disposeDataLayers();
  if (!props.dataNodes?.length && !props.dataLinks?.length) return;

  const nodeMap = new Map(props.dataNodes.map((node) => [node.id, node]));

  props.dataNodes.forEach((node) => {
    if (!isActiveByYear(node)) return;
    if (typeof node.lat !== 'number' || typeof node.lon !== 'number') return;
    const position = latLonToVector3(node.lat, node.lon, 1.03);
    const isSelected = node.id === props.selectedNodeId;
    const geometry = new THREE.SphereGeometry(isSelected ? 0.018 : 0.012, 16, 16);
    const color = getNodeColor(node);
    const material = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.userData = { node };
    (dataGroup || scene).add(mesh);
    dataMeshes.push(mesh);
  });

  props.dataLinks.forEach((link) => {
    if (!isActiveByYear(link)) return;
    const fromCoords = resolveCoords(nodeMap, link.from);
    const toCoords = resolveCoords(nodeMap, link.to);
    if (!fromCoords || !toCoords) return;

    const startVec = latLonToVector3(fromCoords.lat, fromCoords.lon, 1.02);
    const endVec = latLonToVector3(toCoords.lat, toCoords.lon, 1.02);
    const points = createArcPoints(startVec, endVec, {
      segments: 80,
      height: 0.18,
      radius: 1.02,
    });
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const color =
      link.type === 'influenced_by' ? '#ff9acb' : '#7fd0ff';
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
    });
    const line = new THREE.Line(geometry, material);
    (dataGroup || scene).add(line);
    dataLines.push(line);
  });
}

function uvToVector3(uv, radius = 1.01) {
  const theta = uv.u * Math.PI * 2;
  const phi = uv.v * Math.PI;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function createRay(ray, length, color) {
  const base = ray.position
    ? new THREE.Vector3(ray.position.x, ray.position.y, ray.position.z)
    : uvToVector3(ray, 1.01);
  const dir = base.clone().normalize();
  const tip = base.clone().add(dir.multiplyScalar(length));
  const geometry = new THREE.BufferGeometry().setFromPoints([base, tip]);
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
  });
  return new THREE.Line(geometry, material);
}

function createRayLayers() {
  if (!rayGroup) return;
  disposeRayLayers();
  props.paintedRays.forEach((ray) => {
    const line = createRay(ray, ray.length, ray.color);
    rayGroup.add(line);
  });
}

function getIntersections(event) {
  if (!renderer || !camera || !raycaster || !pointer) {
    return { nodeHits: [], globeHits: [], pointHits: [] };
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const nodeHits = raycaster.intersectObjects(dataMeshes, false);
  const globeHits = sphere ? raycaster.intersectObject(sphere, false) : [];
  const pointHits = points ? raycaster.intersectObject(points, false) : [];
  return { nodeHits, globeHits, pointHits };
}

function handlePointerMove(event) {
  const { nodeHits } = getIntersections(event);
  const hit = nodeHits[0]?.object;
  const nodeId = hit?.userData?.node?.id ?? null;
  if (nodeId !== hoveredNodeId) {
    hoveredNodeId = nodeId;
    if (renderer?.domElement) {
      if (hoveredNodeId) {
        renderer.domElement.style.cursor = 'pointer';
      } else if (props.paintModeEnabled) {
        renderer.domElement.style.cursor = 'crosshair';
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    }
  }
}

function handleClick(event) {
  const { nodeHits, pointHits } = getIntersections(event);
  const node = nodeHits[0]?.object?.userData?.node;
  if (node) {
    emits('selectNode', node);
    return;
  }
  if (!props.paintModeEnabled) return;
  const pointHit = pointHits[0];
  if (pointHit && points?.geometry?.attributes?.uv) {
    const uvAttr = points.geometry.attributes.uv;
    const index = pointHit.index ?? 0;
    const rawU = uvAttr.getX(index);
    const rawV = uvAttr.getY(index);
    let position = null;
    if (points.geometry.attributes.position) {
      const posAttr = points.geometry.attributes.position;
      position = {
        x: posAttr.getX(index),
        y: posAttr.getY(index),
        z: posAttr.getZ(index),
      };
    }
    emits('selectPointUv', {
      u: rawU,
      v: rawV,
      position,
    });
  }
}

function createPointsFromImage(image) {
  const texture = createVisibilityTexture(image);
  createPointsFromTexture(texture);
}

function loadTexture(src) {
  if (!sphere) return;
  if (props.pointsEnabled) {
    const image = new Image();
    image.onload = () => {
      createPointsFromImage(image);
      if (sphere.material.map) sphere.material.map.dispose();
      sphere.material.map = null;
      sphere.material.color.set('#000000');
      sphere.material.needsUpdate = true;
    };
    image.onerror = (error) => {
      console.error('Failed to load globe texture:', error);
    };
    image.src = src;
    return;
  }

  if (props.usePadding) {
    const image = new Image();
    image.onload = () => {
      const texture = createPaddedTexture(image);
      texture.center.set(0.5, 0.5);
      texture.rotation = Math.PI;
      if (sphere.material.map) sphere.material.map.dispose();
      sphere.material.map = texture;
      sphere.material.color.set('#ffffff');
      sphere.material.needsUpdate = true;
    };
    image.onerror = (error) => {
      console.error('Failed to load globe texture:', error);
    };
    image.src = src;
    return;
  }

  const loader = new THREE.TextureLoader();
  loader.load(
    src,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.center.set(0.5, 0.5);
      texture.rotation = Math.PI;
      if (sphere.material.map) sphere.material.map.dispose();
      sphere.material.map = texture;
      sphere.material.color.set('#ffffff');
      sphere.material.needsUpdate = true;
    },
    undefined,
    (error) => {
      console.error('Failed to load globe texture:', error);
    }
  );
}

function animate() {
  animationId = requestAnimationFrame(animate);
  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
}

onMounted(() => {
  if (!canvasRef.value || !containerRef.value) return;

  renderer = new THREE.WebGLRenderer({
    canvas: canvasRef.value,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.domElement.style.cursor = 'grab';

  scene = new THREE.Scene();
  scene.background = null;

  const width = containerRef.value.clientWidth || 1;
  const height = containerRef.value.clientHeight || 1;

  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  camera.position.set(0, 0, 2.6);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
  directionalLight.position.set(3, 2, 2);
  scene.add(directionalLight);

  const geometry = new THREE.SphereGeometry(1, 64, 64);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.9,
  });
  sphere = new THREE.Mesh(geometry, material);
  sphere.rotation.y = Math.PI;
  sphere.rotation.x = Math.PI;
  scene.add(sphere);
  dataGroup = new THREE.Group();
  sphere.add(dataGroup);
  rayGroup = new THREE.Group();
  sphere.add(rayGroup);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.6;
  controls.maxDistance = 4.0;

  raycaster = new THREE.Raycaster();
  raycaster.params.Points.threshold = Math.max(props.selectedPointRadius * 2, 0.002);
  pointer = new THREE.Vector2();
  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('click', handleClick);

  setRendererSize();
  requestAnimationFrame(() => setRendererSize());
  loadTexture(props.textureSrc);
  animate();

  resizeObserver = new ResizeObserver(() => setRendererSize());
  resizeObserver.observe(containerRef.value);
  createDataLayers();
  createRayLayers();
});

onBeforeUnmount(() => {
  if (resizeObserver && containerRef.value) {
    resizeObserver.unobserve(containerRef.value);
  }
  if (renderer?.domElement) {
    renderer.domElement.removeEventListener('pointermove', handlePointerMove);
    renderer.domElement.removeEventListener('click', handleClick);
  }
  if (animationId) cancelAnimationFrame(animationId);
  if (controls) controls.dispose();
  disposePoints();
  disposeDataLayers();
  disposeRayLayers();
  if (dataGroup && sphere) {
    sphere.remove(dataGroup);
    dataGroup = null;
  }
  if (rayGroup && sphere) {
    sphere.remove(rayGroup);
    rayGroup = null;
  }
  visibilityTexture = null;
  if (sphere) {
    sphere.geometry.dispose();
    if (sphere.material.map) sphere.material.map.dispose();
    sphere.material.dispose();
  }
  if (renderer) renderer.dispose();
});

watch(
  () => props.textureSrc,
  (nextSrc) => {
    if (nextSrc) loadTexture(nextSrc);
  }
);

watch(
  () => props.selectedPointRadius,
  (radius) => {
    if (!raycaster) return;
    raycaster.params.Points.threshold = Math.max(radius * 2, 0.002);
  }
);

watch(
  () => props.paintModeEnabled,
  (enabled) => {
    if (!renderer?.domElement) return;
    if (hoveredNodeId) {
      renderer.domElement.style.cursor = 'pointer';
      return;
    }
    renderer.domElement.style.cursor = enabled ? 'crosshair' : 'grab';
  }
);

watch(
  () => [
    props.pointsEnabled,
    props.pointsCount,
    props.pointSize,
    props.pointsThreshold,
    props.pointsColor,
    props.usePadding,
    props.paintModeEnabled,
    props.selectedPointUv,
    props.selectedPointColor,
    props.selectedPointRadius,
    props.selectedRayLength,
    props.paintedRays,
  ],
  () => {
    if (props.pointsEnabled) {
      if (props.pointsCount && visibilityTexture) {
        createPointsFromTexture(visibilityTexture);
      } else {
        if (props.textureSrc) loadTexture(props.textureSrc);
      }
      updatePointsUniforms();
      createRayLayers();
      return;
    }
    if (props.textureSrc) loadTexture(props.textureSrc);
  }
);

watch(
  () => [props.dataNodes, props.dataLinks, props.currentYear, props.selectedNodeId],
  () => {
    createDataLayers();
  }
);
</script>

<style scoped>
.map-globe {
  position: absolute;
  inset: 0;
}

.map-globe canvas {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
