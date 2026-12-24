import { CONFIG } from '../config.ts'
import type { DayReport, DayStats, GameState, LostReason, Player, Ranking } from '../types.ts'
import { branchesOf, buildingValue, landPrice, lotsOf } from './land.ts'
import { branchFx, emptyStats } from './restaurant.ts'

export function assetParts(state: GameState, p: Player) {
  let land = 0
  let buildings = 0
  for (const l of state.lots)
    if (l.owner === p.id) {
      land += landPrice(state, l)
      buildings += buildingValue(state, l)
    }
  return { land, buildings, reputation: Math.round(reputationOf(state, p) * CONFIG.win.reputationBonus) }
}
/** Danh tiếng của chuỗi: trung bình các quán, quán đông khách tính nặng hơn */
export function reputationOf(state: GameState, p: Player): number {
  let sum = 0
  let w = 0
  for (const b of branchesOf(state, p.id)) {
    const k = 5 + b.yesterdayGroups
    sum += b.reputation * k
    w += k
  }
  return w ? sum / w : 0
}
/** Tổng tài sản = tiền + đất + công trình + thưởng danh tiếng - nợ vay */
export function totalAssets(state: GameState, p: Player): number {
  if (p.bankrupt) return 0
  const a = assetParts(state, p)
  // tiền đang ký quỹ cho đề nghị thâu tóm vẫn là của người chơi
  const escrow = state.takeovers.reduce((s, t) => s + (t.attacker === p.id ? t.price : 0), 0)
  return Math.round(p.cash + escrow + a.land + a.buildings + a.reputation - p.debt)
}
export function ranking(state: GameState): Ranking[] {
  return state.players
    .map((p) => {
      const a = p.bankrupt ? { land: 0, buildings: 0, reputation: 0 } : assetParts(state, p)
      return { player: p.id, assets: totalAssets(state, p), cash: Math.round(p.cash), ...a, debt: p.debt, lots: lotsOf(state, p.id).length }
    })
    .sort((a, b) => b.assets - a.assets)
}

export function creditLimit(state: GameState, p: Player): number {
  const a = assetParts(state, p)
  return Math.round((CONFIG.bank.baseLimit + CONFIG.bank.assetShare * (a.land + a.buildings)) / 100) * 100
}

/** Tiền đã hứa cho đấu giá và đăng ký mua đất, không được tiêu vào việc khác */
export function committed(state: GameState, player: number): number {
  let v = 0
  for (const a of state.auctions) if (a.leader === player) v += a.price
  for (const r of state.landRequests) if (r.players.includes(player)) v += landPrice(state, state.lots[r.lot]!)
  return v
}
export const available = (state: GameState, p: Player) => Math.floor(p.cash) - committed(state, p.id)

export function landTax(state: GameState, p: Player): number {
  const lots = lotsOf(state, p.id)
  const extra = Math.max(0, lots.length - CONFIG.land.taxFreeLots)
  let v = 0
  for (const l of lots) if (!l.start) v += landPrice(state, l)
  return Math.round(v * CONFIG.land.taxRate * (1 + CONFIG.land.taxPerExtraLot * extra))
}
export function upkeep(state: GameState, p: Player): number {
  let v = 0
  const H = CONFIG.shop
  for (const l of lotsOf(state, p.id)) if (l.building) v += CONFIG.buildings[l.building].upkeep
  for (const b of branchesOf(state, p.id)) v += (H.upkeepBase + H.upkeepPerRoom * b.room + H.upkeepPerStar * b.stars) * (1 - Math.min(0.4, branchFx(state, b).upkeep))
  return Math.round(v + chainFee(branchesOf(state, p.id).length))
}
export const chainFee = (n: number) => (CONFIG.shop.chainUpkeep * n * (n - 1)) / 2
export const wageBill = (p: Player) => p.staff.reduce((s, x) => s + x.wage, 0)
export const interestDue = (p: Player) => Math.round(p.debt * CONFIG.bank.interestPerDay + (p.cash < 0 ? -p.cash * CONFIG.bank.overdraftInterest : 0))

