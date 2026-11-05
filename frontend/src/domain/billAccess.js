export const isAccessToken = (token) =>
  typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)

export function createHostSession(storage = () => sessionStorage) {
  const memory = new Map()
  const keyFor = (code) => `splitbite-tab-host:${String(code).toUpperCase()}`
  return {
    read(code) {
      const key = keyFor(code)
      try {
        const token = storage().getItem(key) ?? memory.get(key)
        return isAccessToken(token) ? token : null
      } catch {
        return memory.get(key) ?? null
      }
    },
    remember(code, token) {
      if (!isAccessToken(token)) throw new Error('Invalid host access key')
      const key = keyFor(code)
      memory.set(key, token)
      try {
        storage().setItem(key, token)
      } catch {
        /* Keep this tab usable. */
      }
    },
  }
}

export function hostTokenFromHash(hash) {
  const token = new URLSearchParams(String(hash).replace(/^#/, '')).get('host')
  return isAccessToken(token) ? token : null
}

export function privateHostLink(origin, base, code, token) {
  if (!isAccessToken(token)) throw new Error('Host access is missing')
  return new URL(
    `${base}bill/${encodeURIComponent(code)}/items#host=${token}`,
    origin,
  ).href
}
