import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createHostSession,
  hostTokenFromHash,
  privateHostLink,
} from '../src/domain/billAccess.js'
import { createParticipantSession } from '../src/domain/participantSession.js'

function storage() {
  const entries = new Map()
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  }
}
const HOST = 'H'.repeat(43),
  GUEST = 'G'.repeat(43)
test('host editing access survives a tab reload but is not shared with another guest tab or bill', () => {
  const hostStorage = storage(),
    guestStorage = storage()
  createHostSession(() => hostStorage).remember('ABC123', HOST)
  assert.equal(createHostSession(() => hostStorage).read('abc123'), HOST)
  assert.equal(createHostSession(() => guestStorage).read('ABC123'), null)
  assert.equal(createHostSession(() => hostStorage).read('OTHER1'), null)
})
test('participant storage preserves a valid private key without storing host access', () => {
  const tabStorage = storage(),
    session = createParticipantSession(() => tabStorage)
  session.remember('ABC123', {
    id: 1,
    name: 'Sally',
    participantToken: GUEST,
    hostToken: HOST,
  })
  assert.deepEqual(createParticipantSession(() => tabStorage).read('ABC123'), {
    id: 1,
    name: 'Sally',
    participantToken: GUEST,
  })
  assert.equal(createHostSession(() => tabStorage).read('ABC123'), null)
})
test('private host recovery uses a fragment and malformed access links are rejected', () => {
  const link = new URL(
    privateHostLink('https://splitbite.example', '/app/', 'ABC123', HOST),
  )
  assert.equal(link.pathname, '/app/bill/ABC123/items')
  assert.equal(link.search, '')
  assert.equal(hostTokenFromHash(link.hash), HOST)
  assert.equal(hostTokenFromHash('#host=short'), null)
  assert.equal(hostTokenFromHash('#participant=' + GUEST), null)
  assert.throws(() =>
    privateHostLink('https://splitbite.example', '/', 'ABC123', 'bad'),
  )
})
test('blocked host storage keeps access only in the current tab memory', () => {
  const blocked = () => {
    throw new Error('Blocked')
  }
  const tab = createHostSession(blocked)
  tab.remember('ABC123', HOST)
  assert.equal(tab.read('ABC123'), HOST)
  assert.equal(createHostSession(blocked).read('ABC123'), null)
})
