import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteReceiptItem } from '../src/services/deleteReceiptItem.js'

function stub(failDeleteAt, failRestore = false) {
  const calls = []
  return {
    calls,
    api: {
      get: async (url) => {
        calls.push(['get', url])
        return { data: [{ participantId: 1 }, { participantId: 2 }] }
      },
      delete: async (url) => {
        calls.push(['delete', url])
        if (url === failDeleteAt) throw new Error('Failed request')
      },
      post: async (url, body) => {
        calls.push(['post', url, body])
        if (failRestore) throw new Error('Failed restore')
      },
    },
  }
}
test('claimed receipt deletion removes claims before the receipt line', async () => {
  const { api, calls } = stub()
  await deleteReceiptItem(api, '/item')
  assert.deepEqual(calls, [
    ['get', '/item/claims'],
    ['delete', '/item/claims/1'],
    ['delete', '/item/claims/2'],
    ['delete', '/item'],
  ])
})
test('a failed item deletion restores previously removed claims', async () => {
  const { api, calls } = stub('/item')
  await assert.rejects(deleteReceiptItem(api, '/item'), /Failed request/)
  assert.deepEqual(
    calls.filter((call) => call[0] === 'post'),
    [
      ['post', '/item/claims', { participantId: 1 }],
      ['post', '/item/claims', { participantId: 2 }],
    ],
  )
})
test('a partial unclaim failure restores only the successfully removed claim', async () => {
  const { api, calls } = stub('/item/claims/2')
  await assert.rejects(deleteReceiptItem(api, '/item'), /Failed request/)
  assert.deepEqual(
    calls.filter((call) => call[0] === 'post'),
    [['post', '/item/claims', { participantId: 1 }]],
  )
  assert.equal(
    calls.some((call) => call[0] === 'delete' && call[1] === '/item'),
    false,
  )
})
test('failed restoration reports that selections may have changed', async () => {
  const { api } = stub('/item', true)
  await assert.rejects(deleteReceiptItem(api, '/item'), (cause) =>
    cause.userMessage.includes('Some selections may have changed'),
  )
})
