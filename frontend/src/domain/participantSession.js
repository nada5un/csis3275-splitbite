// Bill data can be shared across tabs; the person operating each tab cannot.
// Do not migrate the old localStorage pointer: another tab may have overwritten
// it already, so it is not evidence of this tab's participant identity.
import { isAccessToken } from './billAccess.js'

export function createParticipantSession(storage = () => sessionStorage) {
  const memory = new Map()
  const forgotten = new Set()
  const keyFor = (code) => `splitbite-tab-person:${String(code).toUpperCase()}`
  const valid = (person) =>
    person &&
    Number.isSafeInteger(person.id) &&
    person.id > 0 &&
    typeof person.name === 'string' &&
    person.name.trim().length > 0
  return {
    read(code) {
      const key = keyFor(code)
      if (forgotten.has(key)) return null
      try {
        const person = JSON.parse(storage().getItem(key)) ?? memory.get(key)
        return valid(person) ? person : null
      } catch {
        return memory.get(key) ?? null
      }
    },
    remember(code, person) {
      if (!valid(person)) throw new Error('Invalid participant identity')
      const key = keyFor(code)
      forgotten.delete(key)
      const identity = { id: person.id, name: person.name }
      if (isAccessToken(person.participantToken))
        identity.participantToken = person.participantToken
      memory.set(key, identity)
      try {
        storage().setItem(key, JSON.stringify(identity))
      } catch {
        // A tab can still operate until reload if browser storage is blocked.
      }
    },
    forget(code) {
      const key = keyFor(code)
      memory.delete(key)
      forgotten.add(key)
      try {
        storage().removeItem(key)
      } catch {
        /* Server-side removal has already revoked this key. */
      }
    },
  }
}
