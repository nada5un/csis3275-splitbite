<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import {
  amountToCopy,
  copyPng,
  receiptImage,
  savePng,
} from '../services/summaryExport.js'

const props = defineProps({
  amount: { type: Number, required: true },
  receipt: Object,
})
const emit = defineEmits(['notice'])
const exporting = ref(false),
  copied = ref(false),
  manual = ref(false),
  amountInput = ref(null)
const downloadOnly = ref(
  !(
    window.isSecureContext &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined' &&
    (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
  ),
)
const amount = computed(() => amountToCopy(props.amount))
let copiedTimer
onBeforeUnmount(() => clearTimeout(copiedTimer))

async function copyAmount() {
  try {
    await navigator.clipboard.writeText(amount.value)
    manual.value = false
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
    emit('notice', `${amount.value} copied`)
  } catch {
    manual.value = true
    await nextTick()
    amountInput.value?.focus()
    amountInput.value?.select()
  }
}
async function exportImage() {
  if (exporting.value || !props.receipt) return
  exporting.value = true
  const downloading = downloadOnly.value
  try {
    if (downloading) {
      savePng(await receiptImage(props.receipt))
      emit('notice', 'Your summary image is ready to save')
    } else {
      await copyPng(
        () => receiptImage(props.receipt),
        navigator.clipboard,
        ClipboardItem,
      )
      emit('notice', 'Summary image copied. Paste it into your chat.')
    }
  } catch {
    if (!downloading) {
      downloadOnly.value = true
      emit(
        'notice',
        'Image copying is unavailable here. Choose Save image instead.',
        true,
      )
    } else {
      emit('notice', 'Couldn’t create the image. Please try again.', true)
    }
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="split-export-actions" aria-label="Share your split">
    <button class="button button-primary" type="button" @click="copyAmount">
      <AppIcon :name="copied ? 'check' : 'copy'" />{{
        copied ? 'Copied!' : 'Copy amount'
      }}
    </button>
    <button
      class="button button-secondary"
      type="button"
      :disabled="exporting || !receipt"
      :aria-busy="exporting"
      @click="exportImage"
    >
      <AppIcon name="image" />{{
        exporting ? 'Preparing…' : downloadOnly ? 'Save image' : 'Copy image'
      }}
    </button>
  </div>
  <label v-if="manual" class="manual-copy-amount">
    Select and copy your amount
    <input
      ref="amountInput"
      :value="amount"
      readonly
      aria-label="Amount to copy"
      @focus="$event.target.select()"
    />
  </label>
</template>

<style scoped>
.split-export-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}
.split-export-actions .button {
  min-width: 0;
  padding-inline: 10px;
  gap: 8px;
}
.split-export-actions svg {
  width: 18px;
  height: 18px;
}
.manual-copy-amount {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  color: var(--muted);
  font-size: 14px;
}
.manual-copy-amount input {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 12px 16px;
  background: white;
  color: var(--ink);
  font-size: 18px;
}
</style>
