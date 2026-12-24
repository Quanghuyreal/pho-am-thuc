import { CONFIG, ZONE_NAMES } from '../config.ts'
import { SMALL } from '../data/small.ts'
import { xu } from '../format.ts'
import type { ActionResult, GameState, Lot, Player } from '../types.ts'
import { openAuction } from './auction.ts'
import { releaseLot } from './bank.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { branchesOf, isAdjacent, isShop, lotsOf, lotValue } from './land.ts'
import { leaveCity } from './leave.ts'
import { giveLot } from './ownership.ts'
import { featureLock } from './unlock.ts'

const S = CONFIG.small
const no = (msg: string): ActionResult => ({ ok: false, msg })
const where = (l: Lot) => `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`

/** Tình hình làm ăn mà ai trong phố cũng thấy được */
export function smallMood(state: GameState, p: Player): 'lai' | 'thuong' | 'kho' {
  const last = p.reports.slice(-3)
  const avg = last.reduce((a, r) => a + r.profit, 0) / Math.max(1, last.length)
  if (p.cash < 0 || p.overdue || (last.length > 1 && avg < 0)) return 'kho'
  void state
  return last.length && avg > 0 ? 'lai' : 'thuong'
}
/** Giá đòi cho một lô: đang lãi đòi 130-180% giá trị, khó khăn chỉ còn khoảng 90% */
export function askPrice(state: GameState, l: Lot): number {
  const p = state.players[l.owner!]!
  const mood = smallMood(state, p)
  let k = mood === 'kho' ? S.askBad : S.askNormal
  if (mood === 'lai') {
    const last = p.reports.slice(-3)
    const avg = last.reduce((a, r) => a + r.profit, 0) / last.length
    const value = lotsOf(state, p.id).reduce((a, x) => a + lotValue(state, x), 0)
    k = S.askGood[0]! + (S.askGood[1]! - S.askGood[0]!) * Math.min(1, avg / Math.max(1, value) / S.goodYield)
  }
  return Math.round((lotValue(state, l) * k) / 10) * 10
}
export const buyoutWait = (state: Pick<GameState, 'day'>, p: Pick<Player, 'lastBuyout'>) => Math.max(0, p.lastBuyout + S.cooldownDays - state.day)

export function whyNoBuyout(state: GameState, p: Player, l: Lot): string | null {
  const q = l.owner === null ? null : state.players[l.owner]!
  if (!q || q.small === null) return 'Chỉ mua lại được quán của nhà đầu tư nhỏ.'
  if (p.small !== null) return 'Nhà đầu tư nhỏ không mua lại quán của nhau.'
  const lock = featureLock(state, p, 'khuDacBiet')
  if (lock) return lock
  if (!isAdjacent(state, p.id, l.id)) return 'Chỉ mua lại được lô kề với đất của bạn.'
  if (state.auctions.some((a) => a.lot === l.id)) return 'Lô này đang được đấu giá.'
  const w = buyoutWait(state, p)
  if (w > 0) return `Bạn vừa mua lại một quán, chờ ${w} ngày nữa nhé.`
  if (state.buyouts.some((b) => b.lot === l.id && b.offers.some((o) => o.player === p.id))) return 'Bạn đã trả giá quán này, đang chờ xem có ai khác muốn mua.'
  if (state.buyouts.some((b) => b.offers.some((o) => o.player === p.id))) return 'Bạn đang hỏi mua một quán khác.'
  return null
}

/** Gửi đề nghị. Được đồng ý thì chờ vài giây; có thêm người trả giá thì mở đấu giá giữa họ. */
export function offerBuyout(state: GameState, p: Player, l: Lot, price: unknown): ActionResult {
  const why = whyNoBuyout(state, p, l)
  if (why) return no(why)
  if (!Number.isInteger(price) || (price as number) <= 0) return no('Số tiền không hợp lệ.')
  const v = price as number
  if (available(state, p) < v) return no(`Không đủ tiền, cần ${xu(v)}.`)
  const q = state.players[l.owner!]!
  const open = state.buyouts.find((b) => b.lot === l.id)
  const ask = open?.ask ?? askPrice(state, l)
  // trả thấp hơn một chút vẫn được, nhất là lúc đang kẹt tiền
  if (v < ask * (smallMood(state, q) === 'kho' ? 0.9 : 0.95)) return no(`${q.name} lắc đầu: “Khoảng ${xu(ask)} thì tôi mới tính.”`)
  if (open) {
    open.offers.push({ player: p.id, price: v })
    return { ok: true, msg: 'Có người khác cũng hỏi mua, sắp mở đấu giá giữa hai bên.' }
  }
  state.buyouts.push({ lot: l.id, seller: q.id, ask, offers: [{ player: p.id, price: v }], endsIn: S.window })
  const near = state.players.filter((x) => x.small === null && x.id !== p.id && !x.bankrupt && isAdjacent(state, x.id, l.id)).map((x) => x.id)
  notify(state, null, `${q.name} đồng ý bán ${isShop(l.building) ? 'quán' : 'lô'} ở ${where(l)} cho ${p.name} với giá ${xu(v)}. Ai có đất kề bên cũng trả giá được trong ${S.window} giây.`, 'tin', [p.id, ...near])
  return { ok: true, msg: `${q.name} đồng ý. Nếu ${S.window} giây nữa không ai tranh, quán là của bạn.` }
}

const canPay = (state: GameState, o: { player: number; price: number }, lot: number) => {
  const p = state.players[o.player]!
  // tiền của lời trả giá này vẫn đang được giữ trong phần đã hứa
  return !p.bankrupt && isAdjacent(state, p.id, lot) && available(state, p) + o.price >= o.price
}
export function tickBuyouts(state: GameState, dt: number) {
  for (const b of [...state.buyouts]) {
    if (!state.buyouts.includes(b)) continue
    b.endsIn -= dt
    if (b.endsIn > 0) continue
    const l = state.lots[b.lot]!
    const good = b.offers.filter((o) => canPay(state, o, b.lot)).sort((x, y) => y.price - x.price)
    state.buyouts.splice(state.buyouts.indexOf(b), 1)
    if (l.owner !== b.seller || !good.length || state.auctions.some((a) => a.lot === b.lot)) continue
    if (good.length === 1) {
      const p = state.players[good[0]!.player]!
      p.cash -= good[0]!.price
      closeBuyout(state, p, l, good[0]!.price)
    } else {
      openAuction(state, b.lot, 'buyout', good.map((o) => o.player), good[0]!.price)
    }
  }
}
/** Sang tên: quán giữ nguyên cấp, đồ đạc và nhân viên. Tiền đã trừ ở nơi gọi. */
export function closeBuyout(state: GameState, p: Player, l: Lot, price: number) {
  const q = state.players[l.owner!]!
  q.cash += releaseLot(state, q, l.id, price)
  p.lastBuyout = state.day
  giveLot(state, l, p.id, true)
  notify(state, null, `${p.name} mua lại lô ${where(l)} của ${q.name} với giá ${xu(price)}, giữ nguyên quán và nhân viên.`, 'tot', [p.id])
  if (!branchesOf(state, q.id).length) {
    notify(state, null, `${q.name} đã bán hết quán và rời phố. ${SMALL[q.small!]?.shop ?? 'Quán'} sẽ được nhớ lắm.`, 'tin', [])
    leaveCity(state, q)
  }
}
