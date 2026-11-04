// OCR proposes receipt rows; the user reviews every amount before anything is saved.
const nonItem =
  /^(?:sub[\s-]*total|total|grand\s*total|balance|amount\s*(?:due|paid)|tax|gst|pst|hst|qst|tip|gratuity|service\s*charge|discount|coupon|change|cash|visa|master\s*card|amex|debit|credit|payment|tender|paid|savings|rounding|receipt|invoice|order|table|guest|server|cashier|tel|phone|date|time|thank|welcome|www\.|https?:)/i
const moneyPattern = /-?\$?\s*[\dOIl][\d,OIl]*[.,][\dOIl]{2}(?!\d)/g
const cleanLine = (value) =>
  value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}@$]+/u, '')

function amount(token) {
  const cleaned = token
    .replace(/[$\s]/g, '')
    .replace(/[Oo]/g, '0')
    .replace(/[Il]/g, '1')
  const normalized = cleaned.includes('.')
    ? cleaned.replace(/,/g, '')
    : cleaned.replace(',', '.')
  const value = Number(normalized)
  return Number.isFinite(value) && value >= 0 && value <= 999999.99
    ? Math.round(value * 100)
    : null
}

export function parseReceipt(text) {
  const items = []
  const skipped = []
  let receiptSubtotal = null
  for (const original of String(text).slice(0, 50000).split(/\r?\n/)) {
    const line = cleanLine(original)
    if (!line) continue
    // Keep a valid money column even when OCR adds noise after it.
    const matches = [...line.matchAll(moneyPattern)]
    const match = matches.at(-1)
    if (/^sub[\s-]*total\b/i.test(line) && match)
      receiptSubtotal = amount(match[0])
    if (!match || nonItem.test(line) || items.length >= 100) {
      skipped.push(line)
      continue
    }
    const total = amount(match[0])
    let name = line
      .slice(0, match.index)
      .replace(/\s+(?:\$?\d+[.,]\d{2})\s*$/, '')
      .trim()
    let quantity = 1
    let price = total
    let note = /[OIl]/.test(match[0])
      ? 'Some digits were corrected. Check the price.'
      : ''
    const count = name.match(/^(\d{1,3})\s*(?:[x×]\s*|\s+)(.+)$/i)
    if (count && Number(count[1]) > 0) {
      const value = Number(count[1])
      name = count[2].trim()
      if (total !== null && total % value === 0) {
        quantity = value
        price = total / value
        if (value > 1)
          note = 'Quantity detected. Check that the price is per item.'
      } else {
        note =
          'Check quantity and unit price. The receipt line total is shown as one item.'
      }
    }
    if (
      total === null ||
      !/[a-z]/i.test(name) ||
      nonItem.test(name) ||
      name.length > 150
    ) {
      skipped.push(line)
      continue
    }
    items.push({
      name,
      price: (price / 100).toFixed(2),
      quantity,
      selected: true,
      note,
      source: line,
    })
  }
  return { items, skipped, receiptSubtotal }
}

// Sparse/column layouts may put each price in a separate text block. Pair words
// by their printed vertical position, never by their order in plain OCR text.
export function receiptLinesFromTsv(tsv) {
  const words = String(tsv || '')
    .split('\n')
    .slice(1)
    .map((line) => {
      const cells = line.split('\t')
      return {
        level: Number(cells[0]),
        x: Number(cells[6]),
        y: Number(cells[7]),
        width: Number(cells[8]),
        height: Number(cells[9]),
        confidence: Number(cells[10]),
        text: cells.slice(11).join('\t').trim(),
      }
    })
    .filter(
      (word) =>
        word.level === 5 &&
        word.text &&
        word.height > 0 &&
        word.confidence >= 15,
    )
  const groups = []
  for (const word of words.sort(
    (a, b) => a.y + a.height / 2 - b.y - b.height / 2,
  )) {
    const center = word.y + word.height / 2
    let group = groups.find(
      (row) =>
        Math.abs(row.center - center) <=
        Math.min(row.height, word.height) * 0.6,
    )
    if (!group) {
      group = { center, height: word.height, words: [] }
      groups.push(group)
    }
    group.words.push(word)
    group.center =
      group.words.reduce((sum, item) => sum + item.y + item.height / 2, 0) /
      group.words.length
    group.height = Math.min(group.height, word.height)
  }
  return groups
    .sort((a, b) => a.center - b.center)
    .map((row) =>
      row.words
        .sort((a, b) => a.x - b.x)
        .map((word) => word.text)
        .join(' '),
    )
    .join('\n')
}

export function selectReceiptRead(scans) {
  const reads = scans.flatMap((scan) =>
    [scan.text, receiptLinesFromTsv(scan.tsv)]
      .filter(Boolean)
      .map((text) => ({
        ...parseReceipt(text),
        text,
        confidence: Number(scan.confidence) || 0,
      })),
  )
  // Use an amount actually read next to SUBTOTAL, not an inferred correction.
  const subtotals = reads.filter((read) => read.receiptSubtotal !== null)
  const votes = (value) =>
    subtotals.filter((read) => read.receiptSubtotal === value).length
  const expected =
    [...subtotals].sort(
      (a, b) =>
        votes(b.receiptSubtotal) - votes(a.receiptSubtotal) ||
        b.confidence - a.confidence,
    )[0]?.receiptSubtotal ?? null
  const sum = (read) =>
    read.items.reduce(
      (total, item) =>
        total + Math.round(Number(item.price) * 100) * item.quantity,
      0,
    )
  const score = (read) =>
    read.items.length * 20 +
    read.confidence +
    (expected !== null && read.items.length
      ? sum(read) === expected
        ? 1000
        : -Math.min(
            500,
            (Math.abs(sum(read) - expected) / Math.max(1, expected)) * 300,
          )
      : 0)
  const best = reads.sort((a, b) => score(b) - score(a))[0] || {
    text: '',
    items: [],
    confidence: 0,
  }
  return { ...best, receiptSubtotal: expected }
}

export function validReceiptItem(item) {
  const price = String(item.price).trim()
  return (
    !!item.name.trim() &&
    item.name.trim().length <= 150 &&
    /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(price) &&
    Number(price) <= 999999.99 &&
    Number.isInteger(Number(item.quantity)) &&
    Number(item.quantity) >= 1 &&
    Number(item.quantity) <= 999
  )
}

// Save sequentially and remove confirmed successes from the review. A retry only
// sends the remaining rows because the existing API has no atomic bulk endpoint.
export async function importReceiptItems(rows, save, saved) {
  for (const row of rows) {
    await save({
      name: row.name.trim(),
      price: Number(row.price),
      quantity: Number(row.quantity),
    })
    saved(row)
  }
}
