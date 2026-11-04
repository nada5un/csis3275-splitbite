<script setup>
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'utensils'">
      <path d="m3 3 7 7c1.3 1.3 3.2 1.3 4.5 0L20 4.5M6 2l6 6M9 1l6 6M12 12 2 22M21 22 3 4c-2 2-1.5 5 .5 7l4 4 3-3M16 17l5 5" />
    </template>
    <template v-else-if="name === 'receipt'">
      <path d="M5 3 7 4l2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1V3Z" />
      <path d="M8 8h8M8 12h8M8 16h4m2 0h2" />
    </template>
    <template v-else-if="name === 'serve'">
      <path d="M3 11h18M5 9a7 7 0 0 1 14 0M12 2V1M3 15h4l3 3h4l4-4a2 2 0 0 1 3 3l-5 5H9l-4-3M3 14v7H1M11 14h4a2 2 0 0 1 0 4" />
    </template>
    <template v-else-if="name === 'wallet'">
      <path d="M20 8V5H5a2 2 0 0 1 0-4h13v4M3 3v16a2 2 0 0 0 2 2h15V8H5" />
      <path d="M21 12h-4a2 2 0 0 0 0 4h4v-4Z" />
    </template>
    <path v-else-if="name === 'arrow'" d="M4 12h16m-6-6 6 6-6 6" />
    <path v-else-if="name === 'close'" d="m6 6 12 12M6 18 18 6" />
    <path v-else-if="name === 'check'" d="m5 12 4 4L19 6" />
  </svg>
</template>
