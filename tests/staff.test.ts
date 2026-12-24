import { describe, expect, it } from 'vitest'
import { CONFIG, RARITY } from '../src/shared/config.ts'
import { SKILLS, skillsOf } from '../src/shared/data/skills.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { closeHire } from '../src/shared/rules/engine.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { addXp, enhance, enhanceCost, enhanceRate, fairWageOf, makeCandidate, moodTarget, poachFee, skillSlots, staffSpeed, starUpCost, workSpeed, xpNeeded } from '../src/shared/rules/staff.ts'
import type { GameState, Role } from '../src/shared/types.ts'
import { game, own, seconds, toClosed } from './helpers.ts'

const smash = (s: GameState, staff: number, budget?: number) => (applyAction(s, 0, { type: 'enhance', staff, budget }) as { enhance: { tries: number; spent: number; success: boolean } }).enhance
const ROLES: Role[] = ['chef', 'waiter', 'cleaner', 'cashier', 'manager']

describe('tốc độ nhân viên theo bậc, sao và cấp', () => {
  it('đúng công thức', () => {
    expect(staffSpeed({ rarity: 0, star: 1, level: 1 })).toBe(1)
    expect(staffSpeed({ rarity: 0, star: 5, level: 1 })).toBeCloseTo(1.16)
    expect(staffSpeed({ rarity: 0, star: 1, level: 10 })).toBeCloseTo(1.72)
    expect(staffSpeed({ rarity: 3, star: 1, level: 1 })).toBeCloseTo(1.2 ** 3)
    expect(staffSpeed({ rarity: 2, star: 3, level: 4 }, 2)).toBeCloseTo(2 * 1.44 * 1.08 * 1.24)
    // người giỏi nhất nhanh khoảng 6 lần người mới
    expect(staffSpeed({ rarity: 6, star: 5, level: 10 })).toBeCloseTo(1.2 ** 6 * 1.16 * 1.72)
    expect(staffSpeed({ rarity: 6, star: 5, level: 10 })).toBeGreaterThan(5.5)
  })
  it('lên bậc luôn mạnh hơn 5 sao của bậc trước; lương tăng chậm hơn tốc độ', () => {
    for (let r = 0; r < RARITY.length - 1; r++)
      for (const level of [1, 5, 10]) {
        const old = { rarity: r, star: 5, level }
        const up = { rarity: r + 1, star: 1, level }
        expect(staffSpeed(up)).toBeGreaterThan(staffSpeed(old))
        const c = { rarity: r, star: 1, level }
        for (const role of ROLES) {
          expect(fairWageOf({ ...up, role })).toBeGreaterThan(fairWageOf({ ...c, role }))
          expect(fairWageOf({ ...up, role }) / fairWageOf({ ...c, role })).toBeLessThan(staffSpeed(up) / staffSpeed(c))
        }
      }
  })
  it('làm việc thì lên cấp, tối đa cấp 10', () => {
    const s = game(1)
    const c = s.players[0]!.staff[0]!
    addXp(s, c, xpNeeded(1) * 1.01, false)
    expect(c.level).toBe(2)
    addXp(s, c, 1e9, false)
    expect(c.level).toBe(10)
  })
  it('chán nản thì làm chậm; lương thấp và quá tải làm giảm hài lòng', () => {
    const c = game(1).players[0]!.staff[0]!
    const base = workSpeed(c)
    c.mood = 10
    expect(workSpeed(c)).toBeLessThan(base)
    const normal = moodTarget(c)
    c.wage *= 0.7
    expect(moodTarget(c)).toBeLessThan(normal)
    c.wage = fairWageOf(c)
    c.load = 1
    expect(moodTarget(c)).toBeLessThan(normal)
  })
  it('nhân viên khởi đầu bậc C 1 sao; chợ chỉ có C, B, A, S từ 1 đến 3 sao đúng tỉ lệ', () => {
    const s = game(2)
    for (const p of s.players) for (const x of p.staff) expect([x.rarity, x.star]).toEqual([0, 1])
    const n = [0, 0, 0, 0, 0, 0, 0]
    for (let i = 0; i < 20000; i++) {
      const c = makeCandidate(s, 'chef')
      n[c.rarity]!++
      expect(c.star).toBeLessThanOrEqual(3)
      expect(c.skills.length).toBe(skillSlots(c.rarity))
    }
    ;[60, 27, 10, 3, 0, 0, 0].forEach((want, i) => expect(Math.abs(n[i]! / 200 - want)).toBeLessThan(1.5))
  })
})

