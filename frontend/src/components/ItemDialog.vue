<script setup>
import { computed, nextTick, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { cents, money } from '../domain/money'
import { taxOptions } from '../domain/itemTax.js'
const props = defineProps({ busy: Boolean, itemized: Boolean })
const emit = defineEmits(['save'])
const dialog = ref(null),
  nameInput = ref(null)
const name = ref(''),
  price = ref(''),
  quantity = ref(1),
  id = ref(null),
  error = ref('')
const taxRate = ref('')
const lineTotal = computed(
  () =>
    Math.max(0, cents(price.value || 0) * (Number(quantity.value) || 0)) /
    100,
)
async function open(item) {
  id.value = item?.id ?? null
  name.value = item?.name ?? ''
  price.value = item ? Number(item.price).toFixed(2) : ''
  quantity.value = item?.quantity ?? 1
  taxRate.value = item?.taxRate ?? ''
  error.value = ''
  dialog.value.showModal()
  await nextTick()
  nameInput.value?.focus()
}
function close() {
  if (!props.busy) dialog.value.close()
}
function backdrop(event) {
  if (event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    close()
}
function submit(another) {
  if (props.busy || !name.value.trim()) return
  error.value = ''
  emit(
    'save',
    {
      id: id.value,
      name: name.value.trim(),
      price: price.value,
      quantity: quantity.value,
      taxRate: taxRate.value === '' ? null : Number(taxRate.value),
    },
    another,
  )
}
async function saved(another) {
  if (!another) return dialog.value.close()
  id.value = null
  name.value = ''
  price.value = ''
  quantity.value = 1
  taxRate.value = ''
  await nextTick()
  nameInput.value?.focus()
}
defineExpose({
  open,
  saved,
  setError: (message) => {
    error.value = message
  },
})
</script>
<template>
  <dialog
    ref="dialog"
    class="item-dialog"
    aria-labelledby="item-dialog-title"
    @click="backdrop"
    @cancel="busy && $event.preventDefault()"
  >
    <button
      class="dialog-close"
      type="button"
      aria-label="Close item form"
      :disabled="busy"
      @click="close"
    >
      <AppIcon name="close" />
    </button>
    <h2 id="item-dialog-title">{{ id ? 'Edit item' : 'Add item' }}</h2>
    <p class="muted">Copy it straight from the receipt.</p>
    <form
      @submit.prevent="submit($event.submitter?.value === 'another')"
      :aria-busy="busy"
    >
      <fieldset :disabled="busy">
        <label for="item-name">Item name</label>
        <input
          id="item-name"
          ref="nameInput"
          v-model="name"
          name="itemName"
          placeholder="Spicy Tonkotsu Ramen"
          maxlength="150"
          pattern=".*\S.*"
          title="Please enter an item name"
          required
        />
        <div class="item-price-fields">
          <div>
            <label for="item-price">Unit price</label>
            <div class="currency-input">
              <span aria-hidden="true">$</span
              ><input
                id="item-price"
                v-model="price"
                name="price"
                type="number"
                inputmode="decimal"
                min="0"
                max="999999.99"
                step="0.01"
                placeholder="0.00"
                required
              />
            </div>
          </div>
          <div>
            <label for="item-quantity">Qty</label>
            <div class="quantity-control">
              <button
                type="button"
                aria-label="Decrease quantity"
                :disabled="Number(quantity) <= 1"
                @click="quantity = Number(quantity) - 1"
              >
                <AppIcon name="minus" /></button
              ><input
                id="item-quantity"
                v-model="quantity"
                type="number"
                inputmode="numeric"
                min="1"
                max="999"
                step="1"
                required
              /><button
                type="button"
                aria-label="Increase quantity"
                :disabled="Number(quantity) >= 999"
                @click="quantity = Number(quantity) + 1"
              >
                <AppIcon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <div class="line-total">
          <span>Line total</span><strong>{{ money(lineTotal) }}</strong>
        </div>
        <details class="item-tax-details" :open="itemized">
          <summary>
            Item tax
            <span class="muted">· optional for restaurant bills</span>
          </summary>
          <label for="item-tax-rate">Tax on this item</label>
          <select
            id="item-tax-rate"
            v-model="taxRate"
            class="item-tax-select"
          >
            <option
              v-for="option in taxOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
          <p class="muted">
            Used when Tax &amp; Tip is set to By item tax. Choose No tax
            for exempt products.
          </p>
        </details>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <div class="item-dialog-actions">
          <button
            v-if="!id"
            class="button button-secondary"
            type="submit"
            value="another"
          >
            Save &amp; add another</button
          ><button class="button button-primary" type="submit">
            {{ busy ? 'Saving…' : id ? 'Save changes' : 'Add item' }}
          </button>
        </div>
      </fieldset>
    </form>
  </dialog>
</template>
