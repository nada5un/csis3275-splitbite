import { importReceiptItems, validReceiptItem } from './receipt.js'

// Existing endpoints are separate writes. Keep successful menu rows out of a
// retry, and only replace tax after the whole selected menu batch succeeds.
export async function importReceipt(
  rows,
  taxCents,
  { saveItem, itemSaved, finalize },
) {
  if (
    rows.some((row) => !validReceiptItem(row)) ||
    (taxCents !== null &&
      (!Number.isSafeInteger(taxCents) ||
        taxCents < 0 ||
        taxCents > 9999999999))
  ) {
    throw Object.assign(
      new Error('Check item and tax amounts before saving.'),
      { phase: 'validation' },
    )
  }
  let count = 0,
    itemError
  try {
    await importReceiptItems(rows, saveItem, (row) => {
      count++
      itemSaved(row)
    })
  } catch (cause) {
    itemError = cause
  }
  try {
    await finalize(count, itemError ? null : taxCents)
  } catch (cause) {
    throw Object.assign(
      new Error('Could not finish updating the bill.', { cause }),
      {
        phase: itemError ? 'items' : taxCents === null ? 'refresh' : 'tax',
        count,
      },
    )
  }
  if (itemError)
    throw Object.assign(
      new Error('Could not save all selected items.', { cause: itemError }),
      { phase: 'items', count },
    )
  return { count, taxSaved: taxCents !== null }
}
