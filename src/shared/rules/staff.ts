import { CONFIG, RARITY } from '../config.ts'
import { SKILL, skillsOf, SHARED_FX, type FxKey } from '../data/skills.ts'
import type { Candidate, EnhanceResult, GameState, Player, Role, SkillId, Staff } from '../types.ts'
import { dropIndex, hasSchool } from './land.ts'
import { costMul, progress, roundCost, xpMul, type Timed } from './pace.ts'
import { unlocked } from './unlock.ts'
import { rnd, rndInt, rndPick, rndWeighted } from './rng.ts'

const S = CONFIG.staff
export const MAX_RARITY = RARITY.length - 1
type Rank = Pick<Staff, 'rarity' | 'star' | 'level'>

/** tốc độ = gốc x 1,2^bậc x (1 + 0,04 x (sao - 1)) x (1 + 0,08 x (cấp - 1)) */
export const staffSpeed = (s: Rank, base = 1) => base * S.rarityStep ** s.rarity * (1 + S.starStep * (s.star - 1)) * (1 + S.levelStep * (s.level - 1))
export const rankName = (s: Pick<Staff, 'rarity' | 'star'>) => `${RARITY[s.rarity]} ${s.star} sao`

export const fairWageOf = (s: Rank & { role: Role }) =>
  Math.round(S.baseWage[s.role] * S.wageRarityStep ** s.rarity * (1 + S.wageStarStep * (s.star - 1)) * (1 + S.wageLevelStep * (s.level - 1)))

// ---------- skill ----------
export const skillSlots = (rarity: number) => S.skillSlots[rarity]!
export const ownFx = (s: Pick<Staff, 'skills'>, key: FxKey) => {
  let v = 0
  for (const k of s.skills) v += SKILL[k]?.fx[key] ?? 0
  return v
}
/** Tác dụng chung của cả quán: mỗi skill chỉ tính một lần dù nhiều người có */
export function sharedFx(staff: Pick<Staff, 'skills'>[]): Record<FxKey, number> {
  const out = Object.fromEntries(SHARED_FX.map((k) => [k, 0])) as Record<FxKey, number>
  const seen = new Set<string>()
  for (const s of staff)
    for (const k of s.skills) {
      if (seen.has(k)) continue
      seen.add(k)
      for (const [f, v] of Object.entries(SKILL[k]?.fx ?? {})) if (f in out) out[f as FxKey] += v!
    }
  return out
}

// ---------- kinh nghiệm ----------
export const xpNeeded = (level: number) => S.xpBase * level ** S.xpExp
export function addXp(state: GameState, s: Staff, amount: number, school: boolean, teach = 0): boolean {
  if (s.level >= S.maxLevel) return false
  s.xp += amount * xpMul(state) * (1 + (school ? S.schoolXpBonus : 0) + teach + (s.skills.length ? ownFx(s, 'learn') : 0))
  return checkLevel(s)
}
export function checkLevel(s: Staff): boolean {
  let up = false
  while (s.level < S.maxLevel && s.xp >= xpNeeded(s.level)) {
    s.xp -= xpNeeded(s.level)
    s.level++
    up = true
  }
  if (s.level >= S.maxLevel) s.xp = 0
  return up
}
export const trainCost = (state: GameState, s: Staff, school: boolean) => roundCost((S.trainCostBase + S.trainCostLevel * s.level) * costMul(state) * (1 + 0.2 * s.rarity) * (school ? 1 - S.schoolTrainDiscount : 1))

// ---------- nâng sao và đập thẻ ----------
export const starUpCost = (state: Timed, s: Pick<Staff, 'rarity' | 'star'>) => roundCost(S.starUp.base * s.star ** S.starUp.starExp * S.starUp.rarityMul ** s.rarity * costMul(state))
export const enhanceCost = (state: Timed, rarity: number) => roundCost((S.enhance.cost[rarity] ?? 0) * costMul(state))
/** Tỉ lệ thành công của lần đập tiếp theo, đã cộng dồn các lần thất bại */
export const enhanceRate = (rarity: number, fails: number) => (rarity >= MAX_RARITY ? 0 : Math.min(1, Math.round((S.enhance.rate[rarity]! + S.enhance.bonus[rarity]! * fails) * 1000) / 1000))
export const canEnhance = (s: Pick<Staff, 'rarity' | 'star'>) => s.rarity < MAX_RARITY && s.star >= S.maxStar

/** Đập thẻ: một lần, hoặc liên tiếp trong ngân sách. Thất bại chỉ mất xu. Nơi gọi phải kiểm tra điều kiện trước. */
export function enhance(state: GameState, p: Player, s: Staff, budget: number): EnhanceResult {
  const cost = enhanceCost(state, s.rarity)
  const r: EnhanceResult = { tries: 0, success: false, spent: 0, rarity: s.rarity }
  while (r.spent + cost <= budget) {
    r.tries++
    r.spent += cost
    if (rnd(state) < enhanceRate(s.rarity, s.fails)) {
      r.success = true
      s.rarity++
      s.star = 1
      s.fails = 0
      break
    }
    s.fails++
  }
  p.cash -= r.spent
  s.invested += r.spent
  r.rarity = s.rarity
  return r
}

