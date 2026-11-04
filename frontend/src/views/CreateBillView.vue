<script setup>
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import { billErrorMessage, createBill } from '../services/bills'
import { resetDemo } from '../services/workspace'
const router = useRouter()
const name = ref(''), pending = ref(false), error = ref('')
async function submit() {
  if (pending.value || !name.value.trim()) return
  pending.value = true; error.value = ''
  try {
    const bill = await createBill(name.value)
    await router.push(`/bill/${bill.shareCode}/items`)
  } catch (cause) { error.value = billErrorMessage(cause) }
  finally { pending.value = false }
}
function loadSample() { resetDemo(); router.push('/demo/items') }
</script>
<template>
  <div class="create-content">
    <RouterLink class="back-link" to="/"><AppIcon name="back" />Back</RouterLink>
    <h1 class="create-title" tabindex="-1">Create a bill</h1>
    <p class="create-description">No account needed. You'll get a code to share with the table.</p>
    <form class="create-form" :aria-busy="pending" @submit.prevent="submit">
      <label for="restaurant-name">Restaurant or bill name</label>
      <input id="restaurant-name" v-model="name" name="name" placeholder="Dinner at Jinya" autocomplete="off" maxlength="100" pattern=".*\S.*" title="Please enter a restaurant or bill name" required :disabled="pending" />
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button class="button button-primary create-submit" type="submit" :disabled="pending">{{ pending ? 'Creating…' : 'Create Bill' }}</button>
    </form>
    <button class="sample-bill-button" type="button" :disabled="pending" @click="loadSample"><span class="sample-icon"><AppIcon name="sparkles" /></span><span class="sample-copy"><strong>Load a sample bill</strong><span>“Dinner at Jinya” with Sally, Alex &amp; John — code A7K92B</span></span></button>
  </div>
</template>

<style scoped>
.create-content { width: min(520px, calc(100% - 48px)); margin-inline: auto; padding-block: 48px 72px; }
.back-link { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; color: var(--muted); font-size: 16px; text-decoration: none; }
.back-link svg { width: 18px; height: 18px; }
.back-link:hover { color: var(--ink); }
.create-title { margin: 24px 0 0; font-size: 36px; line-height: 1.2; letter-spacing: -.9px; font-weight: 700; }
.create-title:focus { outline: none; }
.create-description { margin-top: 12px; color: var(--muted); font-size: 18px; line-height: 1.6; }
.create-form { display: grid; margin-top: 28px; padding: 28px; border: 1px solid var(--border); border-radius: 24px; background: white; }
.create-form label { margin-bottom: 10px; font-size: 16px; line-height: 1.5; font-weight: 500; }
.create-form input { width: 100%; min-width: 0; height: 56px; padding: 13px 18px; border: 1px solid oklch(91% 0 0); border-radius: 18px; background: white; color: var(--ink); font-size: 18px; line-height: 1.5; transition: border-color .18s, box-shadow .18s; }
.create-form input::placeholder { color: #9e9e9e; opacity: 1; }
.create-form input:focus { outline: none; border-color: var(--coral); box-shadow: 0 0 0 4px color-mix(in oklab, var(--coral) 15%, transparent); }
.create-submit { width: 100%; min-height: 52px; margin-top: 24px; padding: 14px 18px; border-radius: 18px; font-size: 16px; font-weight: 600; }
.sample-bill-button { display: flex; align-items: center; gap: 14px; width: 100%; margin-top: 20px; padding: 20px; border: 1px dashed var(--border); border-radius: 24px; background: transparent; color: var(--ink); text-align: left; transition: background .18s, border-color .18s; }
.sample-bill-button:hover { background: white; border-color: color-mix(in oklab, var(--coral) 40%, transparent); }
.sample-icon { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 18px; background: var(--peach); color: var(--rust); }
.sample-icon svg { width: 24px; height: 24px; }
.sample-copy { display: grid; gap: 4px; min-width: 0; }
.sample-copy strong { font-size: 16px; font-weight: 600; line-height: 1.4; }
.sample-copy > span { color: var(--muted); font-size: 14px; line-height: 1.5; }
@media (max-width: 760px) {
  .create-content { width: min(448px, calc(100% - 32px)); padding-block: 32px 48px; }
  .back-link { font-size: 14px; }
  .back-link svg { width: 16px; height: 16px; }
  .create-title { margin-top: 20px; font-size: 30px; }
  .create-description { margin-top: 10px; font-size: 16px; line-height: 1.5; }
  .create-form { padding: 20px; margin-top: 24px; border-radius: 22px; }
  .create-form label { font-size: 15px; margin-bottom: 8px; }
  .create-form input { height: 52px; padding: 12px 16px; font-size: 16px; }
  .create-submit { min-height: 50px; margin-top: 20px; }
  .sample-bill-button { gap: 12px; margin-top: 16px; padding: 16px; border-radius: 22px; align-items: flex-start; }
  .sample-icon { width: 40px; height: 40px; }
  .sample-copy strong { font-size: 15px; }
  .sample-copy > span { font-size: 13px; }
}
@media (max-width: 360px) {
  .create-title { font-size: 28px; }
  .create-form { padding: 16px; }
}
</style>
