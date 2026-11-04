import { copyFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const dest = new URL('../public/ocr/runtime/', import.meta.url)
await mkdir(dest, { recursive: true })
await copyFile(
  require.resolve('tesseract.js/dist/worker.min.js'),
  new URL('worker.min.js', dest),
)
const core = dirname(require.resolve('tesseract.js-core/package.json'))
// OEM.LSTM_ONLY selects one of these variants for the current browser.
for (const variant of ['', '-simd', '-relaxedsimd']) {
  const file = `tesseract-core${variant}-lstm.wasm.js`
  await copyFile(resolve(core, file), new URL(file, dest))
}
await copyFile(
  require.resolve('tesseract.js/LICENSE.md'),
  new URL('Tesseract-LICENSE.txt', dest),
)
await copyFile(resolve(core, 'LICENSE'), new URL('Core-LICENSE.txt', dest))
console.log('Local OCR runtime ready')
