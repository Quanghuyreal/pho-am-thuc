import { CONFIG } from '../config.ts'
import { isSnack } from '../data/dishes.ts'
import type { Branch, GameState, Player, Promo, PromoKind, Staff } from '../types.ts'
import { notify } from './events.ts'
import { branchesOf, hasSchool, staffCap } from './land.ts'
import { costMul, roundCost, type Timed } from './pace.ts'
import { inviteCost, recognizeMissing } from './progress.ts'
import { addXp, moodFactor, ownFx, staffSpeed } from './staff.ts'

const M = CONFIG.marketing
/** Nhân viên tiếp thị làm cho cả chuỗi, không thuộc quán nào */
export const CHAIN = 0
export const PROMO_NAMES: Record<PromoKind, string> = { pheBinh: 'Đón nhà phê bình', quangBa: 'Quảng bá', danhTieng: 'Chăm danh tiếng' }
export const PROMO_KINDS = Object.keys(PROMO_NAMES) as PromoKind[]

// ---------- người tiếp thị ----------
export const marketerMax = (shops: number) => Math.max(1, Math.floor(shops / M.perShops))
/** Quán (hoặc cả chuỗi) còn nhận thêm người vị trí này không; `extra`: số lời mời đang chờ */
export function hasRoom(state: GameState, p: Player, role: Staff['role'], branch: number, extra = 0): boolean {
  if (role === 'marketer') return p.staff.filter((s) => s.role === 'marketer').length + extra < marketerMax(branchesOf(state, p.id).length)
  const b = state.branches.find((x) => x.id === branch && x.owner === p.id)
  return !!b && p.staff.filter((s) => s.branchId === b.id).length + extra < staffCap(b)
}

type Rank = Pick<Staff, 'rarity' | 'star' | 'level' | 'skills'> & { mood?: number }
/** Tay nghề 0..1: bậc C mới vào nghề là 0, bậc S lành nghề khoảng 0,6 */
export const promoSkill = (s: Rank) => Math.max(0, Math.min(1, (Math.log(staffSpeed(s)) / Math.log(M.topSpeed)) * moodFactor(s.mood ?? 100)))
const between = ([a, b]: readonly [number, number], q: number) => a + (b - a) * q
export interface PromoPower { sat: number; speed: number; demand: number; spend: number; rep: number; days: number; tired: number }
/** Người này chạy chương trình này thì được những gì */
export function promoPower(s: Rank, kind: PromoKind): PromoPower {
  const q = promoSkill(s)
  const K = M.kinds
  const none = { sat: 0, speed: 0, demand: 0, spend: 0, rep: 0, tired: 0 }
  if (kind === 'pheBinh') return { ...none, sat: Math.min(K.pheBinh.satMax, between(K.pheBinh.sat, q) + ownFx(s, 'promoSat')), speed: between(K.pheBinh.speed, q) + ownFx(s, 'promoSpeed'), tired: K.pheBinh.tired * (1 - ownFx(s, 'promoRest')), days: 1 }
  if (kind === 'quangBa') return { ...none, demand: between(K.quangBa.demand, q) + ownFx(s, 'promoDemand'), spend: between(K.quangBa.spend, q) + ownFx(s, 'promoSpend'), days: K.quangBa.days + ownFx(s, 'promoDays') }
  return { ...none, rep: between(K.danhTieng.rep, q) + ownFx(s, 'promoRep'), days: K.danhTieng.days }
}
export const promoCost = (state: Timed, s: Rank, kind: PromoKind) =>
  kind === 'pheBinh' ? inviteCost(state) : kind === 'quangBa' ? roundCost(M.kinds.quangBa.cost * costMul(state) * (1 - ownFx(s, 'promoFee'))) : 0

