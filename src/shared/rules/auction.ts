import { CONFIG, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { Auction, GameState, Player } from '../types.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { pickSeizure, seizeNeed, seizePrice, settleSeizure } from './bank.ts'
import { branchAt, isSpecial, landPrice, lotsOf, lotValue } from './land.ts'
import { giveLot, loseBranch } from './ownership.ts'
import { dropCache } from './restaurant.ts'
import { rnd } from './rng.ts'
import { closeBuyout } from './buyout.ts'
import { unlocked } from './unlock.ts'

/** Đối thủ chính còn chơi. Nhà đầu tư nhỏ chỉ dự đấu giá khi chính họ đăng ký mua lô kề bên. */
const mains = (state: GameState) => state.players.filter((p) => !p.bankrupt && p.small === null)

export function openAuction(state: GameState, lot: number, source: Auction['source'], participants: number[], from?: number): Auction {
  const l = state.lots[lot]!
  const start = from ?? (source === 'bank' ? seizePrice(state, l) : source === 'bankrupt' ? Math.round(lotValue(state, l) * CONFIG.auction.bankruptStart) : landPrice(state, l))
  const first = source === 'empty' || source === 'buyout' ? participants[0]! : null
  const a: Auction = { id: state.nextId++, lot, source, startPrice: start, price: start, leader: first, participants: [...participants], maxBids: {}, endsIn: CONFIG.auction.seconds, log: first === null ? [] : [{ player: first, amount: start }] }
  state.auctions.push(a)
  if (source !== 'special') notify(state, null, `${source === 'buyout' ? `Tranh mua quán của ${state.players[l.owner!]!.name}: lô` : source === 'bank' ? `Ngân hàng bán tài sản thế chấp của ${state.players[l.owner!]!.name}: lô` : 'Đấu giá lô'} ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}), giá khởi điểm ${xu(start)}.`, 'tin', source === 'bank' ? [...participants, l.owner!] : participants)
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
    if (!state.auctions.includes(a)) continue
    a.endsIn -= dt
    if (a.endsIn > 0) continue
    state.auctions.splice(state.auctions.indexOf(a), 1)
    const l = state.lots[a.lot]!
    const where = `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
    const w = a.leader === null ? null : state.players[a.leader]!
    if (a.source === 'buyout') {
      if (!w || w.bankrupt || l.owner === null) continue
      w.cash -= a.price
      notify(state, null, `${w.name} trả cao nhất, ${xu(a.price)}, cho quán ở ${where}.`, 'tot', a.participants)
      closeBuyout(state, w, l, a.price)
      continue
    }
    if (w && !w.bankrupt) {
      w.cash -= a.price
      if (a.source === 'special') w.auctionsWon++
      if (a.source === 'bank') settleSeizure(state, state.players[l.owner!]!, l, a.price)
      giveLot(state, l, w.id)
      notify(state, null, `${w.name} thắng đấu giá lô ${where} với ${xu(a.price)}.`, 'tot', a.participants)
    } else if (a.source === 'bank') {
      const p = state.players[l.owner!]!
      const b = branchAt(state, l.id)
      settleSeizure(state, p, l, a.startPrice)
      if (b) loseBranch(state, p.id, b)
      clearLot(state, a.lot)
      notify(state, null, `Không ai mua lô ${where}, ngân hàng thu lại với giá khởi điểm.`, 'tin', a.participants)
    } else if (a.source === 'bankrupt') {
      clearLot(state, a.lot)
      notify(state, null, `Không ai mua lô ${where}, thành phố thu hồi lại.`, 'tin', a.participants)
    }
  }
  if (state.auctionQueue.length && !state.auctions.some((a) => a.source === 'bankrupt')) {
    const lot = state.auctionQueue.shift()!
    openAuction(state, lot, 'bankrupt', mains(state).map((p) => p.id))
  }
}

/** Lúc đóng cửa: ai quá hạn mà còn thiếu thì ngân hàng đem từng tài sản ra bán. Trả về những người đã bán hết mà vẫn thiếu. */
export function seizeAssets(state: GameState): Player[] {
  const broke: Player[] = []
  for (const p of state.players) {
    if (p.bankrupt || state.auctions.some((a) => a.source === 'bank' && state.lots[a.lot]!.owner === p.id)) continue
    const need = seizeNeed(state, p)
    if (need <= 0) continue
    const l = pickSeizure(state, p, need)
    if (l) openAuction(state, l.id, 'bank', mains(state).filter((q) => q !== p).map((q) => q.id))
    else if (!lotsOf(state, p.id).length) broke.push(p)
  }
  return broke
}

/** Trả lô về cho thành phố, phá công trình */
export function clearLot(state: GameState, lot: number) {
  const l = state.lots[lot]!
  const b = branchAt(state, lot)
  if (b) {
    if (l.owner !== null) for (const s of state.players[l.owner]!.staff) if (s.branchId === b.id) s.task = null
    state.branches = state.branches.filter((x) => x !== b)
  }
  l.owner = null
  l.building = null
  l.invested = 0
  l.start = false
  l.protectedUntil = 0
  dropCache(state)
}

// ---------- phiên cố định cho khu đặc biệt ----------

const A = CONFIG.auction
const where = (state: GameState, id: number) => {
  const l = state.lots[id]!
  return `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
}
/** Chọn sẵn các lô cho phiên tiếp theo, trải đều các khu đặc biệt */
export function planSession(state: GameState, day: number) {
  const taken = (id: number) => state.lots[id]!.owner !== null || state.auctions.some((a) => a.lot === id) || state.auctionQueue.includes(id)
  const pool = state.lots.filter((l) => isSpecial(l.zone) && !taken(l.id)).map((l) => ({ l, k: rnd(state) }))
  const n = Math.floor(A.lotsBase + A.lotsPerPlayer * state.mains)
  const lots: number[] = []
  const used: Record<string, number> = {}
  while (lots.length < n && pool.length) {
    pool.sort((a, b) => (used[a.l.zone] ?? 0) - (used[b.l.zone] ?? 0) || a.k - b.k)
    const { l } = pool.shift()!
    used[l.zone] = (used[l.zone] ?? 0) + 1
    lots.push(l.id)
  }
  state.schedule = { day, lots }
}
/** Danh sách lô chỉ công bố trước vài ngày */
export const sessionLots = (state: Pick<GameState, 'schedule' | 'day'>) => (state.day >= state.schedule.day - A.noticeDays ? state.schedule.lots : null)
export function announceSession(state: GameState) {
  if (state.day === state.schedule.day - A.noticeDays && state.schedule.lots.length) notify(state, null, `${A.noticeDays} ngày nữa đấu giá ${state.schedule.lots.length} lô: ${state.schedule.lots.map((id) => where(state, id)).join(', ')}.`)
}
/** Gọi khi vừa đóng cửa: đến ngày thì mở đấu giá mọi lô trong danh sách cùng lúc */
export function openSession(state: GameState) {
  if (state.day < state.schedule.day) return
  const people = mains(state).filter((p) => unlocked(state, p, 'khuDacBiet')).map((p) => p.id)
  // chưa ai đủ cấp để vào sàn thì dời phiên sang hôm sau
  if (!people.length) {
    state.schedule.day = state.day + 1
    return
  }
  const open = state.schedule.lots.filter((id) => state.lots[id]!.owner === null)
  for (const id of open) openAuction(state, id, 'special', people)
  if (open.length) notify(state, null, `Phiên đấu giá khu đặc biệt bắt đầu, ${open.length} lô cùng lên sàn.`)
  planSession(state, state.day + A.everyDays)
}
