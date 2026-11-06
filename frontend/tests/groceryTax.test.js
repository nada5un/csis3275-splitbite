import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReceipt, importReceiptItems } from '../src/domain/receipt.js'
import { summarize, cents } from '../src/domain/money.js'
import { itemTaxAllocation } from '../src/domain/itemTax.js'

const first = `COSTCO WHOLESALE Vancouver BC
1947937 KS TOM SOUP 11.99
313963 KS ORG EGGS 13.49
13898 BEEF BULGOGI 35.94
21366 CLEMENTINES 10.99
5008051 MADELEINES 13.49
57554 BLUEBERRIES 12.99
323700 ICY SQUARES 15.99 G
1764168 ACE BAKERY 6.99
SUBTOTAL 121.87
TAX 0.80
TOTAL 122.67
Interac 122.67
(G) GST 5% 0.80
TOTAL TAX 0.80`
const second = `WHOLESALE Vancouver BC
18598 GOCHJANGPORK 17.34
24696 SALMON POKE 23.70 G
1376911 PANTENE 5 SH 13.99 GP
2106411 TPD/PANTENE 4.00-GP
30669 BANANAS 1.99
5056000 TIRAMISU 12.99
5008051 MADELEINES 13.49
2941400 JAMIESON VIT 14.79 G
175545 31/40 CK SHR 19.99
1677251 KS LUTEIN 17.99 G
TOTAL NUMBER OF PRE-SCANNED ITEMS= 9
SUBTOTAL 132.27
TAX 4.02
TOTAL 136.29`
test('a changed itemized receipt keeps its tax pending until the host reconfirms charges', () => {
  const items=[{id:1,name:'Taxable',price:10,quantity:1,taxRate:5}]
  const s=summarize({tax:0.5,tip:0,taxMode:'ITEMIZED',taxReviewRequired:true},items,[{id:1}],{1:[{participantId:1}]})
  assert.equal(s.taxNeedsReview,true)
  assert.equal(s.participants[0].tax,0)
  assert.equal(s.unallocatedTax,0.5)
})
test('Costco item numbers are not quantities and duplicate tax totals are not added twice', () => {
  const r = parseReceipt(first)
  assert.equal(r.grocery, true)
  assert.equal(r.items.length, 8)
  assert.equal(
    r.items.reduce((n, r) => n + cents(r.price), 0),
    12187,
  )
  assert.deepEqual(
    r.items.map((i) => i.quantity),
    Array(8).fill(1),
  )
  assert.equal(r.tax.totalCents, 80)
  assert.equal(r.items[6].taxRate, 5)
  assert.ok(
    r.items.filter((_, i) => i !== 6).every((i) => i.taxRate === 0),
  )
})
test('a related discount reduces the product net price without becoming an extra item', () => {
  const r = parseReceipt(second)
  assert.equal(r.items.length, 9)
  assert.equal(
    r.items.reduce((n, r) => n + cents(r.price), 0),
    13227,
  )
  assert.equal(r.items[2].price, '9.99')
  assert.equal(r.items[2].taxRate, 12)
  assert.equal(r.items[2].discountCents, 400)
  assert.equal(r.tax.totalCents, 402)
})
test('a partially read Costco logo and noise beyond a separate tax flag still require explicit rate review', () => {
  const parsed = parseReceipt(
    second
      .replace('WHOLESALE', '==—WHOLE>"""')
      .replace('14.79 G', '14.79 G oo'),
  )
  assert.equal(parsed.items[1].taxRate, 5)
  assert.equal(parsed.items[2].taxRate, 12)
  assert.equal(parsed.items[6].taxRate, 5)
})
test('unknown retailer and ambiguous tax codes require a review rather than guessing tax rates', () => {
  assert.ok(
    parseReceipt(
      first.replace('COSTCO WHOLESALE', 'OTHER STORE'),
    ).items.every((i) => i.taxRate === null),
  )
  assert.equal(
    parseReceipt(first.replace('15.99 G', '15.99 C')).items[6].taxRate,
    null,
  )
  const bad = parseReceipt(second.replace('TPD/PANTENE', 'TPD/UNKNOWN'))
  assert.equal(bad.items[2].price, '13.99')
  assert.equal(bad.groceryWarnings.length, 1)
})
test('grocery import passes tax rates through the existing retry-safe item importer', async () => {
  const sent = []
  await importReceiptItems(
    parseReceipt(second).items,
    async (i) => sent.push(i),
    () => {},
  )
  assert.equal(sent[2].taxRate, 12)
  assert.equal(sent[2].price, 9.99)
})
test('mixed G/GP tax reconciles to printed 4.02 and only follows taxable items and their claimants', () => {
  const items = parseReceipt(second).items.map((i, n) => ({
    ...i,
    id: n + 1,
  }))
  const allocation = itemTaxAllocation(items, 402)
  assert.equal(
    Object.values(allocation.amounts).reduce((n, v) => n + v, 0),
    402,
  )
  assert.equal(allocation.amounts[1], 0)
  const claims = Object.fromEntries(
    items.map((i) => [i.id, [{ participantId: i.taxRate ? 2 : 1 }]]),
  )
  const s = summarize(
    { tax: 4.02, tip: 0, taxMode: 'ITEMIZED' },
    items,
    [
      { id: 1, name: 'Groceries' },
      { id: 2, name: 'Taxable' },
    ],
    claims,
  )
  assert.equal(s.participants[0].tax, 0)
  assert.equal(s.participants[1].tax, 4.02)
  assert.equal(s.grandTotal, 136.29)
  assert.equal(
    cents(s.participants[0].total) + cents(s.participants[1].total),
    13629,
  )
})
test('shared taxable rows split odd tax cents once; unclaimed taxable rows keep their tax', () => {
  const items = [
    { id: 1, name: 'Shared', price: 10, quantity: 1, taxRate: 5 },
    { id: 2, name: 'Unclaimed', price: 10, quantity: 1, taxRate: 5 },
    { id: 3, name: 'Exempt', price: 20, quantity: 1, taxRate: 0 },
  ]
  const s = summarize(
    { tax: 1.01, tip: 0, taxMode: 'ITEMIZED' },
    items,
    [{ id: 1 }, { id: 2 }],
    {
      1: [{ participantId: 1 }, { participantId: 2 }],
      3: [{ participantId: 2 }],
    },
  )
  assert.equal(s.participants[0].tax, 0.26)
  assert.equal(s.participants[1].tax, 0.25)
  assert.equal(s.unallocatedTax, 0.5)
  assert.equal(
    cents(s.unallocatedTotal) +
      s.participants.reduce((n, p) => n + cents(p.total), 0),
    4101,
  )
})
test('unreviewed item rates keep tax unallocated; legacy bills retain proportional taxes', () => {
  const items = [
    { id: 1, name: 'Unknown', price: 10, quantity: 1 },
    { id: 2, name: 'Known', price: 10, quantity: 1, taxRate: 5 },
  ]
  const people = [{ id: 1 }, { id: 2 }],
    claims = { 1: [{ participantId: 1 }], 2: [{ participantId: 2 }] }
  const s = summarize(
    { tax: 1, tip: 0, taxMode: 'ITEMIZED' },
    items,
    people,
    claims,
  )
  assert.equal(s.taxNeedsReview, true)
  assert.equal(s.fullyAssigned, false)
  assert.equal(s.unallocatedTax, 1)
  assert.ok(s.participants.every((p) => p.tax === 0))
  const legacy = summarize({ tax: 1, tip: 0 }, items, people, claims)
  assert.equal(legacy.participants[0].tax, 0.5)
  assert.equal(legacy.participants[1].tax, 0.5)
})
