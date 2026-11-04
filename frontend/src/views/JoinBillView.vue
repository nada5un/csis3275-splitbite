<script setup>
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { billErrorMessage, joinBill } from '../services/bills'
import { rememberParticipant } from '../state/session'
import AppIcon from '../components/AppIcon.vue'
const route = useRoute(),
  router = useRouter()
const code = ref(String(route.params.shareCode || '').toUpperCase()),
  name = ref(''),
  pending = ref(false),
  error = ref('')
async function join() {
  if (pending.value || !name.value.trim()) return
  pending.value = true
  error.value = ''
  try {
    const result = await joinBill(code.value, name.value)
    rememberParticipant(result.bill.shareCode, result.participant)
    await router.push(`/bill/${result.bill.shareCode}/claim`)
  } catch (cause) {
    error.value = billErrorMessage(cause)
  } finally {
    pending.value = false
  }
}
</script>
<template>
  <section class="workspace-card identity-form join-page">
    <RouterLink class="back-link" to="/"
      ><AppIcon name="back" />Back</RouterLink
    >
    <h1 tabindex="-1">Join a bill</h1>
    <p class="muted">
      Enter the code from your friend and tell everyone your name.
    </p>
    <form @submit.prevent="join">
      <label for="join-code">Share code</label
      ><input
        id="join-code"
        v-model="code"
        class="code-input"
        placeholder="ABC123"
        pattern="[A-Za-z0-9]{6}"
        minlength="6"
        maxlength="6"
        autocomplete="off"
        autocapitalize="characters"
        required
        :disabled="pending"
      /><label for="join-name">Your name</label
      ><input
        id="join-name"
        v-model="name"
        placeholder="e.g. Tom"
        autocomplete="given-name"
        pattern=".*\S.*"
        maxlength="100"
        required
        :disabled="pending"
      />
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button class="button button-primary" type="submit" :disabled="pending">
        {{ pending ? 'Joining…' : 'Join a Bill' }}
      </button>
    </form>
  </section>
</template>
