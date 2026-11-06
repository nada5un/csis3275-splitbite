<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from 'vue'
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import ItemDialog from '../components/ItemDialog.vue'
import ReceiptScanDialog from '../components/ReceiptScanDialog.vue'
import RemoveParticipantDialog from '../components/RemoveParticipantDialog.vue'
import ShareCodeCard from '../components/ShareCodeCard.vue'
import TotalsCard from '../components/TotalsCard.vue'
import SummaryExportActions from '../components/SummaryExportActions.vue'
import { cents, money } from '../domain/money'
import {
  itemTaxAllocation,
  itemTaxLabel,
  taxOptions,
  validTaxRate,
} from '../domain/itemTax.js'
import {
  hostTokenFromHash,
  privateHostLink,
} from '../domain/billAccess.js'
import { billErrorMessage } from '../services/bills'
import {
  addParticipant,
  deleteItem,
  loadWorkspace,
  saveItem,
  setCharges,
  toggleClaim,
  removeParticipant,
} from '../services/workspace'
import {
  activeParticipant,
  readParticipant,
  rememberParticipant,
  readHostToken,
  rememberHostToken,
  clearParticipant,
} from '../state/session'

const route = useRoute(),
  router = useRouter()
const isDemo = computed(() => route.name === 'demo')
const code = computed(() =>
  isDemo.value ? 'A7K92B' : String(route.params.shareCode).toUpperCase(),
)
const section = computed(() => route.params.section || 'items')
const tabs = [
  { key: 'items', label: 'Items' },
  { key: 'tax', label: 'Tax & Tip' },
  { key: 'claim', label: 'Claim' },
  { key: 'split', label: 'My split' },
  { key: 'overview', label: 'Overview' },
]
const data = shallowRef(null),
  loading = ref(true),
  busy = ref(false),
  error = ref(''),
  removedNotice = ref(''),
  toast = ref(null)
const itemDialog = ref(null),
  receiptDialog = ref(null),
  deleteDialog = ref(null),
  deleting = ref(null)
const removePersonDialog = ref(null)
const managingPeople = ref(false)
const personalReceipt = ref(null)
const taxMode = ref('PROPORTIONAL'),
  itemTaxRates = ref({})
const draftItemTaxes = computed(() =>
  itemTaxAllocation(
    items.value.map((item) => ({
      ...item,
      taxRate: itemTaxRates.value[item.id],
    })),
    cents(tax.value || 0),
  ),
)
const name = ref(''),
  filter = ref('All'),
  tax = ref('0.00'),
  customTip = ref(''),
  percent = ref(15)
let loadVersion = 0,
  toastTimer,
  polling
const items = computed(() => data.value?.items || [])
const summary = computed(() => data.value?.summary)
const canEdit = computed(
  () => isDemo.value || data.value?.canEdit === true,
)
const person = computed(() => activeParticipant.value)
const mine = computed(() =>
  summary.value?.participants.find(
    (row) => row.participantId === person.value?.id,
  ),
)
const subtotal = computed(
  () =>
    items.value.reduce(
      (sum, item) => sum + cents(item.price) * item.quantity,
      0,
    ) / 100,
)
const draftTip = computed(() =>
  percent.value === null
    ? Number(customTip.value || 0)
    : Math.round((cents(subtotal.value) * percent.value) / 100) / 100,
)
const draftSummary = computed(() => ({
  subtotal: subtotal.value,
  tax: Number(tax.value || 0),
  tip: draftTip.value,
  grandTotal:
    (cents(subtotal.value) +
      cents(tax.value || 0) +
      cents(draftTip.value)) /
    100,
}))
const taxDirty = computed(
  () =>
    canEdit.value &&
    !!data.value &&
    (cents(tax.value || 0) !== cents(data.value.bill.tax) ||
      cents(draftTip.value) !== cents(data.value.bill.tip) ||
      percent.value !== data.value.preference.percent ||
      (taxMode.value === 'ITEMIZED' && data.value.bill.taxReviewRequired) ||
      taxMode.value !== (data.value.bill.taxMode || 'PROPORTIONAL') ||
      (taxMode.value === 'ITEMIZED' &&
        items.value.some(
          (item) =>
            String(itemTaxRates.value[item.id] ?? '') !==
            String(item.taxRate ?? ''),
        ))),
)
const owners = (item) => data.value?.claims[item.id] || []
const isMine = (item) =>
  owners(item).some((owner) => owner.participantId === person.value?.id)
