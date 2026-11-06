import test from 'node:test'
import assert from 'node:assert/strict'
import { createParticipantSession } from '../src/domain/participantSession.js'

function storage() {
  const data = new Map()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  }
}
test('Sally and Tom keep separate identities in the same bill after refresh and reload', () => {
  const sallyStorage = storage(),
    tomStorage = storage()
  const sally = { id: 11, name: 'Sally' },
    tom = { id: 22, name: 'Tom' }
  const sallyTab = createParticipantSession(() => sallyStorage)
  const tomTab = createParticipantSession(() => tomStorage)
  sallyTab.remember('8FF5Y7', sally)
  tomTab.remember('8FF5Y7', tom)
  assert.deepEqual(sallyTab.read('8FF5Y7'), sally)
  assert.deepEqual(tomTab.read('8FF5Y7'), tom)
  assert.deepEqual(
    createParticipantSession(() => sallyStorage).read('8ff5y7'),
    sally,
  )
  assert.deepEqual(
    createParticipantSession(() => tomStorage).read('8FF5Y7'),
    tom,
  )
})
test('a new share-link tab has no identity and ignoring legacy shared pointers prevents a switch', () => {
  const tabStorage = storage()
  tabStorage.setItem(
    'splitbite-person:8FF5Y7',
    JSON.stringify({ id: 22, name: 'Tom' }),
  )
  const tab = createParticipantSession(() => tabStorage)
  assert.equal(tab.read('8FF5Y7'), null)
})
test('different bills and demo identities are independent within a tab', () => {
  const tab = createParticipantSession(() => storageForTab)
  const storageForTab = storage()
  tab.remember('8FF5Y7', { id: 1, name: 'Sally' })
  tab.remember('H6K8L2', { id: 2, name: 'Tom' })
  tab.remember('demo', { id: 4, name: 'Demo Tom' })
  assert.equal(tab.read('8FF5Y7').name, 'Sally')
  assert.equal(tab.read('H6K8L2').name, 'Tom')
  assert.equal(tab.read('demo').name, 'Demo Tom')
})
test('malformed saved identities are not accepted as the current person', () => {
  const tabStorage = storage(),
    tab = createParticipantSession(() => tabStorage)
  for (const value of [
    'bad json',
    '{}',
    '{"id":1}',
    '{"id":-1,"name":"Sally"}',
  ]) {
    tabStorage.setItem('splitbite-tab-person:8FF5Y7', value)
    assert.equal(tab.read('8FF5Y7'), null)
  }
  assert.throws(() => tab.remember('8FF5Y7', { id: 1, name: '' }))
})
test('blocked browser storage falls back to memory isolated to each tab', () => {
  const blocked = () => {
    throw new Error('Storage blocked')
  }
  const sally = createParticipantSession(blocked),
    tom = createParticipantSession(blocked)
  sally.remember('8FF5Y7', { id: 1, name: 'Sally' })
  tom.remember('8FF5Y7', { id: 2, name: 'Tom' })
  assert.equal(sally.read('8FF5Y7').name, 'Sally')
  assert.equal(tom.read('8FF5Y7').name, 'Tom')
})
test('forgetting a removed person clears storage and memory only for their bill', () => {
  const data = storage(),
    session = createParticipantSession(() => data)
  session.remember('ABC123', { id: 1, name: 'Sally' })
  session.remember('DEF456', { id: 2, name: 'Tom' })
  session.forget('abc123')
  assert.equal(session.read('ABC123'), null)
  assert.equal(createParticipantSession(() => data).read('ABC123'), null)
  assert.equal(session.read('DEF456').name, 'Tom')
  session.remember('ABC123', { id: 3, name: 'Sally' })
  assert.equal(session.read('ABC123').id, 3)
})
test('revoked credentials stay forgotten even when browser storage cannot be cleared', () => {
  const data = storage(),
    session = createParticipantSession(() => data)
  session.remember('ABC123', { id: 1, name: 'Sally' })
  data.removeItem = () => {
    throw new Error('Storage read only')
  }
  session.forget('ABC123')
  assert.equal(session.read('ABC123'), null)
})