const LOST_TEXT: Record<LostReason, (n: number) => string> = {
  bep: (n) => `Bếp quá tải, ${n} khách bỏ về`,
  ban: (n) => `Thiếu bàn trống, ${n} khách bỏ về`,
  don: (n) => `Dọn bàn không kịp, ${n} khách bỏ về`,
  goiMon: (n) => `Thiếu người ghi món, ${n} khách bỏ về`,
  bung: (n) => `Bưng món chậm, ${n} khách bỏ về`,
  thuNgan: (n) => `Tính tiền chậm, ${n} khách phật ý`,
}
export const LOST_ADVICE: Record<LostReason, string> = {
  bep: 'Thuê thêm đầu bếp, mua thêm bếp hoặc xây bếp phụ.',
  ban: 'Mua thêm bàn ghế hoặc mở rộng phòng ăn.',
  don: 'Thuê thêm người dọn bàn.',
  goiMon: 'Thuê thêm phục vụ.',
  bung: 'Thuê thêm phục vụ hoặc đào tạo cho nhanh hơn.',
  thuNgan: 'Thuê thu ngân.',
}

export function mergeStats(list: DayStats[]): DayStats {
  const r = emptyStats()
  for (const s of list) {
    for (const k of ['served', 'groups', 'revenue', 'takeaway', 'ingredients', 'wages', 'upkeep', 'tax', 'interest', 'other', 'sat'] as const) r[k] += s[k]
    for (const k of Object.keys(r.lost) as LostReason[]) r.lost[k] += s.lost[k]
    for (const [d, n] of Object.entries(s.dishes)) r.dishes[d] = (r.dishes[d] ?? 0) + n
  }
  return r
}
export function profitOf(s: DayStats) {
  return Math.round(s.revenue + s.takeaway - s.ingredients - s.wages - s.upkeep - s.tax - s.interest + s.other)
}

/** Chốt sổ cuối giờ mở cửa: trả lương, phí, thuế, lãi rồi lập báo cáo */
export function settleDay(state: GameState, p: Player): DayReport {
  const s = mergeStats(branchesOf(state, p.id).map((b) => b.stats))
  s.revenue = Math.round(s.revenue)
  s.takeaway = Math.round(s.takeaway)
  s.wages = wageBill(p)
  s.upkeep = upkeep(state, p)
  s.tax = landTax(state, p)
  p.cash -= s.wages + s.upkeep + s.tax
  s.interest = interestDue(p)
  p.cash = Math.round(p.cash - s.interest)
  const lost = (Object.entries(s.lost) as [LostReason, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const chefs = p.staff.filter((x) => x.role === 'chef')
  const busy = chefs.length ? chefs.reduce((a, x) => a + x.load, 0) / chefs.length : 0
  const bottlenecks = lost.slice(0, 3).map(([k, n]) => `${LOST_TEXT[k](n)}. ${LOST_ADVICE[k]}`)
  // khách ngồi chờ món thì giữ bàn, nên thiếu bàn nhiều khi thật ra là thiếu bếp
  if (busy > 0.88 && (s.lost.ban > 0 || s.lost.don > 0 || s.lost.bep > 0)) bottlenecks.unshift(`Đầu bếp bận ${Math.round(busy * 100)}% thời gian nên khách chờ món lâu và giữ bàn. ${LOST_ADVICE.bep}`)
  const rep: DayReport = { day: state.day, stats: s, profit: profitOf(s), bottlenecks, cash: p.cash, assets: totalAssets(state, p), reputation: reputationOf(state, p) }
  p.reports.push(rep)
  // giữ chi tiết 30 ngày gần nhất cho nhẹ tệp lưu
  if (p.reports.length > 30) p.reports.shift()
  p.history.push({ day: state.day, assets: rep.assets })
  return rep
}
