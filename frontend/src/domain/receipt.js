import { groceryReceipt } from './groceryReceipt.js'
// OCR proposes receipt rows; the user reviews every amount before anything is saved.
const nonItem =
  /^(?:sub[\s-]*total|total|grand\s*total|balance|amount\s*(?:due|paid)|tax|gst|pst|hst|qst|tip|gratuity|service\s*charge|discount|coupon|change|cash|visa|master\s*card|amex|debit|credit|payment|tender|paid|savings|rounding|receipt|invoice|order|table|guest|server|cashier|tel|phone|date|time|thank|welcome|www\.|https?:)/i
const moneyPattern = /-?\$?\s*[\dOIl][\d,OIl]*[.,][\dOIl]{2}(?!\d)/g
const cleanLine = (value) =>
  value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}@$]+/u, '')
const screenModifier =
  /^(?:no\s+cutler(?:y|ies)|(?:spicy\s+)?mayo\b.*\bno\s+cutler(?:y|ies))/i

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

export function extractReceiptTax(text) {
  const components = new Map(),
    totals = new Map()
  let needsReview = false
  for (const original of String(text).slice(0, 50000).split(/\r?\n/)) {
    const line = cleanLine(original)
    const label = line.match(
      /^(GST(?:\s*\/\s*(?:PST|HST))?|HST|QST|PST(?:\s*2)?|(?:TOTAL\s+|SALES\s+)?TAX(?:ES)?)(?=[\s:(\d.]|$)/i,
    )
    if (!label) continue
    // A percentage is never a tax amount. Only use printed monetary values.
    const match = [...line.matchAll(moneyPattern)]
      .filter(
        (value) =>
          !/^\s*%/.test(line.slice(value.index + value[0].length)),
      )
      .at(-1)
    if (!match || match.index < label[0].length) {
      // A screen section heading is not an unreadable tax component.
      if (/^taxes\s*&\s*other\s*charges\s*$/i.test(line)) continue
      needsReview = true
      continue
    }
    const value = amount(match[0])
    if (value === null) {
      needsReview = true
      continue
    }
    const key = label[0].replace(/\s/g, '').toUpperCase()
    const bucket = /TAX|\//.test(key) ? totals : components
    if (bucket.has(key)) {
      if (bucket.get(key).cents !== value) needsReview = true
      continue
    }
    bucket.set(key, {
      label: line
        .slice(0, match.index)
        .replace(/[\s:|]+$/, '')
        .replace(/\s*\($/, ''),
      cents: value,
    })
  }
  if (!components.size && !totals.size) return null
  const componentTotal = [...components.values()].reduce(
    (sum, row) => sum + row.cents,
    0,
  )
  const aggregate = [...totals.values()][0]
  if (
    !aggregate &&
    componentTotal === 0 &&
    !['GST', 'HST', 'QST'].some((key) => components.has(key))
  )
    needsReview = true
  if (aggregate && components.size && aggregate.cents !== componentTotal)
    needsReview = true
  if ([...totals.values()].some((row) => row.cents !== aggregate.cents))
    needsReview = true
  return {
    totalCents: aggregate?.cents ?? componentTotal,
    lines: [...components.values(), ...totals.values()],
    needsReview,
  }
}

export function receiptTaxCents(value) {
  const text = String(value).trim()
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(text)) return null
  return Math.round(Number(text) * 100)
}

export function parseReceipt(text, groceryTaxContext) {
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
    if (
      !match ||
      nonItem.test(line) ||
      screenModifier.test(line) ||
      items.length >= 100
    ) {
      skipped.push(line)
      continue
    }
    const total = amount(match[0])
    let name = line
      .slice(0, match.index)
      .replace(/\s+(?:\$?\d+[.,]\d{2})\s*$/, '')
      .replace(/\s+[^\p{L}\p{N}]+$/u, '')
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
  const grocery = groceryReceipt(text, groceryTaxContext)
  return {
    items,
    skipped,
    ...grocery,
    receiptSubtotal,
    tax: extractReceiptTax(text),
  }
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
      group.words.reduce(
        (sum, item) => sum + item.y + item.height / 2,
        0,
      ) / group.words.length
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
        ...parseReceipt(text, scan.groceryTaxContext),
        text,
        confidence: Number(scan.confidence) || 0,
        recheckedPrices: scan.recheckedPrices || [],
      })),
  )
  const sum = (read) =>
    read.items.reduce(
      (total, item) =>
        total + Math.round(Number(item.price) * 100) * item.quantity,
      0,
    )
  // Prefer a printed SUBTOTAL corroborated by a complete product read,
  // including when the heading and product table are clearer in different passes.
  // Never manufacture a subtotal or change a price to make it balance.
  const subtotals = reads.filter((read) => read.receiptSubtotal !== null)
  const votes = (value) =>
    subtotals.filter((read) => read.receiptSubtotal === value).length
  const itemSums = new Set(
    reads.filter((read) => read.items.length).map(sum),
  )
  const expected =
    [...subtotals].sort(
      (a, b) =>
        Number(itemSums.has(b.receiptSubtotal)) -
          Number(itemSums.has(a.receiptSubtotal)) ||
        Number(sum(b) === b.receiptSubtotal) -
          Number(sum(a) === a.receiptSubtotal) ||
        votes(b.receiptSubtotal) - votes(a.receiptSubtotal) ||
        b.confidence - a.confidence,
    )[0]?.receiptSubtotal ?? null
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
  const taxReads = reads.filter((read) => read.tax)
  const taxVotes = (value) =>
    taxReads.filter((read) => read.tax.totalCents === value).length
  const tax =
    [...taxReads].sort(
      (a, b) =>
        Number(a.tax.needsReview) - Number(b.tax.needsReview) ||
        b.tax.lines.length - a.tax.lines.length ||
        taxVotes(b.tax.totalCents) - taxVotes(a.tax.totalCents) ||
        b.confidence - a.confidence,
    )[0]?.tax ?? null
  return {
    ...best,
    items: best.items.map((row) => ({
      ...row,
      note: best.recheckedPrices?.some((price) =>
        row.source.includes(price),
      )
        ? 'Price re-read from a close-up. Check the decimal point against the photo.'
        : row.note,
    })),
    receiptSubtotal: expected,
    tax: tax
      ? {
          ...tax,
          needsReview:
            tax.needsReview ||
            taxReads.some(
              (read) =>
                !read.tax.needsReview &&
                read.tax.totalCents !== tax.totalCents,
            ),
        }
      : null,
  }
}

