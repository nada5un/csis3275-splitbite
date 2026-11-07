<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import TaxRateSelect from './TaxRateSelect.vue'
import ReceiptPhotoAdjuster from './ReceiptPhotoAdjuster.vue'
import { receiptTaxCents, validReceiptItem } from '../domain/receipt.js'
import { importReceipt } from '../domain/receiptImport.js'
import { money } from '../domain/money.js'
import {
  receiptFileError,
  recognizeReceipt,
} from '../services/receiptOcr.js'
import { prepareReceiptPhoto } from '../services/receiptPhotoInput.js'
import { validTaxRate } from '../domain/itemTax.js'

const props = defineProps({
  busy: Boolean,
  save: { type: Function, required: true },
  afterImport: { type: Function, required: true },
  currentTax: { type: Number, default: 0 },
})
const emit = defineEmits(['manual', 'saving'])
const dialog = ref(null),
  scanTitle = ref(null),
  fileInput = ref(null),
  file = ref(null),
  originalFile = ref(null),
  adjusted = ref(false),
  preview = ref('')
const stage = ref('choose'),
  rows = ref([]),
  rawText = ref(''),
  receiptSubtotal = ref(null),
  subtotalCorrection = ref(null),
  error = ref('')
const checkedSubtotal = computed(() =>
  subtotalCorrection.value === null
    ? receiptSubtotal.value
    : receiptTaxCents(subtotalCorrection.value),
)
const status = ref(''),
  progress = ref(0),
  savedCount = ref(0),
  savedSubtotal = ref(0),
  saving = ref(false)
const detectedTax = ref(null),
  taxAmount = ref(''),
  applyReceiptTax = ref(false),
  taxSaved = ref(false),
  savedTax = ref(null)
const grocery = ref(false),
  confirmedRates = ref(false),
  groceryWarnings = ref([])
const groceryReady = computed(
  () =>
    !grocery.value ||
    (confirmedRates.value &&
      applyReceiptTax.value &&
      selected.value.every((row) => validTaxRate(row.taxRate)) &&
      (receiptSubtotal.value === null || subtotalMatches.value)),
)
let controller,
  version = 0,
  nextId = 0
const selected = computed(() => rows.value.filter((row) => row.selected))
const total = computed(
  () =>
    selected.value.reduce(
      (sum, row) =>
        sum +
        Math.round(Number(row.price || 0) * 100) *
          Number(row.quantity || 0),
      0,
    ) / 100,
)
const invalid = computed(() =>
  selected.value.some((row) => !validReceiptItem(row)),
)
const subtotalMatches = computed(
  () =>
    !invalid.value &&
    Math.round(total.value * 100) + savedSubtotal.value ===
      checkedSubtotal.value,
)
const pendingTax = computed(
  () => !!detectedTax.value && applyReceiptTax.value && !taxSaved.value,
)
const invalidTax = computed(
  () => pendingTax.value && receiptTaxCents(taxAmount.value) === null,
)
const canSave = computed(
  () =>
    (selected.value.length > 0 || pendingTax.value) &&
    !invalid.value &&
    !invalidTax.value &&
    groceryReady.value,
)
function editSubtotal() {
  subtotalCorrection.value = (receiptSubtotal.value / 100).toFixed(2)
  confirmedRates.value = false
}
const saveLabel = computed(() => {
  if (props.busy || saving.value) return 'Saving…'
  if (!selected.value.length && pendingTax.value)
    return 'Apply receipt tax'
  return `Add ${selected.value.length} selected ${selected.value.length === 1 ? 'item' : 'items'}${pendingTax.value ? ' & apply tax' : ''}`
})
function resetTax() {
  detectedTax.value = null
  taxAmount.value = ''
  applyReceiptTax.value = false
  taxSaved.value = false
  savedTax.value = null
}