// ---------- lịch chương trình ----------
export const promoOf = (p: Pick<Player, 'promos'>, staff: number) => p.promos.find((x) => x.staff === staff)
const restKey = (k: PromoKind, staff: number, branch: number) => [`n${staff}${k}`, `q${branch}${k}`] as const
/** Ngày sớm nhất người này chạy lại được chương trình này ở quán này */
export const promoFrom = (p: Pick<Player, 'promoRest'>, day: number, k: PromoKind, staff: number, branch: number) => Math.max(day + 1, ...restKey(k, staff, branch).map((x) => p.promoRest[x] ?? 0))

type Shop = Pick<Branch, 'id' | 'kind' | 'recognized' | 'criticDay' | 'criticWait' | 'level' | 'reputation'>
/** Vì sao chưa chạy được, null = được */
export function whyNoPromo(state: Pick<GameState, 'day' | 'totalDays'>, p: Pick<Player, 'promos' | 'promoRest'>, s: Pick<Staff, 'id' | 'name' | 'role'>, b: Shop, kind: PromoKind, day: number): string | null {
  if (s.role !== 'marketer') return 'Chỉ nhân viên tiếp thị mới chạy được chương trình.'
  const busy = promoOf(p, s.id)
  if (busy) return `${s.name} đang lo chương trình khác tới hết ngày ${busy.end}.`
  if (p.promos.some((x) => x.branch === b.id && x.kind === kind)) return 'Quán này đã có chương trình đó rồi.'
  if (day <= state.day) return 'Phải hẹn trước ít nhất một ngày.'
  if (day > state.day + M.maxAhead || (state.totalDays && day > state.totalDays)) return 'Ngày này xa quá.'
  const from = promoFrom(p, state.day, kind, s.id, b.id)
  if (day < from) return `Phải nghỉ giữa hai lần, sớm nhất là ngày ${from}.`
  if (kind !== 'pheBinh') return null
  if (isSnack(b.kind)) return 'Chỉ nhà hàng mới mời nhà phê bình được.'
  if (b.recognized) return 'Nhà hàng này đã được công nhận.'
  if (b.criticDay) return `Nhà phê bình đã hẹn ngày ${b.criticDay}.`
  if (day < b.criticWait) return `Ngày ${b.criticWait} mới mời lại được.`
  const miss = recognizeMissing(b)
  return miss.length ? `Còn thiếu: ${miss.join(', ')}.` : null
}
export function addPromo(state: GameState, p: Player, s: Staff, b: Branch, kind: PromoKind, day: number): Promo {
  const x: Promo = { id: state.nextId++, kind, staff: s.id, branch: b.id, day, end: day + promoPower(s, kind).days - 1, paid: promoCost(state, s, kind) }
  p.cash -= x.paid
  p.promos.push(x)
  if (kind === 'pheBinh') b.criticDay = day
  return x
}
/** Rút lại khi chưa tới ngày: hoàn đủ phí */
export function cancelPromo(state: GameState, p: Player, x: Promo) {
  p.promos = p.promos.filter((y) => y !== x)
  p.cash += x.paid
  const b = state.branches.find((y) => y.id === x.branch)
  if (b && x.kind === 'pheBinh') b.criticDay = 0
}
/** Người tiếp thị nghỉ, hoặc quán đã sang tay: chương trình dừng, lịch hẹn nhà phê bình của quán vẫn giữ */
export function cleanPromos(state: GameState) {
  for (const p of state.players)
    if (p.promos.length) p.promos = p.promos.filter((x) => p.staff.some((s) => s.id === x.staff) && state.branches.some((b) => b.id === x.branch && b.owner === p.id))
}