// Re-read only dollar amounts whose decimal point was not recognized. Never
// insert a decimal by dividing an integer or by forcing a receipt to balance.
export function receiptPriceRegions(tsv) {
  return String(tsv || '')
    .split('\n')
    .flatMap((line, index) => {
      const c = line.split('\t'),
        token = c[11]?.trim() || ''
      if (c[0] !== '5' || !/^\$[\dOIl]+$/.test(token)) return []
      const [x, y, width, height] = c.slice(6, 10).map(Number)
      return [x, y, width, height].every(Number.isFinite) &&
        width > 0 &&
        height > 0
        ? [{ index, token, x, y, width, height }]
        : []
    })
    .slice(0, 12)
}

// A misread final digit in SUBTOTAL can block an otherwise complete import.
// Only re-read the amount physically beside that label, never infer it from items.
export function receiptSubtotalRegions(tsv) {
  const words = String(tsv || '')
    .split('\n')
    .flatMap((line, index) => {
      const c = line.split('\t')
      const [x, y, width, height] = c.slice(6, 10).map(Number)
      return c[0] === '5' &&
        [x, y, width, height].every(Number.isFinite) &&
        width > 0 &&
        height > 0
        ? [
            {
              index,
              token: c.slice(11).join('\t').trim(),
              x,
              y,
              width,
              height,
            },
          ]
        : []
    })
  return words
    .filter((w) => /^sub[-\s]*total[:;]?$/i.test(w.token))
    .flatMap((label) => {
      const price = words
        .filter(
          (w) =>
            /^\$?\d{1,6}[.,]\d{2}$/.test(w.token) &&
            w.x >= label.x + label.width &&
            Math.abs(w.y + w.height / 2 - label.y - label.height / 2) <=
              Math.max(label.height, w.height),
        )
        .sort((a, b) => b.x - a.x)[0]
      return price ? [{ ...price, role: 'subtotal' }] : []
    })
    .slice(0, 2)
}

export function replaceReceiptPrice(scan, region, text, confidence) {
  const price = String(text).trim()
  if (
    confidence < (region.role === 'subtotal' ? 80 : 60) ||
    !/^\$?\d{1,6}[.,]\d{2}$/.test(price)
  )
    return scan
  const lines = scan.tsv.split('\n'),
    cells = lines[region.index]?.split('\t')
  if (!cells || cells[11] !== region.token) return scan
  cells[11] = price
  lines[region.index] = cells.join('\t')
  return {
    ...scan,
    text:
      region.role === 'subtotal'
        ? scan.text
            .split('\n')
            .map((line) =>
              /^\W*sub[-\s]*total\b/i.test(line)
                ? line.replace(region.token, price)
                : line,
            )
            .join('\n')
        : scan.text.replace(region.token, price),
    tsv: lines.join('\n'),
    recheckedPrices: [...(scan.recheckedPrices || []), price],
  }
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
      ...(Object.hasOwn(row, 'taxRate') ? { taxRate: row.taxRate } : {}),
    })
    saved(row)
  }
}
