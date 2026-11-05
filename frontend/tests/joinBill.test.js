import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isShareCode,
  joinExistingBill,
  normalizeShareCode,
} from '../src/domain/joinBill.js'

const TOKEN = 'T'.repeat(43)
function server({ rememberedPeople = [], getError, postError, meError } = {}) {
  const calls = []
  const bill = { id: 10, shareCode: '8FF5Y7', name: 'Tsuki sushi Bar' }
  const participant = {
    id: 20,
    name: 'Tom',
    billId: 10,
    participantToken: 'P'.repeat(43),
  }
  const api = {
    get: async (url, options) => {
      calls.push({ method: 'GET', url, options })
      if (getError) throw getError
      if (url.endsWith('/me') && meError) throw meError
      return { data: url.endsWith('/me') ? rememberedPeople[0] : bill }
    },
    post: async (url, body, options) => {
      calls.push({ method: 'POST', url, body, options })
      if (postError) throw postError
      return { data: participant }
    },
  }
  return { api, calls, bill, participant }
}

test('share codes accept lowercase and copied spacing but reject extra characters', () => {
  assert.equal(normalizeShareCode(' 8f f5y7\n'), '8FF5Y7')
  assert.equal(isShareCode(normalizeShareCode(' 8f f5y7 ')), true)
  assert.equal(isShareCode(normalizeShareCode('8FF5Y7X')), false)
  assert.equal(isShareCode('8FF-Y7'), false)
})
test('a join looks up the actual bill, then posts a trimmed name to that bill', async () => {
  const { api, calls, bill, participant } = server()
  const result = await joinExistingBill(api, '8f f5y7', ' Tom ')
  assert.equal(result.bill, bill)
  assert.equal(result.participant, participant)
  assert.deepEqual(
    calls.map((call) => [call.method, call.url, call.body]),
    [
      ['GET', '/bills/8FF5Y7', undefined],
      ['POST', '/bills/8FF5Y7/participants', { name: 'Tom' }],
    ],
  )
})
test('invalid codes and blank names never reach the server', async () => {
  const { api, calls } = server()
  await assert.rejects(
    joinExistingBill(api, 'BAD', 'Tom'),
    /Invalid join details/,
  )
  await assert.rejects(
    joinExistingBill(api, '8FF5Y7', '   '),
    /Invalid join details/,
  )
  assert.equal(calls.length, 0)
})
test('an unknown bill never creates a participant', async () => {
  const failure = Object.assign(new Error('Not found'), {
    response: { status: 404 },
  })
  const { api, calls } = server({ getError: failure })
  await assert.rejects(
    joinExistingBill(api, '8FF5Y7', 'Tom'),
    (error) => error === failure,
  )
  assert.equal(
    calls.some((call) => call.method === 'POST'),
    false,
  )
})
test('a remembered participant is confirmed by the server and reused', async () => {
  const existing = { id: 20, name: 'Tom', participantToken: TOKEN }
  const { api, calls } = server({ rememberedPeople: [existing] })
  const result = await joinExistingBill(api, '8FF5Y7', 'Tom', {
    remembered: existing,
  })
  assert.deepEqual(result.participant, existing)
  assert.equal(
    calls.some((call) => call.method === 'POST'),
    false,
  )
  assert.equal(calls[1].url, '/bills/8FF5Y7/participants/me')
})
test('a stale ID cannot reuse somebody else with the same name', async () => {
  const { api, calls, participant } = server({
    rememberedPeople: [{ id: 99, name: 'Tom' }],
  })
  const result = await joinExistingBill(api, '8FF5Y7', 'Tom', {
    remembered: { id: 20, name: 'Tom', participantToken: TOKEN },
  })
  assert.equal(result.participant, participant)
  assert.equal(calls.filter((call) => call.method === 'POST').length, 1)
})
test('request cancellation is forwarded to both lookup and participant creation', async () => {
  const { api, calls } = server()
  const controller = new AbortController()
  await joinExistingBill(api, '8FF5Y7', 'Tom', { signal: controller.signal })
  assert.ok(calls.every((call) => call.options.signal === controller.signal))
})
test('a failed participant registration is not reported as a successful join', async () => {
  const failure = new Error('Server unavailable')
  const { api } = server({ postError: failure })
  await assert.rejects(
    joinExistingBill(api, '8FF5Y7', 'Tom'),
    (error) => error === failure,
  )
})

test('a public remembered name and ID without a key cannot reuse a participant', async () => {
  const { api, calls } = server({ rememberedPeople: [{ id: 20, name: 'Tom' }] })
  await joinExistingBill(api, '8FF5Y7', 'Tom', {
    remembered: { id: 20, name: 'Tom' },
  })
  assert.equal(
    calls.some((call) => call.url.endsWith('/me')),
    false,
  )
  assert.equal(calls.filter((call) => call.method === 'POST').length, 1)
})
test('an expired key creates a fresh identity while a verification outage does not create duplicates', async () => {
  const remembered = { id: 20, name: 'Tom', participantToken: TOKEN }
  const expired = server({ meError: { response: { status: 403 } } })
  await joinExistingBill(expired.api, '8FF5Y7', 'Tom', { remembered })
  assert.equal(expired.calls.filter((call) => call.method === 'POST').length, 1)
  assert.equal(expired.calls[1].options.headers['X-Participant-Token'], TOKEN)
  const unavailable = server({ meError: new Error('Offline') })
  await assert.rejects(
    joinExistingBill(unavailable.api, '8FF5Y7', 'Tom', { remembered }),
    /Offline/,
  )
  assert.equal(
    unavailable.calls.some((call) => call.method === 'POST'),
    false,
  )
})
