<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { validReceiptCorners } from '../domain/receiptImage.js'
import { adjustReceiptPhoto } from '../services/receiptPhoto.js'
const props = defineProps({ file: { type: File, required: true } })
const emit = defineEmits(['apply', 'cancel'])
const url = URL.createObjectURL(props.file)
let disposed = false
const points = ref([]),
  active = ref(0),
  dark = ref(false),
  busy = ref(false),
  error = ref('')
const labels = ['Top left', 'Top right', 'Bottom right', 'Bottom left']
const valid = computed(() => validReceiptCorners(points.value))
const outline = computed(() =>
  points.value.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' '),
)
function place(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  points.value[active.value] = {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
  }
  if (points.value.length < 4) active.value = points.value.length
}
function move(event, index) {
  const step = event.shiftKey ? 0.02 : 0.003
  const delta = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  }[event.key]
  if (!delta || !points.value[index]) return
  event.preventDefault()
  const p = points.value[index]
  points.value[index] = {
    x: Math.max(0, Math.min(1, p.x + delta[0])),
    y: Math.max(0, Math.min(1, p.y + delta[1])),
  }
}
function resetCorners() {
  points.value = []
  active.value = 0
}
async function apply() {
  if (!valid.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const photo = await adjustReceiptPhoto(props.file, points.value, dark.value)
    if (!disposed) emit('apply', photo)
  } catch (cause) {
    error.value = cause.message
  } finally {
    busy.value = false
  }
}
onBeforeUnmount(() => {
  disposed = true
  URL.revokeObjectURL(url)
})
</script>
<template>
  <section class="photo-adjust" aria-labelledby="adjust-title">
    <h3 id="adjust-title">Crop &amp; straighten</h3>
    <p>
      Tap the four corners of the receipt or screen, clockwise from top left.
      Include every menu price and tax amount.
    </p>
    <div class="corner-buttons" aria-label="Photo corners">
      <button
        v-for="(label, index) in labels"
        :key="label"
        type="button"
        :disabled="busy || index > points.length"
        :aria-pressed="active === index"
        @click="active = index"
        @keydown="move($event, index)"
      >
        {{ index + 1 }}. {{ label }} {{ points[index] ? '✓' : '' }}
      </button>
    </div>
    <p class="corner-hint" role="status">
      {{
        points.length < 4
          ? `Tap ${labels[active].toLowerCase()} on the photo.`
          : 'Select a corner button, then tap to reposition it. Arrow keys also adjust selected corners.'
      }}
    </p>
    <div class="photo-corners" :class="{ disabled: busy }">
      <img :src="url" alt="Photo to crop and straighten" />
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-label="Select photo corners"
        @pointerdown.prevent="!busy && place($event)"
      >
        <polygon v-if="points.length === 4" :points="outline" />
        <polyline v-else :points="outline" />
        <circle
          v-for="(point, index) in points"
          :key="index"
          :cx="point.x * 1000"
          :cy="point.y * 1000"
          r="15"
        />
      </svg>
      <span
        v-for="(point, index) in points"
        :key="index"
        class="corner-number"
        :style="{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }"
        >{{ index + 1 }}</span
      >
    </div>
    <label class="dark-screen"
      ><input v-model="dark" type="checkbox" :disabled="busy" />Dark screen
      (white text on a dark background)</label
    >
    <p v-if="points.length === 4 && !valid" role="alert">
      Choose a larger area with four corners in clockwise order.
    </p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="adjust-actions">
      <button
        class="button button-secondary"
        type="button"
        :disabled="busy"
        @click="resetCorners"
      >
        Reset corners
      </button>
      <button
        class="button button-secondary"
        type="button"
        :disabled="busy"
        @click="emit('cancel')"
      >
        Cancel adjustment
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="!valid || busy"
        @click="apply"
      >
        {{ busy ? 'Adjusting…' : 'Apply adjustment' }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.photo-adjust {
  display: grid;
  gap: 16px;
  font-size: 15px;
  line-height: 1.6;
}
.photo-adjust h3 {
  font-size: 22px;
}
.corner-buttons,
.adjust-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.corner-buttons button {
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: white;
  color: var(--ink);
  font-size: 14px;
}
.corner-buttons button[aria-pressed='true'] {
  border-color: var(--coral);
  background: var(--peach);
}
.corner-hint {
  color: var(--muted);
  font-size: 13px;
}
.photo-corners {
  position: relative;
  width: min(100%, 360px);
  margin-inline: auto;
  touch-action: none;
}
.photo-corners img {
  display: block;
  width: 100%;
}
.photo-corners svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: crosshair;
}
.photo-corners polygon,
.photo-corners polyline {
  stroke: #ff603b;
  stroke-width: 5;
  fill: #ff603b22;
  vector-effect: non-scaling-stroke;
}
.photo-corners circle {
  fill: white;
  stroke: #ff603b;
  stroke-width: 5;
}
.corner-number {
  position: absolute;
  transform: translate(-50%, -50%);
  color: #7a290e;
  font-size: 12px;
  font-weight: 800;
  pointer-events: none;
}
.dark-screen {
  display: flex;
  gap: 10px;
  align-items: center;
}
.dark-screen input {
  width: 20px;
  height: 20px;
  accent-color: var(--coral);
  flex: none;
}
.adjust-actions {
  justify-content: flex-end;
}
.adjust-actions .button {
  min-height: 48px;
  padding: 10px 16px;
  font-size: 14px;
}
@media (max-width: 1023px) {
  .photo-adjust {
    gap: 12px;
    font-size: 14px;
    line-height: 1.5;
  }
  .photo-adjust h3 {
    font-size: 18px;
    letter-spacing: normal;
  }
  .corner-buttons button {
    min-height: 44px;
    padding: 8px 12px;
    border-radius: 18px;
    font-size: 14px;
  }
  .corner-hint {
    font-size: 12px;
  }
  .photo-corners img {
    border-radius: 14px;
  }
  .dark-screen {
    gap: 8px;
    font-size: 14px;
  }
  .dark-screen input {
    width: 18px;
    height: 18px;
  }
  .adjust-actions {
    margin-top: 4px;
  }
  .adjust-actions .button {
    min-height: 46px;
    padding: 12px;
    border-radius: 18px;
    font-size: 14px;
  }
}
@media (max-width: 500px) {
  .corner-buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .adjust-actions {
    flex-direction: column-reverse;
  }
}
</style>