const claimedCount = computed(
  () => items.value.filter((item) => owners(item).length > 0).length,
)
const visibleItems = computed(() =>
  items.value.filter((item) =>
    filter.value === 'Mine'
      ? isMine(item)
      : filter.value === 'Unclaimed'
        ? owners(item).length === 0
        : true,
  ),
)
const unclaimedItems = computed(() =>
  items.value.filter((item) => owners(item).length === 0),
)
const progress = computed(() =>
  items.value.length ? (claimedCount.value / items.value.length) * 100 : 0,
)
const colors = ['#ff613d', '#438acb', '#2da16e', '#ac65bd']
const avatarColor = (id) =>
  colors[
    Math.max(
      0,
      data.value?.participants.findIndex((p) => p.id === id) ?? 0,
    ) % colors.length
  ]
function destination(tab) {
  return isDemo.value ? `/demo/${tab}` : `/bill/${code.value}/${tab}`
}
function go(tab) {
  router.push(destination(tab))
}
function notify(message, failed = false) {
  clearTimeout(toastTimer)
  toast.value = { message, failed }
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 5000)
}
async function refresh(forceDraft = false, first = false) {
  const version = ++loadVersion
  const preserveDraft = !forceDraft && taxDirty.value
  if (first) {
    loading.value = true
    data.value = null
    activeParticipant.value = null
    error.value = ''
  }
  try {
    const result = await loadWorkspace(code.value, isDemo.value)
    if (version !== loadVersion) return
    data.value = result
    if (!isDemo.value && result.identity)
      rememberParticipant(code.value, result.identity)
    const saved = readParticipant(isDemo.value ? 'demo' : code.value)
    if (
      saved &&
      !result.identity &&
      !result.participants.some((p) => p.id === saved.id)
    ) {
      removedNotice.value = `${saved.name}, you are no longer a participant in this bill. Your previous selections have been released.`
      if (!isDemo.value) clearParticipant(code.value)
    }
    const current = isDemo.value
      ? saved
        ? result.participants.find(
            (p) => p.id === saved?.id && p.name === saved.name,
          )
        : removedNotice.value
          ? null
          : result.participants.find((p) => p.id === 4)
      : result.identity
    activeParticipant.value = current
      ? { ...current, avatarColor: avatarColor(current.id) }
      : null
    if (!preserveDraft) {
      tax.value = Number(result.bill.tax).toFixed(2)
      taxMode.value = result.bill.taxMode || 'PROPORTIONAL'
      itemTaxRates.value = Object.fromEntries(
        result.items.map((item) => [item.id, item.taxRate ?? '']),
      )
      percent.value = result.preference.percent
      customTip.value =
        percent.value === null ? Number(result.bill.tip).toFixed(2) : ''
    }
    error.value = ''
  } catch (cause) {
    if (version === loadVersion) error.value = billErrorMessage(cause)
  } finally {
    if (version === loadVersion) loading.value = false
  }
}
watch(
  () => `${route.name}:${route.params.shareCode || ''}:${route.hash}`,
  async () => {
    if (!isDemo.value && route.hash.startsWith('#host=')) {
      const token = hostTokenFromHash(route.hash)
      if (token) rememberHostToken(code.value, token)
      await router.replace({
        path: route.path,
        query: route.query,
        hash: '',
      })
      return
    }
    filter.value = 'All'
    removedNotice.value = ''
    refresh(true, true)
  },
  { immediate: true },
)

