<script setup>
import { nextTick, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { money } from '../domain/money.js'
const props = defineProps({ busy: Boolean })
const emit = defineEmits(['remove'])
const dialog = ref(null),
  cancelButton = ref(null),
  person = ref(null),
  error = ref('')
async function open(participant) {
  person.value = participant
  error.value = ''
  dialog.value.showModal()
  await nextTick()
  cancelButton.value?.focus()
}
function close() {
  if (!props.busy) dialog.value.close()
}
defineExpose({
  open,
  complete: () => dialog.value.close(),
  setError: (message) => {
    error.value = message
  },
})
</script>
<template>
  <dialog
    ref="dialog"
    class="item-dialog remove-person-dialog"
    aria-labelledby="remove-person-title"
    aria-describedby="remove-person-description"
    @cancel="busy && $event.preventDefault()"
  >
    <button
      class="dialog-close"
      type="button"
      aria-label="Close participant removal"
      :disabled="busy"
      @click="close"
    >
      <AppIcon name="close" />
    </button>
    <h2 id="remove-person-title">Remove {{ person?.name }}?</h2>
    <p id="remove-person-description" class="muted">
      Their selections will be released. Shared dishes will be recalculated for
      the remaining people.
    </p>
    <section class="removal-selections" aria-label="Selections to release">
      <div class="removal-subtotal">
        <strong>Current food subtotal</strong
        ><strong>{{ money(person?.subtotal || 0) }}</strong>
      </div>
      <ul v-if="person?.items.length">
        <li v-for="item in person.items" :key="item.itemId">
          <span>{{ item.name }}</span
          ><span>{{ money(item.amount) }}</span>
        </li>
      </ul>
      <p v-else class="muted">No items claimed yet.</p>
    </section>
    <p class="removal-warning">
      All of their current selections will be cleared, including any changes
      made while this window is open. This cannot be undone.
    </p>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <div class="item-dialog-actions">
      <button
        ref="cancelButton"
        class="button button-secondary"
        type="button"
        :disabled="busy"
        @click="close"
      >
        Cancel
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="busy"
        @click="emit('remove', person)"
      >
        {{ busy ? 'Removing…' : 'Remove' }}
      </button>
    </div>
  </dialog>
</template>
<style scoped>
.remove-person-dialog h2 {
  padding-right: 28px;
  overflow-wrap: anywhere;
}
.remove-person-dialog > p {
  line-height: 1.5;
}
.removal-selections {
  margin-top: 20px;
  padding: 16px;
  border-radius: 18px;
  background: #f4f3f1;
  font-size: 14px;
}
.removal-subtotal,
.removal-selections li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}
.removal-subtotal {
  flex-wrap: wrap;
}
.removal-selections ul {
  list-style: none;
  padding: 0;
  margin: 12px 0 0;
}
.removal-selections li + li {
  margin-top: 8px;
}
.removal-selections li > span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.removal-selections li > span:last-child {
  flex: none;
}
.removal-selections > p {
  margin-top: 10px;
}
.remove-person-dialog .removal-warning {
  margin-top: 16px;
  color: var(--rust);
  font-size: 12px;
}
@media (min-width: 1024px) {
  .removal-selections {
    font-size: 16px;
  }
  .remove-person-dialog .removal-warning {
    font-size: 14px;
  }
}
</style>
