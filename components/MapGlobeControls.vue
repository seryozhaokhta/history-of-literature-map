<template>
  <div class="globe-controls">
    <label class="globe-controls__row">
      <span class="globe-controls__label">Точки</span>
      <input
        type="checkbox"
        :checked="pointsEnabled"
        @change="$emit('update:pointsEnabled', $event.target.checked)"
      />
    </label>

    <label class="globe-controls__row">
      <span class="globe-controls__label">Количество</span>
      <input
        type="range"
        min="500"
        max="200000"
        step="500"
        :value="pointsCount"
        @input="$emit('update:pointsCount', Number($event.target.value))"
      />
      <span class="globe-controls__value">{{ pointsCount }}</span>
    </label>

    <label class="globe-controls__row">
      <span class="globe-controls__label">Размер</span>
      <input
        type="range"
        min="0.5"
        max="3"
        step="0.1"
        :value="pointSize"
        @input="$emit('update:pointSize', Number($event.target.value))"
      />
      <span class="globe-controls__value">{{ pointSize.toFixed(1) }}</span>
    </label>

    <label class="globe-controls__row">
      <span class="globe-controls__label">Порог</span>
      <input
        type="range"
        min="-1"
        max="1"
        step="0.01"
        :value="pointsThreshold"
        @input="$emit('update:pointsThreshold', Number($event.target.value))"
      />
      <span class="globe-controls__value">{{ pointsThreshold.toFixed(2) }}</span>
    </label>
  </div>

  <div class="globe-controls globe-controls--editor" v-if="selectedNode">
    <div class="globe-controls__title">Выбрано</div>
    <div class="globe-controls__name">{{ selectedNode.name }}</div>
    <label class="globe-controls__row">
      <span class="globe-controls__label">Цвет точки</span>
      <input
        type="color"
        :value="selectedNodeColor || '#ffd966'"
        @input="$emit('update:selectedNodeColor', $event.target.value)"
      />
    </label>
    <button class="globe-controls__button" @click="$emit('saveNodes')">
      Сохранить nodes.json
    </button>
  </div>

  <div class="globe-controls globe-controls--paint">
    <div class="globe-controls__title">Белые точки</div>
    <button class="globe-controls__button" @click="$emit('update:paintModeEnabled', !paintModeEnabled)">
      {{ paintModeEnabled ? 'Выключить выбор' : 'Выбрать белую точку' }}
    </button>
    <div class="globe-controls__name" v-if="selectedPointUv">
      Выбрана точка
    </div>
    <div class="globe-controls__name" v-else>
      {{ paintModeEnabled ? 'Клик по карте, чтобы выбрать' : 'Включи режим выбора' }}
    </div>
    <label class="globe-controls__row">
      <span class="globe-controls__label">Цвет</span>
      <input
        type="color"
        :value="selectedPointColor || '#ffcc00'"
        @input="$emit('update:selectedPointColor', $event.target.value)"
      />
    </label>
    <label class="globe-controls__row">
      <span class="globe-controls__label">Радиус выбора</span>
      <input
        type="range"
        min="0.001"
        max="0.02"
        step="0.001"
        :value="selectedPointRadius"
        @input="$emit('update:selectedPointRadius', Number($event.target.value))"
      />
      <span class="globe-controls__value">{{ selectedPointRadius.toFixed(3) }}</span>
    </label>
    <label class="globe-controls__row">
      <span class="globe-controls__label">Длина луча</span>
      <input
        type="range"
        min="0.05"
        max="1.2"
        step="0.05"
        :value="selectedRayLength"
        @input="$emit('update:selectedRayLength', Number($event.target.value))"
      />
      <span class="globe-controls__value">{{ selectedRayLength.toFixed(2) }}</span>
    </label>
    <button class="globe-controls__button" @click="$emit('clearPointSelection')">
      Сбросить выбор
    </button>
    <button class="globe-controls__button" @click="$emit('addPointPaint')" :disabled="!selectedPointUv">
      Записать луч
    </button>
    <button class="globe-controls__button" @click="$emit('savePointPaints')">
      Сохранить rays.json
    </button>
  </div>
</template>

<script setup>
defineProps({
  pointsEnabled: {
    type: Boolean,
    default: true,
  },
  pointsCount: {
    type: Number,
    default: 12000,
  },
  pointSize: {
    type: Number,
    default: 2,
  },
  pointsThreshold: {
    type: Number,
    default: 0.2,
  },
  selectedNode: {
    type: Object,
    default: null,
  },
  selectedNodeColor: {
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
    default: null,
  },
  selectedPointRadius: {
    type: Number,
    default: 0.004,
  },
  selectedRayLength: {
    type: Number,
    default: 0.2,
  },
});

defineEmits([
  'update:pointsEnabled',
  'update:pointsCount',
  'update:pointSize',
  'update:pointsThreshold',
  'update:selectedNodeColor',
  'update:paintModeEnabled',
  'update:selectedPointColor',
  'update:selectedPointRadius',
  'update:selectedRayLength',
  'saveNodes',
  'addPointPaint',
  'savePointPaints',
  'clearPointSelection',
]);
</script>

<style scoped>
.globe-controls {
  position: absolute;
  right: 12px;
  top: 12px;
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 10px;
  padding: 10px 12px;
  display: grid;
  gap: 8px;
  color: #fff;
  font-size: 12px;
  z-index: 5;
  min-width: 220px;
}

.globe-controls--editor {
  top: auto;
  right: 12px;
  bottom: 12px;
  min-width: 240px;
}

.globe-controls--paint {
  top: 12px;
  left: 12px;
  right: auto;
  bottom: auto;
  min-width: 240px;
}

.globe-controls__title {
  font-weight: 600;
}

.globe-controls__name {
  color: #cfe7ff;
  font-size: 12px;
}

.globe-controls__row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
}

.globe-controls__label {
  white-space: nowrap;
}

.globe-controls input[type='range'] {
  grid-column: 1 / -1;
  width: 100%;
}

.globe-controls__value {
  color: #cfe7ff;
  font-variant-numeric: tabular-nums;
}

.globe-controls__button {
  background: #ffffff;
  color: #0b0b0b;
  border: none;
  border-radius: 6px;
  padding: 6px 10px;
  cursor: pointer;
}

.globe-controls__button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
