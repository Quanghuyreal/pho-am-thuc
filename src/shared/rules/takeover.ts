import { CONFIG, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { GameState, Lot, Player, Takeover } from '../types.ts'
import { releaseLot } from './bank.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { branchAt, isAdjacent, lotValue } from './land.ts'
import { giveLot } from './ownership.ts'

const T = CONFIG.takeover
export const takeoverPrice = (state: GameState, l: Lot) => Math.round(lotValue(state, l) * T.priceFactor)
export const defendFee = (t: Pick<Takeover, 'price'>) => Math.round(t.price * T.defendFee)
/** Còn bao nhiêu ngày nữa mới được thâu tóm tiếp */
export const cooldownLeft = (state: Pick<GameState, 'day'>, p: Pick<Player, 'lastTakeover'>) => Math.max(0, p.lastTakeover + T.cooldownDays - state.day)

export function whyNoTakeover(state: GameState, p: Player, l: Lot): string | null {
  if (l.owner === null) return 'Lô này chưa có chủ, bạn mua bình thường được.'
  if (l.owner === p.id) return 'Đây là đất của bạn.'
  if (l.start) return 'Lô khởi đầu không thể bị thâu tóm.'
  if ((branchAt(state, l.id)?.stars ?? 0) > 0) return 'Nhà hàng đã có Sao Bếp Vàng thì không thể bị thâu tóm.'
  if (!isAdjacent(state, p.id, l.id)) return 'Chỉ thâu tóm được lô kề với đất của bạn.'
  if (l.protectedUntil > state.day) return `Lô vừa đổi chủ, được bảo vệ đến ngày ${l.protectedUntil}.`
  if (state.takeovers.some((t) => t.lot === l.id)) return 'Lô này đang có đề nghị thâu tóm.'
  if (state.auctions.some((a) => a.lot === l.id) || state.auctionQueue.includes(l.id)) return 'Lô này đang được đấu giá.'
  const c = cooldownLeft(state, p)
  if (c > 0) return `Bạn phải chờ ${c} ngày nữa mới thâu tóm tiếp được.`
  if (available(state, p) < takeoverPrice(state, l)) return `Không đủ tiền, cần ${xu(takeoverPrice(state, l))}.`
  return null
}

export function startTakeover(state: GameState, p: Player, l: Lot): string | null {
  const why = whyNoTakeover(state, p, l)
  if (why) return why
  const price = takeoverPrice(state, l)
  p.cash -= price // ký quỹ
  p.lastTakeover = state.day
  const t: Takeover = { id: state.nextId++, lot: l.id, attacker: p.id, defender: l.owner!, price, endsIn: T.defendSeconds }
  state.takeovers.push(t)
  notify(state, null, `${p.name} đề nghị thâu tóm lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}) của ${state.players[t.defender]!.name} với giá ${xu(price)}.`)
  return null
}

export function resolveTakeover(state: GameState, t: Takeover, keep: boolean): string | null {
  const a = state.players[t.attacker]!
  const d = state.players[t.defender]!
  const l = state.lots[t.lot]!
  if (keep) {
    const fee = defendFee(t)
    if (available(state, d) < fee) return `Không đủ tiền, phí giữ đất là ${xu(fee)}.`
    d.cash -= fee
    a.cash += t.price
    notify(state, null, `${d.name} trả ${xu(fee)} để giữ đất. Đề nghị của ${a.name} bị từ chối.`)
  } else {
    d.cash += releaseLot(state, d, l.id, t.price)
    notify(state, null, `${a.name} thâu tóm thành công lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}). ${d.name} nhận ${xu(t.price)}.`)
  }
  state.takeovers = state.takeovers.filter((x) => x !== t)
  if (!keep) giveLot(state, l, a.id)
  return null
}

export function tickTakeovers(state: GameState, dt: number) {
  for (const t of [...state.takeovers]) {
    t.endsIn -= dt
    if (t.endsIn <= 0) resolveTakeover(state, t, false)
  }
}
