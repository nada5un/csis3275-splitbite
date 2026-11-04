import { shallowRef } from 'vue'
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
export function rememberParticipant(code, participant) {
  save(`splitbite-person:${code}`, participant)
  activeParticipant.value = participant
}