async function reprice(previousPercent) {
  if (!canEdit.value || previousPercent === null) return
  try {
    await setCharges(
      code.value,
      isDemo.value,
      data.value.bill.tax,
      previousPercent,
      0,
      subtotal.value,
    )
    await refresh(true)
  } catch {
    error.value =
      'Your items were saved, but the percentage tip could not be updated. Open Tax & Tip and save it again.'
  }
}
async function submitItem(item, another) {
  if (busy.value || !canEdit.value) return
  busy.value = true
  const previousPercent = percent.value
  let succeeded = false
  try {
    await saveItem(code.value, isDemo.value, item)
    succeeded = true
    notify(`${item.id ? 'Updated' : 'Added'} ${item.name}`)
    await refresh(true)
    if (!error.value) await reprice(previousPercent)
  } catch (cause) {
    itemDialog.value.setError(billErrorMessage(cause))
  } finally {
    busy.value = false
    if (succeeded) {
      await nextTick()
      itemDialog.value.saved(another)
    }
  }
}
function saveScannedItem(item) {
  if (!canEdit.value)
    throw new Error('Only the host can add receipt items.')
  return saveItem(code.value, isDemo.value, item)
}
function receiptSaving(value) {
  busy.value = value
}
async function receiptImported(
  count,
  receiptTax = null,
  { itemized = false } = {},
) {
  if (!canEdit.value) throw new Error('Host access is required.')
  if (!count && receiptTax === null) return
  const previousPercent = percent.value
  const previousTip = data.value.bill.tip
  await refresh(true)
  if (error.value) throw new Error(error.value)
  if (receiptTax !== null) {
    await setCharges(
      code.value,
      isDemo.value,
      receiptTax / 100,
      itemized ? null : previousPercent,
      itemized ? 0 : previousTip,
      subtotal.value,
      itemized ? { taxMode: 'ITEMIZED' } : {},
    )
    await refresh(true)
    if (error.value) throw new Error(error.value)
  } else await reprice(previousPercent)
  notify(
    count
      ? `Added ${count} receipt ${count === 1 ? 'item' : 'items'}${receiptTax !== null ? ' and applied receipt tax' : ''}`
      : 'Receipt tax saved',
  )
}
async function enterManually() {
  await nextTick()
  itemDialog.value.open()
}
function askDelete(item) {
  if (!canEdit.value) return
  deleting.value = item
  deleteDialog.value.showModal()
}
async function removeItem() {
  if (busy.value || !canEdit.value) return
  busy.value = true
  const previousPercent = percent.value
  try {
    await deleteItem(code.value, isDemo.value, deleting.value.id)
    deleteDialog.value.close()
    notify(`Deleted ${deleting.value.name}`)
    await refresh(true)
    if (!error.value) await reprice(previousPercent)
  } catch (cause) {
    const message = billErrorMessage(cause)
    await refresh()
    error.value = message
    deleteDialog.value.close()
  } finally {
    busy.value = false
  }
}
function chooseTip(value) {
  percent.value = value
  customTip.value = ''
}
function validCharges() {
  const values = [Number(tax.value || 0), draftTip.value]
  return values.every(
    (value) =>
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 99999999.99 &&
      Math.abs(value * 100 - Math.round(value * 100)) < 0.00001,
  )
}
async function persistCharges() {
  if (!taxDirty.value) return true
  if (busy.value) return false
  if (!validCharges()) {
    error.value =
      'Enter a non-negative tax and tip with at most two decimal places.'
    return false
  }
  if (taxMode.value === 'ITEMIZED' && draftItemTaxes.value.needsReview) {
    error.value =
      'Check every item’s tax rate. A positive receipt tax needs at least one taxable item.'
    return false
  }
  busy.value = true
  try {
    await setCharges(
      code.value,
      isDemo.value,
      tax.value || 0,
      percent.value,
      customTip.value || 0,
      subtotal.value,
      {
        taxMode: taxMode.value,
        ...(taxMode.value === 'ITEMIZED'
          ? { itemTaxRates: itemTaxRates.value }
          : {}),
      },
    )
    await refresh(true)
    if (error.value) return false
    notify('Tax and tip saved')
    return true
  } catch (cause) {
    error.value = billErrorMessage(cause)
    return false
  } finally {
    busy.value = false
  }
}
async function continueFromTax() {
  if (await persistCharges()) go('claim')
}
async function guard() {
  return busy.value
    ? false
    : taxDirty.value
      ? await persistCharges()
      : true
}
onBeforeRouteUpdate(guard)
onBeforeRouteLeave(guard)
async function join() {
  if (busy.value || !name.value.trim()) return
  busy.value = true
  try {
    const joined = await addParticipant(
      code.value,
      isDemo.value,
      name.value,
    )
    rememberParticipant(isDemo.value ? 'demo' : code.value, joined)
    removedNotice.value = ''
    await refresh()
    notify(`Welcome, ${joined.name}`)
  } catch (cause) {
    error.value = billErrorMessage(cause)
  } finally {
    busy.value = false
  }
}
async function claim(item) {
  if (busy.value || !person.value) return
  busy.value = true
  try {
    await toggleClaim(
      code.value,
      isDemo.value,
      item.id,
      person.value,
      isMine(item),
    )
    await refresh()
  } catch (cause) {
    error.value = billErrorMessage(cause)
  } finally {
    busy.value = false
  }
}
function itemLabel(detail) {
  const count = (data.value.claims[detail.itemId] || []).length
  return `${detail.name}${count > 1 ? ` (1/${count})` : ''}`
}
async function copyHostLink() {
  if (!canEdit.value || isDemo.value) return
  try {
    await navigator.clipboard.writeText(
      privateHostLink(
        location.origin,
        import.meta.env.BASE_URL,
        code.value,
        readHostToken(code.value),
      ),
    )
    notify(
      'Private host link copied. Keep it for yourself; use Share link to invite friends.',
    )
  } catch {
    notify(
      'Couldn’t copy your host link. Keep this tab open to retain editing access.',
      true,
    )
  }
}

async function askRemovePerson(row) {
  if (
    busy.value ||
    !canEdit.value ||
    row.participantId === person.value?.id
  )
    return
  busy.value = true
  await refresh()
  busy.value = false
  if (error.value) return
  const current = summary.value?.participants.find(
    (p) => p.participantId === row.participantId,
  )
  if (!current)
    return notify('This participant has already left the bill.')
  if (!canEdit.value || current.participantId === person.value?.id) return
  await removePersonDialog.value.open(current)
}