describe('nâng sao và đập thẻ', () => {
  const rich = () => {
    const s = game(1)
    const p = s.players[0]!
    p.cash = 1e9
    return { s, p, x: p.staff[0]! }
  }
  it('nâng sao chắc chắn thành công, tối đa 5 sao', () => {
    const { s, p, x } = rich()
    for (let star = 1; star < 5; star++) {
      const cost = starUpCost(s, x)
      const cash = p.cash
      expect(applyAction(s, 0, { type: 'starUp', staff: x.id }).ok).toBe(true)
      expect(x.star).toBe(star + 1)
      expect(p.cash).toBe(cash - cost)
    }
    expect(applyAction(s, 0, { type: 'starUp', staff: x.id }).ok).toBe(false)
  })
  it('chỉ đập được khi đủ 5 sao, đủ tiền và chưa ở bậc cao nhất', () => {
    const { s, p, x } = rich()
    x.star = 4
    expect(applyAction(s, 0, { type: 'enhance', staff: x.id }).ok).toBe(false)
    x.star = 5
    p.cash = enhanceCost(s, 0) - 1
    expect(applyAction(s, 0, { type: 'enhance', staff: x.id }).ok).toBe(false)
    expect(x.fails).toBe(0)
    p.cash = 1e9
    expect(applyAction(s, 0, { type: 'enhance', staff: x.id }).ok).toBe(true)
    Object.assign(x, { rarity: 6, star: 5 })
    expect(applyAction(s, 0, { type: 'enhance', staff: x.id }).ok).toBe(false)
  })
  it('thất bại chỉ mất xu và cộng dồn tỉ lệ; thành công lên bậc, về 1 sao, giữ cấp và skill, đặt lại tỉ lệ', () => {
    const { s, p, x } = rich()
    Object.assign(x, { rarity: 3, star: 5, level: 7 })
    const skills = [...x.skills]
    let fails = 0
    for (;;) {
      const cash = p.cash
      const r = smash(s, x.id)
      expect(p.cash).toBe(cash - enhanceCost(s, 3))
      expect(x.level).toBe(7)
      expect(x.skills).toEqual(skills)
      if (r.success) break
      fails++
      expect(x).toMatchObject({ rarity: 3, star: 5, fails })
      expect(enhanceRate(3, x.fails)).toBeCloseTo(Math.min(1, 0.25 + 0.06 * fails))
    }
    expect(x).toMatchObject({ rarity: 4, star: 1, fails: 0 })
  })
  it('đập liên tiếp dừng khi thành công và không vượt ngân sách', () => {
    const { s, p, x } = rich()
    const cost = enhanceCost(s, 5)
    for (let i = 0; i < 60; i++) {
      Object.assign(x, { rarity: 5, star: 5, fails: 0 })
      const cash = p.cash
      const budget = cost * 4 + 10
      const r = smash(s, x.id, budget)
      expect(r.spent).toBe(r.tries * cost)
      expect(r.spent).toBeLessThanOrEqual(budget)
      expect(cash - p.cash).toBe(r.spent)
      if (!r.success) expect(r.tries).toBe(4)
    }
    expect(applyAction(s, 0, { type: 'enhance', staff: x.id, budget: 5 }).ok).toBe(false)
  })
  it('10.000 lần đập mỗi bậc cho đúng tỉ lệ công bố', () => {
    const { s, p, x } = rich()
    const { rate, bonus } = CONFIG.staff.enhance
    expect(rate).toEqual([0.8, 0.6, 0.4, 0.25, 0.15, 0.08])
    expect(bonus).toEqual([0.1, 0.1, 0.08, 0.06, 0.05, 0.04])
    for (let r = 0; r < 6; r++) {
      const cost = enhanceCost(s, r)
      const tries: number[] = []
      const wins: number[] = []
      let n = 0
      while (n < 10000) {
        Object.assign(x, { rarity: r, star: 5, fails: 0 })
        for (;;) {
          const f = x.fails
          n++
          p.cash = 1e9
          tries[f] = (tries[f] ?? 0) + 1
          if (enhance(s, p, x, cost).success) {
            wins[f] = (wins[f] ?? 0) + 1
            break
          }
        }
      }
      // từng nấc cộng dồn đều khớp, sai số trong 4 độ lệch chuẩn
      tries.forEach((t, f) => {
        const want = Math.min(1, rate[r]! + bonus[r]! * f)
        expect(Math.abs((wins[f] ?? 0) / t - want), `bậc ${RARITY[r]} sau ${f} lần thất bại`).toBeLessThan(4 * Math.sqrt((want * (1 - want)) / t) + 1e-9)
      })
    }
  })
})

