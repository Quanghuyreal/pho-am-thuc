import { CONFIG, ROLE_NAMES } from '../config.ts'
import { DISHES } from '../data/dishes.ts'
import { xu } from '../format.ts'
import type { Branch, GameState, Goal, LostReason, Player, Role } from '../types.ts'
import { nextGrow, stoveMax, tableMax } from './actions.ts'
import { notify } from './events.ts'
import { branchesOf, lotsOf, staffCap, staffOf } from './land.ts'
import { stoveSpeeds } from './layout.ts'
import { costMul, roundCost } from './pace.ts'
import { dishFits, dishLock, menuSlots, recognizeMissing, starMissing } from './progress.ts'
import { FEATURE_INFO, FEATURES, unlocked, unlockLevel } from './unlock.ts'

/**
 * Mục tiêu tiếp theo: luôn có đúng một việc, chọn theo tình trạng thật của quán. Máy cũng nhận theo cùng luật.
 */
const G = CONFIG.goal
/** Màn hình mở ra khi bấm vào thẻ mục tiêu */
export type GoalScreen = 'quan' | 'nhanvien' | 'thucdon' | 'cuahang' | 'bando' | 'nhahang'
interface Def {
  go: GoalScreen
  now: (s: GameState, p: Player, g: Pick<Goal, 'arg'>) => number
  text: (s: GameState, p: Player, g: Goal) => string
  why?: string
}
const at = (s: GameState, p: Player, id: number) => s.branches.find((b) => b.id === id && b.owner === p.id)
const role = (r: Role, why: string): Def => ({
  go: 'nhanvien', why,
  now: (s, p, g) => (at(s, p, g.arg) ? staffOf(s, g.arg).filter((x) => x.role === r).length : 0),
  text: (s, p, g) => `Thuê thêm một ${ROLE_NAMES[r].toLowerCase()} cho ${at(s, p, g.arg)?.name ?? 'quán'}`,
})
const power = (p: Player) => p.staff.reduce((a, s) => a + s.rarity * CONFIG.staff.maxStar + s.star, 0)
const home = (s: GameState, p: Player) => at(s, p, p.firstBranch)

export const GOALS: Record<string, Def> = {
  khach: { go: 'quan', now: (_s, p) => p.served, text: (_s, _p, g) => `Phục vụ thêm ${g.target - g.from} khách` },
  dauBep: role('chef', 'Đầu bếp đang quá tải, khách chờ món lâu.'),
  phucVu: role('waiter', 'Khách phải chờ ghi món và bưng món.'),
  donBan: role('cleaner', 'Bàn bẩn dọn không kịp, khách không có chỗ ngồi.'),
  thuNgan: role('cashier', 'Khách chờ tính tiền lâu nên phật ý.'),
  bep: { go: 'cuahang', why: 'Đủ đầu bếp mà thiếu bếp nấu.', now: (s, p, g) => (at(s, p, g.arg) ? stoveSpeeds(at(s, p, g.arg)!).length : 0), text: (s, p, g) => `Mua thêm bếp cho ${at(s, p, g.arg)?.name ?? 'quán'}` },
  ban: { go: 'cuahang', why: 'Khách tới mà hết bàn.', now: (s, p, g) => at(s, p, g.arg)?.tables.length ?? 0, text: (s, p, g) => `Mua thêm bộ bàn ghế cho ${at(s, p, g.arg)?.name ?? 'quán'}` },
  phong: { go: 'nhahang', why: 'Phòng đã kín bàn, cần thêm chỗ.', now: (s, p, g) => (at(s, p, g.arg) ? at(s, p, g.arg)!.room + at(s, p, g.arg)!.upper.length : 0), text: (s, p, g) => (at(s, p, g.arg) && nextGrow(s, at(s, p, g.arg)!) === 'tang' ? `Xây thêm tầng cho ${at(s, p, g.arg)!.name}` : `Mở rộng phòng ăn của ${at(s, p, g.arg)?.name ?? 'quán'}`) },
  mon: { go: 'thucdon', why: 'Thực đơn còn chỗ trống.', now: (_s, p) => p.owned.length, text: () => 'Học thêm một món mới' },
  cap: { go: 'nhahang', now: (s, p) => home(s, p)?.level ?? 0, text: (s, p, g) => `Đưa ${home(s, p)?.name ?? 'nhà hàng'} lên cấp ${g.target}` },
  lo: { go: 'bando', now: (s, p) => lotsOf(s, p.id).length, text: (_s, _p, g) => (g.from <= 1 ? 'Mua lô đất đầu tiên cạnh quán' : 'Mua thêm một lô đất') },
  quan: { go: 'bando', now: (s, p) => branchesOf(s, p.id).length, text: (_s, _p, g) => (g.from <= 1 ? 'Mở quán thứ hai' : `Mở quán thứ ${g.target}`) },
  sao: { go: 'nhanvien', now: (_s, p) => power(p), text: () => 'Nâng sao hoặc đập thẻ một nhân viên' },
  tiepThi: { go: 'nhanvien', why: 'Quán đủ điều kiện được công nhận, cần người lo việc đón nhà phê bình.', now: (_s, p) => p.staff.filter((x) => x.role === 'marketer').length, text: () => 'Tuyển một nhân viên tiếp thị' },
  congNhan: { go: 'nhahang', now: (s, p) => branchesOf(s, p.id).filter((b) => b.recognized).length, text: () => 'Mời nhà phê bình công nhận nhà hàng' },
  saoBep: { go: 'nhahang', now: (s, p) => branchesOf(s, p.id).reduce((a, b) => a + b.stars, 0), text: () => 'Mua Sao Bếp Vàng' },
}

