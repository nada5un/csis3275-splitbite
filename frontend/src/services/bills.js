import axios from 'axios'
import { joinExistingBill, normalizeShareCode } from '../domain/joinBill.js'
import { readSaved } from '../state/session.js'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})

export async function createBill(name) {
  const { data } = await api.post('/bills', { name: name.trim() })
  return data
}

export async function joinBill(shareCode, name, { signal } = {}) {
  const code = normalizeShareCode(shareCode)
  return joinExistingBill(api, code, name, {
    remembered: readSaved(`splitbite-person:${code}`),
    signal,
  })
}

export function billErrorMessage(error) {
  if (error.userMessage) return error.userMessage
  if (error.response?.status === 404)
    return 'We couldn’t find that bill. Check the six-character code and try again.'
  if (error.response?.status === 400) return 'Check your details and try again.'
  if (!error.response)
    return 'We couldn’t reach SplitBite. Please check your connection and make sure the server is running.'
  return 'Something went wrong. Please try again in a moment.'
}
