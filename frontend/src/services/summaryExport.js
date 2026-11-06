// Bare decimal text can be pasted directly into a payment amount field.
export function amountToCopy(amount) {
  const value = Number(amount)
  if (!Number.isFinite(value) || value < 0) throw new Error('Invalid amount')
  return value.toFixed(2)
}

export async function receiptImage(node) {
  await document.fonts.ready
  const { toBlob } = await import('html-to-image')
  if (!node?.isConnected) throw new Error('Receipt is no longer visible')
  const blob = await toBlob(node, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    preferredFontFormat: 'woff2',
  })
  if (!blob || blob.type !== 'image/png')
    throw new Error('Image creation failed')
  return blob
}

export function copyPng(render, clipboard, Item) {
  const image = Promise.resolve().then(render)
  // Register the clipboard write during the click, before rendering completes.
  // Safari requires user activation for write(); ClipboardItem accepts a Promise.
  image.catch(() => {})
  return clipboard.write([new Item({ 'image/png': image })])
}

export function savePng(blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'splitbite-summary.png'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
