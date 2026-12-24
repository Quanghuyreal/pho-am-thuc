import { CONFIG, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { Auction, GameState, Player } from '../types.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { landPrice, lotValue, refitAll } from './land.ts'
import { giveLot } from './ownership.ts'

export function openAuction(state: GameState, lot: number, source: Auction['source'], participants: number[]): Auction {
  const l = state.lots[lot]!
  const start = source === 'bankrupt' ? Math.round(lotValue(state, l) * CONFIG.auction.bankruptStart) : landPrice(state, l)
  const first = source === 'empty' ? participants[0]! : null
  const a: Auction = { id: state.nextId++, lot, source, startPrice: start, price: start, leader: first, participants: [...participants], maxBids: {}, endsIn: CONFIG.auction.seconds, log: first === null ? [] : [{ player: first, amount: start }] }
  state.auctions.push(a)
  notify(state, null, `Đấu giá lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}), giá khởi điểm ${xu(start)}.`)
  return a
}

/** Mức trả giá nhỏ nhất hợp lệ tiếp theo: phải tăng ít nhất 10% */
export const minNextBid = (a: Pick<Auction, 'price' | 'leader'>) => (a.leader === null ? a.price : Math.ceil(a.price * (1 + CONFIG.auction.minRaise)))

/** Tiền có thể dùng trong phiên này (người đang dẫn đầu được tính lại phần đã giữ) */
const budget = (state: GameState, a: Auction, p: Player) => available(state, p) + (a.leader === p.id ? a.price : 0)

function take(a: Auction, player: number, amount: number) {
  a.price = amount
  a.leader = player
  a.log.push({ player, amount })
  if (a.log.length > 12) a.log.shift()
}

/** Hệ thống tự trả giá thay cho những ai đã đặt mức tối đa */
export function runAutoBids(state: GameState, a: Auction) {
  for (let guard = 0; guard < 500; guard++) {
    const need = minNextBid(a)
    let best: number | null = null
    let bm = 0
    for (const id of a.participants) {
      if (id === a.leader) continue
      const m = Math.min(a.maxBids[id] ?? 0, budget(state, a, state.players[id]!))
      if (m >= need && m > bm) {
        best = id
        bm = m
      }
    }
    if (best === null) return
    take(a, best, need)
  }
}

export function placeBid(state: GameState, a: Auction, p: Player, amount: number): string | null {
  if (!a.participants.includes(p.id)) return 'Bạn không tham gia phiên đấu giá này.'
  if (a.leader === p.id) return 'Bạn đang trả giá cao nhất.'
  const need = minNextBid(a)
  if (!Number.isFinite(amount) || amount < need) return `Phải trả ít nhất ${xu(need)}.`
  if (amount > budget(state, a, p)) return 'Không đủ tiền để trả giá này.'
  take(a, p.id, Math.round(amount))
  runAutoBids(state, a)
  return null
}

export function setMaxBid(state: GameState, a: Auction, p: Player, amount: number): string | null {
  if (!a.participants.includes(p.id)) return 'Bạn không tham gia phiên đấu giá này.'
  if (!Number.isFinite(amount) || amount < 0) return 'Số tiền không hợp lệ.'
  if (amount > budget(state, a, p)) return 'Không đủ tiền cho mức tối đa này.'
  if (amount === 0) {
    delete a.maxBids[p.id]
    return null
  }
  if (a.leader !== p.id && amount < minNextBid(a)) return `Mức tối đa phải từ ${xu(minNextBid(a))}.`
  a.maxBids[p.id] = Math.round(amount)
  runAutoBids(state, a)
  return null
}

export function tickAuctions(state: GameState, dt: number) {
  for (const a of [...state.auctions]) {
    a.endsIn -= dt
    if (a.endsIn > 0) continue
    state.auctions.splice(state.auctions.indexOf(a), 1)
    const l = state.lots[a.lot]!
    const where = `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
    const w = a.leader === null ? null : state.players[a.leader]!
    if (w && !w.bankrupt) {
      w.cash -= a.price
      giveLot(state, l, w.id)
      notify(state, null, `${w.name} thắng đấu giá lô ${where} với ${xu(a.price)}.`, 'tot')
    } else if (a.source === 'bankrupt') {
      clearLot(state, a.lot)
      notify(state, null, `Không ai mua lô ${where}, thành phố thu hồi lại.`)
    }
  }
  if (state.auctionQueue.length && !state.auctions.some((a) => a.source === 'bankrupt')) {
    const lot = state.auctionQueue.shift()!
    openAuction(state, lot, 'bankrupt', state.players.filter((p) => !p.bankrupt).map((p) => p.id))
  }
}

/** Trả lô về cho thành phố, phá công trình */
export function clearLot(state: GameState, lot: number) {
  const l = state.lots[lot]!
  const old = l.owner
  state.branches = state.branches.filter((b) => b.lot !== lot)
  l.owner = null
  l.building = null
  l.invested = 0
  l.start = false
  l.protectedUntil = 0
  if (old !== null) refitAll(state, old)
}
