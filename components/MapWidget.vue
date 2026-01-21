<template>
    <div class="map-widget" :class="{ 'map-widget--fullscreen': isFullScreen }" ref="mapWidget">
        <div class="map-widget__current-year">{{ formattedCurrentYear }}</div>

        <div class="map-widget__container">
            <ClientOnly>
                <MapGlobe
                    :texture-src="mapSrc"
                    :points-enabled="globeDotsEnabled"
                    :points-count="globeDotsCount"
                    :point-size="globeDotSize"
                    :points-threshold="globeDotsThreshold"
                    :data-nodes="globeNodes"
                    :data-links="globeLinks"
                    :current-year="currentYear"
                    :selected-node-id="selectedNode?.id"
                    :paint-mode-enabled="paintModeEnabled"
                    :selected-point-uv="selectedPointUv"
                    :selected-point-color="selectedPointColor"
                    :selected-point-radius="selectedPointRadius"
                    :selected-ray-length="selectedRayLength"
                    :painted-rays="pointRays"
                    @select-node="handleGlobeSelect"
                    @select-point-uv="handlePointSelectUv"
                />
                <MapGlobeControls
                    v-model:points-enabled="globeDotsEnabled"
                    v-model:points-count="globeDotsCount"
                    v-model:point-size="globeDotSize"
                    v-model:points-threshold="globeDotsThreshold"
                    :selected-node="selectedNode"
                    :selected-node-color="selectedNode?.color"
                    @update:selected-node-color="updateSelectedNodeColor"
                    @save-nodes="saveNodesJson"
                    :paint-mode-enabled="paintModeEnabled"
                    @update:paint-mode-enabled="paintModeEnabled = $event"
                    :selected-point-uv="selectedPointUv"
                    :selected-point-color="selectedPointColor"
                    @update:selected-point-color="updateSelectedPointColor"
                    :selected-point-radius="selectedPointRadius"
                    @update:selected-point-radius="updateSelectedPointRadius"
                    :selected-ray-length="selectedRayLength"
                    @update:selected-ray-length="updateSelectedRayLength"
                    @add-point-paint="addPointPaint"
                    @save-point-paints="savePointPaints"
                    @clear-point-selection="clearPointSelection"
                />
            </ClientOnly>

            <!-- Модальное окно -->
            <ModalWindow v-if="modalVisible" @close="closeModal">
                <template #header>
                    <h2 class="modal-title">{{ selectedNode?.name }}</h2>
                    <p class="modal-founded" v-if="selectedNode?.type">
                        {{ selectedNode.type }}
                    </p>
                </template>
                <template #body>
                    <p class="modal-description" v-if="selectedNode?.description">
                        {{ selectedNode.description }}
                    </p>
                    <p class="modal-period-year" v-if="selectedNode?.year">
                        <em>{{ selectedNode.year }}</em>
                    </p>
                    <p class="modal-period-year" v-if="selectedNode?.lat && selectedNode?.lon">
                        <em>{{ selectedNode.lat }}, {{ selectedNode.lon }}</em>
                    </p>
                </template>
            </ModalWindow>
        </div>

        <MapControls v-model:currentYear="currentYear" :minYear="minYear" :maxYear="maxYear"
            @toggleFullScreen="toggleFullScreen" :isFullScreen="isFullScreen" />
    </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import MapControls from './MapControls.vue';
import ModalWindow from './ModalWindow.vue';
import MapGlobe from './MapGlobe.vue';
import MapGlobeControls from './MapGlobeControls.vue';
import { formatYearTooltip } from '@/composables/mapUtils';
import gsap from 'gsap';
import debounce from 'lodash/debounce';
import mapTextureUrl from '@/assets/map/World_map_blank_without_borders.svg?url';

const mapSrc = ref(mapTextureUrl);
const globeDotsEnabled = ref(true);
const globeDotsCount = ref(180000);
const globeDotSize = ref(2);
const globeDotsThreshold = ref(0.001);
const globeNodes = ref([]);
const globeLinks = ref([]);
const currentYear = ref(0);
const selectedNode = ref(null);
const modalVisible = ref(false);
const isFullScreen = ref(false);
const nodesMeta = ref({ version: 2, title: 'Literature nodes' });
const selectedPointUv = ref(null);
const selectedPointColor = ref('#ffcc00');
const selectedPointRadius = ref(0.004);
const selectedRayLength = ref(0.2);
const pointRays = ref([]);
const selectedPaintIndex = ref(null);
const paintModeEnabled = ref(false);

const minYear = ref(0);
const maxYear = ref(0);

function updateYearBounds() {
    const years = [];
    const collectYear = (value) => {
        if (typeof value === 'number' && !Number.isNaN(value)) {
            years.push(value);
        }
    };

    globeNodes.value.forEach((node) => {
        collectYear(node.year);
        collectYear(node.startYear);
        collectYear(node.endYear);
        collectYear(node.birthYear);
        collectYear(node.deathYear);
    });

    globeLinks.value.forEach((link) => {
        collectYear(link.startYear);
        collectYear(link.endYear);
        collectYear(link.year);
    });

    if (years.length) {
        minYear.value = Math.min(...years);
        maxYear.value = Math.max(...years);
        if (!currentYear.value) {
            currentYear.value = minYear.value;
        }
    } else {
        minYear.value = -4500;
        maxYear.value = new Date().getFullYear();
        if (!currentYear.value) {
            currentYear.value = minYear.value;
        }
    }
}

