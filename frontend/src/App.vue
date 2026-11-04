<script setup>
import { nextTick, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import SplitBiteLogo from './components/SplitBiteLogo.vue'
import BillDialog from './components/BillDialog.vue'
import { activeParticipant } from './state/session'
const billDialog = ref(null)
const route = useRoute()
watch(() => route.path, async () => {
  await nextTick()
  document.querySelector('main h1')?.focus({ preventScroll: true })
})
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <nav class="page-container header-content" aria-label="Main navigation">
      <SplitBiteLogo />
      <div v-if="['bill', 'demo'].includes(route.name) && activeParticipant" class="header-person"><span>You're {{ activeParticipant.name }}</span><span class="avatar" :style="{ background: activeParticipant.avatarColor }">{{ activeParticipant.name.charAt(0).toUpperCase() }}</span></div>
      <button v-if="route.name === 'home'" class="header-join" type="button" @click="billDialog.open('join')">Join a bill</button>
    </nav>
  </header>
  <main id="main-content" :class="route.name === 'home' ? 'page-container' : 'create-main'">
    <RouterView v-slot="{ Component }">
      <component :is="Component" v-on="route.name === 'home' ? { join: () => billDialog.open('join') } : {}" />
    </RouterView>
  </main>
  <BillDialog ref="billDialog" />
</template>
