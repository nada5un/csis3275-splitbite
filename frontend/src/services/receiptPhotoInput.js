export const MAX_RECEIPT_BYTES = 12 * 1024 * 1024

export function isHeicPhoto(file) {
  return (
    /^image\/hei[cf](?:-sequence)?$/i.test(file.type || '') ||
    /\.hei[cf]$/i.test(file.name || '')
  )
}

export function receiptFileError(file) {
  if (!file) return 'Choose a receipt photo first.'
  const type = (file.type || '').toLowerCase()
  const cameraFile =
    (!type || type === 'application/octet-stream') &&
    /\.(jpe?g|png|webp|hei[cf])$/i.test(file.name || '')
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(type) &&
    !isHeicPhoto(file) &&
    !cameraFile
  )
    return 'Choose a JPG, PNG, WebP, or HEIC photo.'
  if (!file.size || file.size > MAX_RECEIPT_BYTES)
    return 'Choose a photo smaller than 12 MB.'
  return ''
}

// Bound both dimensions and total pixels before OCR allocates its own buffers.
export function receiptPhotoSize(width, height) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    width * height > 64000000
  )
    throw new Error(
      'This photo is too large. Crop it to just the receipt and try again.',
    )
  const scale = Math.min(
    1,
    2800 / Math.max(width, height),
    Math.sqrt(3600000 / (width * height)),
  )
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  }
}

async function decodePhoto(file) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    // Native decoding applies the camera's orientation (including iOS HEIC).
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function prepareReceiptPhoto(file) {
  const error = receiptFileError(file)
  if (error) throw new Error(error)
  let image, canvas
  try {
    try {
      image = await decodePhoto(file)
    } catch (cause) {
      if (!isHeicPhoto(file)) throw cause
      // Safari can decode HEIC natively. Load the fallback only where needed.
      const { heicTo } = await import('heic-to')
      const converted = await heicTo({
        blob: file,
        type: 'image/jpeg',
        quality: 0.95,
      })
      image = await decodePhoto(converted)
    }
    const size = receiptPhotoSize(image.naturalWidth, image.naturalHeight)
    // Avoid a second lossy JPEG encode of library/camera exports. Browser JPEG
    // encoders differ, and another encode can erase small strokes in prices.
    // Native image decoding in the OCR step still applies EXIF orientation.
    if (
      !isHeicPhoto(file) &&
      /^image\/(?:jpeg|png|webp)$/i.test(file.type || '') &&
      size.width === image.naturalWidth &&
      size.height === image.naturalHeight
    )
      return file
    canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare this photo.')
    context.fillStyle = 'white'
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(image, 0, 0, size.width, size.height)
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.95),
    )
    if (!blob) throw new Error('Could not prepare this photo.')
    return new File([blob], 'receipt-photo.jpg', { type: 'image/jpeg' })
  } catch (cause) {
    if (/too large/.test(cause.message || '')) throw cause
    throw new Error(
      'This photo could not be opened. Try taking it again, or choose a JPG photo from your library.',
    )
  } finally {
    if (image) image.src = ''
    if (canvas) canvas.width = canvas.height = 1
  }
}
