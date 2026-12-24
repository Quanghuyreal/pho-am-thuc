import { CONFIG } from '../config.ts'
import type { Candidate, GameState, Player, Role, SkillId, Staff } from '../types.ts'
import { costMul, progress, xpMul } from './pace.ts'
import { rnd, rndInt, rndPick, rndWeighted } from './rng.ts'

const S = CONFIG.staff

/** tốc độ = tốc độ gốc x (1 + 0,15 x (sao - 1)) x (1 + 0,08 x (cấp - 1)) */
export const staffSpeed = (star: number, level: number, base = 1) => base * (1 + S.starStep * (star - 1)) * (1 + S.levelStep * (level - 1))

export const fairWage = (role: Role, star: number, level: number) => Math.round(S.baseWage[role] * (1 + S.wageStarStep * (star - 1)) * (1 + S.wageLevelStep * (level - 1)))
export const fairWageOf = (s: Pick<Staff, 'role' | 'star' | 'level'>) => fairWage(s.role, s.star, s.level)

export const xpNeeded = (level: number) => S.xpBase * level ** S.xpExp

export function addXp(state: GameState, s: Staff, amount: number, school: boolean): boolean {
  if (s.level >= S.maxLevel) return false
  s.xp += amount * xpMul(state) * (1 + (school ? S.schoolXpBonus : 0) + (s.skill === 'hamHoc' ? CONFIG.skills.hamHoc.value : 0))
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

export const trainCost = (state: GameState, s: Staff, school: boolean) => Math.round((S.trainCostBase + S.trainCostLevel * s.level) * costMul(state) * (1 + 0.25 * (s.star - 1)) * (school ? 1 - S.schoolTrainDiscount : 1))

export function moodFactor(mood: number): number {
  const m = CONFIG.mood
  if (mood >= m.slowBelow) return 1
  return m.slowMin + (1 - m.slowMin) * Math.max(0, mood / m.slowBelow)
}

/** Tốc độ thật của một người khi đang làm (chưa tính thiết bị và quản lý) */
export function workSpeed(s: Staff): number {
  return staffSpeed(s.star, s.level) * moodFactor(s.mood) * (s.skill === 'chamChi' ? 1 + CONFIG.skills.chamChi.value : 1)
}

export function managerBonus(managers: Staff[]): number {
  let best = 0
  for (const m of managers) {
    const v = (S.manager.base + S.manager.perStar * m.star + S.manager.perLevel * (m.level - 1) + (m.skill === 'lanhDao' ? CONFIG.skills.lanhDao.value : 0)) * moodFactor(m.mood)
    if (v > best) best = v
  }
  return best
}

/** Mức hài lòng tiến dần về mức phù hợp với lương và khối lượng công việc */
export function moodTarget(s: Staff): number {
  const m = CONFIG.mood
  const wage = (s.wage / fairWageOf(s) - 1) * m.wageWeight
  let over = Math.max(0, s.load - m.overworkFrom) * m.overworkWeight
  if (s.skill === 'chamChi') over *= m.hardworkingRelief
  return Math.max(0, Math.min(100, m.base + wage - over))
}
export function dailyMood(s: Staff) {
  s.load = Math.min(1, s.busy / CONFIG.time.openSeconds)
  s.busy = 0
  s.mood += (moodTarget(s) - s.mood) * CONFIG.mood.adapt
}

const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Huỳnh', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
const MALE = ['Tí', 'Tèo', 'Hùng', 'Dũng', 'Phúc', 'Lộc', 'Tài', 'Khoa', 'Bình', 'Sơn', 'Nam', 'Đạt', 'Vinh', 'Thắng', 'Cường', 'Hậu']
const FEMALE = ['Lan', 'Hoa', 'Mai', 'Đào', 'Cúc', 'Thắm', 'Hạnh', 'Nga', 'Thu', 'Hiền', 'Yến', 'Liên', 'Sen', 'Bông', 'Na', 'Lụa']

/** Kiểu ngoại hình lẻ là nữ, chẵn là nam (khớp với hình vẽ) */
export function randomName(state: GameState, look: number) {
  return `${rndPick(state, LAST)} ${rndPick(state, look % 2 ? FEMALE : MALE)}`
}
export function randomSkill(state: GameState, role: Role): SkillId | null {
  if (rnd(state) > S.skillChance) return null
  const list = (Object.keys(CONFIG.skills) as SkillId[]).filter((k) => CONFIG.skills[k].roles.includes(role))
  return rndPick(state, list)
}

export function makeCandidate(state: GameState, role: Role): Candidate {
  const star = 1 + rndWeighted(state, S.starWeights)
  const maxLv = 1 + Math.floor(Math.min(1.2, progress(state)) * 5)
  const level = rndInt(state, 1, maxLv)
  const look = rndInt(state, 0, 9)
  return { id: state.nextId++, name: randomName(state, look), role, star, level, skill: randomSkill(state, role), ask: Math.round(fairWage(role, star, level) * (0.94 + rnd(state) * 0.16)), look }
}

const CYCLE: Role[] = ['chef', 'waiter', 'cleaner', 'cashier', 'chef', 'waiter', 'manager', 'chef', 'waiter', 'cleaner', 'chef', 'waiter', 'cashier', 'manager', 'chef', 'waiter', 'cleaner', 'chef']
export function refreshMarket(state: GameState) {
  const n = S.marketBase + S.marketPerPlayer * state.players.filter((p) => !p.bankrupt).length
  state.market = Array.from({ length: n }, (_, i) => makeCandidate(state, CYCLE[i % CYCLE.length]!))
  state.offers = []
  state.offerEnds = {}
}

export function hireStaff(state: GameState, p: Player, c: Candidate, branchId: number, wage: number): Staff {
  const s: Staff = { id: c.id, name: c.name, role: c.role, star: c.star, level: c.level, xp: 0, skill: c.skill, wage, mood: CONFIG.mood.start, branchId, look: c.look, task: null, busy: 0, load: 0.5, trainedDay: 0 }
  p.staff.push(s)
  return s
}
