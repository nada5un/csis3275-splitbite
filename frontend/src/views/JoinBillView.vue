<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import {
  isShareCode,
  normalizeShareCode,
  SAMPLE_SHARE_CODE,
} from '../domain/joinBill.js'
import { billErrorMessage, joinBill } from '../services/bills'
import { joinSampleBill } from '../services/workspace'
import { rememberParticipant } from '../state/session'

const route = useRoute()
const router = useRouter()
const code = ref('')
const name = ref('')
const codeInput = ref(null)
const nameInput = ref(null)
const pending = ref(false)
const attempted = ref(false)
const error = ref('')
const notFound = ref(false)
let controller

const codeError = computed(() =>
  !attempted.value || isShareCode(code.value)
    ? ''
    : 'Enter the six letters or numbers shared by the host.',
)
const nameError = computed(() =>
  attempted.value && !name.value.trim()
    ? 'Enter your name to join the bill.'
    : '',
)

watch(
  () => route.params.shareCode || route.query.code || '',
  (value) => {
    code.value = normalizeShareCode(value)
    attempted.value = false
    error.value = ''
    notFound.value = false
  },
  { immediate: true },
)

function clearServerError() {
  error.value = ''
  notFound.value = false
}
function updateCode(event) {
  code.value = normalizeShareCode(event.target.value)
  event.target.value = code.value
  clearServerError()
}
function pasteCode(event) {
  // Normalize before maxlength applies, so a spaced code is not truncated on paste.
  event.preventDefault()
  code.value = normalizeShareCode(event.clipboardData?.getData('text') || '')
  clearServerError()
}
async function useSample() {
  code.value = SAMPLE_SHARE_CODE
  clearServerError()
  await nextTick()
  nameInput.value?.focus()
}
async function join() {
  if (pending.value) return
  attempted.value = true
  clearServerError()
  if (codeError.value || nameError.value) {
    await nextTick()
    const target = codeError.value ? codeInput.value : nameInput.value
    target?.focus()
    return
  }
  pending.value = true
  controller = new AbortController()
  try {
    const sample = code.value === SAMPLE_SHARE_CODE
    const result = sample
      ? joinSampleBill(name.value)
      : await joinBill(code.value, name.value, { signal: controller.signal })
    if (controller.signal.aborted) return
    rememberParticipant(
      sample ? 'demo' : result.bill.shareCode,
      result.participant,
    )
    await router.push(
      sample ? '/demo/claim' : `/bill/${result.bill.shareCode}/claim`,
    )
  } catch (cause) {
    if (!controller.signal.aborted) {
      notFound.value = cause.response?.status === 404
      error.value = billErrorMessage(cause)
    }
  } finally {
    pending.value = false
  }
}
onMounted(async () => {
  if (isShareCode(code.value)) {
    await nextTick()
    nameInput.value?.focus()
  }
})
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <div class="join-content">
    <RouterLink class="join-back" to="/"
      ><AppIcon name="back" />Back</RouterLink
    >
    <h1 class="join-title" tabindex="-1">Join a bill</h1>
    <p class="join-description">Ask the host for the code on their screen.</p>
    <form
      class="join-form"
      novalidate
      :aria-busy="pending"
      @submit.prevent="join"
    >
      <div class="join-field">
        <label for="join-code">Share code</label>
        <input
          id="join-code"
          ref="codeInput"
          :value="code"
          class="join-code"
          name="shareCode"
          placeholder="A7K92B"
          inputmode="text"
          pattern="[A-Za-z0-9]{6}"
          minlength="6"
          maxlength="6"
          autocomplete="off"
          autocapitalize="characters"
          :spellcheck="false"
          required
          :disabled="pending"
          :aria-invalid="!!codeError || notFound"
          :aria-describedby="
            codeError ? 'join-code-help join-code-error' : 'join-code-help'
          "
          @input="updateCode"
          @paste="pasteCode"
        />
        <p id="join-code-help" class="sample-hint">
          Try the sample:
          <button type="button" :disabled="pending" @click="useSample">
            {{ SAMPLE_SHARE_CODE }}
          </button>
        </p>
        <p v-if="codeError" id="join-code-error" class="field-error">
          {{ codeError }}
        </p>
      </div>
      <div class="join-field">
        <label for="join-name">Your name</label>
        <input
          id="join-name"
          ref="nameInput"
          v-model="name"
          name="givenName"
          placeholder="Sally"
          autocomplete="given-name"
          maxlength="100"
          required
          :disabled="pending"
          :aria-invalid="!!nameError"
          :aria-describedby="nameError ? 'join-name-error' : undefined"
          @input="clearServerError"
        />
        <p v-if="nameError" id="join-name-error" class="field-error">
          {{ nameError }}
        </p>
      </div>
      <p v-if="error" class="join-error" role="alert">{{ error }}</p>
      <button
        class="button button-primary join-submit"
        type="submit"
        :disabled="pending"
      >
        {{ pending ? 'Joining…' : 'Join Bill' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.join-content {
  width: min(520px, calc(100% - 48px));
  margin-inline: auto;
  padding-block: 48px 72px;
}
.join-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  color: var(--muted);
  font-size: 16px;
  text-decoration: none;
}
.join-back svg {
  width: 18px;
  height: 18px;
}
.join-back:hover {
  color: var(--ink);
}
.join-title {
  max-width: none;
  margin: 24px 0 0;
  font-size: 36px;
  line-height: 1.2;
  letter-spacing: -0.9px;
  font-weight: 700;
}
.join-title:focus {
  outline: none;
}
.join-description {
  margin-top: 12px;
  color: var(--muted);
  font-size: 18px;
  line-height: 1.6;
}
.join-form {
  display: grid;
  gap: 26px;
  margin-top: 28px;
  padding: 28px;
  border: 1px solid var(--border);
  border-radius: 24px;
  background: white;
}
.join-field {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.join-field label {
  font-size: 16px;
  line-height: 1.5;
  font-weight: 500;
}
.join-field input {
  width: 100%;
  min-width: 0;
  height: 56px;
  padding: 13px 18px;
  border: 1px solid oklch(91% 0 0);
  border-radius: 18px;
  color: var(--ink);
  background: white;
  font-size: 18px;
  line-height: 1.5;
  transition:
    border-color 0.18s,
    box-shadow 0.18s;
}
.join-field input::placeholder {
  color: #9e9e9e;
  opacity: 1;
}
.join-field input:focus {
  outline: none;
  border-color: var(--coral);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--coral) 15%, transparent);
}
.join-field input[aria-invalid='true'] {
  border-color: #c9452e;
}
.join-field .join-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  letter-spacing: 0.35em;
  text-indent: 0.35em;
  text-transform: uppercase;
  text-align: center;
}
.sample-hint {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.5;
}
.sample-hint button {
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: inherit;
}
.sample-hint button:hover {
  color: var(--rust);
  text-decoration: underline;
}
.join-submit {
  width: 100%;
  min-height: 52px;
  padding: 14px 18px;
  border-radius: 18px;
  font-size: 16px;
  font-weight: 600;
}
.field-error,
.join-error {
  color: #a32c19;
  font-size: 14px;
  line-height: 1.5;
}
.join-error {
  padding: 12px 14px;
  border: 1px solid #edc6bb;
  border-radius: 12px;
  background: #fff3ee;
}
@media (max-width: 760px) {
  .join-content {
    width: min(448px, calc(100% - 32px));
    padding-block: 32px 48px;
  }
  .join-back {
    font-size: 14px;
  }
  .join-back svg {
    width: 16px;
    height: 16px;
  }
  .join-title {
    margin-top: 20px;
    font-size: 30px;
  }
  .join-description {
    margin-top: 10px;
    font-size: 16px;
    line-height: 1.5;
  }
  .join-form {
    gap: 24px;
    margin-top: 24px;
    padding: 20px;
    border-radius: 22px;
  }
  .join-field {
    gap: 8px;
  }
  .join-field label {
    font-size: 15px;
  }
  .join-field input {
    height: 52px;
    padding: 12px 16px;
    font-size: 16px;
  }
  .sample-hint {
    font-size: 13px;
  }
  .join-submit {
    min-height: 50px;
  }
}
@media (max-width: 360px) {
  .join-title {
    font-size: 28px;
  }
  .join-form {
    padding: 16px;
  }
}
</style>
