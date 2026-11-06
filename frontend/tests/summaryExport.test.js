import test from 'node:test'
import assert from 'node:assert/strict'
import { amountToCopy, copyPng } from '../src/services/summaryExport.js'

test('amount copying produces just a decimal for payment fields, including zero', () => {
  assert.equal(amountToCopy(28.96), '28.96')
  assert.equal(amountToCopy(0), '0.00')
  assert.equal(amountToCopy(1000.5), '1000.50')
  for (const invalid of [-1, NaN, Infinity])
    assert.throws(() => amountToCopy(invalid))
})
test('image clipboard write starts during the click and contains the eventual PNG only', async () => {
  let finish, written
  const pending = new Promise((resolve) => {
    finish = resolve
  })
  class Item {
    constructor(data) {
      this.data = data
    }
  }
  const copying = copyPng(
    () => pending,
    {
      write: (items) => {
        written = items
        return Promise.resolve()
      },
    },
    Item,
  )
  assert.equal(written.length, 1)
  assert.deepEqual(Object.keys(written[0].data), ['image/png'])
  const blob = new Blob(['png'], { type: 'image/png' })
  finish(blob)
  assert.equal(await written[0].data['image/png'], blob)
  await copying
})
test('clipboard refusal is reported and rendering failure does not become an unhandled rejection', async () => {
  const refused = new Error('Not allowed')
  class Item {
    constructor(data) {
      this.data = data
    }
  }
  await assert.rejects(
    copyPng(
      () => Promise.reject(new Error('Rendering failed')),
      { write: () => Promise.reject(refused) },
      Item,
    ),
    (cause) => cause === refused,
  )
})
