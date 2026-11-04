import { selectReceiptRead } from '../domain/receipt.js'
import { normalizeReceiptPixels } from '../domain/receiptImage.js'

export const MAX_RECEIPT_BYTES = 12 * 1024 * 1024
export function receiptFileError(file) {
  if (!file) return 'Choose a receipt photo first.'
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return 'Choose a JPG, PNG, or WebP photo. Convert HEIC or PDF files to an image first.'
  if (!file.size || file.size > MAX_RECEIPT_BYTES)
    return 'Choose a photo smaller than 12 MB.'
  return ''
}

async function prepareImage(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (
      !image.naturalWidth ||
      image.naturalWidth * image.naturalHeight > 40000000
    )
      throw new Error(
        'This photo is too large. Crop it to just the receipt and try again.',
      )
    const scale = Math.min(
      2,
      2000 / image.naturalWidth,
      3600 / image.naturalHeight,
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function recognizeReceipt(
  file,
  { signal, onProgress = () => {} } = {},
) {
  const fileError = receiptFileError(file)
  if (fileError) throw new Error(fileError)
  let worker
  let cancelled = false
  let phase = 0
  let timer
  let rejectStop
  const stopped = new Promise((_, reject) => {
    rejectStop = reject
  })
  const abort = () => {
    cancelled = true
    worker?.terminate()
    rejectStop(new DOMException('Receipt scan cancelled', 'AbortError'))
  }
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) abort()
  const work = async () => {
    onProgress({ label: 'Preparing your photo…', progress: 0 })
    const image = await prepareImage(file)
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    const { createWorker, OEM, PSM } = await import('tesseract.js')
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    const base = new URL(`${import.meta.env.BASE_URL}ocr/`, location.origin)
      .href
    worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${base}runtime/worker.min.js`,
      corePath: `${base}runtime`,
      langPath: base,
      gzip: false,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => {},
      logger: ({ status, progress }) =>
        !cancelled &&
        onProgress({
          label:
            status === 'recognizing text'
              ? `Reading menu names and prices (${phase}/2)…`
              : 'Loading the receipt reader…',
          progress:
            status === 'recognizing text'
              ? Math.round((phase - 1) * 50 + progress * 50)
              : 0,
        }),
    })
    if (cancelled) {
      await worker.terminate()
      throw new DOMException('Cancelled', 'AbortError')
    }
    await worker.setParameters({
      preserve_interword_spaces: '1',
      tessedit_pageseg_mode: PSM.AUTO,
    })
    phase = 1
    const first = await worker.recognize(image, {}, { text: true, tsv: true })
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    const initial = selectReceiptRead([first.data])
    const sum = initial.items.reduce(
      (total, row) =>
        total + Math.round(Number(row.price) * 100) * row.quantity,
      0,
    )
    if (
      initial.items.length &&
      initial.receiptSubtotal !== null &&
      sum === initial.receiptSubtotal
    )
      return initial
    onProgress({
      label: 'Checking a second read with the lighting balanced…',
      progress: 50,
    })
    const context = image.getContext('2d', { willReadFrequently: true })
    const pixels = context.getImageData(0, 0, image.width, image.height)
    pixels.data.set(
      normalizeReceiptPixels(pixels.data, image.width, image.height),
    )
    context.putImageData(pixels, 0, 0)
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    phase = 2
    const second = await worker.recognize(image, {}, { text: true, tsv: true })
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    return selectReceiptRead([first.data, second.data])
  }
  timer = setTimeout(() => {
    cancelled = true
    worker?.terminate()
    rejectStop(
      new Error(
        'This scan took too long. Try a clearer, cropped photo or add items manually.',
      ),
    )
  }, 120000)
  try {
    return await Promise.race([work(), stopped])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    await worker?.terminate()
  }
}