const NONE: PromoPower = { sat: 0, speed: 0, demand: 0, spend: 0, rep: 0, days: 0, tired: 0 }
/** Tác dụng của các chương trình đang chạy hôm nay ở quán này */
export function promoFx(state: Pick<GameState, 'day'>, p: Player, branch: number): PromoPower {
  if (!p.promos.length) return NONE
  const out = { ...NONE }
  for (const x of p.promos) {
    if (x.branch !== branch || state.day < x.day || state.day > x.end) continue
    const s = p.staff.find((y) => y.id === x.staff)
    if (!s) continue
    const k = promoPower(s, x.kind)
    out.sat += k.sat
    out.speed += k.speed
    out.demand += k.demand
    out.spend += k.spend
    out.rep += k.rep
    out.tired += k.tired
  }
  return out
}
/** Người tiếp thị đang có mặt ở quán này hôm nay, để vẽ trong quán */
export const promoCrew = (state: Pick<GameState, 'day'>, p: Player, branch: number) => p.staff.filter((s) => s.role === 'marketer' && p.promos.some((x) => x.staff === s.id && x.branch === branch && x.day <= state.day && state.day <= x.end))

/** Hết giờ mở cửa: ghi mức bận của người tiếp thị, cho kinh nghiệm; chương trình xong thì nghỉ */
export function closePromos(state: GameState, onLevel: (p: Player, s: Staff) => void) {
  for (const p of state.players) {
    if (p.bankrupt) continue
    for (const s of p.staff) {
      if (s.role !== 'marketer') continue
      const x = promoOf(p, s.id)
      const on = !!x && x.day <= state.day
      s.busy = CONFIG.time.openSeconds * (on ? M.load.on : M.load.off)
      if (addXp(state, s, s.busy, hasSchool(state, p))) onLevel(p, s)
    }
    for (const x of p.promos) {
      if (x.end > state.day) continue
      const s = p.staff.find((y) => y.id === x.staff)
      const b = state.branches.find((y) => y.id === x.branch)
      for (const k of restKey(x.kind, x.staff, x.branch)) p.promoRest[k] = state.day + 1 + M.kinds[x.kind].rest
      if (!s || !b) continue
      if (x.kind === 'pheBinh') {
        const { tired } = promoPower(s, x.kind)
        for (const y of p.staff) if (y.branchId === b.id) y.mood = Math.max(CONFIG.mood.quitBelow + 1, y.mood - tired)
      } else if (!p.isAI) notify(state, p.id, `${s.name} đã xong chương trình ${PROMO_NAMES[x.kind].toLowerCase()} ở ${b.name}.`, 'tot')
    }
    p.promos = p.promos.filter((x) => x.end > state.day)
    for (const k of Object.keys(p.promoRest)) if (p.promoRest[k]! <= state.day + 1) delete p.promoRest[k]
  }
}

// ---------- khả năng qua ngày chấm ----------
/** Chia chuẩn tích lũy, xấp xỉ bằng hàm logistic */
const cdf = (z: number) => 1 / (1 + Math.exp(-1.702 * z))
type Recent = Pick<Branch['recent'][number], 'day' | 'groups' | 'sat'>[]
export interface CriticOdds { days: Recent; groups: number; sat: number; chance: number }
/** Theo số nhóm và độ hài lòng mấy ngày gần đây, cộng phần người tiếp thị giúp được; null = chưa có ngày nào để xem */
export function criticOdds(recent: Recent, sat = 0): CriticOdds | null {
  const days = recent.filter((d) => d.groups > 0).slice(-M.recentDays)
  if (!days.length) return null
  const R = CONFIG.shop.recognize
  const stat = (l: number[], floor: number) => {
    // ngày càng gần càng nặng: quán vừa đổi giá hay đổi người thì số cũ không còn đúng
    const w = l.map((_, i) => (i + 1) ** 2)
    const all = w.reduce((a, x) => a + x, 0)
    const m = l.reduce((a, x, i) => a + x * w[i]!, 0) / all
    return { m, sd: Math.max(floor, Math.sqrt(l.reduce((a, x, i) => a + (x - m) ** 2 * w[i]!, 0) / all)) }
  }
  const g = stat(days.map((d) => d.groups), 1.5)
  const h = stat(days.map((d) => d.sat), 0.02)
  return { days, groups: g.m, sat: h.m + sat, chance: cdf((g.m - R.minGroups) / g.sd) * cdf((h.m + sat - R.satisfaction) / h.sd) }
}
