import axios from 'axios'
import { SAMPLE_SHARE_CODE } from '../domain/joinBill.js'
import { resolveWorkspaceIdentity } from '../domain/workspaceIdentity.js'
import { deleteReceiptItem } from './deleteReceiptItem.js'
import { withoutParticipant } from '../domain/removeParticipant.js'
import { cents, summarize } from '../domain/money'
import {
  readSaved,
  readParticipant,
  readHostToken,
  save,
} from '../state/session'
import { hostOptions, participantOptions } from './billCredentials.js'
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})
const path = (code) => `/bills/${encodeURIComponent(code)}`
const demoKey = 'splitbite-demo-v1'

function seed() {
  const participants = [
    { id: 1, name: 'Sally' },
    { id: 2, name: 'Alex' },
    { id: 3, name: 'John' },
    { id: 4, name: 'Tom' },
  ]
  const items = [
    { id: 1, name: 'Spicy Tonkotsu Ramen', price: 18.99, quantity: 2 },
    { id: 2, name: 'Takoyaki', price: 8.99, quantity: 1 },
    { id: 3, name: 'Karaage', price: 12.99, quantity: 1 },
    { id: 4, name: 'Pork Gyoza', price: 12.99, quantity: 1 },
    { id: 5, name: 'Sapporo Draft', price: 10, quantity: 1 },
    { id: 6, name: 'Matcha Ice Cream', price: 5.99, quantity: 1 },
  ]
  const claims = Object.fromEntries(
    [
      [1, [1, 3]],
      [2, [1, 2]],
      [3, [2]],
      [4, [2, 3]],
      [5, [2, 3]],
      [6, []],
    ].map(([id, ids]) => [
      id,
      ids.map((participantId) => ({
        participantId,
        participantName: participants.find(
          (person) => person.id === participantId,
        ).name,
      })),
    ]),
  )
  return {
    bill: {
      id: 0,
      name: 'Dinner at Jinya',
      shareCode: SAMPLE_SHARE_CODE,
      tax: 5.95,
      tip: 16.01,
    },
    items,
    participants,
    nextParticipantId: 5,
    claims,
    preference: { percent: 18 },
  }
}
export function resetDemo() {
  save(demoKey, seed())
}
function demo() {
  return readSaved(demoKey) || seed()
}
function updateDemo(change) {
  const data = demo()
  change(data)
  save(demoKey, data)
  return data
}
export function joinSampleBill(name) {
  const cleanName = name.trim()
  if (!cleanName) throw new Error('A participant name is required')
  let participant
  const data = updateDemo((data) => {
    // Sample names are reusable so trying the demo does not create duplicate guests.
    participant = data.participants.find(
      (person) =>
        person.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase(),
    )
    if (!participant) {
      participant = {
        id: Math.max(
          data.nextParticipantId || 1,
          ...data.participants.map((person) => person.id + 1),
        ),
        name: cleanName,
      }
      data.participants.push(participant)
      data.nextParticipantId = participant.id + 1
    }
  })
  return { bill: data.bill, participant }
}