// ---------- tinh thần ----------
export function moodFactor(mood: number): number {
  const m = CONFIG.mood
  if (mood >= m.slowBelow) return 1
  return m.slowMin + (1 - m.slowMin) * Math.max(0, mood / m.slowBelow)
}
/** Tốc độ thật khi đang làm (chưa tính thiết bị, quản lý và skill theo việc) */
export const workSpeed = (s: Staff) => staffSpeed(s) * moodFactor(s.mood)

export function managerBonus(managers: Staff[]): number {
  let best = 0
  for (const m of managers) best = Math.max(best, (S.manager.base + S.manager.perRarity * m.rarity + S.manager.perStar * (m.star - 1) + S.manager.perLevel * (m.level - 1)) * moodFactor(m.mood))
  return best
}
/** Mức hài lòng tiến dần về mức phù hợp với lương và khối lượng công việc */
export function moodTarget(s: Staff, bonus = 0): number {
  const m = CONFIG.mood
  const wage = (s.wage / fairWageOf(s) - 1) * m.wageWeight
  const over = Math.max(0, s.load - m.overworkFrom) * m.overworkWeight * (1 - ownFx(s, 'tireless'))
  return Math.max(0, Math.min(100, m.base + wage - over + bonus))
}
export function dailyMood(s: Staff, bonus = 0) {
  s.load = Math.min(1, s.busy / CONFIG.time.openSeconds)
  s.busy = 0
  s.mood += (moodTarget(s, bonus) - s.mood) * CONFIG.mood.adapt
}
/** Tiền bồi thường cho chủ cũ khi mời người từ bậc S trở lên */
export const poachFee = (s: Pick<Staff, 'rarity' | 'invested'>) => (s.rarity >= S.poachPayFrom ? Math.round(s.invested * S.poachPayShare) : 0)

// ---------- chợ tuyển dụng ----------
const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Huỳnh', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
const MALE = ['Tí', 'Tèo', 'Hùng', 'Dũng', 'Phúc', 'Lộc', 'Tài', 'Khoa', 'Bình', 'Sơn', 'Nam', 'Đạt', 'Vinh', 'Thắng', 'Cường', 'Hậu']
const FEMALE = ['Lan', 'Hoa', 'Mai', 'Đào', 'Cúc', 'Thắm', 'Hạnh', 'Nga', 'Thu', 'Hiền', 'Yến', 'Liên', 'Sen', 'Bông', 'Na', 'Lụa']
/** Kiểu ngoại hình lẻ là nữ, chẵn là nam (khớp với hình vẽ) */
export const randomName = (state: GameState, look: number) => `${rndPick(state, LAST)} ${rndPick(state, look % 2 ? FEMALE : MALE)}`
export function randomSkills(state: GameState, role: Role, n: number): SkillId[] {
  const pool = skillsOf(role).map((k) => k.id)
  return Array.from({ length: Math.min(n, pool.length) }, () => pool.splice(rndInt(state, 0, pool.length - 1), 1)[0]!)
}

export function makeCandidate(state: GameState, role: Role): Candidate {
  const rarity = rndWeighted(state, S.marketRarity)
  const star = 1 + rndWeighted(state, S.marketStar)
  const level = rndInt(state, 1, 1 + Math.floor(Math.min(1.2, progress(state)) * 5))
  const look = rndInt(state, 0, 9)
  const c = { id: state.nextId++, name: randomName(state, look), role, rarity, star, level, skills: randomSkills(state, role, skillSlots(rarity)), ask: 0, look }
  c.ask = Math.round(fairWageOf(c) * (0.94 + rnd(state) * 0.16))
  return c
}

const CYCLE: Role[] = ['chef', 'waiter', 'cleaner', 'cashier', 'chef', 'waiter', 'manager', 'chef', 'waiter', 'cleaner', 'chef', 'waiter', 'cashier', 'manager', 'chef', 'waiter', 'cleaner', 'chef']
/** Mấy ngày đầu ai cũng cần người dọn bàn và thu ngân cho quán đầu tiên, nên chợ có nhiều hai nghề này hơn */
const EARLY: Role[] = ['cleaner', 'chef', 'waiter', 'cleaner', 'cashier', 'cleaner', 'waiter', 'chef', 'cleaner']
export function refreshMarket(state: GameState) {
  const alive = state.players.filter((p) => !p.bankrupt).length
  const n = Math.min(S.marketMax, S.marketBase + S.marketPerPlayer * alive + Math.floor(S.marketPerShop * state.branches.length))
  const cycle = state.day <= S.marketEarlyDays ? EARLY : CYCLE
  state.market = Array.from({ length: n }, (_, i) => makeCandidate(state, cycle[i % cycle.length]!))
  // có nhà hàng đủ cấp thì chợ mới có người tiếp thị
  if (state.players.some((p) => unlocked(state, p, 'tiepThi'))) for (let i = 0; i < CONFIG.marketing.market; i++) state.market.push(makeCandidate(state, 'marketer'))
  state.offers = []
  state.offerEnds = {}
}

export function hireStaff(state: GameState, p: Player, c: Candidate, branchId: number, wage: number): Staff {
  const s: Staff = {
    id: c.id, name: c.name, role: c.role, rarity: c.rarity, star: c.star, level: c.level, xp: 0, skills: [...c.skills], fails: 0, invested: 0, wage, mood: CONFIG.mood.start, branchId, look: c.look,
    task: null, busy: 0, load: 0.5, trainedDay: 0,
  }
  p.staff.push(s)
  dropIndex(state)
  return s
}
export { hasSchool }
