// Item numbers are identifiers, not quantities. Restrict this parser to retail
// receipts with several numbered product rows so restaurant quantities keep working.
export function groceryReceipt(text, taxContext) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
  const sku =
    /^\D{0,2}(\d{4,8})\s+(.+?)\s+\$?(\d+[.,]\d{2})\s*(-)?\s*([A-Z ]{0,4})$/i
  if (lines.filter((line) => sku.test(line)).length < 3) return null
  const bcCostco =
    taxContext === 'BC_COSTCO' ||
    (/costco|whole(?:sale|>|["']{2})/i.test(text) && /\bBC\b/i.test(text))
  const items = [],
    warnings = []
  for (const line of lines) {
    const match = line.match(sku)
    if (!match || !/[a-z]/i.test(match[2])) continue
    const [, productCode, rawName, rawPrice, minus, rawFlag] = match
    const value = Math.round(Number(rawPrice.replace(',', '.')) * 100)
    const flagParts = rawFlag.toUpperCase().trim().split(/\s+/)
    const flag = flagParts.every((p) => /^[GP]$/.test(p))
      ? flagParts.join('')
      : flagParts[0]
    if (minus || /^TPD\//i.test(rawName)) {
      const previous = items.at(-1)
      const discountName = rawName
        .replace(/^TPD\//i, '')
        .replace(/[^a-z0-9]/gi, '')
        .toUpperCase()
      const previousName =
        previous?.name.replace(/[^a-z0-9]/gi, '').toUpperCase() || ''
      if (
        minus &&
        previous &&
        discountName.length >= 4 &&
        previousName.startsWith(discountName) &&
        value <= Math.round(Number(previous.price) * 100)
      ) {
        previous.price = (
          (Math.round(Number(previous.price) * 100) - value) /
          100
        ).toFixed(2)
        previous.discountCents = (previous.discountCents || 0) + value
        previous.note = `Receipt discount $${(previous.discountCents / 100).toFixed(2)} included. Check the net price and tax code.`
        previous.source += `\n${line}`
      } else warnings.push(`Check this discount manually: ${line}`)
      continue
    }
    items.push({
      productCode,
      name: rawName.replace(/\s+[^a-z0-9]+$/i, ''),
      price: (value / 100).toFixed(2),
      quantity: 1,
      taxRate: bcCostco
        ? ({ '': 0, G: 5, P: 7, GP: 12 }[flag] ?? null)
        : null,
      taxCode: flag,
      selected: true,
      source: line,
      note: bcCostco ? '' : 'Choose the tax rate printed for this item.',
    })
  }
  return {
    items,
    grocery: true,
    groceryTaxContext: bcCostco ? 'BC_COSTCO' : null,
    groceryWarnings: warnings,
    skipped: [],
  }
}
