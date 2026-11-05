import {
  invertReceiptScreen,
  straightenReceipt,
} from '../domain/receiptImage.js'

export async function adjustReceiptPhoto(file, points, darkScreen) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (
      !image.naturalWidth ||
      image.naturalWidth * image.naturalHeight > 40000000
    )
      throw new Error('Choose a smaller photo (up to 40 megapixels).')
    const scale = Math.min(
      1,
      2200 / image.naturalWidth,
      3000 / image.naturalHeight,
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const source = context.getImageData(0, 0, canvas.width, canvas.height)
    const corrected = straightenReceipt(
      source.data,
      canvas.width,
      canvas.height,
      points,
    )
    canvas.width = corrected.width
    canvas.height = corrected.height
    const pixels = darkScreen
      ? invertReceiptScreen(corrected.pixels)
      : corrected.pixels
    context.putImageData(
      new ImageData(pixels, corrected.width, corrected.height),
      0,
      0,
    )
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    if (!blob)
      throw new Error('Could not prepare this photo. Please try again.')
    return new File([blob], 'straightened-receipt.png', { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
