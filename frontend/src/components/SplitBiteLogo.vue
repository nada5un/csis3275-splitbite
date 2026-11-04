<script setup>
import AppIcon from './AppIcon.vue'
</script>

<template>
  <a class="brand" href="/" aria-label="SplitBite home">
    <span class="brand-icon"><AppIcon name="utensils" /></span>
    <span class="brand-wordmark">SplitBite<span class="split-motif" aria-hidden="true"><span></span><span></span></span></span>
  </a>
</template>

<style scoped>
.brand { display: inline-flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none; }
.brand-icon { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 50%; color: white; background: var(--coral); }
.brand-icon svg { width: 24px; height: 24px; }
.brand-wordmark { position: relative; font-size: 23px; font-weight: 750; letter-spacing: -.7px; line-height: 1; }
.split-motif { position: absolute; top: -11px; left: 8px; width: 14px; height: 34px; pointer-events: none; }
.split-motif span { position: absolute; left: 0; top: 0; width: 14px; height: 14px; border-radius: 50%; background: #32bd49; animation: green-split 2.4s ease-in-out infinite; }
.split-motif span + span { left: 5px; top: 11px; width: 4px; height: 23px; border-radius: 0; }
@keyframes green-split { 0%, 40%, 82%, 100% { opacity: 1; } 50%, 70% { opacity: 0; } }
@media (min-width: 1600px) { .brand-icon { width: 44px; height: 44px; } .brand-wordmark { font-size: 24px; } .brand { gap: 12px; } }
@media (prefers-reduced-motion: reduce) { .split-motif span { animation: none; } }
</style>