describe('skill', () => {
  it('mỗi vai trò có ít nhất 8 skill riêng, không dùng chung', () => {
    for (const r of ROLES) expect(skillsOf(r).length).toBeGreaterThanOrEqual(8)
    expect(new Set(SKILLS.map((k) => k.id)).size).toBe(SKILLS.length)
    expect(new Set(SKILLS.map((k) => k.name)).size).toBe(SKILLS.length)
  })
  it('số ô theo bậc; chỉ học skill đúng vai trò, không trùng, khi còn ô trống', () => {
    expect(RARITY.map((_, i) => skillSlots(i))).toEqual([1, 1, 2, 3, 4, 5, 6])
    const s = game(1)
    const x = s.players[0]!.staff[0]!
    const free = skillsOf('chef').map((k) => k.id).filter((k) => !x.skills.includes(k))
    const learn = (skill: string) => applyAction(s, 0, { type: 'learnSkill', staff: x.id, skill }).ok
    expect(x.skills.length).toBe(1)
    expect(learn(free[0]!)).toBe(false)
    x.rarity = 2
    expect(learn(skillsOf('waiter')[0]!.id)).toBe(false)
    expect(learn(x.skills[0]!)).toBe(false)
    expect(learn(free[0]!)).toBe(true)
    expect(learn(free[1]!)).toBe(false)
  })
})

describe('chợ tuyển dụng chung', () => {
  it('ai trả lương cao hơn thì được', () => {
    const s = game(2)
    const c = s.market[0]!
    expect(applyAction(s, 0, { type: 'hire', candidate: c.id, branch: s.branches[0]!.id, wage: c.ask }).ok).toBe(true)
    expect(applyAction(s, 1, { type: 'hire', candidate: c.id, branch: s.branches[1]!.id, wage: c.ask + 5 }).ok).toBe(true)
    seconds(s, CONFIG.staff.hireWindow + 1)
    expect(s.players[1]!.staff.some((x) => x.id === c.id)).toBe(true)
    expect(s.players[0]!.staff.some((x) => x.id === c.id)).toBe(false)
    expect(s.market.some((x) => x.id === c.id)).toBe(false)
  })
  it('từ chối lương thấp hơn yêu cầu và khi hết chỗ', () => {
    const s = game(1)
    const c = s.market[0]!
    expect(applyAction(s, 0, { type: 'hire', candidate: c.id, branch: s.branches[0]!.id, wage: c.ask - 1 }).ok).toBe(false)
    const p = s.players[0]!
    while (p.staff.length < CONFIG.staff.cap[0]!) p.staff.push({ ...p.staff[0]!, id: s.nextId++ })
    dropCache(s)
    expect(applyAction(s, 0, { type: 'hire', candidate: c.id, branch: s.branches[0]!.id, wage: c.ask }).ok).toBe(false)
  })
  it('đào tạo mất tiền và mỗi người một lần mỗi ngày', () => {
    const s = game(1)
    toClosed(s)
    const p = s.players[0]!
    const st = p.staff[0]!
    const cash = p.cash
    expect(applyAction(s, 0, { type: 'train', staff: st.id }).ok).toBe(true)
    expect(p.cash).toBeLessThan(cash)
    expect(applyAction(s, 0, { type: 'train', staff: st.id }).ok).toBe(false)
  })
  it('mời nhân viên bất mãn của đối thủ, chủ tăng lương kịp thì giữ được', () => {
    for (const keep of [false, true]) {
      const s = game(2)
      const st = s.players[1]!.staff[0]!
      st.mood = 30
      st.wage = 25
      own(s, 0, s.branches[0]!.lot)
      expect(applyAction(s, 0, { type: 'poach', staff: st.id, branch: s.branches[0]!.id, wage: 60 }).ok).toBe(true)
      if (keep) applyAction(s, 1, { type: 'setWage', staff: st.id, wage: 70 })
      toClosed(s)
      expect(s.players[0]!.staff.some((x) => x.id === st.id)).toBe(!keep)
    }
  })
  it('không mời được người đang vui vẻ', () => {
    const s = game(2)
    expect(applyAction(s, 0, { type: 'poach', staff: s.players[1]!.staff[0]!.id, branch: s.branches[0]!.id, wage: 100 }).ok).toBe(false)
  })
  it('mời người từ bậc S trở lên phải bồi thường chủ cũ 50% số xu đã đầu tư', () => {
    const s = game(2)
    const st = s.players[1]!.staff[0]!
    Object.assign(st, { mood: 10, rarity: 3, invested: 3000 })
    expect(poachFee(st)).toBe(1500)
    expect(poachFee({ rarity: 2, invested: 3000 })).toBe(0)
    const wage = Math.ceil(fairWageOf(st) * 1.3)
    const offer = () => applyAction(s, 0, { type: 'poach', staff: st.id, branch: s.branches[0]!.id, wage }).ok
    expect(offer()).toBe(false)
    s.players[0]!.cash = 20000
    expect(offer()).toBe(true)
    toClosed(s)
    const [a, b] = s.players
    expect(a!.staff.some((x) => x.id === st.id)).toBe(true)
    expect(a!.cash).toBe(20000 + a!.reports[0]!.profit - 1500)
    expect(b!.cash).toBe(CONFIG.start.cash + b!.reports[0]!.profit + 1500)
  })
  it('ứng viên không còn thì bỏ qua', () => {
    const s = game(1)
    closeHire(s, 999999)
    expect(s.players[0]!.staff.length).toBe(2)
  })
})
