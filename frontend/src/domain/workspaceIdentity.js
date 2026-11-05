import { isAccessToken } from './billAccess.js'
import { verifyParticipant } from './joinBill.js'

export async function resolveWorkspaceIdentity(
  api,
  url,
  remembered,
  hostToken,
) {
  const hostHeaders = {
    'X-Host-Token': isAccessToken(hostToken) ? hostToken : '',
  }
  const [access, personal] = await Promise.all([
    api.get(`${url}/access`, { headers: hostHeaders }),
    verifyParticipant(api, url, remembered),
  ])
  if (access.data.host !== true) return { canEdit: false, identity: personal }
  let owner = access.data.participant
  if (!owner && personal) {
    // Older host links need the original participant proof once. A public name
    // must never be used to take over an existing person's selections.
    owner = (
      await api.post(
        `${url}/host-participant`,
        { participantId: personal.id },
        {
          headers: {
            ...hostHeaders,
            'X-Participant-Token': personal.participantToken,
          },
        },
      )
    ).data
  }
  return {
    canEdit: true,
    identity: owner ? { ...owner, participantToken: hostToken } : personal,
  }
}
