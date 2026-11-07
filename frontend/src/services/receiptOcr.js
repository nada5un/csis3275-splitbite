import {
  receiptPriceRegions,
  receiptSubtotalRegions,
  replaceReceiptPrice,
  selectReceiptRead,
} from '../domain/receipt.js'
import { normalizeReceiptPixels } from '../domain/receiptImage.js'
import {
  needsReceiptDetail,
  receiptDetailRegion,
} from '../domain/receiptDetail.js'

import { receiptFileError, receiptPhotoSize } from './receiptPhotoInput.js'
export {
  MAX_RECEIPT_BYTES,
  receiptFileError,
} from './receiptPhotoInput.js'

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
    const size = receiptPhotoSize(image.naturalWidth, image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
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
  { signal, onProgress = () => {}, adjustedPhoto = false } = {},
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
    const base = new URL(
      `${import.meta.env.BASE_URL}ocr/`,
      location.origin,
    ).href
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
              ? phase === 3
                ? 'Re-reading the product table close-up…'
                : `Reading names and prices (${phase}/2)…`
              : 'Loading the receipt reader…',
          progress:
            status === 'recognizing text'
              ? Math.min(99, Math.round((phase - 1) * 35 + progress * 35))
              : 0,
        }),
    })
    if (cancelled) {
      await worker.terminate()
      throw new DOMException('Cancelled', 'AbortError')
    }
    await worker.setParameters({
      preserve_interword_spaces: '1',
      tessedit_pageseg_mode: adjustedPhoto ? PSM.SINGLE_BLOCK : PSM.AUTO,
    })
    phase = 1
    const first = await worker.recognize(
      image,
      {},
      { text: true, tsv: true },
    )
    async function checkPrices(
      data,
      source = image,
      checkSubtotal = false,
    ) {
      const regions = checkSubtotal
        ? receiptSubtotalRegions(data.tsv)
        : receiptPriceRegions(data.tsv)
      if (!regions.length) return data
      onProgress({
        label: checkSubtotal
          ? 'Checking the printed subtotal close-up…'
          : 'Checking decimal points in price close-ups…',
        progress: Math.min(95, phase * 35),
      })
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '$0123456789.,()',
      })
      try {
        for (const region of regions) {
          if (cancelled) throw new DOMException('Cancelled', 'AbortError')
          const pad = Math.max(8, Math.round(region.height * 0.25))
          const x = Math.max(0, region.x - pad),
            y = Math.max(0, region.y - pad)
          const width = Math.min(source.width - x, region.width + pad * 2),
            height = Math.min(source.height - y, region.height + pad * 2)
          if (width <= 0 || height <= 0) continue
          const crop = document.createElement('canvas')
          const zoom = checkSubtotal ? 3 : 2
          crop.width = width * zoom
          crop.height = height * zoom
          crop
            .getContext('2d')
            .drawImage(
              source,
              x,
              y,
              width,
              height,
              0,
              0,
              crop.width,
              crop.height,
            )
          try {
            const result = await worker.recognize(crop)
            data = replaceReceiptPrice(
              data,
              region,
              result.data.text,
              result.data.confidence,
            )
          } finally {
            crop.width = crop.height = 1
          }
        }
      } finally {
        await worker.setParameters({ tessedit_char_whitelist: '' })
      }
      return data
    }
    first.data = await checkPrices(first.data)
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    const initial = selectReceiptRead([first.data])
    const sum = initial.items.reduce(
      (total, row) =>
        total + Math.round(Number(row.price) * 100) * row.quantity,
      0,
    )
    if (
      initial.items.length &&
      initial.tax &&
      !initial.tax.needsReview &&
      initial.receiptSubtotal !== null &&
      sum === initial.receiptSubtotal &&
      !needsReceiptDetail(initial)
    )
      return initial
    onProgress({
      label: 'Checking a second read with the lighting balanced…',
      progress: 35,
    })
    const context = image.getContext('2d', { willReadFrequently: true })
    {
      const pixels = context.getImageData(0, 0, image.width, image.height)
      pixels.data.set(
        normalizeReceiptPixels(pixels.data, image.width, image.height),
      )
      context.putImageData(pixels, 0, 0)
    }
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    phase = 2
    const second = await worker.recognize(
      image,
      {},
      { text: true, tsv: true },
    )
    second.data = await checkPrices(second.data)
    if (cancelled) throw new DOMException('Cancelled', 'AbortError')
    const scans = [first.data, second.data]
    const combined = selectReceiptRead(scans)
    if (!needsReceiptDetail(combined)) return combined
    const region = receiptDetailRegion(scans, image.width, image.height)
    if (!region) return combined
    onProgress({
      label:
        'Some product details need another look. Enlarging the receipt table…',
      progress: 70,
    })
    const detail = document.createElement('canvas')
    try {
      detail.width = Math.max(1, Math.floor(region.width * region.scale))
      detail.height = Math.max(1, Math.floor(region.height * region.scale))
      const detailContext = detail.getContext('2d')
      detailContext.imageSmoothingQuality = 'high'
      detailContext.drawImage(
        image,
        region.x,
        region.y,
        region.width,
        region.height,
        0,
        0,
        detail.width,
        detail.height,
      )
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      })
      phase = 3
      const third = await worker.recognize(
        detail,
        {},
        { text: true, tsv: true },
      )
      third.data = await checkPrices(third.data, detail)
      third.data.groceryTaxContext = region.groceryTaxContext
      if (cancelled) throw new DOMException('Cancelled', 'AbortError')
      const detailRead = selectReceiptRead([...scans, third.data])
      if (
        detailRead.items.reduce(
          (total, row) =>
            total + Math.round(Number(row.price) * 100) * row.quantity,
          0,
        ) !== detailRead.receiptSubtotal
      ) {
        second.data = await checkPrices(second.data, image, true)
        scans[1] = second.data
      }
      if (cancelled) throw new DOMException('Cancelled', 'AbortError')
      return selectReceiptRead([...scans, third.data])
    } finally {
      detail.width = detail.height = 1
    }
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
