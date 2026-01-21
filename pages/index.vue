<template>
    <div class="widget-container">
        <!-- Lower container for the map widget -->
        <div class="lower-container">
            <MapWidget />
        </div>
    </div>
</template>

<script setup>
import MapWidget from '~/components/MapWidget.vue';
</script>

<style scoped>
@import '../css/main.css';

/* Lower container for the map widget */
.lower-container {
    display: flex;
    justify-content: center;
    flex-direction: column;
    border-radius: var(--border-radius);
    width: 100%;
    padding: 20px;
    background-color: rgba(0, 0, 0, 0.8);
}

@media screen and (max-width: 600px) {
    .lower-container {
        flex-direction: column;
    }
}
</style>