async function confirmRemovePerson(row) {
  if (
    busy.value ||
    !canEdit.value ||
    !row ||
    row.participantId === person.value?.id
  )
    return
  busy.value = true
  try {
    await removeParticipant(
      code.value,
      isDemo.value,
      row.participantId,
      person.value?.id,
    )
    removePersonDialog.value.complete()
    await refresh(true)
    notify(
      error.value
        ? `Removed ${row.name}. Refresh the bill to see the updated splits.`
        : `Removed ${row.name}. Selections and splits have been updated.`,
      !!error.value,
    )
    await nextTick()
    document.querySelector('#owes-heading')?.focus()
  } catch (cause) {
    removePersonDialog.value.setError(
      cause.response?.status === 404
        ? 'This participant is no longer on this bill. Close this window and refresh.'
        : cause.response?.status === 409
          ? 'Participant access changed. Refresh the bill; the host must remain on the bill.'
          : billErrorMessage(cause),
    )
  } finally {
    busy.value = false
  }
}
polling = setInterval(() => {
  if (
    !isDemo.value &&
    data.value &&
    !busy.value &&
    !taxDirty.value &&
    !document.hidden &&
    !document.querySelector('dialog[open]')
  )
    refresh()
}, 10000)
onBeforeUnmount(() => {
  loadVersion++
  clearInterval(polling)
  clearTimeout(toastTimer)
})
</script>