export const goalNow = (s: GameState, p: Player, g: Goal) => GOALS[g.kind]!.now(s, p, g)
export const goalReward = (s: GameState, p: Player) => roundCost(Math.min(G.maxReward, G.reward * (1 + 0.1 * (Math.max(1, p.best) - 1) + 0.12 * (branchesOf(s, p.id).length - 1))) * costMul(s))

/** Việc đang cần làm nhất, đứng đầu danh sách */
function candidates(s: GameState, p: Player): { kind: string; arg: number; add?: number }[] {
  const out: { kind: string; arg: number; add?: number }[] = []
  const canGrow = (b: Branch) => !!nextGrow(s, b)
  const shops = branchesOf(s, p.id)
  const lostOf = (b: Branch) => Object.values(b.stats.lost).reduce((a, n) => a + n, 0)
  const worst = [...shops].sort((a, b) => lostOf(b) - lostOf(a))[0]
  const can = (f: Parameters<typeof unlocked>[2]) => unlocked(s, p, f)
  if (!p.served) out.push({ kind: 'khach', arg: 0, add: 5 })
  if (worst && lostOf(worst) >= 3) {
    const b = worst
    const staff = staffOf(s, b.id)
    const n = (r: Role) => staff.filter((x) => x.role === r).length
    const room = staff.length < staffCap(b)
    const stoves = stoveSpeeds(b).length
    const top = (Object.entries(b.stats.lost) as [LostReason, number][]).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])
    const chefs = staff.filter((x) => x.role === 'chef')
    const busy = chefs.reduce((a, x) => a + x.load, 0) / Math.max(1, chefs.length)
    // đầu bếp bận kín thì thiếu bàn thật ra là thiếu người nấu
    if (busy > 0.88 && (top[0]?.[0] === 'ban' || top[0]?.[0] === 'don')) top.unshift(['bep', 1])
    for (const [why] of top) {
      if (why === 'bep') {
        if (n('chef') < stoves && room) out.push({ kind: 'dauBep', arg: b.id })
        else if (can('cuaHang') && stoves < stoveMax(s, b)) out.push({ kind: 'bep', arg: b.id })
        else if (can('cuaHang') && canGrow(b)) out.push({ kind: 'phong', arg: b.id })
      }
      if (why === 'ban') {
        if (can('cuaHang') && b.tables.length < tableMax(b)) out.push({ kind: 'ban', arg: b.id })
        else if (can('cuaHang') && canGrow(b)) out.push({ kind: 'phong', arg: b.id })
      }
      if (why === 'don' && room) out.push({ kind: 'donBan', arg: b.id })
      if ((why === 'goiMon' || why === 'bung') && room) out.push({ kind: 'phucVu', arg: b.id })
      if (why === 'thuNgan' && room) out.push({ kind: 'thuNgan', arg: b.id })
    }
  }
  const h = home(s, p)
  if (h && !s.openAll) {
    const next = FEATURES.map((f) => unlockLevel(s, f)).find((l) => l > p.best)
    if (next && next - h.level <= 1) out.push({ kind: 'cap', arg: 0 })
  }
  if (shops.some((b) => b.menu.length < menuSlots(b) && DISHES.some((d) => dishFits(b, d.id) && !p.owned.includes(d.id) && !dishLock(b, d)))) out.push({ kind: 'mon', arg: 0 })
  const lots = lotsOf(s, p.id).length
  if (can('banDo') && lots < 2) out.push({ kind: 'lo', arg: 0 })
  if (can('moRong') && (p.small === null || shops.length < CONFIG.small.maxShops)) out.push({ kind: 'quan', arg: 0 })
  if (can('nangSao') && p.staff.length) out.push({ kind: 'sao', arg: 0 })
  if (h && !h.recognized && !recognizeMissing(h).length) out.push({ kind: p.staff.some((x) => x.role === 'marketer') || !unlocked(s, p, 'tiepThi') ? 'congNhan' : 'tiepThi', arg: 0 })
  if (h && !starMissing(h).length) out.push({ kind: 'saoBep', arg: 0 })
  if (can('banDo') && p.small === null) out.push({ kind: 'lo', arg: 0 })
  if (h && h.level < CONFIG.shop.maxLevel) out.push({ kind: 'cap', arg: 0 })
  out.push({ kind: 'khach', arg: 0 })
  return out
}

