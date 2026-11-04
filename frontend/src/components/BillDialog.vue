<script setup>
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from './AppIcon.vue'
import { billErrorMessage, joinBill } from '../services/bills'
import { rememberParticipant } from '../state/session'
const router = useRouter()
const dialog = ref(null), firstInput = ref(null), name = ref(''), shareCode = ref(''), pending = ref(false), error = ref('')
async function open() {
  name.value = ''; shareCode.value = ''; error.value = ''
  dialog.value.showModal(); await nextTick(); firstInput.value?.focus()
}
function close() { if (!pending.value) dialog.value.close() }
async function submit() {
  if (pending.value || !name.value.trim()) return
  pending.value = true; error.value = ''
  try {
    const { bill, participant } = await joinBill(shareCode.value, name.value)
    rememberParticipant(bill.shareCode, participant)
    dialog.value.close()
    await router.push(`/bill/${bill.shareCode}/claim`)
  } catch (cause) { error.value = billErrorMessage(cause) }
  finally { pending.value = false }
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
    <button class="dialog-close" type="button" aria-label="Close" :disabled="pending" @click="close"><AppIcon name="close" /></button><span class="dialog-icon"><AppIcon name="serve" /></span><h2 id="dialog-title">Join a bill</h2><p class="dialog-description">Enter the code from your friend and tell everyone your name.</p>
    <form @submit.prevent="submit" :aria-busy="pending"><label for="share-code">Share code</label><input id="share-code" ref="firstInput" v-model="shareCode" class="code-input" name="shareCode" placeholder="ABC123" pattern="[A-Za-z0-9]{6}" minlength="6" maxlength="6" autocomplete="off" autocapitalize="characters" required :disabled="pending" /><label for="bill-name">Your name</label><input id="bill-name" v-model="name" name="name" placeholder="e.g. Tom" autocomplete="given-name" maxlength="100" pattern=".*\S.*" required :disabled="pending" /><p v-if="error" class="form-error" role="alert">{{ error }}</p><button class="button button-primary dialog-submit" type="submit" :disabled="pending">{{ pending ? 'One moment…' : 'Join a Bill' }}<AppIcon v-if="!pending" name="arrow" /></button></form>
  </dialog>
</template>
