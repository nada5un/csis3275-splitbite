// The local sample mirrors server removal without changing receipt rows or
// charges. Keep IDs monotonic so a removed demo identity cannot reappear later.
export function withoutParticipant(data, participantId, hostId) {
  if (participantId === hostId) throw new Error('The host cannot be removed.')
  if (!data.participants.some((person) => person.id === participantId))
    throw new Error('Participant not found.')
  return {
    ...data,
    participants: data.participants.filter(
      (person) => person.id !== participantId,
    ),
    nextParticipantId: Math.max(
      data.nextParticipantId || 0,
      ...data.participants.map((person) => person.id + 1),
    ),
    claims: Object.fromEntries(
      Object.entries(data.claims).map(([id, claims]) => [
        id,
        claims.filter((claim) => claim.participantId !== participantId),
      ]),
    ),
  }
}
