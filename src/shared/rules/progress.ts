import { CONFIG } from '../config.ts'
import { ACHIEVEMENTS } from '../data/shop.ts'
import { BASIC_IDS, DISH, isSnack, SNACK_DISHES, type Dish } from '../data/dishes.ts'
import type { Branch, GameState, Player } from '../types.ts'
import { notify } from './events.ts'
import { gainXp } from './investor.ts'
import { branchesOf } from './land.ts'
import { costMul, roundCost, xpMul, type Timed } from './pace.ts'

const H = CONFIG.shop

// ---------- cấp nhà hàng ----------
export const shopXpNeeded = (level: number) => H.xpBase * level ** H.xpExp
export function addShopXp(state: GameState, b: Branch, guests: number, bonus = 0): boolean {
  if (b.level >= H.maxLevel) return false
  b.xp += guests * xpMul(state) * (1 + bonus)
  let up = false
  while (b.level < H.maxLevel && b.xp >= shopXpNeeded(b.level)) {
    b.xp -= shopXpNeeded(b.level)
    b.level++
    up = true
  }
  if (b.level >= H.maxLevel) b.xp = 0
  return up
}
/** Cấp lúc mở của quán mới, theo quán giỏi nhất đang có */
export const startLevel = (levels: number[]) => 1 + Math.floor(H.startShare * (Math.max(1, ...levels) - 1))
/** Số món bán cùng lúc: 4 ở cấp 1, 20 ở cấp 20 */
export const menuSlots = (b: Pick<Branch, 'level' | 'kind'>) => Math.min(isSnack(b.kind) ? H.snackMenuMax : H.menuMax, H.menuMin + Math.floor(((H.menuMax - H.menuMin) * (b.level - 1)) / (H.maxLevel - 1)))

// ---------- món ----------
export const dishFits = (b: Pick<Branch, 'kind'>, dish: string) => {
  const d = DISH[dish]
  return !!d && (d.cuisine === b.kind || (d.cuisine === 'coBan' && !isSnack(b.kind)))
}
/** Vì sao quán này chưa học được món này (bỏ qua chuyện tiền) */
export function dishLock(b: Pick<Branch, 'kind' | 'level' | 'recognized'>, d: Dish): string | null {
  if (!dishFits(b, d.id)) return 'Món này không thuộc hướng của quán.'
  if (d.scale === 'trungLuu' && b.level < H.scaleLevel.trungLuu) return `Món trung lưu mở từ cấp ${H.scaleLevel.trungLuu}.`
  if (d.scale === 'sangTrong' && !b.recognized) return 'Món sang trọng mở khi nhà hàng được công nhận.'
  return null
}
export const starterMenu = (kind: Branch['kind']) => (isSnack(kind) ? SNACK_DISHES[kind].slice(0, H.menuMin).map((d) => d.id) : [...BASIC_IDS])
/** Thực đơn lời nhất trong những món đã có */
export function bestMenu(p: Pick<Player, 'owned'>, b: Pick<Branch, 'kind' | 'level' | 'recognized'>): string[] {
  const score = (d: Dish) => ((d.price - d.cost) * d.appeal) / (d.time + 9) ** 0.8
  const list = p.owned.filter((id) => dishFits(b, id) && !dishLock(b, DISH[id]!)).sort((x, y) => score(DISH[y]!) - score(DISH[x]!))
  return list.slice(0, menuSlots(b))
}

// ---------- công nhận và Sao Bếp Vàng ----------
export function recognizeMissing(b: Pick<Branch, 'level' | 'reputation'>): string[] {
  const R = H.recognize
  const out: string[] = []
  if (b.level < R.level) out.push(`cấp ${R.level} (đang cấp ${b.level})`)
  if (b.reputation < R.reputation) out.push(`danh tiếng ${R.reputation.toFixed(1).replace('.', ',')}`)
  return out
}
export const inviteCost = (state: Timed) => roundCost(H.recognize.inviteCost * costMul(state))
/** Giá sao không đắt thêm ở ván dài: nhờ vậy 3 giờ được chừng 3-5 sao, còn 10 sao thì ván 10 giờ mới đủ xu */
export const starCost = (state: Timed, stars: number) => roundCost(H.star.cost * H.star.mul ** stars * Math.min(1, costMul(state)))
/** Những gì còn thiếu để lên sao tiếp theo (không kể tiền) */
export function starMissing(b: Branch): string[] {
  if (isSnack(b.kind)) return ['chỉ nhà hàng mới có Sao Bếp Vàng']
  if (b.stars >= H.star.max) return ['đã đạt 10 sao']
  if (b.stars > 0) return []
  const out: string[] = []
  if (!b.recognized) out.push('được nhà phê bình công nhận')
  if (b.level < H.maxLevel) out.push(`cấp ${H.maxLevel} (đang cấp ${b.level})`)
  return out
}
/** Nhà phê bình chấm quán theo mức hài lòng trung bình trong ngày */
export function judge(state: GameState, b: Branch, invited = false): boolean {
  const R = H.recognize
  const pass = b.stats.groups >= R.minGroups && b.stats.sat / b.stats.groups >= R.satisfaction
  if (b.recognized || isSnack(b.kind)) return pass
  const miss = recognizeMissing(b)
  if (miss.length) {
    // hẹn rồi mà tới ngày chấm lại tụt điều kiện: phải nói rõ vì sao chưa được
    if (invited) {
      b.criticWait = state.day + R.wait
      notify(state, b.owner, `${b.name} chưa được công nhận vì tới ngày chấm còn thiếu: ${miss.join(', ')}. ${R.wait} ngày nữa mời lại được.`, 'xau')
    }
    return pass
  }
  if (pass) {
    b.recognized = true
    notify(state, null, `${b.name} của ${state.players[b.owner]!.name} được nhà phê bình công nhận!`, 'tot', [b.owner])
  } else {
    b.criticWait = state.day + R.wait
    notify(state, b.owner, `${b.name} chưa qua được lần chấm này: ${b.stats.groups} nhóm (cần ${R.minGroups}), hài lòng ${Math.round((b.stats.sat / Math.max(1, b.stats.groups)) * 100)}% (cần ${Math.round(R.satisfaction * 100)}%). ${R.wait} ngày nữa mời lại được.`, 'xau')
  }
  return pass
}

export function giveGems(state: GameState, p: Player, n: number) {
  p.gems += n
  void state
}
export function checkAchievements(state: GameState, p: Player, profit: number) {
  const bs = branchesOf(state, p.id)
  const top = p.staff.reduce((m, s) => Math.max(m, s.rarity), 0)
  const dishes = p.owned.length - BASIC_IDS.length
  const done: Record<string, boolean> = {
    khach100: p.served >= 100, khach2000: p.served >= 2000, khach20000: p.served >= 20000, quan2: bs.length >= 2, quan5: bs.length >= 5, quan15: bs.length >= 15,
    congNhan: bs.some((b) => b.recognized), nhanVienS: top >= 3, nhanVienSSS: top >= 5, nhanVienMax: top >= 6, mon25: dishes >= 25, mon100: dishes >= 100, dauGia: p.auctionsWon > 0, lai5000: profit >= 5000,
  }
  for (const a of ACHIEVEMENTS) {
    if (!done[a.id] || p.achievements.includes(a.id)) continue
    p.achievements.push(a.id)
    gainXp(state, p, 'thanhTuu', a.xp)
    if (!p.isAI) notify(state, p.id, `Thành tựu "${a.name}", thêm điểm nhà đầu tư.`, 'tot')
  }
}
