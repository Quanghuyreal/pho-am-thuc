import { CONFIG } from '../config.ts'
import type { EventType, GameEvent, GameState, Notice } from '../types.ts'
import { rndInt, rndPick } from './rng.ts'

export function notify(state: GameState, player: number | null, text: string, tone: Notice['tone'] = 'tin') {
  state.notices.push({ id: state.nextId++, day: state.day, player, tone, text })
  if (state.notices.length > 80) state.notices.splice(0, state.notices.length - 80)
}

const NEUTRAL = { demand: 1, midDemand: 1, ingredient: 1, takeaway: 1, gourmet: 1 }
export function eventEffects(state: Pick<GameState, 'event'>) {
  const e = state.event
  if (!e) return NEUTRAL
  const E = CONFIG.events
  return {
    demand: E.defs[e.type].demand,
    midDemand: e.type === 'duLich' ? E.tourDemand : 1,
    ingredient: e.type === 'giaTang' ? E.ingredientFactor : 1,
    takeaway: e.type === 'muaBao' ? E.stormTakeaway : 1,
    gourmet: e.type === 'duLich' ? 2 : 1,
  }
}

export function planEvent(state: GameState, from: number, last: EventType | null): GameEvent {
  const types = (Object.keys(CONFIG.events.defs) as EventType[]).filter((t) => t !== last)
  const type = rndPick(state, types)
  const startDay = from + rndInt(state, CONFIG.events.gapDays[0]!, CONFIG.events.gapDays[1]!)
  const [a, b] = CONFIG.events.defs[type].days
  return { type, startDay, endDay: startDay + rndInt(state, a, b) - 1 }
}

/** Gọi lúc sang ngày mới */
export function rollEvents(state: GameState) {
  if (state.event && state.day > state.event.endDay) state.event = null
  if (state.nextEvent.startDay === state.day) {
    state.event = state.nextEvent
    state.nextEvent = planEvent(state, state.event.endDay, state.event.type)
    notify(state, null, `${CONFIG.events.defs[state.event.type].name} bắt đầu! ${CONFIG.events.defs[state.event.type].desc}`)
  }
  if (state.nextEvent.startDay === state.day + 1) notify(state, null, `Ngày mai: ${CONFIG.events.defs[state.nextEvent.type].name}. ${CONFIG.events.defs[state.nextEvent.type].desc}`)
}

/** Nhà phê bình chấm theo mức hài lòng trung bình của khách trong ngày */
export function criticVisit(state: GameState, avgSat: (player: number) => number | null) {
  if (state.event?.type !== 'phebinh') return
  const E = CONFIG.events
  for (const p of state.players) {
    if (p.bankrupt) continue
    const s = avgSat(p.id)
    if (s === null) continue
    const good = s >= E.criticThreshold
    p.reputation = Math.max(0, Math.min(CONFIG.reputation.max, p.reputation + (good ? E.criticGood : E.criticBad)))
    notify(state, p.id, good ? 'Nhà phê bình khen quán của bạn hết lời, danh tiếng tăng!' : 'Nhà phê bình chê món ăn và phục vụ, danh tiếng giảm.', good ? 'tot' : 'xau')
  }
}

/** Người chơi chỉ được biết sự kiện trước 1 ngày */
export const forecast = (state: GameState): GameEvent | null => (state.nextEvent.startDay === state.day + 1 ? state.nextEvent : null)
