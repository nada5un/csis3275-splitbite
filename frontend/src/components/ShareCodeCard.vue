<script setup>
import AppIcon from './AppIcon.vue'
const props = defineProps({ code: String, demo: Boolean })
const emit = defineEmits(['notice'])
async function copy(link) {
  const target = props.demo
    ? `${import.meta.env.BASE_URL}demo/claim`
    : `${import.meta.env.BASE_URL}join/${props.code}`
  try {
    await navigator.clipboard.writeText(
      link ? new URL(target, location.origin).href : props.code,
    )
    emit('notice', link ? 'Share link copied' : 'Share code copied')
  } catch {
    emit(
      'notice',
      'Couldn’t copy. Please select the code and copy it manually.',
      true,
    )
  }
}
</script>
<template>
  <section class="workspace-card share-card" aria-label="Share bill">
    <p class="share-label">{{ demo ? 'Sample share code' : 'Share code' }}</p>
    <p class="workspace-code">{{ code }}</p>
    <p class="muted">
      {{
        demo
          ? 'Local demo — changes stay in this browser.'
          : 'Friends join with this code at SplitBite.'
      }}
    </p>
    <div class="share-actions">
      <button
        class="button button-secondary"
        type="button"
        @click="copy(false)"
      >
        <AppIcon name="copy" />Copy code
      </button>
      <button class="button button-secondary" type="button" @click="copy(true)">
        <AppIcon name="link" />Share link
      </button>
    </div>
  </section>
</template>
