import type { GameState, Player } from '../types.ts'
import { clearLot } from './auction.ts'
import { lotsOf } from './land.ts'
import { dropCache } from './restaurant.ts'

/** Dọn mọi việc đang dở của một người rời ván: lời mời, đăng ký, đấu giá, thâu tóm, mua lại quán */
export function retire(state: GameState, p: Player) {
  p.bankrupt = true
  p.left = state.day
  p.staff = []
  p.plans = []
  p.loans = []
  p.accrued = 0
  p.overdue = null
  p.goal = null
  if (state.support?.player === p.id) state.support = null
  state.offers = state.offers.filter((o) => o.playerId !== p.id)
  state.poaches = state.poaches.filter((o) => o.playerId !== p.id)
  for (const r of state.landRequests) r.players = r.players.filter((x) => x !== p.id)
  state.landRequests = state.landRequests.filter((r) => r.players.length)
  // người bán không còn thì phiên mua lại quán cũng hủy
  state.auctions = state.auctions.filter((a) => !(a.source === 'buyout' && state.lots[a.lot]!.owner === p.id))
  state.buyouts = state.buyouts.filter((b) => b.seller !== p.id)
  for (const b of state.buyouts) b.offers = b.offers.filter((o) => o.player !== p.id)
  state.buyouts = state.buyouts.filter((b) => b.offers.length)
  for (const a of state.auctions) {
    a.participants = a.participants.filter((x) => x !== p.id)
    delete a.maxBids[p.id]
    if (a.leader === p.id) {
      a.leader = null
      a.price = a.startPrice
    }
  }
  for (const t of [...state.takeovers]) {
    if (t.attacker !== p.id && t.defender !== p.id) continue
    if (t.defender === p.id) state.players[t.attacker]!.cash += t.price
    state.takeovers.splice(state.takeovers.indexOf(t), 1)
  }
}
/** Nhà đầu tư nhỏ bán hết quán thì nghỉ; đất trống còn lại trả về thành phố */
export function leaveCity(state: GameState, p: Player) {
  // lô đang được ngân hàng bán thì phiên vẫn chạy tiếp, nhưng nay là đất của thành phố, không còn ai để đòi nợ
  for (const a of state.auctions) if (a.source === 'bank' && state.lots[a.lot]!.owner === p.id) a.source = 'bankrupt'
  for (const l of lotsOf(state, p.id)) clearLot(state, l.id)
  retire(state, p)
  dropCache(state)
}
