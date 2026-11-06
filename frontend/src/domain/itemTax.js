import { allocate, cents } from './money.js'

export const taxOptions = [
  { value: '', label: 'Check tax' },
  { value: '0', label: 'No tax' },
  { value: '5', label: 'G · GST 5%' },
  { value: '7', label: 'P · PST 7%' },
  { value: '12', label: 'GP · GST + PST 12%' },
]
export const validTaxRate = (value) =>
  value !== null &&
  value !== undefined &&
  value !== '' &&
  /^\d{1,3}(?:\.\d{1,2})?$/.test(String(value)) &&
  Number(value) <= 100
export function itemTaxLabel(rate) {
  if (!validTaxRate(rate)) return 'Check tax'
  return (
    taxOptions.find(
      (o) =>
        o.value !== '' && Number(o.value) === Number(rate) && rate != null,
    )?.label || `${Number(rate)}%`
  )
}
export function itemTaxAllocation(items, taxCents) {
  const ordered = [...items].sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
  const weights = ordered.map((item) =>
    validTaxRate(item.taxRate)
      ? cents(item.price) *
        item.quantity *
        Math.round(Number(item.taxRate) * 100)
      : 0,
  )
  const needsReview =
    ordered.some((item) => !validTaxRate(item.taxRate)) ||
    (taxCents > 0 && weights.every((w) => w === 0))
  const amounts = allocate(taxCents, [
    ...weights.map((w) => (needsReview ? 0 : w)),
    0,
  ])
  return {
    needsReview,
    amounts: Object.fromEntries(
      ordered.map((item, i) => [item.id, amounts[i]]),
    ),
    unallocated: amounts.at(-1),
  }
}
