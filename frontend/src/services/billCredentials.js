import { readHostToken, readParticipant } from '../state/session.js'

export const hostOptions = (code) => ({
  headers: { 'X-Host-Token': readHostToken(code) || '' },
})
export const participantOptions = (code, person = readParticipant(code)) => ({
  headers: { 'X-Participant-Token': person?.participantToken || '' },
})
