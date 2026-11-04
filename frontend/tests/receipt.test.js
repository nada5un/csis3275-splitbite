import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseReceipt,
  validReceiptItem,
  importReceiptItems,
  receiptLinesFromTsv,
  selectReceiptRead,
} from '../src/domain/receipt.js'
import { normalizeReceiptPixels } from '../src/domain/receiptImage.js'
import { receiptFileError } from '../src/services/receiptOcr.js'

test('receipt candidates exclude taxes, totals and payment lines', () => {
  const { items } = parseReceipt(
    'JINYA RAMEN\nTable 2\nRamen 18.99\nTakoyaki $8.99 A\nSubtotal 27.98\nGST 1.40\nPST 0.00\nTIP 4.20\nTOTAL 33.58\nVISA 33.58\nChange 0.00',
  )
  assert.deepEqual(
    items.map(({ name, price }) => ({ name, price })),
    [
      { name: 'Ramen', price: '18.99' },
      { name: 'Takoyaki', price: '8.99' },
    ],
  )
})
test('quantity rows preserve their exact receipt total', () => {
  const { items } = parseReceipt('2 Ramen 18.99 37.98\n3 x Gyoza 12.00')
  assert.equal(items[0].quantity, 2)
  assert.equal(items[0].price, '18.99')
  assert.equal(items[0].name, 'Ramen')
  assert.equal(items[1].quantity, 3)
  assert.equal(items[1].price, '4.00')
  assert.match(items[0].note, /Check/)
})
test('indivisible quantity totals are not rounded or multiplied twice', () => {
  const row = parseReceipt('3 Appetizer 10.00').items[0]
  assert.equal(row.price, '10.00')
  assert.equal(row.quantity, 1)
  assert.match(row.note, /line total/)
})
test('OCR digit fixes are marked for review and duplicate receipt rows stay separate', () => {
  const { items } = parseReceipt('Ramen 18.9O\nRamen 18.99')
  assert.equal(items.length, 2)
  assert.equal(items[0].price, '18.90')
  assert.match(items[0].note, /corrected/)
})
test('negative prices, metadata and unpriced text do not become items', () => {
  assert.equal(
    parseReceipt(
      'Ramen -12.00\n12.00\nDate 2026-11-04\nPhone 604 555 1234\nA very long address\nThank you',
    ).items.length,
    0,
  )
})
test('comma decimals and thousands are parsed as amounts', () => {
  assert.deepEqual(
    parseReceipt('Tea 3,50\nCatering 1,234.56').items.map((item) => item.price),
    ['3.50', '1234.56'],
  )
})
test('review validation rejects incomplete, negative, fractional quantity and overprecision rows', () => {
  const row = { name: 'Ramen', price: '18.99', quantity: 2 }
  assert.equal(validReceiptItem(row), true)
  for (const change of [
    { name: ' ' },
    { price: '-1' },
    { price: '1.001' },
    { price: 'Infinity' },
    { quantity: 0 },
    { quantity: 1.5 },
    { quantity: 1000 },
  ])
    assert.equal(validReceiptItem({ ...row, ...change }), false)
})
test('import stops on a failed save and retry sends only unconfirmed rows', async () => {
  let remaining = [
    { name: 'Ramen', price: '12', quantity: 1 },
    { name: 'Tea', price: '3', quantity: 2 },
    { name: 'Gyoza', price: '8', quantity: 1 },
  ]
  const calls = []
  const saved = (row) => {
    remaining = remaining.filter((item) => item !== row)
  }
  await assert.rejects(
    importReceiptItems(
      [...remaining],
      async (item) => {
        calls.push(item.name)
        if (item.name === 'Tea') throw new Error('offline')
      },
      saved,
    ),
    /offline/,
  )
  assert.deepEqual(calls, ['Ramen', 'Tea'])
  assert.deepEqual(
    remaining.map((row) => row.name),
    ['Tea', 'Gyoza'],
  )
  const retry = []
  await importReceiptItems(
    [...remaining],
    async (item) => retry.push(item),
    saved,
  )
  assert.deepEqual(retry, [
    { name: 'Tea', price: 3, quantity: 2 },
    { name: 'Gyoza', price: 8, quantity: 1 },
  ])
  assert.equal(remaining.length, 0)
})
test('unsupported, empty and oversized receipt files fail before OCR starts', () => {
  assert.equal(receiptFileError({ type: 'image/jpeg', size: 1000 }), '')
  assert.match(receiptFileError({ type: 'application/pdf', size: 1000 }), /JPG/)
  assert.match(receiptFileError({ type: 'image/heic', size: 1000 }), /HEIC/)
  assert.match(
    receiptFileError({ type: 'image/png', size: 13 * 1024 * 1024 }),
    /12 MB/,
  )
  assert.ok(receiptFileError({ type: 'image/png', size: 0 }))
})