export function preference(code, bill, items) {
  const saved = readSaved(`splitbite-charges:${code}`)
  if (saved) return saved
  const subtotal = items.reduce(
    (sum, item) => sum + cents(item.price) * item.quantity,
    0,
  )
  return subtotal === 0 && Number(bill.tip) === 0
    ? { percent: 15 }
    : { percent: null }
}
export async function loadWorkspace(code, isDemo) {
  if (isDemo) {
    const data = demo()
    return {
      ...data,
      summary: summarize(
        data.bill,
        data.items,
        data.participants,
        data.claims,
      ),
    }
  }
  const [bill, items, participants, summary, session] = await Promise.all([
    api.get(path(code)),
    api.get(`${path(code)}/items`),
    api.get(`${path(code)}/participants`),
    api.get(`${path(code)}/summary`),
    resolveWorkspaceIdentity(
      api,
      path(code),
      readParticipant(code),
      readHostToken(code),
    ),
  ])
  const entries = await Promise.all(
    items.data.map(async (item) => [
      item.id,
      (await api.get(`${path(code)}/items/${item.id}/claims`)).data,
    ]),
  )
  return {
    bill: bill.data,
    canEdit: session.canEdit,
    identity: session.identity,
    items: items.data,
    participants: participants.data,
    summary: summary.data,
    claims: Object.fromEntries(entries),
    preference: preference(code, bill.data, items.data),
  }
}
export async function saveItem(code, isDemo, item) {
  const body = {
    name: item.name.trim(),
    price: Number(item.price),
    quantity: Number(item.quantity),
    ...(Object.hasOwn(item, 'taxRate')
      ? {
          taxRate:
            item.taxRate === null || item.taxRate === ''
              ? null
              : Number(item.taxRate),
        }
      : {}),
  }
  if (isDemo) {
    updateDemo((data) => {
      if (data.bill.taxMode === 'ITEMIZED') data.bill.taxReviewRequired = true
      if (item.id)
        Object.assign(
          data.items.find((row) => row.id === item.id),
          body,
        )
      else
        data.items.push({
          ...body,
          id: Math.max(0, ...data.items.map((row) => row.id)) + 1,
        })
    })
    return
  }
  if (item.id)
    await api.put(
      `${path(code)}/items/${item.id}`,
      body,
      hostOptions(code),
    )
  else await api.post(`${path(code)}/items`, body, hostOptions(code))
}
export async function deleteItem(code, isDemo, id) {
  if (isDemo) {
    updateDemo((data) => {
      if (data.bill.taxMode === 'ITEMIZED') data.bill.taxReviewRequired = true
      data.items = data.items.filter((item) => item.id !== id)
      delete data.claims[id]
    })
    return
  }
  await deleteReceiptItem(
    api,
    `${path(code)}/items/${id}`,
    hostOptions(code),
  )
}

export async function setCharges(
  code,
  isDemo,
  tax,
  percent,
  customTip,
  subtotal,
  taxSettings = {},
) {
  const tip =
    percent === null
      ? Number(customTip)
      : Math.round((cents(subtotal) * percent) / 100) / 100
  if (isDemo)
    updateDemo((data) => {
      data.bill.tax = Number(tax)
      data.bill.tip = tip
      if (taxSettings.taxMode) {
        data.bill.taxMode = taxSettings.taxMode
        data.bill.taxReviewRequired = false
      }
      if (taxSettings.itemTaxRates)
        data.items.forEach((item) => {
          item.taxRate = Number(taxSettings.itemTaxRates[item.id])
        })
      data.preference = { percent }
    })
  else
    await api.put(
      `${path(code)}/charges`,
      {
        tax: Number(tax),
        ...(percent === null ? { tip } : { tipPercent: percent }),
        ...taxSettings,
      },
      hostOptions(code),
    )
  save(`splitbite-charges:${code}`, { percent })
}
export async function addParticipant(code, isDemo, name) {
  if (isDemo) {
    let person
    updateDemo((data) => {
      person = {
        id: Math.max(
          data.nextParticipantId || 1,
          ...data.participants.map((p) => p.id + 1),
        ),
        name: name.trim(),
      }
      data.participants.push(person)
      data.nextParticipantId = person.id + 1
    })
    return person
  }
  return (
    await api.post(
      `${path(code)}/participants`,
      { name: name.trim() },
      hostOptions(code),
    )
  ).data
}
export async function toggleClaim(
  code,
  isDemo,
  itemId,
  person,
  alreadyClaimed,
) {
  if (isDemo) {
    updateDemo((data) => {
      const rows = data.claims[itemId] || []
      data.claims[itemId] = alreadyClaimed
        ? rows.filter((row) => row.participantId !== person.id)
        : [
            ...rows,
            { participantId: person.id, participantName: person.name },
          ]
    })
    return
  }
  const url = `${path(code)}/items/${itemId}/claims`
  if (alreadyClaimed)
    await api.delete(
      `${url}/${person.id}`,
      participantOptions(code, person),
    )
  else
    await api.post(
      url,
      { participantId: person.id },
      participantOptions(code, person),
    )
}

export async function removeParticipant(
  code,
  isDemo,
  participantId,
  hostId,
) {
  if (isDemo) {
    updateDemo((data) =>
      Object.assign(data, withoutParticipant(data, participantId, hostId)),
    )
    return
  }
  await api.delete(
    `${path(code)}/participants/${participantId}`,
    hostOptions(code),
  )
}