async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}`);
    }
    return response.json();
}

onMounted(async () => {
    try {
        const [nodesData, linksData] = await Promise.all([
            fetchJson('/data/literature_nodes.json'),
            fetchJson('/data/literature_links.json'),
        ]);
        nodesMeta.value = nodesData.meta || nodesMeta.value;
        globeNodes.value = nodesData.nodes || [];
        globeLinks.value = linksData.links || [];
        updateYearBounds();
    } catch (error) {
        console.error(error.message);
    }
});

const debouncedCurrentYear = ref(currentYear.value);

watch(
    () => currentYear.value,
    debounce((newYear) => {
        debouncedCurrentYear.value = newYear;
    }, 100)
);

const formattedCurrentYear = computed(() =>
    formatYearTooltip(debouncedCurrentYear.value)
);

function handleGlobeSelect(node) {
    selectedNode.value = node;
    if (!modalVisible.value) {
        modalVisible.value = true;
    }
}

function closeModal() {
    modalVisible.value = false;
    selectedNode.value = null;
}

function handlePointSelectUv(uv) {
    selectedPointUv.value = uv;
    selectedPaintIndex.value = null;
}

function updateSelectedPointColor(color) {
    selectedPointColor.value = color;
}

function updateSelectedPointRadius(radius) {
    selectedPointRadius.value = radius;
}

function updateSelectedRayLength(length) {
    selectedRayLength.value = length;
    if (selectedPaintIndex.value != null) {
        pointRays.value = pointRays.value.map((ray, index) =>
            index === selectedPaintIndex.value ? { ...ray, length } : ray
        );
    }
}

function clearPointSelection() {
    selectedPointUv.value = null;
    selectedPaintIndex.value = null;
}

function addPointPaint() {
    if (!selectedPointUv.value) return;
    const nextRays = [
        ...pointRays.value,
        {
            u: selectedPointUv.value.u,
            v: selectedPointUv.value.v,
            color: selectedPointColor.value,
            length: selectedRayLength.value,
            position: selectedPointUv.value.position || null,
        },
    ];
    pointRays.value = nextRays;
    selectedPaintIndex.value = nextRays.length - 1;
}

function savePointPaints() {
    const payload = {
        meta: {
            version: 1,
            title: 'Literature point rays',
        },
        rays: pointRays.value,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'literature_point_rays.json';
    link.click();
    URL.revokeObjectURL(url);
}

function updateSelectedNodeColor(color) {
    if (!selectedNode.value) return;
    const targetId = selectedNode.value.id;
    globeNodes.value = globeNodes.value.map((node) =>
        node.id === targetId ? { ...node, color } : node
    );
    selectedNode.value = { ...selectedNode.value, color };
}

function saveNodesJson() {
    const payload = {
        meta: nodesMeta.value,
        nodes: globeNodes.value,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'literature_nodes.json';
    link.click();
    URL.revokeObjectURL(url);
}

watch(debouncedCurrentYear, () => {
    gsap.fromTo(
        '.map-widget__current-year',
        { opacity: 0, y: -10 },
        { opacity: 1, y: 0, duration: 0.3 }
    );
});

const mapWidget = ref(null);

function toggleFullScreen() {
    if (!isFullScreen.value) {
        enterFullScreen();
    } else {
        exitFullScreen();
    }
}

function enterFullScreen() {
    const element = mapWidget.value || document.documentElement;
    if (element.requestFullscreen) {
        element.requestFullscreen().catch((error) => {
            console.error('Fullscreen request failed:', error);
        });
    } else if (element.webkitRequestFullscreen) {
        element.webkitRequestFullscreen();
    } else if (element.msRequestFullscreen) {
        element.msRequestFullscreen();
    } else {
        console.warn('Fullscreen API is not available');
    }
}

function exitFullScreen() {
    if (document.exitFullscreen) {
        document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
    }
}

function onFullScreenChange() {
    isFullScreen.value = !!document.fullscreenElement;
}

onMounted(() => {
    document.addEventListener('fullscreenchange', onFullScreenChange);
});

onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', onFullScreenChange);
});
</script>

<style scoped>
.map-widget {
    position: relative;
    width: 100%;
    max-width: 800px;
    margin: 0 auto;
}

.map-widget--fullscreen {
    width: 100%;
    max-width: none;
    height: 100%;
    margin: 0;
    display: flex;
    flex-direction: column;
}

.map-widget__current-year {
    text-align: center;
    font-size: 24px;
    margin-bottom: 10px;
    color: #fff;
}

.map-widget__container {
    overflow: hidden;
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    height: 0;
    padding-bottom: 56.25%;
}

.map-widget--fullscreen .map-widget__container {
    flex: 1;
    width: 100%;
    height: 100%;
    padding-bottom: 0;
}

.map-widget--fullscreen .map-widget__current-year {
    order: 2;
}

.map-widget--fullscreen .map-widget__container {
    order: 3;
}

.modal-title {
    font-size: 24px;
    margin: 0;
}

.modal-founded {
    font-size: 16px;
    margin: 0;
    color: #ccc;
}

.modal-period-year {
    font-size: 14px;
    color: #aaa;
}

.modal-description {
    font-size: 16px;
    margin-bottom: 10px;
}


@media screen and (max-width: 1270px) {
    .modal-title {
        font-size: 18px;
    }

    .modal-founded {
        font-size: 14px;
    }

    .modal-period-year {
        font-size: 12px;
        color: #aaa;
    }

    .modal-description {
        font-size: 14px;
        margin-bottom: 5px;
    }
}
</style>
