import test from 'node:test'
import assert from 'node:assert/strict'
import {
  invertReceiptScreen,
  straightenReceipt,
  validReceiptCorners,
} from '../src/domain/receiptImage.js'
import {
  parseReceipt,
  receiptPriceRegions,
  replaceReceiptPrice,
  selectReceiptRead,
} from '../src/domain/receipt.js'

const corners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]
test('corner validation rejects crossed, collapsed, non-finite and out-of-photo selections', () => {
  assert.equal(validReceiptCorners(corners), true)
  for (const points of [
    [],
    [corners[0], corners[2], corners[1], corners[3]],
    corners.map(() => ({ x: 0.5, y: 0.5 })),
    [{ x: NaN, y: 0 }, ...corners.slice(1)],
    [{ x: -0.1, y: 0 }, ...corners.slice(1)],
  ]) {
    assert.equal(validReceiptCorners(points), false)
    assert.throws(() =>
      straightenReceipt(new Uint8ClampedArray(400), 10, 10, points),
    )
  }
})
test('perspective sampling maps all four selected source corners to output corners', () => {
  const width = 20,
    height = 30,
    pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      pixels[i] = x * 10
      pixels[i + 1] = y * 7
      pixels[i + 3] = 255
    }
  const points = [
    { x: 0.2, y: 0.1 },
    { x: 0.9, y: 0.2 },
    { x: 0.8, y: 0.9 },
    { x: 0.1, y: 0.8 },
  ]
  const result = straightenReceipt(pixels, width, height, points)
  const positions = [
    0,
    result.width - 1,
    result.width * result.height - 1,
    (result.height - 1) * result.width,
  ]
  positions.forEach((index, n) => {
    assert.ok(
      Math.abs(result.pixels[index * 4] - points[n].x * (width - 1) * 10) <= 1,
    )
    assert.ok(
      Math.abs(result.pixels[index * 4 + 1] - points[n].y * (height - 1) * 7) <=
        1,
    )
    assert.equal(result.pixels[index * 4 + 3], 255)
  })
  assert.equal(pixels[4], 10)
})
test('dark screen conversion makes bright type dark and leaves original pixels intact', () => {
  const pixels = new Uint8ClampedArray([20, 20, 20, 255, 240, 240, 240, 255])
  assert.deepEqual(
    [...invertReceiptScreen(pixels)],
    [235, 235, 235, 255, 15, 15, 15, 255],
  )
  assert.equal(pixels[0], 20)
})
test('terminal rows preserve repeated dishes, exclude modifiers and avoid counting tax twice', () => {
  const result = parseReceipt(
    '$56.60\nSpicy Tonkotsu Ramen $18.50\nNo Cutleries\nSpicy Tonkotsu Ramen $18.50\nNo Cutleries\nChicken Karaage Bowl $8.95\nSpicy Mayo, No Cutleries\nTakoyaki 🐙 $7.95\nTaxes & Other Charges $2.70\n- GST ($2.70)\nCONFIRM & PAY',
  )
  assert.deepEqual(
    result.items.map((row) => [row.name, row.price]),
    [
      ['Spicy Tonkotsu Ramen', '18.50'],
      ['Spicy Tonkotsu Ramen', '18.50'],
      ['Chicken Karaage Bowl', '8.95'],
      ['Takoyaki', '7.95'],
    ],
  )
  assert.equal(
    result.items.reduce(
      (sum, row) => sum + Math.round(Number(row.price) * 100),
      0,
    ),
    5390,
  )
  assert.equal(result.tax.totalCents, 270)
  assert.equal(result.tax.needsReview, false)
  assert.equal(result.receiptSubtotal, null)
  assert.equal(
    parseReceipt('No Cutleries $18.50\nSpicy Mayo, No Cutleries $8.95').items
      .length,
    0,
  )
})
test('a tax section heading with a readable GST amount does not imply a missing component', () => {
  const result = parseReceipt('Taxes & Other Charges\nGST ($2.70)')
  assert.equal(result.tax.totalCents, 270)
  assert.equal(result.tax.needsReview, false)
})
const scan = {
  text: 'Takoyaki $795',
  confidence: 90,
  tsv: 'level\tpage\tblock\tpar\tline\tword\tleft\ttop\twidth\theight\tconf\ttext\n5\t1\t1\t1\t1\t1\t800\t900\t130\t40\t95\t$795',
}
test('missing decimal is accepted only when an actual close-up reads a decimal price', () => {
  const [region] = receiptPriceRegions(scan.tsv)
  assert.equal(parseReceipt(scan.text).items.length, 0)
  for (const [text, confidence] of [
    ['795', 99],
    ['$7.95', 40],
    ['$7.9', 99],
    ['$-7.95', 99],
  ])
    assert.equal(replaceReceiptPrice(scan, region, text, confidence), scan)
  const corrected = replaceReceiptPrice(scan, region, '$7.95\n', 90)
  assert.equal(corrected.text, 'Takoyaki $7.95')
  assert.match(corrected.tsv, /\$7.95$/)
  const result = selectReceiptRead([corrected])
  assert.equal(result.items[0].price, '7.95')
  assert.match(result.items[0].note, /close-up/)
  assert.equal(scan.text, 'Takoyaki $795')
})
