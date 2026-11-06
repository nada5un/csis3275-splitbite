import test from 'node:test'
import assert from 'node:assert/strict'
import { withoutParticipant } from '../src/domain/removeParticipant.js'
import { summarize, cents } from '../src/domain/money.js'

const fixture = () => ({
  bill: { tax: 1.23, tip: 2.7 },
  items: [
    { id: 1, name: 'Shared', price: 10.01, quantity: 1 },
    { id: 2, name: 'Tea', price: 5, quantity: 1 },
  ],
  participants: [
    { id: 1, name: 'Sally' },
    { id: 2, name: 'Tom' },
  ],
  claims: {
    1: [{ participantId: 1 }, { participantId: 2 }],
    2: [{ participantId: 2 }],
  },
})
test('removal preserves the receipt and charges, reallocates shared portions and releases sole selections', () => {
  const data = fixture(),
    original = structuredClone(data)
  const after = withoutParticipant(data, 2, 1)
  assert.deepEqual(data, original)
  assert.equal(after.bill, data.bill)
  assert.equal(after.items, data.items)
  assert.deepEqual(after.claims, { 1: [{ participantId: 1 }], 2: [] })
  const summary = summarize(
    after.bill,
    after.items,
    after.participants,
    after.claims,
  )
  assert.equal(summary.participants[0].subtotal, 10.01)
  assert.equal(summary.unclaimedSubtotal, 5)
  assert.equal(summary.fullyAssigned, false)
  assert.equal(
    cents(summary.participants[0].total) + cents(summary.unallocatedTotal),
    cents(summary.grandTotal),
  )
})
test('host and unknown people cannot be removed; removed sample IDs are never reused', () => {
  const data = fixture()
  assert.throws(() => withoutParticipant(data, 1, 1), /host/)
  assert.throws(() => withoutParticipant(data, 3, 1), /not found/)
  assert.equal(withoutParticipant(data, 2, 1).nextParticipantId, 3)
  data.nextParticipantId = 9
  assert.equal(withoutParticipant(data, 2, 1).nextParticipantId, 9)
})