export function pickGoal(s: GameState, p: Player) {
  const list = candidates(s, p)
  const fresh = (k: string) => (p.goalLog[k] ?? -99) + G.repeatDays <= s.day
  const c = list.find((x) => x.kind === 'khach' || fresh(x.kind)) ?? list[list.length - 1]!
  const from = GOALS[c.kind]!.now(s, p, c)
  const add = c.kind === 'khach' ? (c.add ?? Math.max(15, Math.round((p.reports[p.reports.length - 1]?.stats.served ?? 20) * 0.6))) : 1
  p.goal = { kind: c.kind, arg: c.arg, from, target: from + add, reward: goalReward(s, p), day: s.day }
}

/** Mỗi giây xem mục tiêu đã xong chưa; mỗi ngày chỉ thưởng vài lần */
export function tickGoals(s: GameState) {
  for (const p of s.players) {
    if (p.bankrupt) continue
    const g = p.goal
    if (!g) {
      pickGoal(s, p)
      continue
    }
    if (p.goalsToday >= G.perDay || goalNow(s, p, g) < g.target) continue
    p.cash += g.reward
    p.goalsDone++
    p.goalsToday++
    p.goalLog[g.kind] = s.day
    const b = home(s, p)
    if (b) b.stats.other += g.reward
    if (!p.isAI) notify(s, p.id, `Xong mục tiêu: ${GOALS[g.kind]!.text(s, p, g)}. Thưởng ${xu(g.reward)}.`, 'tot')
    pickGoal(s, p)
  }
}
/** Đầu ngày: mục tiêu để quá lâu hoặc không còn hợp thì đổi việc khác */
export function refreshGoals(s: GameState) {
  for (const p of s.players) {
    p.goalsToday = 0
    if (p.bankrupt || !p.goal) continue
    const gone = p.goal.arg && !at(s, p, p.goal.arg) && p.goal.kind !== 'khach'
    // hết tình huống gấp hoặc để quá lâu thì xem lại, trừ khi đang làm dở việc đếm khách
    if (gone || s.day - p.goal.day >= G.staleDays || (p.goal.kind !== 'khach' && s.day > p.goal.day && !candidates(s, p).some((c) => c.kind === p.goal!.kind && c.arg === p.goal!.arg))) {
      if (!gone && s.day - p.goal.day >= G.staleDays) p.goalLog[p.goal.kind] = s.day
      pickGoal(s, p)
    }
  }
}
export function goalView(s: GameState, p: Player) {
  const g = p.goal
  if (!g) return null
  const d = GOALS[g.kind]!
  return { kind: g.kind, arg: g.arg, text: d.text(s, p, g), why: d.why ?? (g.kind === 'cap' ? nextFeature(s, p) : ''), now: Math.max(0, Math.min(g.target, goalNow(s, p, g)) - g.from), need: g.target - g.from, reward: g.reward, go: d.go }
}
function nextFeature(s: GameState, p: Player) {
  const f = FEATURES.find((x) => unlockLevel(s, x) > p.best)
  return f ? `Cấp ${unlockLevel(s, f)} mở: ${FEATURE_INFO[f].name.toLowerCase()}.` : ''
}
