export async function deleteReceiptItem(api, url, options) {
  // Claims and the item are deleted atomically by the host-only server endpoint.
  // The client must never unclaim food on another participant's behalf.
  return api.delete(url, options)
}
