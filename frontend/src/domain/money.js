import { itemTaxAllocation } from './itemTax.js'
export const cents = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100)
export const money = (amount = 0) =>
  new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
  }).format(Number(amount))

// Largest-remainder allocation preserves every cent, including unclaimed food.
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum)
    return weights.map((_, i) => (i === weights.length - 1 ? total : 0))
  const denominator = BigInt(sum)
  const parts = weights.map((weight, index) => {
    const numerator = BigInt(total) * BigInt(weight)
    return {
      index,
      value: Number(numerator / denominator),
      remainder: numerator % denominator,
    }
  })
  const leftover = total - parts.reduce((sum, part) => sum + part.value, 0)
  const order = [...parts].sort((a, b) =>
    a.remainder === b.remainder
      ? a.index - b.index
      : a.remainder > b.remainder
        ? -1
        : 1,
  )
  for (let i = 0; i < leftover; i++) order[i].value++
  return parts.map((part) => part.value)
}

export function summarize(bill, items, participants, claims) {
  const people = participants.map((person) => ({
    participantId: person.id,
    name: person.name,
    items: [],
    food: 0,
    tax: 0,
  }))
  const itemized = bill.taxMode === 'ITEMIZED'
  const itemTaxes = itemTaxAllocation(items, cents(bill.tax))
  if (bill.taxReviewRequired) {
    itemTaxes.needsReview = true
    itemTaxes.unallocated = cents(bill.tax)
    Object.keys(itemTaxes.amounts).forEach(id => { itemTaxes.amounts[id] = 0 })
  }
  let unallocatedItemTax = itemTaxes.unallocated
  let subtotal = 0
  let unclaimed = 0
  for (const item of items) {
    const total = cents(item.price) * item.quantity
    subtotal += total
    const owners = (claims[item.id] || []).filter((claim) =>
      people.some(
        (person) => person.participantId === claim.participantId,
      ),
    )
    if (!owners.length) {
      unclaimed += total
      unallocatedItemTax += itemTaxes.amounts[item.id] || 0
      continue
    }
    owners.forEach((owner, index) => {
      const person = people.find(
        (person) => person.participantId === owner.participantId,
      )
      const amount =
        Math.floor(total / owners.length) +
        (index < total % owners.length ? 1 : 0)
      person.food += amount
      const rowTax = itemTaxes.amounts[item.id] || 0
      person.tax +=
        Math.floor(rowTax / owners.length) +
        (index < rowTax % owners.length ? 1 : 0)
      person.items.push({
        itemId: item.id,
        name: item.name,
        amount: amount / 100,
      })
    })
  }
  const tax = cents(bill.tax),
    tip = cents(bill.tip)
  const weights = [...people.map((person) => person.food), unclaimed]
  const taxes = itemized
      ? [...people.map((p) => p.tax), unallocatedItemTax]
      : allocate(tax, weights),
    tips = allocate(tip, weights)
  return {
    subtotal: subtotal / 100,
    tax: tax / 100,
    tip: tip / 100,
    grandTotal: (subtotal + tax + tip) / 100,
    fullyAssigned:
      items.length > 0 &&
      !(itemized && itemTaxes.needsReview) &&
      items.every((item) => (claims[item.id] || []).length > 0),
    taxNeedsReview: itemized && itemTaxes.needsReview,
    unclaimedSubtotal: unclaimed / 100,
    unallocatedTax: taxes.at(-1) / 100,
    unallocatedTip: tips.at(-1) / 100,
    unallocatedTotal: (unclaimed + taxes.at(-1) + tips.at(-1)) / 100,
    participants: people.map((person, i) => ({
      participantId: person.participantId,
      name: person.name,
      items: person.items,
      subtotal: person.food / 100,
      tax: taxes[i] / 100,
      tip: tips[i] / 100,
      total: (person.food + taxes[i] + tips[i]) / 100,
    })),
  }
}
