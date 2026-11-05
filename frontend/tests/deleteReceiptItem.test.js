import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteReceiptItem } from '../src/services/deleteReceiptItem.js'

test('item deletion sends one host-authorized request without impersonating claimants', async () => {
  const calls = []
  const options = { headers: { 'X-Host-Token': 'private-host-key' } }
  await deleteReceiptItem(
    { delete: async (...args) => calls.push(args) },
    '/item',
    options,
  )
  assert.deepEqual(calls, [['/item', options]])
})
test('server deletion failure is returned without separate claim writes or recovery requests', async () => {
  const failure = new Error('Forbidden')
  let requests = 0
  await assert.rejects(
    deleteReceiptItem(
      {
        delete: async () => {
          requests++
          throw failure
        },
      },
      '/item',
    ),
    (cause) => cause === failure,
  )
  assert.equal(requests, 1)
})
