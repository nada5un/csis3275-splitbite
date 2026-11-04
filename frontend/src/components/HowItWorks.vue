<script setup>
import AppIcon from './AppIcon.vue'
const steps = [
  { icon: 'receipt', title: 'Create a bill', description: 'Type in the receipt items and share a six-character code.' },
  { icon: 'serve', title: 'Choose your items', description: 'Everyone taps what they ate. Shared dishes split automatically.' },
  { icon: 'wallet', title: 'See what you owe', description: 'Tax and tip are divided fairly based on what you ordered.' },
]
</script>

<template>
  <section class="how-it-works" aria-labelledby="steps-heading">
    <h2 id="steps-heading">How it works</h2>
    <ol class="steps-grid">
      <li v-for="(step, index) in steps" :key="step.title" class="step-card">
        <div class="step-top"><span class="step-icon"><AppIcon :name="step.icon" /></span><span class="step-number">0{{ index + 1 }}</span></div>
        <h3>{{ step.title }}</h3><p>{{ step.description }}</p>
      </li>
    </ol>
  </section>
</template>
