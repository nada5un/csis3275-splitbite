import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveWorkspaceIdentity } from '../src/domain/workspaceIdentity.js'
const HOST = 'H'.repeat(43),
  GUEST = 'G'.repeat(43)
const sally = { id: 1, name: 'Sally', billId: 10 }
function api({ host = true, owner, personal } = {}) {
  const calls = []
  return {
    calls,
    get: async (url, options) => {
      calls.push(['GET', url, options])
      return {
        data: url.endsWith('/access') ? { host, participant: owner } : personal,
      }
    },
    post: async (url, body, options) => {
      calls.push(['POST', url, body, options])
      return { data: sally }
    },
  }
}
test('a reopened private host link restores the existing name and ID without another join', async () => {
  const server = api({ owner: sally })
  const result = await resolveWorkspaceIdentity(
    server,
    '/bills/ABC123',
    null,
    HOST,
  )
  assert.deepEqual(result, {
    canEdit: true,
    identity: { ...sally, participantToken: HOST },
  })
  assert.equal(server.calls.length, 1)
})
test('an unnamed host still registers a name once rather than impersonating any participant', async () => {
  const server = api()
  const result = await resolveWorkspaceIdentity(
    server,
    '/bills/ABC123',
    null,
    HOST,
  )
  assert.equal(result.canEdit, true)
  assert.equal(result.identity, null)
  assert.equal(
    server.calls.some((call) => call[0] === 'POST'),
    false,
  )
})
test('an older original host tab links the existing participant using both keys, preserving its ID', async () => {
  const server = api({ personal: sally })
  const result = await resolveWorkspaceIdentity(
    server,
    '/bills/ABC123',
    { ...sally, participantToken: GUEST },
    HOST,
  )
  assert.equal(result.identity.id, sally.id)
  const binding = server.calls.find((call) => call[0] === 'POST')
  assert.equal(binding[1], '/bills/ABC123/host-participant')
  assert.deepEqual(binding[2], { participantId: sally.id })
  assert.deepEqual(binding[3].headers, {
    'X-Host-Token': HOST,
    'X-Participant-Token': GUEST,
  })
})
test('guest access retains its own identity and ignores a host profile without verified host access', async () => {
  const tom = { id: 2, name: 'Tom' }
  const server = api({ host: false, owner: sally, personal: tom })
  const result = await resolveWorkspaceIdentity(
    server,
    '/bills/ABC123',
    { ...tom, participantToken: GUEST },
    null,
  )
  assert.deepEqual(result, {
    canEdit: false,
    identity: { ...tom, participantToken: GUEST },
  })
  assert.equal(
    server.calls.some((call) => call[0] === 'POST'),
    false,
  )
})
test('a legacy host link verification failure never falls back to selecting a person by name', async () => {
  const server = api({ personal: sally })
  server.post = async () => {
    throw new Error('Forbidden')
  }
  await assert.rejects(
    resolveWorkspaceIdentity(
      server,
      '/bills/ABC123',
      { ...sally, participantToken: GUEST },
      HOST,
    ),
    /Forbidden/,
  )
})
