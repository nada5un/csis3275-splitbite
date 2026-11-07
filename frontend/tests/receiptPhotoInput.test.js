import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isHeicPhoto,
  receiptFileError,
  receiptPhotoSize,
  prepareReceiptPhoto,
} from '../src/services/receiptPhotoInput.js'

test('camera photos accept HEIC/HEIF MIME variants and missing camera MIME types', () => {
  for (const file of [
    { name: 'IMG_3923.HEIC', type: 'image/heic' },
    { name: 'capture', type: 'image/heif' },
    { name: 'capture', type: 'image/heic-sequence' },
    { name: 'IMG_3923.HEIC', type: '' },
    { name: 'IMG_3923.heif', type: 'application/octet-stream' },
    { name: 'capture.jpeg', type: '' },
    { name: 'capture', type: 'image/jpeg' },
  ])
    assert.equal(receiptFileError({ ...file, size: 1100000 }), '')
  assert.equal(isHeicPhoto({ name: 'IMG_3923.HEIC', type: '' }), true)
  for (const file of [
    { name: 'receipt.pdf', type: 'application/pdf' },
    { name: 'receipt.svg', type: 'image/svg+xml' },
    { name: 'unknown', type: '' },
  ])
    assert.ok(receiptFileError({ ...file, size: 1000 }))
  assert.ok(
    receiptFileError({ name: 'photo.heic', size: 13 * 1024 * 1024 }),
  )
})

test('12MP and 48MP iPhone photos fit the mobile OCR pixel budget without stretching or upscaling', () => {
  for (const [w, h] of [
    [4032, 3024],
    [3024, 4032],
    [8064, 6048],
    [500, 10000],
    [320, 640],
  ]) {
    const size = receiptPhotoSize(w, h)
    assert.ok(size.width * size.height <= 3600000)
    assert.ok(Math.max(size.width, size.height) <= 2800)
    assert.ok(size.width <= w && size.height <= h)
    assert.ok(Math.abs(size.width / size.height - w / h) < 0.01)
  }
  assert.deepEqual(receiptPhotoSize(320, 640), { width: 320, height: 640 })
  for (const dims of [
    [0, 100],
    [NaN, 10],
    [10000, 10000],
  ])
    assert.throws(() => receiptPhotoSize(...dims))
})

test('a small decoded JPEG keeps its original bytes instead of being recompressed', async () => {
  const previousImage = globalThis.Image
  try {
    globalThis.Image = class {
      naturalWidth = 768
      naturalHeight = 1024
      async decode() {}
    }
    const photo = new Blob(['original encoded photo'], {
      type: 'image/jpeg',
    })
    Object.defineProperty(photo, 'name', { value: 'camera-export.jpg' })
    assert.equal(await prepareReceiptPhoto(photo), photo)
  } finally {
    if (previousImage === undefined) delete globalThis.Image
    else globalThis.Image = previousImage
  }
})
