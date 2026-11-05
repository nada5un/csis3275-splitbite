import { shallowRef } from 'vue'
import { createParticipantSession } from '../domain/participantSession.js'
const memory = new Map()
export function readSaved(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? memory.get(key) ?? fallback
  } catch {
    return memory.get(key) ?? fallback
  }
}
export function save(key, value) {
  memory.set(key, value)
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Keep this session usable when browser storage is unavailable. */
  }
}
export const activeParticipant = shallowRef(null)
const participants = createParticipantSession()
export function readParticipant(code) {
  return participants.read(code)
}
export function rememberParticipant(code, participant) {
  participants.remember(code, participant)
  activeParticipant.value = participant
}