async function open() {
  error.value = ''
  dialog.value.showModal()
  await nextTick()
  scanTitle.value?.focus()
}
function cancelScan() {
  version++
  controller?.abort()
  stage.value = 'choose'
  status.value = ''
}
function releasePhoto() {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  file.value = null
  originalFile.value = null
  adjusted.value = false
}
function close() {
  if (props.busy) return
  cancelScan()
  dialog.value.close()
  rows.value = []
  rawText.value = ''
  receiptSubtotal.value = null
  subtotalCorrection.value = null
  resetTax()
  releasePhoto()
  if (fileInput.value) fileInput.value.value = ''
}
function onCancel(event) {
  event.preventDefault()
  close()
}
async function choose(event) {
  const photo = event.target.files?.[0]
  if (!photo) return
  error.value = receiptFileError(photo)
  if (error.value) {
    event.target.value = ''
    return
  }
  releasePhoto()
  rows.value = []
  rawText.value = ''
  receiptSubtotal.value = null
  subtotalCorrection.value = null
  resetTax()
  savedCount.value = 0
  savedSubtotal.value = 0
  const current = ++version
  stage.value = 'preparing'
  status.value = 'Preparing your photo…'
  try {
    const prepared = await prepareReceiptPhoto(photo)
    if (current !== version) return
    file.value = prepared
    originalFile.value = prepared
    preview.value = URL.createObjectURL(prepared)
  } catch (cause) {
    if (current !== version) return
    error.value = cause.message
  } finally {
    if (current === version) {
      stage.value = 'choose'
      status.value = ''
      event.target.value = ''
    }
  }
}
function applyAdjustment(photo) {
  if (preview.value) URL.revokeObjectURL(preview.value)
  file.value = photo
  preview.value = URL.createObjectURL(photo)
  adjusted.value = true
  stage.value = 'choose'
  error.value = ''
}
function useOriginal() {
  applyAdjustment(originalFile.value)
  adjusted.value = false
}
async function scan() {
  if (!file.value || props.busy || stage.value === 'reading') return
  error.value = ''
  controller = new AbortController()
  const current = ++version
  stage.value = 'reading'
  progress.value = 0
  try {
    const result = await recognizeReceipt(file.value, {
      adjustedPhoto: adjusted.value,
      signal: controller.signal,
      onProgress: (value) => {
        if (current === version) {
          status.value = value.label
          progress.value = value.progress
        }
      },
    })
    if (current !== version) return
    rawText.value = result.text
    grocery.value = !!result.grocery
    confirmedRates.value = false
    groceryWarnings.value = result.groceryWarnings || []
    receiptSubtotal.value = result.receiptSubtotal
    subtotalCorrection.value = null
    detectedTax.value =
      result.tax ||
      (grocery.value
        ? { totalCents: 0, lines: [], needsReview: true }
        : null)
    taxAmount.value = result.tax
      ? (result.tax.totalCents / 100).toFixed(2)
      : ''
    applyReceiptTax.value = !!result.tax && !result.tax.needsReview
    rows.value = result.items.map((row) => ({
      ...row,
      id: ++nextId,
    }))
    stage.value = 'review'
    if (!rows.value.length)
      error.value =
        'No menu items were found. You can add rows below, try a clearer photo, or enter items manually.'
    await nextTick()
    dialog.value.querySelector('.scan-review-title')?.focus()
  } catch (cause) {
    if (current !== version || cause.name === 'AbortError') return
    stage.value = 'choose'
    error.value = /too large|too long/.test(cause.message || '')
      ? cause.message
      : 'We couldn’t read this photo. Try a clear, upright photo cropped to the receipt, or add items manually.'
  }
}
async function addRow() {
  const id = ++nextId
  rows.value.push({
    id,
    name: '',
    price: '',
    quantity: 1,
    selected: true,
    note: '',
    source: '',
    ...(grocery.value ? { taxRate: null } : {}),
  })
  await nextTick()
  dialog.value.querySelector(`#scan-name-${id}`)?.focus()
}
function removeRow(id) {
  rows.value = rows.value.filter((row) => row.id !== id)
}
function manual() {
  close()
  emit('manual')
}
function anotherPhoto() {
  stage.value = 'choose'
  error.value = ''
}
async function save() {
  if (props.busy || saving.value || !canSave.value) return
  error.value = ''
  if (invalid.value) {
    error.value =
      'Check selected rows: enter a name, a valid unit price, and a whole quantity from 1 to 999.'
    return
  }
  saving.value = true
  emit('saving', true)
  const requestedTax = pendingTax.value
    ? receiptTaxCents(taxAmount.value)
    : null
  try {
    const result = await importReceipt([...selected.value], requestedTax, {
      saveItem: props.save,
      itemSaved: (row) => {
        savedSubtotal.value +=
          Math.round(Number(row.price) * 100) * Number(row.quantity)
        removeRow(row.id)
        savedCount.value++
      },
      finalize: (count, tax) =>
        props.afterImport(count, tax, {
          itemized: grocery.value && tax !== null,
        }),
    })
    taxSaved.value = result.taxSaved
    if (result.taxSaved) savedTax.value = requestedTax
    stage.value = 'done'
  } catch (cause) {
    error.value =
      cause.phase === 'tax'
        ? 'The menu items were saved, but the receipt tax could not be confirmed. Retry Apply receipt tax, or turn it off and edit Tax & Tip later. Saved items will not be added again.'
        : `${cause.count ? `${cause.count} item${cause.count === 1 ? '' : 's'} added. ` : ''}We couldn’t finish saving. Check the bill or connection before retrying. Confirmed saved rows have been removed; only the remaining rows will be sent again. Receipt tax is applied after all selected items are saved.`
  } finally {
    saving.value = false
    emit('saving', false)
  }
}
onBeforeUnmount(() => {
  version++
  controller?.abort()
  releasePhoto()
})
defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="scan-dialog"
    aria-labelledby="scan-title"
    @cancel="onCancel"
  >
    <button
      class="dialog-close"
      type="button"
      aria-label="Close receipt scanner"
      :disabled="busy"
      @click="close"
    >
      <AppIcon name="close" />
    </button>
    <div class="scan-heading">
      <span class="scan-badge"><AppIcon name="scan" /></span>
      <div>
        <h2 id="scan-title" ref="scanTitle" tabindex="-1">
          Scan your receipt
        </h2>
        <p class="muted">A little less typing. You check the details.</p>
      </div>
    </div>
    <template v-if="['choose', 'preparing', 'reading'].includes(stage)">
      <div class="scan-upload" :class="{ 'has-photo': preview }">
        <img v-if="preview" :src="preview" alt="Selected receipt photo" />
        <template v-else
          ><AppIcon name="receipt" />
          <h3>Start with a receipt photo</h3>
          <p class="muted">
            Use a clear, upright photo with the whole receipt in view.
          </p></template
        >
        <label
          class="button button-secondary scan-file-label"
          :class="{ disabled: stage !== 'choose' }"
        >
          {{ preview ? 'Choose another photo' : 'Choose photo' }}
          <input
            ref="fileInput"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            aria-label="Receipt photo"
            :disabled="stage !== 'choose'"
            @change="choose"
          />
        </label>
        <p class="muted scan-small">
          JPG, PNG, WebP or HEIC · up to 12 MB · English receipts
        </p>
        <template v-if="preview && stage === 'choose'">
          <button
            class="button button-secondary"
            type="button"
            @click="stage = 'adjust'"
          >
            Crop &amp; straighten
          </button>
          <p class="muted scan-small">
            For tilted photos or dark payment screens, select the screen
            corners and enable Dark screen.
          </p>
          <button
            v-if="adjusted"
            class="button button-secondary"
            type="button"
            @click="useOriginal"
          >
            Use original photo
          </button>
          <p v-if="adjusted" class="scan-small">
            Adjusted preview · your original photo is unchanged.
          </p>
        </template>
      </div>
      <div
        v-if="stage === 'reading' || stage === 'preparing'"
        class="scan-progress"
        role="status"
        aria-live="polite"
      >
        <strong>{{ status }}</strong
        ><progress
          :value="progress || undefined"
          max="100"
          aria-label="Receipt recognition progress"
        />
        <p class="muted scan-small">
          {{
            progress
              ? `${progress}%`
              : 'Getting ready. This may take a moment.'
          }}
        </p>
      </div>
      <p class="scan-privacy muted">
        Your photo is read in this browser. Review the items and tax before
        saving them to the bill.
      </p>
    </template>
    <ReceiptPhotoAdjuster
      v-else-if="stage === 'adjust'"
      :file="originalFile"
      @apply="applyAdjustment"
      @cancel="stage = 'choose'"
    />
    <template v-else-if="stage === 'review'">
      <h3 class="scan-review-title" tabindex="-1">Check your items</h3>
      <p class="muted scan-review-description">
        Check every name, quantity and unit price against your receipt. Tax
        and totals are not menu items.
      </p>
      <section v-if="grocery" class="scan-tax grocery-review">
        <h3>Groceries · item taxes</h3>
        <p class="muted scan-small">
          Check each product’s tax code. BC presets: G = 5%, P = 7%, GP =
          12%. Blank codes are proposed as No tax. Discounts are included
          in the product’s net price.
        </p>
        <p
          v-for="warning in groceryWarnings"
          :key="warning"
          class="scan-row-note"
        >
          {{ warning }}
        </p>
        <label class="scan-include"
          ><input
            v-model="confirmedRates"
            type="checkbox"
            :disabled="busy"
          />I checked all items, discounts and tax rates</label
        >
        <p class="muted scan-small">
          Tip will be set to $0.00. Import the complete receipt with its
          printed tax total. Missing items or a subtotal mismatch need
          correction first.
        </p>
      </section>
      <div
        v-if="receiptSubtotal !== null"
        class="scan-total-check"
        :class="{ matched: subtotalMatches }"
        role="status"
      >
        <AppIcon :name="subtotalMatches ? 'check-circle' : 'warning'" />
        <div>
          <strong>{{
            subtotalMatches
              ? 'Food totals match'
              : 'Check the items and prices'
          }}</strong>
          <p>
            Receipt subtotal
            {{
              checkedSubtotal === null
                ? 'Check details'
                : money(checkedSubtotal / 100)
            }}
            · Selected items
            {{ invalid ? 'Check details' : money(total) }}
          </p>
          <p v-if="!subtotalMatches">
            Some items may be missing, excluded, or read incorrectly. Check
            against the photo before adding.
          </p>
          <button
            v-if="subtotalCorrection === null"
            type="button"
            class="scan-subtotal-edit"
            @click="editSubtotal"
          >
            Correct receipt subtotal
          </button>
          <label v-else class="scan-subtotal-correction">
            Subtotal printed on the receipt ($)
            <input
              v-model="subtotalCorrection"
              type="text"
              inputmode="decimal"
              :disabled="busy || saving"
              :aria-invalid="checkedSubtotal === null"
              @input="confirmedRates = false"
            />
            <span
              >Copy the printed subtotal, before tax. Check missing items
              separately.</span
            >
          </label>
        </div>
      </div>
      <p v-else-if="rows.length" class="muted scan-review-description">
        The receipt subtotal wasn’t detected for comparison. Check for
        missing items and incorrect prices before adding.
      </p>
      <div class="scan-review-layout">
        <figure class="scan-preview">
          <img
            :src="preview"
            alt="Receipt for checking recognized items"
          />
        </figure>
        <div class="scan-rows">
          <p v-if="!rows.length" class="muted">
            No items to review. Add a missing item below.
          </p>
          <article
            v-for="(row, index) in rows"
            :key="row.id"
            class="scan-row"
            :class="{ excluded: !row.selected }"
          >
            <div class="scan-row-top">
              <label class="scan-include"
                ><input
                  v-model="row.selected"
                  type="checkbox"
                  :aria-label="`Include item ${index + 1}`"
                  :disabled="busy"
                />Item {{ index + 1 }}</label
              ><button
                class="icon-button"
                type="button"
                :aria-label="`Remove item ${index + 1}`"
                :disabled="busy"
                @click="removeRow(row.id)"
              >
                <AppIcon name="trash" />
              </button>
            </div>
            <label :for="`scan-name-${row.id}`">Item name</label
            ><input
              :id="`scan-name-${row.id}`"
              v-model="row.name"
              :aria-label="`Item ${index + 1} name`"
              maxlength="150"
              :disabled="busy"
            />
            <div class="scan-price-row">
              <div>
                <label :for="`scan-price-${row.id}`">Unit price ($)</label
                ><input
                  :id="`scan-price-${row.id}`"
                  v-model="row.price"
                  :aria-label="`Item ${index + 1} unit price`"
                  type="number"
                  min="0"
                  max="999999.99"
                  step="0.01"
                  inputmode="decimal"
                  :disabled="busy"
                />
              </div>
              <div>
                <label :for="`scan-qty-${row.id}`">Qty</label
                ><input
                  :id="`scan-qty-${row.id}`"
                  v-model="row.quantity"
                  :aria-label="`Item ${index + 1} quantity`"
                  type="number"
                  min="1"
                  max="999"
                  step="1"
                  inputmode="numeric"
                  :disabled="busy"
                />
              </div>
            </div>
            <div class="scan-line-total">
              <span>Line total</span
              ><strong>{{
                validReceiptItem(row)
                  ? money(Number(row.price) * Number(row.quantity))
                  : 'Check details'
              }}</strong>
            </div>
            <div v-if="grocery" class="scan-rate-label">
              <label :for="`scan-rate-${row.id}`">Tax on this item</label>
              <TaxRateSelect
                :id="`scan-rate-${row.id}`"
                v-model="row.taxRate"
                :disabled="busy"
                :aria-label="`Item ${index + 1} tax rate`"
              />
            </div>
            <p v-if="row.note" class="scan-row-note">
              <AppIcon name="warning" />{{ row.note }}
            </p>
          </article>
          <button
            class="button button-secondary scan-add-row"
            type="button"
            :disabled="busy || rows.length >= 100"
            @click="addRow"
          >
            <AppIcon name="plus" />Add missing item
          </button>
        </div>
      </div>
      <details v-if="rawText" class="scan-raw">
        <summary>View recognized text</summary>
        <pre>{{ rawText }}</pre>
      </details>
      <section
        v-if="detectedTax"
        class="scan-tax"
        aria-labelledby="scan-tax-title"
      >
        <div class="scan-tax-heading">
          <h3 id="scan-tax-title">Receipt tax</h3>
          <label class="scan-include"
            ><input
              v-model="applyReceiptTax"
              type="checkbox"
              :disabled="busy"
            />Apply receipt tax</label
          >
        </div>
        <dl class="scan-tax-lines">
          <div v-for="(line, index) in detectedTax.lines" :key="index">
            <dt>{{ line.label }}</dt>
            <dd>{{ money(line.cents / 100) }}</dd>
          </div>
        </dl>
        <p v-if="detectedTax.needsReview" class="scan-row-note">
          <AppIcon name="warning" />Some tax readings are missing or
          disagree. Check the photo, edit the total, then select Apply
          receipt tax.
        </p>
        <label class="scan-tax-label" for="scan-tax-amount"
          >Total tax ($)</label
        >
        <input
          id="scan-tax-amount"
          v-model="taxAmount"
          type="number"
          inputmode="decimal"
          min="0"
          max="99999999.99"
          step="0.01"
          :disabled="busy || !applyReceiptTax"
          :aria-invalid="invalidTax"
          :aria-describedby="
            invalidTax ? 'scan-tax-error' : 'scan-tax-help'
          "
        />
        <p v-if="invalidTax" id="scan-tax-error" class="scan-row-note">
          Enter a non-negative tax amount with at most two decimal places.
        </p>
        <p id="scan-tax-help" class="muted scan-small">
          {{
            applyReceiptTax
              ? `This replaces the bill’s current total tax of ${money(currentTax)}. It applies to the whole bill.`
              : `The bill’s current tax of ${money(currentTax)} will be kept.`
          }}
        </p>
      </section>
      <p v-else class="muted scan-tax-missing">
        No tax amount was detected. The bill’s current tax will be kept.
      </p>
      <div class="scan-import-total">
        <span>{{ selected.length }} selected · Food subtotal</span
        ><strong>{{ invalid ? 'Check details' : money(total) }}</strong>
      </div>
      <p class="muted scan-small">
        {{
          pendingTax && !invalidTax
            ? `Tax to apply: ${money(receiptTaxCents(taxAmount) / 100)}. `
            : ''
        }}You can adjust tax and tip later in Tax &amp; Tip.
      </p>
    </template>
    <div v-else-if="stage === 'done'" class="scan-done" role="status">
      <span class="scan-badge"><AppIcon name="check-circle" /></span>
      <h3>
        {{
          savedCount
            ? `${savedCount} ${savedCount === 1 ? 'item' : 'items'} added`
            : 'Receipt tax saved'
        }}
      </h3>
      <p class="muted">
        {{
          savedCount
            ? 'Your receipt items are ready. You can still edit them on the bill.'
            : 'Your bill is updated. You can adjust tax and tip in Tax & Tip.'
        }}
      </p>
      <p v-if="taxSaved" class="scan-tax-saved">
        Receipt tax applied: <strong>{{ money(savedTax / 100) }}</strong>
      </p>
    </div>
    <p v-if="error" class="scan-error" role="alert">{{ error }}</p>
    <div v-if="stage !== 'adjust'" class="scan-actions">
      <template v-if="stage === 'reading' || stage === 'preparing'"
        ><button
          class="button button-secondary"
          type="button"
          @click="cancelScan"
        >
          Cancel scan
        </button></template
      >
      <template v-else-if="stage === 'choose'"
        ><button
          class="button button-secondary"
          type="button"
          @click="manual"
        >
          Enter manually</button
        ><button
          class="button button-primary"
          type="button"
          :disabled="!file"
          @click="scan"
        >
          <AppIcon name="sparkles" />Read receipt
        </button></template
      >
      <template v-else-if="stage === 'review'"
        ><button
          class="button button-secondary"
          type="button"
          :disabled="busy"
          @click="anotherPhoto"
        >
          Back to photo</button
        ><button
          class="button button-primary"
          type="button"
          :disabled="busy || saving || !canSave"
          @click="save"
        >
          {{ saveLabel }}
        </button></template
      >
      <button
        v-else
        class="button button-primary"
        type="button"
        :disabled="busy"
        @click="close"
      >
        Back to bill<AppIcon name="arrow" />
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.grocery-review {
  margin-bottom: 20px;
}
.grocery-review h3 {
  font-size: 18px;
  margin-bottom: 10px;
}
.grocery-review .scan-include {
  margin-block: 16px;
  font-size: 14px;
  align-items: start;
}
.scan-rate-label {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
.scan-rate-label select {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: white;
  color: var(--ink);
  padding: 12px;
  font: inherit;
  font-size: 16px;
}
.scan-dialog {
  width: min(920px, calc(100% - 40px));
  max-height: calc(100dvh - 40px);
  padding: 32px;
  border: 1px solid var(--border);
  border-radius: 28px;
  color: var(--ink);
  background: var(--page-bg);
  box-shadow: 0 24px 70px #0003;
}
.scan-dialog::backdrop {
  background: #0009;
}
.scan-heading {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-right: 30px;
  margin-bottom: 24px;
}
.scan-heading h2 {
  font-size: 26px;
  letter-spacing: -0.5px;
}
.scan-heading h2:focus {
  outline: none;
}
.scan-heading p {
  margin-top: 6px;
  font-size: 16px;
  line-height: 1.5;
}
.scan-badge {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 18px;
  color: var(--rust);
  background: var(--peach);
  flex: none;
}
.scan-badge svg {
  width: 26px;
  height: 26px;
}
.scan-upload {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 32px 24px;
  border: 2px dashed var(--border);
  border-radius: 22px;
  background: white;
  text-align: center;
}
.scan-upload > svg {
  width: 40px;
  height: 40px;
  color: var(--rust);
}
.scan-upload h3 {
  font-size: 22px;
}
.scan-upload p {
  max-width: 400px;
  line-height: 1.5;
}
.scan-upload img {
  max-width: 100%;
  max-height: 270px;
  object-fit: contain;
  border-radius: 10px;
}
.scan-file-label {
  position: relative;
  overflow: hidden;
  cursor: pointer;
}
.scan-file-label:has(input:focus-visible) {
  border-color: var(--coral);
  box-shadow: 0 0 0 4px #ff613d26;
}
.scan-file-label input:focus-visible {
  outline: none;
}
.scan-file-label input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}
.scan-file-label.disabled {
  opacity: 0.6;
}
.scan-dialog .button {
  min-height: 50px;
  padding: 12px 22px;
  border-radius: 18px;
  font-size: 16px;
}
.scan-small {
  font-size: 13px;
  line-height: 1.6;
}
.scan-privacy {
  margin-top: 16px;
  font-size: 14px;
  line-height: 1.6;
}
.scan-progress {
  display: grid;
  gap: 10px;
  margin-top: 20px;
}
.scan-progress progress {
  width: 100%;
  height: 10px;
  accent-color: var(--coral);
}
.scan-actions {
  position: sticky;
  bottom: -32px;
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin: 24px -32px -32px;
  padding: 16px 32px;
  border-top: 1px solid var(--border);
  background: var(--page-bg);
  z-index: 2;
}
.scan-review-title {
  font-size: 22px;
  margin-bottom: 8px;
}
.scan-review-title:focus {
  outline: none;
}
.scan-review-description {
  font-size: 15px;
  line-height: 1.6;
  margin-bottom: 20px;
}
.scan-total-check {
  display: flex;
  align-items: start;
  gap: 10px;
  margin: 0 0 20px;
  padding: 14px 16px;
  border: 1px solid #e7cc8e;
  border-radius: 16px;
  background: #fff4d9;
  color: #7e510c;
  font-size: 14px;
  line-height: 1.5;
}
.scan-total-check.matched {
  background: #edf8f1;
  border-color: #b6d9c3;
  color: #226444;
}
.scan-total-check p {
  margin-top: 4px;
}
.scan-total-check svg {
  width: 20px;
  height: 20px;
}
.scan-review-layout {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 24px;
  align-items: start;
}
.scan-preview {
  position: sticky;
  top: 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: white;
}
.scan-preview img {
  width: 100%;
  max-height: 520px;
  object-fit: contain;
}
.scan-rows {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.scan-row {
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: white;
}
.scan-row.excluded {
  background: #f3f2ef;
}
.scan-row-top,
.scan-line-total,
.scan-import-total {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.scan-row-top {
  margin-bottom: 12px;
}
.scan-include {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.scan-include input {
  width: 18px;
  height: 18px;
  accent-color: var(--coral);
}
.scan-row > label,
.scan-price-row label {
  display: block;
  margin-bottom: 7px;
  font-size: 13px;
  font-weight: 500;
}
.scan-row > input,
.scan-price-row input {
  width: 100%;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid #ddd;
  border-radius: 12px;
  background: white;
  font-size: 16px;
  color: var(--ink);
}
.scan-price-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 80px;
  gap: 12px;
  margin-top: 14px;
}
.scan-line-total {
  padding-top: 14px;
  font-size: 14px;
  color: var(--muted);
}
.scan-line-total strong {
  color: var(--ink);
}
.scan-row-note {
  display: flex;
  align-items: start;
  gap: 6px;
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.5;
  color: #8a5608;
}
.scan-row-note svg {
  width: 16px;
  height: 16px;
}
.scan-add-row {
  width: 100%;
}
.scan-raw {
  margin-top: 20px;
  font-size: 14px;
}
.scan-raw summary {
  cursor: pointer;
  color: var(--muted);
}
.scan-raw pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 200px;
  overflow: auto;
  padding: 16px;
  border-radius: 14px;
  background: white;
}
.scan-import-total {
  margin: 20px 0 10px;
  padding: 16px;
  border-radius: 16px;
  background: var(--peach);
  font-size: 15px;
}
.scan-import-total strong {
  white-space: nowrap;
  font-size: 20px;
}
.scan-tax {
  margin-top: 20px;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: white;
}
.scan-tax-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
}
.scan-tax-heading h3 {
  font-size: 20px;
}
.scan-tax-heading label {
  font-size: 14px;
}
.scan-tax-lines {
  margin-top: 16px;
  font-size: 14px;
  color: var(--muted);
}
.scan-tax-lines > div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-block: 4px;
}
.scan-tax-label {
  display: block;
  margin-top: 16px;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}
