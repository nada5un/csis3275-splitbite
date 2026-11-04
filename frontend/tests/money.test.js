import test from 'node:test'
import assert from 'node:assert/strict'
import { allocate, cents, summarize } from '../src/domain/money.js'

test('an odd cent in a shared item is assigned once', () => {
  const result = summarize(
    { tax: 0, tip: 0 },
    [{ id: 1, name: 'Takoyaki', price: 8.99, quantity: 1 }],
    [
      { id: 1, name: 'Sally' },
      { id: 2, name: 'Alex' },
    ],
    { 1: [{ participantId: 1 }, { participantId: 2 }] },
  )
  assert.deepEqual(
    result.participants.map((p) => p.subtotal),
    [4.5, 4.49],
  )
  assert.equal(result.grandTotal, 8.99)
  assert.equal(result.fullyAssigned, true)
})

test('unclaimed food retains its proportional tax and tip', () => {
  const result = summarize(
    { tax: 4.5, tip: 7.2 },
    [
      { id: 1, name: 'Ramen', price: 28, quantity: 1 },
      { id: 2, name: 'Takoyaki', price: 12, quantity: 1 },
    ],
    [{ id: 1, name: 'Tom' }],
    { 2: [{ participantId: 1 }] },
  )
  assert.equal(result.participants[0].total, 15.51)
  assert.equal(result.unallocatedTotal, 36.19)
  assert.equal(result.grandTotal, 51.7)
  assert.equal(result.fullyAssigned, false)
})

test('zero-food charges remain unallocated', () => {
  const result = summarize({ tax: 1, tip: 2 }, [], [{ id: 1, name: 'Tom' }], {})
  assert.equal(result.unallocatedTotal, 3)
  assert.equal(result.participants[0].total, 0)
  assert.equal(result.fullyAssigned, false)
})

test('allocation uses exact products even for large weights', () => {
  const amounts = allocate(123456789, [1000000001, 1000000002, 1000000003])
  assert.equal(
    amounts.reduce((a, b) => a + b, 0),
    123456789,
  )
  assert.ok(Math.max(...amounts) - Math.min(...amounts) <= 1)
})

test('rounding reconciles across many different share counts', () => {
  for (let peopleCount = 1; peopleCount <= 12; peopleCount++) {
    const people = Array.from({ length: peopleCount }, (_, i) => ({
      id: i + 1,
      name: `Person ${i}`,
    }))
    const items = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      name: `Item ${i}`,
      price: (i * 137 + 99) / 100,
      quantity: (i % 3) + 1,
    }))
    const claims = Object.fromEntries(
      items.map((item, i) => [
        item.id,
        people
          .slice(0, i % (peopleCount + 1))
          .map((p) => ({ participantId: p.id })),
      ]),
    )
    const result = summarize({ tax: 7.93, tip: 16.01 }, items, people, claims)
    const assigned = result.participants.reduce(
      (sum, person) => sum + cents(person.total),
      0,
    )
    assert.equal(
      assigned + cents(result.unallocatedTotal),
      cents(result.grandTotal),
    )
  }
})
