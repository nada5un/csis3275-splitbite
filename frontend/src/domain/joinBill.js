export const SAMPLE_SHARE_CODE = 'A7K92B'
import { isAccessToken } from './billAccess.js'

export function normalizeShareCode(value) {
  return String(value ?? '')
    .replace(/\s/g, '')
    .toUpperCase()
}

export function isShareCode(value) {
  return /^[A-Z0-9]{6}$/.test(value)
}

// A public name/ID is not proof of identity. Verify the private participant key.
export async function verifyParticipant(api, url, remembered, { signal } = {}) {
  if (!isAccessToken(remembered?.participantToken)) return null
  try {
    const { data } = await api.get(`${url}/participants/me`, {
      signal,
      headers: { 'X-Participant-Token': remembered.participantToken },
    })
    return data.id === remembered.id && data.name === remembered.name
      ? { ...data, participantToken: remembered.participantToken }
      : null
  } catch (error) {
    if ([401, 403, 404].includes(error.response?.status)) return null
    throw error
  }
}

export async function joinExistingBill(
  api,
  shareCode,
  name,
  { remembered, signal, hostToken } = {},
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
    const participant = await verifyParticipant(api, url, remembered, {
      signal,
    })
    if (participant) return { bill, participant }
  }
  const { data: participant } = await api.post(
    `${url}/participants`,
    { name: cleanName },
    {
      signal,
      ...(isAccessToken(hostToken)
        ? { headers: { 'X-Host-Token': hostToken } }
        : {}),
    },
  )
  return { bill, participant }
}
