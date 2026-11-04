<script setup>
import { computed, nextTick, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { billErrorMessage, createBill, joinBill } from '../services/bills'

const dialog = ref(null)
const firstInput = ref(null)
const mode = ref('create')
const name = ref('')
const shareCode = ref('')
const pending = ref(false)
const error = ref('')
const result = ref(null)
const copied = ref(false)
const isCreate = computed(() => mode.value === 'create')

async function open(nextMode) {
  mode.value = nextMode
  name.value = ''
  shareCode.value = ''
  error.value = ''
  result.value = null
  copied.value = false
  dialog.value.showModal()
  await nextTick()
  firstInput.value?.focus()
}
function close() {
  if (!pending.value) dialog.value.close()
}
async function submit() {
  if (pending.value || !name.value.trim()) return
  pending.value = true
  error.value = ''
  try {
    result.value = isCreate.value
      ? { bill: await createBill(name.value) }
      : await joinBill(shareCode.value, name.value)
  } catch (cause) {
    error.value = billErrorMessage(cause)
  } finally {
    pending.value = false
    if (result.value) {
      await nextTick()
      dialog.value.querySelector('[data-result-heading]')?.focus()
    }
  }
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText(result.value.bill.shareCode)
    copied.value = true
  } catch {
    copied.value = false
    error.value = 'Please select and copy the share code above.'
  }
}
function onBackdrop(event) {
  if (event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
}
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="bill-dialog" aria-labelledby="dialog-title" @click="onBackdrop" @cancel="pending && $event.preventDefault()">
    <button class="dialog-close" type="button" aria-label="Close" :disabled="pending" @click="close"><AppIcon name="close" /></button>
    <template v-if="!result">
      <span class="dialog-icon"><AppIcon :name="isCreate ? 'receipt' : 'serve'" /></span>
      <h2 id="dialog-title">{{ isCreate ? 'Create a bill' : 'Join a bill' }}</h2>
      <p class="dialog-description">{{ isCreate ? 'Good food, easy splits. Give your bill a name to get started.' : 'Enter the code from your friend and tell everyone your name.' }}</p>
      <form @submit.prevent="submit" :aria-busy="pending">
        <label v-if="!isCreate" for="share-code">Share code</label>
        <input v-if="!isCreate" id="share-code" ref="firstInput" v-model="shareCode" class="code-input" name="shareCode" placeholder="ABC123" pattern="[A-Za-z0-9]{6}" title="Enter the six letters or numbers shared by your friend" minlength="6" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" required :disabled="pending" />
        <label for="bill-name">{{ isCreate ? 'Bill name' : 'Your name' }}</label>
        <input id="bill-name" :ref="isCreate ? (element) => firstInput = element : undefined" v-model="name" name="name" :placeholder="isCreate ? 'Dinner at Jinya' : 'e.g. Sally'" :autocomplete="isCreate ? 'off' : 'given-name'" maxlength="100" pattern=".*\S.*" title="Please enter a name" required :disabled="pending" />
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <button class="button button-primary dialog-submit" type="submit" :disabled="pending">{{ pending ? 'One moment…' : isCreate ? 'Create a Bill' : 'Join a Bill' }}<AppIcon v-if="!pending" name="arrow" /></button>
      </form>
    </template>
    <template v-else>
      <span class="dialog-icon"><AppIcon name="check" /></span>
      <h2 id="dialog-title" data-result-heading tabindex="-1">{{ isCreate ? 'Your bill is ready' : 'You’re in!' }}</h2>
      <p class="dialog-description">{{ isCreate ? `Share this code with your friends for ${result.bill.name}.` : `${result.participant.name}, you’ve joined ${result.bill.name}.` }}</p>
      <div class="share-code-result">{{ result.bill.shareCode }}</div>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button class="button button-primary dialog-submit" type="button" @click="copyCode">{{ copied ? 'Copied!' : 'Copy share code' }}</button>
      <p class="copy-status" role="status">{{ copied ? 'Share code copied to clipboard.' : '' }}</p>
      <button class="dialog-done" type="button" @click="close">Back to home</button>
    </template>
  </dialog>
</template>
