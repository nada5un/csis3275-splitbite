<script setup>
import AppIcon from './AppIcon.vue'
import { cents, money } from '../domain/money'
defineProps({
  summary: Object,
  title: { type: String, default: 'Totals' },
  percent: { default: null },
  breakdown: Boolean,
  edit: Boolean,
  large: Boolean,
})
defineEmits(['edit'])
</script>
<template>
  <section class="workspace-card totals-card">
    <div class="card-heading">
      <h2>{{ title }}</h2>
      <button
        v-if="edit"
        class="text-button"
        type="button"
        @click="$emit('edit')"
      >
        Edit tax &amp; tip
      </button>
    </div>
    <dl class="totals-list">
      <div>
        <dt>{{ title === 'Totals' ? 'Subtotal' : 'Food subtotal' }}</dt>
        <dd>{{ money(summary.subtotal) }}</dd>
      </div>
      <div>
        <dt>Tax</dt>
        <dd>{{ money(summary.tax) }}</dd>
      </div>
      <div>
        <dt>Tip{{ percent === null ? '' : ` (${percent}%)` }}</dt>
        <dd>{{ money(summary.tip) }}</dd>
      </div>
      <div class="grand-total" :class="{ 'large-total': large }">
        <dt>{{ title === 'Totals' ? 'Total' : 'Grand total' }}</dt>
        <dd>{{ money(summary.grandTotal) }}</dd>
      </div>
    </dl>
    <template v-if="breakdown">
      <dl class="totals-list allocated-totals">
        <div>
          <dt>Assigned to people</dt>
          <dd>
            {{
              money(
                summary.participants.reduce(
                  (sum, person) => sum + cents(person.total),
                  0,
                ) / 100,
              )
            }}
          </dd>
        </div>
        <div :class="{ 'warning-text': cents(summary.unallocatedTotal) > 0 }">
          <dt>Unallocated</dt>
          <dd>{{ money(summary.unallocatedTotal) }}</dd>
        </div>
      </dl>
      <p
        v-if="
          summary.participants.reduce(
            (sum, person) => sum + cents(person.total),
            0,
          ) +
            cents(summary.unallocatedTotal) ===
          cents(summary.grandTotal)
        "
        class="reconciliation"
      >
        <AppIcon name="check-circle" />Assigned + unallocated matches the grand
        total
      </p>
      <p v-else class="warning-text">
        Totals have changed. Refresh to get the latest split.
      </p>
    </template>
  </section>
</template>
