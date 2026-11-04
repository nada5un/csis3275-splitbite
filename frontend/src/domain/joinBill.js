export const SAMPLE_SHARE_CODE = 'A7K92B'

export function normalizeShareCode(value) {
  return String(value ?? '')
    .replace(/\s/g, '')
    .toUpperCase()
}

export function isShareCode(value) {
  return /^[A-Z0-9]{6}$/.test(value)
}

// A remembered ID is reused only after the server confirms it belongs to this bill.
export async function joinExistingBill(
  api,
  shareCode,
  name,
  { remembered, signal } = {},
) {
  const code = normalizeShareCode(shareCode)
  const cleanName = name.trim()
  if (!isShareCode(code) || !cleanName) {
    const error = new Error('Invalid join details')
    error.userMessage = 'Enter a six-character share code and your name.'
    throw error
  }
  const url = `/bills/${encodeURIComponent(code)}`
  const { data: bill } = await api.get(url, { signal })
  if (remembered?.name === cleanName) {
    const { data: people } = await api.get(`${url}/participants`, { signal })
    const participant = people.find(
      (person) => person.id === remembered.id && person.name === cleanName,
    )
    if (participant) return { bill, participant }
  }
  const { data: participant } = await api.post(
    `${url}/participants`,
    { name: cleanName },
    { signal },
  )
  return { bill, participant }
}
