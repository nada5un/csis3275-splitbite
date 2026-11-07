import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseReceipt,
  selectReceiptRead,
  receiptSubtotalRegions,
  replaceReceiptPrice,
} from '../src/domain/receipt.js'
import {
  needsReceiptDetail,
  receiptDetailRegion,
} from '../src/domain/receiptDetail.js'

const products = `18598 GOCHJANGPORK 17.34
24696 SALMON POKE 23.70 G
1376911 PANTENE 5 SH 13.99 GP
2106411 TPD/PANTENE 4.00-GP
30669 BANANAS 1.99
5056000 TIRAMISU 12.99
5008051 MADELEINES 13.49
2941400 JAMIESON VIT 14.79 G
175545 31/40 CK SHR 19.99
1677251 KS LUTEIN 17.99 G`
const full = `WHOLESALE Vancouver BC\n${products}\nSUBTOTAL 132.27\nTAX 4.02`

test('an enlarged read can recover the missing 19.99 product and the actually printed subtotal', () => {
  const incomplete = full
    .replace('175545 31/40 CK SHR 19.99\n', '')
    .replace('132.27', '132.21')
  assert.equal(needsReceiptDetail(parseReceipt(incomplete)), true)
  const result = selectReceiptRead([
    { text: incomplete, confidence: 95 },
    { text: incomplete, confidence: 90 },
    {
      text: `${products}\nSUBTOTAL 132.27\nTAX 4.02`,
      confidence: 82,
      groceryTaxContext: 'BC_COSTCO',
    },
  ])
  assert.equal(result.items.length, 9)
  assert.equal(result.receiptSubtotal, 13227)
  assert.equal(
    result.items.reduce(
      (n, row) => n + Math.round(Number(row.price) * 100),
      0,
    ),
    13227,
  )
  assert.equal(result.items[2].price, '9.99')
  assert.equal(result.items[2].taxRate, 12)
  assert.equal(result.items[8].taxRate, 5)
  assert.equal(result.tax.totalCents, 402)
})

test('a product close-up keeps only a merchant context already recognized in the full photo', () => {
  assert.ok(
    parseReceipt(products).items.every((row) => row.taxRate === null),
  )
  assert.equal(parseReceipt(products, 'BC_COSTCO').items[0].taxRate, 0)
  assert.equal(needsReceiptDetail(parseReceipt(full)), false)
  assert.equal(
    needsReceiptDetail(parseReceipt(full.replace('17.34', '17.35'))),
    true,
  )
  assert.equal(
    needsReceiptDetail(
      parseReceipt(full.replace('WHOLESALE', 'OTHER STORE')),
    ),
    true,
  )
  assert.equal(
    needsReceiptDetail(parseReceipt('Ramen 18.50\nSUBTOTAL 18.50')),
    false,
  )
})

test('a subtotal read from one pass can be corroborated by the recovered products in another', () => {
  const missing = full.replace('175545 31/40 CK SHR 19.99\n', '')
  const result = selectReceiptRead([
    { text: missing, confidence: 65 },
    { text: missing.replace('132.27', '132.21'), confidence: 90 },
    { text: full.replace('132.27', '132.21'), confidence: 85 },
  ])
  assert.equal(result.items.length, 9)
  assert.equal(result.receiptSubtotal, 13227)
  // Without any actual read of 132.27, the sum must not replace the printed amount.
  assert.equal(
    selectReceiptRead([
      { text: full.replace('132.27', '132.21'), confidence: 95 },
    ]).receiptSubtotal,
    13221,
  )
})

const header =
  'level\tpage\tblock\tpar\tline\tword\tleft\ttop\twidth\theight\tconf\ttext'
const word = (x, y, width, height, text) =>
  `5\t1\t1\t1\t1\t1\t${x}\t${y}\t${width}\t${height}\t90\t${text}`
test('subtotal close-ups only update an actually read amount beside SUBTOTAL, preserving menu prices', () => {
  const scan = {
    text: 'Product 132.21\nSUBTOTAL 132.21',
    tsv: [
      header,
      word(100, 330, 110, 20, 'SUBTOTAL'),
      word(350, 320, 70, 20, '132.21'),
      word(350, 370, 70, 20, '4.02'),
    ].join('\n'),
  }
  const [region] = receiptSubtotalRegions(scan.tsv)
  assert.equal(region.token, '132.21')
  assert.equal(replaceReceiptPrice(scan, region, '132.27', 79), scan)
  const corrected = replaceReceiptPrice(scan, region, '132.27', 93)
  assert.equal(corrected.text, 'Product 132.21\nSUBTOTAL 132.27')
  assert.equal(parseReceipt(corrected.text).receiptSubtotal, 13227)
  assert.equal(
    receiptSubtotalRegions(scan.tsv.replace('SUBTOTAL', 'TOTAL')).length,
    0,
  )
})
test('focus bounds come from product coordinates, include totals, and bound phone memory use', () => {
  const scan = {
    text: full,
    tsv: [
      header,
      word(90, 100, 120, 20, '123456789012'),
      word(100, 200, 70, 20, '18598'),
      word(350, 200, 70, 20, '17.34'),
      word(100, 240, 70, 20, '24696'),
      word(350, 240, 70, 20, '23.70'),
      word(100, 280, 70, 20, '1376911'),
      word(350, 280, 70, 20, '13.99'),
      word(100, 330, 110, 20, 'SUBTOTAL'),
      word(350, 330, 70, 20, '132.27'),
      word(350, 360, 70, 20, '4.02'),
    ].join('\n'),
  }
  const crop = receiptDetailRegion([scan], 600, 800)
  assert.deepEqual(
    { x: crop.x, y: crop.y, width: crop.width, height: crop.height },
    { x: 80, y: 180, width: 380, height: 240 },
  )
  assert.equal(crop.groceryTaxContext, 'BC_COSTCO')
  assert.ok(crop.scale > 1)
  assert.ok(crop.width * crop.height * crop.scale ** 2 <= 3600000)
  assert.equal(
    receiptDetailRegion(
      [{ ...scan, text: 'not a grocery receipt' }],
      600,
      800,
    ),
    null,
  )
  assert.equal(
    receiptDetailRegion([{ text: full, tsv: header }], 600, 800),
    null,
  )
})
