import test from 'node:test'
import assert from 'node:assert/strict'
import {
  extractReceiptTax,
  parseReceipt,
  receiptTaxCents,
  selectReceiptRead,
} from '../src/domain/receipt.js'
import { importReceipt } from '../src/domain/receiptImport.js'

test('printed GST, PST and PST2 amounts sum exactly, including explicit zeroes', () => {
  const tax = extractReceiptTax(
    'GST(5%): $3.93\nPST(10%): $0.00\nPST2(7%): $0.00',
  )
  assert.equal(tax.totalCents, 393)
  assert.equal(tax.lines.length, 3)
  assert.equal(tax.needsReview, false)
  assert.equal(
    extractReceiptTax('GST $1.50\nPST $0.70\nPST2 $0.35').totalCents,
    255,
  )
})
test('tax percentages are never treated as monetary amounts or calculated', () => {
  assert.equal(extractReceiptTax('GST(5.00%)\nPST 10%\nPST2(7%)'), null)
  assert.equal(extractReceiptTax('GST 5.00% $3.93').totalCents, 393)
  assert.equal(extractReceiptTax('Ramen 12.00\nTotal due 12.60'), null)
})
test('aggregate tax is not added on top of its component taxes', () => {
  assert.equal(
    extractReceiptTax('GST $3.93\nPST $0.57\nTotal tax $4.50').totalCents,
    450,
  )
  assert.equal(extractReceiptTax('GST/HST $3.93').totalCents, 393)
})
test('repeated tax lines and multiple OCR reads are not charged twice', () => {
  assert.equal(
    extractReceiptTax('GST $3.93\nGST $3.93\nPST $0.00').totalCents,
    393,
  )
  const result = selectReceiptRead([
    { text: 'Ramen $78.50\nSUB-TOTAL $78.50\nGST $3.93', confidence: 90 },
    { text: 'GST $3.93\nPST $0.00\nPST2 $0.00', confidence: 80 },
  ])
  assert.equal(result.tax.totalCents, 393)
  assert.equal(result.tax.lines.length, 3)
  assert.equal(result.items.length, 1)
})
test('missing tax differs from an explicitly printed zero tax', () => {
  assert.equal(extractReceiptTax('Ramen $12.00'), null)
  assert.equal(extractReceiptTax('Tax $0.00').totalCents, 0)
})
test('missing and conflicting tax amounts require review', () => {
  assert.equal(extractReceiptTax('GST 5%\nPST $0.00').needsReview, true)
  assert.equal(extractReceiptTax('GST $3.93\nGST $4.93').needsReview, true)
  assert.equal(
    extractReceiptTax('GST $3.93\nTotal tax $8.93').needsReview,
    true,
  )
  assert.equal(
    selectReceiptRead([
      { text: 'GST $3.93', confidence: 90 },
      { text: 'GST $8.93', confidence: 80 },
    ]).tax.needsReview,
    true,
  )
  assert.equal(extractReceiptTax('PST $0.00').needsReview, true)
  assert.equal(
    selectReceiptRead([
      { text: 'GST 5%\nPST $0.00', confidence: 90 },
      { text: 'GST $3.93\nPST $0.00\nPST2 $0.00', confidence: 80 },
    ]).tax.needsReview,
    false,
  )
})
test('tax review accepts zero and cents, rejecting negatives and overprecision', () => {
  assert.equal(receiptTaxCents('0.00'), 0)
  assert.equal(receiptTaxCents('3.93'), 393)
  for (const invalid of ['', '-1', '3.931', 'Infinity', '100000000'])
    assert.equal(receiptTaxCents(invalid), null)
})
test('tax metadata never appears in the receipt food list', () => {
  const result = parseReceipt(
    'Ramen $12.00\nGST(5%): $0.60\nPST2(7%): $0.00\nTotal tax $0.60',
  )
  assert.equal(result.items.length, 1)
  assert.equal(result.tax.totalCents, 60)
})
const row = { name: 'Ramen', price: '12.00', quantity: 1 }
test('tax is finalized after every selected item has been confirmed saved', async () => {
  const calls = []
  const result = await importReceipt([row], 393, {
    saveItem: async () => calls.push('item'),
    itemSaved: () => calls.push('confirmed'),
    finalize: async (count, tax) => calls.push([count, tax]),
  })
  assert.deepEqual(calls, ['item', 'confirmed', [1, 393]])
  assert.equal(result.taxSaved, true)
})
test('a partial menu failure refreshes saved items without applying receipt tax', async () => {
  const calls = []
  await assert.rejects(
    importReceipt([row, { ...row, name: 'Tea' }], 393, {
      saveItem: async (item) => {
        if (item.name === 'Tea') throw Error('offline')
      },
      itemSaved: () => {},
      finalize: async (count, tax) => calls.push([count, tax]),
    }),
    (error) => error.phase === 'items' && error.count === 1,
  )
  assert.deepEqual(calls, [[1, null]])
})
test('tax failure leaves saved menu rows out of a tax-only retry', async () => {
  let remaining = [row],
    itemWrites = 0,
    taxWrites = []
  const callbacks = {
    saveItem: async () => itemWrites++,
    itemSaved: (item) => {
      remaining = remaining.filter((value) => value !== item)
    },
    finalize: async (count, tax) => {
      taxWrites.push([count, tax])
      throw Error('offline')
    },
  }
  await assert.rejects(
    importReceipt([...remaining], 393, callbacks),
    (error) => error.phase === 'tax',
  )
  assert.equal(remaining.length, 0)
  await importReceipt([...remaining], 393, {
    ...callbacks,
    finalize: async (count, tax) => taxWrites.push([count, tax]),
  })
  assert.equal(itemWrites, 1)
  assert.deepEqual(taxWrites, [
    [1, 393],
    [0, 393],
  ])
})
test('disabled tax keeps null, and an explicit zero remains an applied amount', async () => {
  const taxes = []
  const callbacks = {
    saveItem: async () => {},
    itemSaved: () => {},
    finalize: async (count, tax) => taxes.push(tax),
  }
  assert.equal((await importReceipt([row], null, callbacks)).taxSaved, false)
  assert.equal((await importReceipt([], 0, callbacks)).taxSaved, true)
  assert.deepEqual(taxes, [null, 0])
})
test('invalid tax stops the whole import before any write', async () => {
  let called = false
  await assert.rejects(
    importReceipt([row], NaN, {
      saveItem: async () => {
        called = true
      },
      itemSaved: () => {},
      finalize: async () => {
        called = true
      },
    }),
    (error) => error.phase === 'validation',
  )
  assert.equal(called, false)
})