test('receipt border noise does not hide menus or turn hyphenated subtotals into food', () => {
  const parsed = parseReceipt(
    '1 X Aburi Combo $23.00 bs\n1 X Red Dragon R $15.00 |\n1 X Edamame $6.00 ae\n3 X Inari Chop Scallop $18.00 a\n@ $6.00/each\n1 X Inari Mango $5.00 |\n| 1 X Inari Unagi $6.00 A ae\n1 X Inari Crab Meat $5.50 | Fo PF\n‘SUB-TOTAL: $78.50 ET Po\nGST(5%): $3.93\nPST2(7%): $0.00\n~ TOTAL DUE: $82.43',
  )
  assert.equal(parsed.items.length, 7)
  assert.equal(parsed.receiptSubtotal, 7850)
  assert.deepEqual(
    parsed.items.map((row) => [row.price, row.quantity]),
    [
      ['23.00', 1],
      ['15.00', 1],
      ['6.00', 1],
      ['6.00', 3],
      ['5.00', 1],
      ['6.00', 1],
      ['5.50', 1],
    ],
  )
})

test('words from separate OCR columns are paired by physical row, not block order', () => {
  const word = (x, y, text) =>
    `5\t1\t1\t1\t1\t1\t${x}\t${y}\t60\t20\t90\t${text}`
  const tsv = [
    'level\tpage\tblock\tpar\tline\tword\tleft\ttop\twidth\theight\tconf\ttext',
    word(10, 10, 'Ramen'),
    word(10, 50, 'Tea'),
    word(300, 12, '$12.00'),
    word(300, 51, '$3.00'),
  ].join('\n')
  assert.equal(receiptLinesFromTsv(tsv), 'Ramen $12.00\nTea $3.00')
  assert.equal(parseReceipt(receiptLinesFromTsv(tsv)).items.length, 2)
})

test('a read matching a printed subtotal wins over a higher-confidence wrong price', () => {
  const result = selectReceiptRead([
    { text: '1 X Ramen $15.00\n1 X Tea $3.00', confidence: 82 },
    {
      text: '1 X Ramen $45.00 |\n1 X Tea $3.00 |\nSUB-TOTAL: $18.00',
      confidence: 95,
    },
  ])
  assert.equal(result.items[0].price, '15.00')
  assert.equal(result.receiptSubtotal, 1800)
})

test('mismatching subtotal never invents or silently corrects item prices', () => {
  const result = selectReceiptRead([
    { text: 'Ramen $45.00\nSUB-TOTAL $15.00', confidence: 90 },
  ])
  assert.equal(result.items[0].price, '45.00')
  assert.equal(result.receiptSubtotal, 1500)
})

test('an empty scan and a printed zero subtotal remain distinguishable', () => {
  assert.equal(selectReceiptRead([]).receiptSubtotal, null)
  assert.equal(
    selectReceiptRead([{ text: 'SUB-TOTAL $0.00', confidence: 90 }])
      .receiptSubtotal,
    0,
  )
})

test('lighting normalization balances paper shades and retains dark ink', () => {
  const width = 100,
    height = 20
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 100 + x
      data[i + 3] = 255
    }
  data[(10 * width + 50) * 4] =
    data[(10 * width + 50) * 4 + 1] =
    data[(10 * width + 50) * 4 + 2] =
      20
  const result = normalizeReceiptPixels(data, width, height)
  assert.ok(
    Math.abs(result[(10 * width + 25) * 4] - result[(10 * width + 75) * 4]) <
      10,
  )
  assert.ok(result[(10 * width + 50) * 4] < 70)
  assert.equal(result[3], 255)
  assert.equal(data[0], 100)
})
