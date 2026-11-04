<script setup>
import { ref } from 'vue'
import AppIcon from './components/AppIcon.vue'
import SplitBiteLogo from './components/SplitBiteLogo.vue'
import BillPreview from './components/BillPreview.vue'
import HowItWorks from './components/HowItWorks.vue'
import BillDialog from './components/BillDialog.vue'

const billDialog = ref(null)
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <nav class="page-container header-content" aria-label="Main navigation">
      <SplitBiteLogo />
      <button class="header-join" type="button" @click="billDialog.open('join')">Join a bill</button>
    </nav>
  </header>
  <main id="main-content" class="page-container">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">Made for dining out in BC</p>
        <h1 id="hero-title">Split the bill, <span>not the friendship.</span></h1>
        <p class="hero-description">Only pay for what you ordered. Share dishes, split tax and tip, and settle up without the math.</p>
        <div class="hero-actions">
          <button class="button button-primary" type="button" @click="billDialog.open('create')">Create a Bill <AppIcon name="arrow" /></button>
          <button class="button button-secondary" type="button" @click="billDialog.open('join')">Join a Bill</button>
        </div>
      </div>
      <div class="bill-stage"><BillPreview /></div>
    </section>
    <HowItWorks />
  </main>
  <BillDialog ref="billDialog" />
</template>