.scan-tax > input {
  width: min(100%, 260px);
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 12px;
  color: var(--ink);
  background: white;
  font-size: 16px;
}
.scan-tax > input[aria-invalid='true'] {
  border-color: #a32c19;
}
.scan-tax #scan-tax-help {
  margin-top: 10px;
}
.scan-tax-missing {
  margin-top: 20px;
  font-size: 14px;
  line-height: 1.5;
}
.scan-tax-saved {
  color: #226444;
}
.scan-subtotal-edit {
  margin-top: 8px;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.scan-subtotal-correction {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  font-size: 14px;
}
.scan-subtotal-correction input {
  box-sizing: border-box;
  width: min(100%, 220px);
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid #ddd;
  border-radius: 12px;
  background: white;
  color: var(--ink);
  font-size: 16px;
}
.scan-subtotal-correction span {
  font-size: 13px;
  line-height: 1.5;
}
.scan-error {
  margin-top: 18px;
  padding: 14px;
  border: 1px solid #edc6bb;
  border-radius: 14px;
  background: #fff3ee;
  color: #a32c19;
  font-size: 14px;
  line-height: 1.6;
}
.scan-done {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 16px;
  padding: 36px 12px;
}
.scan-done h3 {
  font-size: 26px;
}
.scan-done p {
  max-width: 380px;
  line-height: 1.6;
}
@media (max-width: 1023px) {
  .scan-dialog {
    width: min(920px, calc(100% - 32px));
    max-height: calc(100dvh - 32px);
    padding: 24px;
    border-radius: 14px;
    background: #fafaf8;
    box-shadow: 0 20px 50px #0002;
  }
  .scan-dialog::backdrop {
    background: #000c;
  }
  .scan-heading {
    gap: 12px;
    align-items: start;
    padding-right: 36px;
    margin-bottom: 20px;
  }
  .scan-heading h2 {
    font-size: 18px;
    letter-spacing: normal;
  }
  .scan-heading p {
    font-size: 14px;
    line-height: 1.5;
  }
  .scan-heading > .scan-badge {
    display: none;
  }
  .scan-upload {
    gap: 12px;
    padding: 24px 16px;
    border-width: 1px;
    border-radius: 18px;
  }
  .scan-upload > svg {
    width: 32px;
    height: 32px;
  }
  .scan-upload h3 {
    font-size: 16px;
    font-weight: 650;
  }
  .scan-upload p {
    font-size: 14px;
    line-height: 1.5;
  }
  .scan-upload .scan-small,
  .scan-small,
  .scan-privacy {
    font-size: 12px;
    line-height: 1.5;
  }
  .scan-dialog .button {
    min-height: 46px;
    padding: 12px;
    gap: 8px;
    border-radius: 18px;
    font-size: 14px;
  }
  .scan-actions {
    bottom: -24px;
    gap: 8px;
    margin: 20px -24px -24px;
    padding: 16px 24px 24px;
    border-top: 0;
    background: #fafaf8;
  }
  .scan-actions .button {
    flex: 1;
  }
  .scan-review-title,
  .scan-tax-heading h3,
  .scan-done h3 {
    font-size: 18px;
  }
  .scan-review-description,
  .scan-progress,
  .scan-done p {
    font-size: 14px;
  }
}
@media (max-width: 760px) {
  .scan-upload img {
    max-height: 180px;
  }
  .scan-review-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .scan-preview {
    position: static;
  }
  .scan-preview img {
    max-height: 180px;
  }
  .scan-row {
    padding: 14px;
  }
  .scan-import-total {
    font-size: 13px;
  }
}
@media (max-width: 380px) {
  .scan-dialog {
    padding: 20px;
  }
  .scan-actions {
    flex-direction: column-reverse;
    bottom: -20px;
    margin: 20px -20px -20px;
    padding: 16px 20px 20px;
  }
  .scan-actions .button {
    width: 100%;
    flex: none;
  }
}
</style>
