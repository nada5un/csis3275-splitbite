<script setup>
import { RouterLink, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import BillPreview from '../components/BillPreview.vue'
import HowItWorks from '../components/HowItWorks.vue'
const router = useRouter()
</script>

<template>
  <section class="hero" aria-labelledby="hero-title">
    <div class="hero-copy">
      <p class="eyebrow">Made for dining out in BC</p>
      <h1 id="hero-title" tabindex="-1">
        Split the bill, <span>not the friendship.</span>
      </h1>
      <p class="hero-description">
        Only pay for what you ordered. Share dishes, split tax and tip, and
        settle up without the math.
      </p>
      <div class="hero-actions">
        <button
          class="button button-primary"
          type="button"
          @click="router.push('/create')"
        >
          Create a Bill <AppIcon name="arrow" />
        </button>
        <RouterLink class="button button-secondary" to="/join"
          >Join a Bill</RouterLink
        >
      </div>
    </div>
    <div class="bill-stage"><BillPreview /></div>
  </section>
  <HowItWorks />
</template>
