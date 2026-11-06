<script setup>
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'utensils'">
      <path
        d="m3 3 7 7c1.3 1.3 3.2 1.3 4.5 0L20 4.5M6 2l6 6M9 1l6 6M12 12 2 22M21 22 3 4c-2 2-1.5 5 .5 7l4 4 3-3M16 17l5 5"
      />
    </template>
    <template v-else-if="name === 'receipt'">
      <path d="M5 3 7 4l2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1V3Z" />
      <path d="M8 8h8M8 12h8M8 16h4m2 0h2" />
    </template>
    <template v-else-if="name === 'serve'">
      <path
        d="M3 11h18M5 9a7 7 0 0 1 14 0M12 2V1M3 15h4l3 3h4l4-4a2 2 0 0 1 3 3l-5 5H9l-4-3M3 14v7H1M11 14h4a2 2 0 0 1 0 4"
      />
    </template>
    <template v-else-if="name === 'wallet'">
      <path d="M20 8V5H5a2 2 0 0 1 0-4h13v4M3 3v16a2 2 0 0 0 2 2h15V8H5" />
      <path d="M21 12h-4a2 2 0 0 0 0 4h4v-4Z" />
    </template>
    <template v-else-if="name === 'scan'">
      <path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M3 12h18M8 8h8m-8 8h8" />
    </template>
    <path v-else-if="name === 'arrow'" d="M4 12h16m-6-6 6 6-6 6" />
    <path v-else-if="name === 'back'" d="M20 12H4m6-6-6 6 6 6" />
    <template v-else-if="name === 'sparkles'">
      <path
        d="m12 3 2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3ZM20 2v4m-2-2h4M4 18v4m-2-2h4"
      />
    </template>
    <path v-else-if="name === 'plus'" d="M12 5v14M5 12h14" />
    <path v-else-if="name === 'minus'" d="M5 12h14" />
    <template v-else-if="name === 'copy'">
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M16 4H5a2 2 0 0 0-2 2v10" />
    </template>
    <template v-else-if="name === 'link'">
      <path
        d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"
      />
    </template>
    <path
      v-else-if="name === 'edit'"
      d="m16 3 5 5-13 13-5 1 1-5L16 3Zm-2 2 5 5"
    />
    <template v-else-if="name === 'trash'">
      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
    </template>
    <template v-else-if="name === 'users'">
      <path
        d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"
      />
      <circle cx="9" cy="7" r="4" />
    </template>
    <template v-else-if="name === 'check-circle'">
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </template>
    <template v-else-if="name === 'warning'">
      <path d="m12 3 10 18H2L12 3ZM12 9v5m0 3h.01" />
    </template>
    <template v-else-if="name === 'image'">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 15-5-5L5 21" />
    </template>
    <path v-else-if="name === 'close'" d="m6 6 12 12M6 18 18 6" />
    <path v-else-if="name === 'check'" d="m5 12 4 4L19 6" />
    <path v-else-if="name === 'chevron-down'" d="m6 9 6 6 6-6" />
  </svg>
</template>
