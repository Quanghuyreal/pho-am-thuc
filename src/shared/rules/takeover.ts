import { CONFIG, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { GameState, Lot, Player, Takeover } from '../types.ts'
import { releaseLot } from './bank.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { branchAt, isAdjacent, lotValue } from './land.ts'
import { giveLot } from './ownership.ts'
import { FEATURE_INFO, featureLock, unlocked } from './unlock.ts'

const T = CONFIG.takeover
export const takeoverPrice = (state: GameState, l: Lot) => Math.round(lotValue(state, l) * T.priceFactor)
/** Vừa trả phí giữ đất chưa lâu thì lần này chỉ trả một nửa */
export const defendFee = (state: Pick<GameState, 'day' | 'players'>, t: Pick<Takeover, 'price' | 'defender'>) =>
  Math.round(t.price * T.defendFee * (state.day - state.players[t.defender]!.lastDefend <= T.defendRepeatDays ? T.defendRepeat : 1))
/** Còn bao nhiêu ngày nữa chủ đất này mới nhận thêm đề nghị */
export const targetLeft = (state: Pick<GameState, 'day'>, p: Pick<Player, 'lastTargeted'>) => Math.max(0, p.lastTargeted + T.targetDays - state.day)
/** Còn bao nhiêu ngày nữa mới được thâu tóm tiếp */
export const cooldownLeft = (state: Pick<GameState, 'day'>, p: Pick<Player, 'lastTakeover'>) => Math.max(0, p.lastTakeover + T.cooldownDays - state.day)

export function whyNoTakeover(state: GameState, p: Player, l: Lot): string | null {
  if (l.owner === null) return 'Lô này chưa có chủ, bạn mua bình thường được.'
  if (l.owner === p.id) return 'Đây là đất của bạn.'
  if (p.small !== null) return 'Nhà đầu tư nhỏ không đi thâu tóm.'
  const lock = featureLock(state, p, 'thauTom')
  if (lock) return lock
  const q = state.players[l.owner]!
  if (q.small !== null) return 'Nhà đầu tư nhỏ không bị thâu tóm, hãy gửi đề nghị mua lại quán.'
  if (!unlocked(state, q, 'thauTom')) return `${q.name} chưa mở phần ${FEATURE_INFO.thauTom.name.toLowerCase()}, nên chưa bị thâu tóm được.`
  if (l.start) return 'Lô khởi đầu không thể bị thâu tóm.'
  if ((branchAt(state, l.id)?.stars ?? 0) > 0) return 'Nhà hàng đã có Sao Bếp Vàng thì không thể bị thâu tóm.'
  if (!isAdjacent(state, p.id, l.id)) return 'Chỉ thâu tóm được lô kề với đất của bạn.'
  if (l.protectedUntil > state.day) return `Lô vừa đổi chủ, được bảo vệ đến ngày ${l.protectedUntil}.`
  if (state.takeovers.some((t) => t.lot === l.id)) return 'Lô này đang có đề nghị thâu tóm.'
  if (state.auctions.some((a) => a.lot === l.id) || state.auctionQueue.includes(l.id)) return 'Lô này đang được đấu giá.'
  const wait = targetLeft(state, q)
  if (wait > 0) return `${q.name} vừa nhận một đề nghị khác, ${wait} ngày nữa mới gửi tiếp được.`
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
  state.players[l.owner!]!.lastTargeted = state.day
  const t: Takeover = { id: state.nextId++, lot: l.id, attacker: p.id, defender: l.owner!, price, endsIn: T.defendSeconds }
  state.takeovers.push(t)
  notify(state, null, `${p.name} đề nghị thâu tóm lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}) của ${state.players[t.defender]!.name} với giá ${xu(price)}.`, 'tin', [t.attacker, t.defender])
  return null
}

export function resolveTakeover(state: GameState, t: Takeover, keep: boolean): string | null {
  const a = state.players[t.attacker]!
  const d = state.players[t.defender]!
  const l = state.lots[t.lot]!
  if (keep) {
    const fee = defendFee(state, t)
    if (available(state, d) < fee) return `Không đủ tiền, phí giữ đất là ${xu(fee)}.`
    d.cash -= fee
    d.lastDefend = state.day
    a.cash += t.price
    notify(state, null, `${d.name} trả ${xu(fee)} để giữ đất. Đề nghị của ${a.name} bị từ chối.`, 'tin', [a.id, d.id])
  } else {
    d.cash += releaseLot(state, d, l.id, t.price)
    notify(state, null, `${a.name} thâu tóm thành công lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}). ${d.name} nhận ${xu(t.price)}.`, 'tin', [a.id, d.id])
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