<template>
  <div v-if="loading" class="workspace workspace-loading" role="status">
    Loading your bill…
  </div>
  <template v-else>
    <div v-if="error" class="workspace workspace-error" role="alert">
      <span>{{ error }}</span
      ><button
        class="text-button"
        type="button"
        :disabled="busy"
        @click="refresh()"
      >
        Retry
      </button>
    </div>
    <template v-if="data">
      <div class="bill-navigation">
        <div class="workspace bill-title-row">
          <h1 tabindex="-1">{{ data.bill.name }}</h1>
          <span class="bill-code-badge">{{ code }}</span>
        </div>
        <nav class="workspace bill-tabs" aria-label="Bill sections">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            :aria-current="section === tab.key ? 'page' : undefined"
            :class="{ active: section === tab.key }"
            :disabled="busy"
            @click="go(tab.key)"
          >
            {{ tab.label }}
          </button>
        </nav>
      </div>
      <div v-if="isDemo" class="workspace demo-label">
        Sample bill · saved in this browser
      </div>
      <div
        v-else-if="canEdit && section === 'items'"
        class="workspace access-note"
      >
        <span
          >You're the host. Save your private link to edit this bill
          later.</span
        >
        <button class="text-button" type="button" @click="copyHostLink">
          Copy private host link
        </button>
      </div>
      <p
        v-else-if="!canEdit && ['items', 'tax'].includes(section)"
        class="workspace access-note"
      >
        Only the host can edit receipt items, tax and tip. Choose your food
        in Claim.
      </p>

      <p v-if="removedNotice" class="workspace access-note" role="status">
        {{ removedNotice }}
      </p>
      <div
        v-if="summary?.taxNeedsReview"
        class="workspace item-tax-alert"
        role="status"
      >
        <AppIcon name="warning" />
        <div>
          <strong>Item taxes need review</strong>
          <p>
            The receipt tax is kept unallocated until the host checks every
            item’s tax rate in Tax &amp; Tip.
          </p>
        </div>
        <button
          v-if="canEdit"
          class="text-button"
          type="button"
          @click="go('tax')"
        >
          Review taxes
        </button>
      </div>
      <div v-if="section === 'items'" class="workspace workspace-grid">
        <section>
          <div class="receipt-title">
            <div>
              <h2>Receipt items</h2>
              <p class="muted">
                {{ items.length }}
                {{ items.length === 1 ? 'item' : 'items' }}
              </p>
            </div>
            <div v-if="canEdit" class="receipt-add-actions">
              <button
                class="button button-secondary"
                type="button"
                :disabled="busy"
                @click="receiptDialog.open()"
              >
                <AppIcon name="scan" />Scan receipt
              </button>
              <button
                class="button button-primary"
                type="button"
                :disabled="busy"
                @click="itemDialog.open()"
              >
                <AppIcon name="plus" />Add Item
              </button>
            </div>
          </div>
          <div v-if="!items.length" class="empty-receipt">
            <span class="empty-icon"><AppIcon name="receipt" /></span>
            <h3>No items yet</h3>
            <p v-if="canEdit" class="muted">
              Add each line from the receipt — name, price<br
                class="desktop-break"
              />
              and quantity.
            </p>
            <p v-else class="muted">
              The host's receipt items will appear here.
            </p>
            <button
              v-if="canEdit"
              class="button button-secondary"
              type="button"
              @click="itemDialog.open()"
            >
              <AppIcon name="plus" />Add first item
            </button>
          </div>
          <ul v-else class="receipt-list">
            <li
              v-for="item in items"
              :key="item.id"
              class="workspace-card receipt-row"
            >
              <div class="receipt-item-name">
                <h3>{{ item.name }}</h3>
                <p class="muted">
                  {{ money(item.price) }} × {{ item.quantity }}
                  <span
                    v-if="data.bill.taxMode === 'ITEMIZED'"
                    class="item-tax-tag"
                    >{{ itemTaxLabel(item.taxRate) }}</span
                  >
                </p>
              </div>
              <strong>{{
                money((cents(item.price) * item.quantity) / 100)
              }}</strong>
              <div v-if="canEdit" class="receipt-edit-actions">
                <button
                  class="icon-button"
                  type="button"
                  :aria-label="`Edit ${item.name}`"
                  :disabled="busy"
                  @click="itemDialog.open(item)"
                >
                  <AppIcon name="edit" /></button
                ><button
                  class="icon-button"
                  type="button"
                  :aria-label="`Delete ${item.name}`"
                  :disabled="busy"
                  @click="askDelete(item)"
                >
                  <AppIcon name="trash" />
                </button>
              </div>
            </li>
          </ul>
        </section>
        <aside class="workspace-sidebar">
          <ShareCodeCard
            :code="code"
            :demo="isDemo"
            @notice="notify"
          /><TotalsCard
            :summary="summary"
            :percent="percent"
            :edit="canEdit"
            @edit="go('tax')"
          /><button
            class="button button-primary workspace-continue"
            type="button"
            :disabled="!items.length || busy"
            @click="go('tax')"
          >
            Continue to Split Bill<AppIcon name="arrow" />
          </button>
        </aside>
      </div>

      <form
        v-else-if="section === 'tax'"
        class="workspace workspace-grid tax-form"
        @submit.prevent="continueFromTax"
      >
        <fieldset class="tax-panels" :disabled="busy || !canEdit">
          <section class="workspace-card">
            <h2>Tax</h2>
            <p class="muted card-description">
              Enter the total tax printed on the receipt. In BC, food and
              drinks can be taxed differently, so use the receipt's number.
            </p>
            <label for="total-tax">Total tax</label>
            <div class="currency-input tax-amount">
              <span aria-hidden="true">$</span
              ><input
                id="total-tax"
                v-model="tax"
                type="number"
                inputmode="decimal"
                min="0"
                max="99999999.99"
                step="0.01"
                required
                :disabled="busy"
              />
            </div>
            <div
              class="tax-mode-options"
              role="group"
              aria-label="Tax allocation"
            >
              <button
                type="button"
                :aria-pressed="taxMode === 'PROPORTIONAL'"
                :class="{ selected: taxMode === 'PROPORTIONAL' }"
                @click="taxMode = 'PROPORTIONAL'"
              >
                By purchase amount
              </button>
              <button
                type="button"
                :aria-pressed="taxMode === 'ITEMIZED'"
                :class="{ selected: taxMode === 'ITEMIZED' }"
                @click="taxMode = 'ITEMIZED'"
              >
                By item tax
              </button>
            </div>
            <template v-if="taxMode === 'ITEMIZED'">
              <p class="muted item-tax-help">
                Only taxable products share the receipt tax. Check the
                printed codes and choose a rate for every item. BC presets
                are editable estimates; the receipt’s total tax is
                preserved, including rounding.
              </p>
              <div class="item-tax-list">
                <div
                  v-for="item in items"
                  :key="item.id"
                  class="item-tax-row"
                >
                  <div>
                    <strong>{{ item.name }}</strong
                    ><span class="muted">{{
                      money(Number(item.price) * item.quantity)
                    }}</span>
                  </div>
                  <div class="item-tax-controls">
                    <label :for="`item-tax-${item.id}`" class="sr-only"
                      >Tax rate for {{ item.name }}</label
                    >
                    <select
                      :id="`item-tax-${item.id}`"
                      v-model="itemTaxRates[item.id]"
                      class="item-tax-select"
                    >
                      <option
                        v-for="option in taxOptions"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </option>
                      <option
                        v-if="
                          validTaxRate(itemTaxRates[item.id]) &&
                          ![0, 5, 7, 12].includes(
                            Number(itemTaxRates[item.id]),
                          )
                        "
                        :value="itemTaxRates[item.id]"
                      >
                        {{ itemTaxRates[item.id] }}%
                      </option>
                    </select>
                    <span class="muted">{{
                      draftItemTaxes.needsReview
                        ? 'Check rates'
                        : money(
                            (draftItemTaxes.amounts[item.id] || 0) / 100,
                          )
                    }}</span>
                  </div>
                </div>
              </div>
            </template>
          </section>
          <section class="workspace-card">
            <h2>Tip</h2>
            <p class="muted card-description">
              Percentages are calculated on the pre-tax food subtotal.
            </p>
            <div class="tip-options">
              <button
                v-for="value in [10, 15, 18, 20]"
                :key="value"
                type="button"
                :aria-pressed="percent === value"
                :class="{ selected: percent === value }"
                :disabled="busy"
                @click="chooseTip(value)"
              >
                <strong>{{ value }}%</strong
                ><span>{{
                  money(Math.round((cents(subtotal) * value) / 100) / 100)
                }}</span>
              </button>
            </div>
            <label for="custom-tip">Or a custom tip amount</label>
            <div class="currency-input tax-amount">
              <span aria-hidden="true">$</span
              ><input
                id="custom-tip"
                v-model="customTip"
                type="number"
                inputmode="decimal"
                min="0"
                max="99999999.99"
                step="0.01"
                placeholder="0.00"
                :disabled="busy"
                @input="percent = null"
              />
            </div>
          </section>
        </fieldset>
        <aside class="workspace-sidebar">
          <TotalsCard
            :summary="draftSummary"
            :title="canEdit ? 'Live total' : 'Bill total'"
            :percent="percent"
            large
          /><button
            class="button button-primary workspace-continue"
            type="submit"
            :disabled="busy || !items.length"
          >
            {{ busy ? 'Saving…' : 'Continue to claim items'
            }}<AppIcon name="arrow" />
          </button>
          <p v-if="taxDirty" class="muted charge-hint">
            Changes are saved when you continue or switch tabs.
          </p>
        </aside>
      </form>

      <section
        v-else-if="(section === 'claim' || section === 'split') && !person"
        class="workspace-card identity-form"
      >
        <h2>What's your name?</h2>
        <p class="muted">
          Join the table to choose your food and see your split.
        </p>
        <form @submit.prevent="join">
          <label for="participant-name">Your name</label
          ><input
            id="participant-name"
            v-model="name"
            placeholder="e.g. Tom"
            autocomplete="given-name"
            maxlength="100"
            pattern=".*\S.*"
            required
            :disabled="busy"
          /><button
            class="button button-primary"
            type="submit"
            :disabled="busy"
          >
            {{ busy ? 'Joining…' : 'Join this bill' }}
          </button>
        </form>
      </section>

      <section v-else-if="section === 'claim'" class="claim-workspace">
        <div class="person-pill">
          <span
            class="avatar"
            :style="{ background: avatarColor(person.id) }"
            >{{ person.name.charAt(0).toUpperCase() }}</span
          ><strong>You</strong
          ><span class="muted">{{ money(mine?.subtotal || 0) }}</span>
        </div>
        <h2>What did you have, {{ person.name }}?</h2>
        <p class="muted">
          Tap to claim. Tap more than one person's dish to share it.
        </p>
        <div class="claim-toolbar">
          <div class="claim-filters" aria-label="Filter items">
            <button
              v-for="value in ['All', 'Mine', 'Unclaimed']"
              :key="value"
              type="button"
              :aria-pressed="filter === value"
              :class="{ selected: filter === value }"
              @click="filter = value"
            >
              {{ value }}
            </button>
          </div>
          <span class="muted"
            >{{ claimedCount }}/{{ items.length }} claimed</span
          >
        </div>
        <div
          class="claim-progress"
          role="progressbar"
          aria-label="Items claimed"
          :aria-valuenow="claimedCount"
          :aria-valuemax="Math.max(1, items.length)"
          aria-valuemin="0"
        >
          <span :style="{ width: `${progress}%` }"></span>
        </div>
        <p v-if="!visibleItems.length" class="workspace-card muted">
          {{
            items.length
              ? 'No items match this filter.'
              : 'Add receipt items first.'
          }}
        </p>
        <ul class="claim-list">
          <li v-for="item in visibleItems" :key="item.id">
            <button
              class="claim-item"
              type="button"
              :class="{
                mine: isMine(item),
                unclaimed: !owners(item).length,
              }"
              :aria-pressed="isMine(item)"
              :aria-label="`${isMine(item) ? 'Unclaim' : 'Claim'} ${item.name}`"
              :disabled="busy"
              @click="claim(item)"
            >
              <div>
                <h3>{{ item.name }}</h3>
                <p class="muted">
                  {{ money(item.price)
                  }}{{ item.quantity > 1 ? ` × ${item.quantity}` : '' }}
                </p>
                <span v-if="!owners(item).length" class="unclaimed-tag"
                  >Unclaimed</span
                ><span v-else class="claim-owners"
                  ><span
                    v-for="owner in owners(item)"
                    :key="owner.participantId"
                    class="avatar"
                    :style="{
                      background: avatarColor(owner.participantId),
                    }"
                    >{{
                      owner.participantName.charAt(0).toUpperCase()
                    }}</span
                  ><span class="muted">{{
                    owners(item).length > 1
                      ? `Shared by ${owners(item).length}`
                      : isMine(item)
                        ? 'Yours'
                        : owners(item)[0].participantName
                  }}</span></span
                >
              </div>
              <div class="claim-item-end">
                <strong>{{
                  money((cents(item.price) * item.quantity) / 100)
                }}</strong
                ><span class="claim-toggle"
                  ><AppIcon :name="isMine(item) ? 'check' : 'plus'"
                /></span>
              </div>
            </button>
          </li>
        </ul>
        <div class="claim-footer workspace-card">
          <div>
            <p class="muted">Your subtotal</p>
            <strong>{{ money(mine?.subtotal || 0) }}</strong>
          </div>
          <button
            class="button button-primary"
            type="button"
            @click="go('split')"
          >
            View My Summary<AppIcon name="arrow" />
          </button>
        </div>
      </section>

      <section
        v-else-if="section === 'split' && mine"
        class="split-workspace"
      >
        <article ref="personalReceipt" class="personal-receipt">
          <header>
            <span
              class="avatar"
              :style="{ background: avatarColor(person.id) }"
              >{{ person.name.charAt(0).toUpperCase() }}</span
            >
            <div>
              <h2>{{ person.name }}'s Split</h2>
              <p class="muted">{{ data.bill.name }}</p>
            </div>
          </header>
          <dl class="personal-items">
            <div v-for="item in mine.items" :key="item.itemId">
              <dt>{{ itemLabel(item) }}</dt>
              <dd>{{ money(item.amount) }}</dd>
            </div>
            <p v-if="!mine.items.length" class="muted">
              You haven't claimed any items yet.
            </p>
          </dl>
          <dl class="personal-charges">
            <div>
              <dt>Food subtotal</dt>
              <dd>{{ money(mine.subtotal) }}</dd>
            </div>
            <div>
              <dt>Tax</dt>
              <dd>{{ money(mine.tax) }}</dd>
            </div>
            <div>
              <dt>Tip</dt>
              <dd>{{ money(mine.tip) }}</dd>
            </div>
          </dl>
          <footer>
            <p>
              {{
                summary.taxNeedsReview ? 'Before tax review' : 'You owe'
              }}
            </p>
            <strong>{{ money(mine.total) }}</strong>
            <p class="muted">
              {{
                data.bill.taxMode === 'ITEMIZED'
                  ? 'CAD · tax follows your taxable items'
                  : 'CAD · tax and tip split by what you ordered'
              }}
            </p>
          </footer>
        </article>
        <SummaryExportActions
          v-if="!summary.taxNeedsReview"
          :amount="Number(mine.total)"
          :receipt="personalReceipt"
          @notice="notify"
        />
        <div class="summary-actions">
          <button
            class="button button-secondary"
            type="button"
            @click="go('claim')"
          >
            <AppIcon name="back" />Edit items</button
          ><button
            class="button button-secondary"
            type="button"
            @click="go('overview')"
          >
            <AppIcon name="users" />Everyone
          </button>
        </div>
      </section>

      <div
        v-else-if="section === 'overview'"
        class="workspace workspace-grid"
      >
        <section>
          <div
            class="assignment-banner"
            :class="{ complete: summary.fullyAssigned }"
          >
            <AppIcon
              :name="summary.fullyAssigned ? 'check-circle' : 'warning'"
            />
            <div>
              <p>
                <strong>{{
                  summary.fullyAssigned
                    ? 'All items claimed.'
                    : summary.taxNeedsReview
                      ? 'Item taxes need review.'
                      : items.length
                        ? 'Some items haven’t been claimed yet.'
                        : 'No receipt items yet.'
                }}</strong>
                <template v-if="summary.fullyAssigned"
                  >&nbsp;Everyone's totals add up to the grand
                  total.</template
                >
              </p>
              <template v-if="!summary.fullyAssigned"
                ><p
                  v-if="unclaimedItems.length"
                  class="unallocated-description"
                >
                  {{
                    unclaimedItems
                      .map(
                        (item) =>
                          `${item.name} (${money((cents(item.price) * item.quantity) / 100)})`,
                      )
                      .join(' · ')
                  }}
                  — {{ money(summary.unallocatedTotal) }} with tax &amp;
                  tip is unallocated.
                </p>
                <button
                  class="text-button"
                  type="button"
                  @click="go(items.length ? 'claim' : 'items')"
                >
                  Go back to item selection
                </button></template
              >
            </div>
          </div>
          <div class="people-heading">
            <h2 id="owes-heading" class="owes-heading" tabindex="-1">
              Who owes what
            </h2>
            <button
              v-if="canEdit && summary.participants.length"
              class="manage-people-button"
              type="button"
              :aria-pressed="managingPeople"
              :disabled="busy"
              @click="managingPeople = !managingPeople"
            >
              <AppIcon :name="managingPeople ? 'check' : 'users'" />
              {{ managingPeople ? 'Done' : 'Manage people' }}
            </button>
          </div>
          <p
            v-if="canEdit && managingPeople"
            class="management-hint muted"
          >
            Remove someone who joined by mistake. Their dishes will be
            released and shared portions recalculated.
          </p>
          <p
            v-if="!summary.participants.length"
            class="workspace-card muted"
          >
            No one has joined yet. Share the code with your table.
          </p>
          <ul class="people-list">
            <li
              v-for="row in summary.participants"
              :key="row.participantId"
              class="workspace-card person-card"
            >
              <div class="person-card-heading">
                <span
                  class="avatar"
                  :style="{ background: avatarColor(row.participantId) }"
                  >{{ row.name.charAt(0).toUpperCase() }}</span
                >
                <div>
                  <h3>
                    {{ row.name }}
                    <small v-if="row.participantId === person?.id"
                      >(you)</small
                    >
                  </h3>
                  <p class="muted">
                    Food {{ money(row.subtotal) }} · Tax
                    {{ money(row.tax) }} · Tip {{ money(row.tip) }}
                  </p>
                </div>
                <strong>{{ money(row.total) }}</strong>
              </div>
              <p class="person-item-list muted">
                {{
                  row.items.length
                    ? row.items.map(itemLabel).join(' · ')
                    : 'No items claimed yet'
                }}
              </p>
              <div
                v-if="canEdit && managingPeople"
                class="person-management"
              >
                <span
                  v-if="row.participantId === person?.id"
                  class="host-person-label"
                  >Host · you</span
                >
                <template v-else
                  ><span class="muted">Participant</span
                  ><button
                    class="remove-person-button"
                    type="button"
                    :aria-label="`Remove ${row.name}`"
                    :disabled="busy"
                    @click="askRemovePerson(row)"
                  >
                    <AppIcon name="trash" />Remove
                  </button></template
                >
              </div>
            </li>
          </ul>
        </section>
        <aside class="workspace-sidebar">
          <TotalsCard
            :summary="summary"
            title="Bill breakdown"
            breakdown
          /><ShareCodeCard
            :code="code"
            :demo="isDemo"
            @notice="notify"
          /><button
            class="button button-secondary workspace-continue"
            type="button"
            @click="go('claim')"
          >
            <AppIcon name="back" />Back to item selection
          </button>
        </aside>
      </div>
      <div class="workspace refresh-row">
        <button
          class="text-button"
          type="button"
          :disabled="busy"
          @click="refresh()"
        >
          Refresh bill</button
        ><span v-if="!isDemo" class="muted">Updates every 10 seconds</span>
      </div>
    </template>
  </template>
  <ItemDialog
    ref="itemDialog"
    :busy="busy"
    :itemized="data?.bill.taxMode === 'ITEMIZED'"
    @save="submitItem"
  />
  <RemoveParticipantDialog
    ref="removePersonDialog"
    :busy="busy"
    @remove="confirmRemovePerson"
  />
  <ReceiptScanDialog
    v-if="section === 'items'"
    :key="code"
    ref="receiptDialog"
    :busy="busy"
    :save="saveScannedItem"
    :after-import="receiptImported"
    :current-tax="Number(data?.bill.tax || 0)"
    @saving="receiptSaving"
    @manual="enterManually"
  />
  <dialog
    ref="deleteDialog"
    class="bill-dialog"
    aria-labelledby="delete-title"
    @cancel="busy && $event.preventDefault()"
  >
    <h2 id="delete-title">Delete this item?</h2>
    <p class="dialog-description">
      {{ deleting?.name }} will be removed from the bill and everyone's
      split.
    </p>
    <div class="item-dialog-actions">
      <button
        class="button button-secondary"
        type="button"
        :disabled="busy"
        @click="deleteDialog.close()"
      >
        Cancel</button
      ><button
        class="button button-primary"
        type="button"
        :disabled="busy"
        @click="removeItem"
      >
        {{ busy ? 'Deleting…' : 'Delete item' }}
      </button>
    </div>
  </dialog>
  <div
    v-if="toast"
    class="workspace-toast"
    :class="{ failed: toast.failed }"
    role="status"
  >
    <AppIcon :name="toast.failed ? 'warning' : 'check-circle'" /><span>{{
      toast.message
    }}</span
    ><button
      class="icon-button"
      type="button"
      aria-label="Dismiss notification"
      @click="toast = null"
    >
      <AppIcon name="close" />
    </button>
  </div>
</template>
