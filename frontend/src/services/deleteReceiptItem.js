export async function deleteReceiptItem(api, url) {
  // The existing backend has a foreign key from claims to items, without a delete cascade.
  // Remove those claims through its public API before deleting the receipt line.
  const { data: existing } = await api.get(`${url}/claims`)
  const removed = []
  try {
    for (const claim of existing) {
      await api.delete(`${url}/claims/${claim.participantId}`)
      removed.push(claim)
    }
    await api.delete(url)
  } catch (cause) {
    const restored = await Promise.allSettled(
      removed.map((claim) =>
        api.post(`${url}/claims`, { participantId: claim.participantId }),
      ),
    )
    if (restored.some((result) => result.status === 'rejected'))
      cause.userMessage =
        'We couldn’t delete the item. Some selections may have changed; refresh the bill before trying again.'
    throw cause
  }
}
