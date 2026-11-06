<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from 'vue'
import { taxOptions, validTaxRate } from '../domain/itemTax.js'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  modelValue: { default: '' },
  id: String,
  ariaLabel: String,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const uid = useId()
const triggerId = computed(() => props.id || `tax-rate-${uid}`)
const listId = computed(() => `${triggerId.value}-options`)
const root = ref(null),
  trigger = ref(null),
  list = ref(null)
const open = ref(false),
  active = ref(0),
  upward = ref(false)
const options = computed(() => {
  const rate = props.modelValue
  return validTaxRate(rate) &&
    !taxOptions.some(
      (o) => o.value !== '' && Number(o.value) === Number(rate),
    )
    ? [
        ...taxOptions,
        { value: String(Number(rate)), label: `${Number(rate)}%` },
      ]
    : taxOptions
})
const value = computed(() =>
  validTaxRate(props.modelValue) ? String(Number(props.modelValue)) : '',
)
const selected = computed(() =>
  Math.max(
    0,
    options.value.findIndex((o) => o.value === value.value),
  ),
)
const activeId = computed(() => `${listId.value}-${active.value}`)
function close() {
  open.value = false
}
async function reveal(index = selected.value) {
  if (props.disabled) return
  active.value = index
  open.value = true
  await nextTick()
  if (!open.value || !trigger.value || !list.value) return
  const bounds = trigger.value.getBoundingClientRect()
  const dialog = root.value.closest('dialog')?.getBoundingClientRect()
  const bottom = Math.min(
    window.innerHeight - 16,
    dialog ? dialog.bottom - 90 : Infinity,
  )
  const top = Math.max(16, dialog?.top ?? 0)
  const height = Math.min(list.value.scrollHeight, 300)
  upward.value =
    bottom - bounds.bottom < height &&
    bounds.top - top > bottom - bounds.bottom
  await nextTick()
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' })
}
function choose(index) {
  emit('update:modelValue', options.value[index].value)
  close()
  trigger.value?.focus({ preventScroll: true })
}
async function keydown(event) {
  if (props.disabled) return
  if (event.key === 'Tab') return close()
  if (event.key === 'Escape') {
    if (open.value) {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    return open.value ? choose(active.value) : reveal()
  }
  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
    event.preventDefault()
    if (!open.value) await reveal()
    else if (event.key === 'ArrowDown')
      active.value = (active.value + 1) % options.value.length
    else if (event.key === 'ArrowUp')
      active.value =
        (active.value - 1 + options.value.length) % options.value.length
    if (event.key === 'Home') active.value = 0
    if (event.key === 'End') active.value = options.value.length - 1
    await nextTick()
    list.value?.children[active.value]?.scrollIntoView({
      block: 'nearest',
    })
  } else if (/^[a-z0-9]$/i.test(event.key)) {
    const index = options.value.findIndex((o) =>
      o.label.toLowerCase().startsWith(event.key.toLowerCase()),
    )
    if (index >= 0) {
      event.preventDefault()
      await reveal(index)
    }
  }
}
function outside(event) {
  if (open.value && !root.value?.contains(event.target)) close()
}
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) close()
  },
)
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div
    ref="root"
    class="tax-rate-picker"
    :class="{ 'is-open': open }"
    @focusout="!root?.contains($event.relatedTarget) && close()"
  >
    <button
      :id="triggerId"
      ref="trigger"
      type="button"
      role="combobox"
      :aria-label="ariaLabel"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open ? activeId : undefined"
      :disabled="disabled"
      class="tax-rate-trigger"
      @click="open ? close() : reveal()"
      @keydown="keydown"
    >
      <span>{{ options[selected].label }}</span
      ><AppIcon name="chevron-down" />
    </button>
    <ul
      v-if="open"
      :id="listId"
      ref="list"
      role="listbox"
      :aria-label="ariaLabel || 'Item tax rate'"
      class="tax-rate-menu"
      :class="{ 'opens-up': upward }"
    >
      <li
        v-for="(option, index) in options"
        :id="`${listId}-${index}`"
        :key="option.value"
        role="option"
        :aria-selected="index === selected"
        class="tax-rate-option"
        :class="{ selected: index === selected, active: index === active }"
        @pointermove="active = index"
        @pointerdown.prevent
        @click="choose(index)"
      >
        <span>{{ option.label }}</span
        ><AppIcon v-if="index === selected" name="check" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.tax-rate-picker {
  position: relative;
  width: 100%;
  min-width: 0;
}
.tax-rate-picker.is-open {
  z-index: 10;
}
.tax-rate-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: white;
  color: var(--ink);
  font: inherit;
  font-size: 16px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.tax-rate-trigger > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font: inherit;
}
.tax-rate-trigger > svg {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  color: #85837e;
  transition: transform 0.15s;
}
.is-open .tax-rate-trigger > svg {
  transform: rotate(180deg);
  color: var(--coral);
}
.tax-rate-trigger:hover:not(:disabled) {
  border-color: #d6bcb2;
}
.tax-rate-trigger:focus-visible,
.is-open .tax-rate-trigger {
  outline: none;
  border-color: var(--coral);
  box-shadow: 0 0 0 3px #ff613d1a;
}
.tax-rate-trigger:disabled {
  cursor: default;
}
.tax-rate-menu {
  position: absolute;
  top: calc(100% + 7px);
  inset-inline: 0;
  max-height: min(300px, 60dvh);
  overflow-y: auto;
  margin: 0;
  padding: 6px;
  list-style: none;
  border: 1px solid #e9e4df;
  border-radius: 16px;
  background: #fff;
  box-shadow:
    0 10px 30px #30201916,
    0 2px 6px #30201908;
}
.tax-rate-menu.opens-up {
  top: auto;
  bottom: calc(100% + 7px);
}
.tax-rate-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 11px 12px;
  border-radius: 10px;
  color: var(--ink);
  font-size: 14px;
  line-height: 1.4;
  cursor: pointer;
  user-select: none;
}
.tax-rate-option.selected {
  background: #fff0e8;
  color: #a63d24;
  font-weight: 600;
}
.tax-rate-option.active:not(.selected) {
  background: #f7f5f1;
}
.tax-rate-option > svg {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  color: var(--coral);
}
.tax-rate-option > span {
  font: inherit;
}
@media (prefers-reduced-motion: reduce) {
  .tax-rate-trigger,
  .tax-rate-trigger > svg {
    transition: none;
  }
}
</style>
