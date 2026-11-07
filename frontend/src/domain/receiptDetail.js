import { parseReceipt, receiptLinesFromTsv } from './receipt.js'

export function needsReceiptDetail(read) {
  return (
    !!read.grocery &&
    (read.receiptSubtotal === null ||
      read.items.reduce(
        (sum, row) =>
          sum + Math.round(Number(row.price) * 100) * row.quantity,
        0,
      ) !== read.receiptSubtotal ||
      read.items.some((row) => row.taxRate === null))
  )
}

// Locate a product table from real OCR coordinates, rather than a phone's
// viewport or a particular receipt's dimensions. The crop keeps the printed
// subtotal/tax so a new read can be checked independently.
export function receiptDetailRegion(scans, width, height) {
  const reads = scans.flatMap((scan) =>
    [scan.text, receiptLinesFromTsv(scan.tsv)]
      .filter(Boolean)
      .map((text) => parseReceipt(text, scan.groceryTaxContext)),
  )
  const codes = new Set(
    reads
      .filter((read) => read.grocery)
      .flatMap((read) => read.items.map((row) => row.productCode)),
  )
  if (codes.size < 3) return null
  const wordSets = scans.map((scan) =>
    String(scan.tsv || '')
      .split('\n')
      .slice(1)
      .map((line) => {
        const c = line.split('\t')
        return {
          level: Number(c[0]),
          x: Number(c[6]),
          y: Number(c[7]),
          width: Number(c[8]),
          height: Number(c[9]),
          text: c.slice(11).join('\t').trim(),
        }
      })
      .filter(
        (w) =>
          w.level === 5 &&
          w.text &&
          [w.x, w.y, w.width, w.height].every(Number.isFinite) &&
          w.x >= 0 &&
          w.y >= 0 &&
          w.width > 0 &&
          w.height > 0 &&
          w.x + w.width <= width &&
          w.y + w.height <= height,
      ),
  )
  const words = wordSets.sort(
    (a, b) =>
      b.filter((w) => codes.has(w.text)).length -
      a.filter((w) => codes.has(w.text)).length,
  )[0]
  const anchors = words.filter((w) => codes.has(w.text))
  if (anchors.length < 3) return null
  const heights = anchors.map((w) => w.height).sort((a, b) => a - b)
  const rowHeight = heights[Math.floor(heights.length / 2)]
  const firstY = Math.min(...anchors.map((w) => w.y))
  const lastY = Math.max(...anchors.map((w) => w.y + w.height))
  const subtotal = words
    .filter(
      (w) =>
        /^sub[-\s]*total[:;]?$/i.test(w.text) && w.y >= lastY - rowHeight,
    )
    .sort((a, b) => a.y - b.y)[0]
  const bottom = Math.min(
    height,
    Math.max(
      lastY + rowHeight * 2,
      subtotal ? subtotal.y + rowHeight * 4.5 : lastY + rowHeight * 5,
    ),
  )
  const left = Math.min(...anchors.map((w) => w.x))
  const prices = words.filter(
    (w) =>
      w.y >= firstY - rowHeight &&
      w.y < bottom &&
      w.x > left &&
      /\d[.,]\d{2}/.test(w.text),
  )
  if (prices.length < 3) return null
  const x = Math.max(0, Math.floor(left - rowHeight))
  const y = Math.max(0, Math.floor(firstY - rowHeight))
  const right = Math.min(
    width,
    Math.max(...prices.map((w) => w.x + w.width)) + rowHeight * 2,
  )
  const cropWidth = Math.ceil(right - x),
    cropHeight = Math.ceil(bottom - y)
  if (cropWidth <= 0 || cropHeight <= 0) return null
  const scale = Math.min(
    2.5,
    64 / rowHeight,
    2800 / Math.max(cropWidth, cropHeight),
    Math.sqrt(3600000 / (cropWidth * cropHeight)),
  )
  return {
    x,
    y,
    width: cropWidth,
    height: cropHeight,
    scale,
    groceryTaxContext: reads.find((read) => read.groceryTaxContext)
      ?.groceryTaxContext,
  }
}
