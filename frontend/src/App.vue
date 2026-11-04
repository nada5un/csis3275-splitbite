<script setup>
import { nextTick, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import SplitBiteLogo from './components/SplitBiteLogo.vue'
import { activeParticipant } from './state/session'
const route = useRoute()
watch(
  () => route.path,
  async () => {
    await nextTick()
    document.querySelector('main h1')?.focus({ preventScroll: true })
  },
)
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <nav class="page-container header-content" aria-label="Main navigation">
      <SplitBiteLogo />
      <div
        v-if="['bill', 'demo'].includes(route.name) && activeParticipant"
        class="header-person"
      >
        <span>You're {{ activeParticipant.name }}</span
        ><span
          class="avatar"
          :style="{ background: activeParticipant.avatarColor }"
          >{{ activeParticipant.name.charAt(0).toUpperCase() }}</span
        >
      </div>
      <RouterLink v-if="route.name === 'home'" class="header-join" to="/join"
        >Join a bill</RouterLink
      >
    </nav>
  </header>
  <main
    id="main-content"
    :class="route.name === 'home' ? 'page-container' : 'create-main'"
  >
    <RouterView />
  </main>
</template>
