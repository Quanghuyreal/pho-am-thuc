import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { closeHire } from '../src/shared/rules/engine.ts'
import { addXp, fairWage, moodTarget, staffSpeed, workSpeed, xpNeeded } from '../src/shared/rules/staff.ts'
import { game, seconds, toClosed } from './helpers.ts'

describe('tốc độ nhân viên theo sao và cấp', () => {
  it('đúng công thức', () => {
    expect(staffSpeed(1, 1)).toBe(1)
    expect(staffSpeed(5, 1)).toBeCloseTo(1.6)
    expect(staffSpeed(1, 10)).toBeCloseTo(1.72)
    expect(staffSpeed(3, 4, 2)).toBeCloseTo(2 * 1.3 * 1.24)
    expect(staffSpeed(5, 10)).toBeCloseTo(1.6 * 1.72)
  })
  it('sao hoặc cấp cao hơn thì luôn nhanh hơn và lương hợp lý cao hơn', () => {
    for (let star = 1; star <= 5; star++)
      for (let lv = 1; lv <= 10; lv++) {
        if (star < 5) expect(staffSpeed(star + 1, lv)).toBeGreaterThan(staffSpeed(star, lv))
        if (lv < 10) expect(staffSpeed(star, lv + 1)).toBeGreaterThan(staffSpeed(star, lv))
        if (star < 5) expect(fairWage('chef', star + 1, lv)).toBeGreaterThan(fairWage('chef', star, lv))
      }
  })
  it('đầu bếp giỏi nấu xong nhanh hơn trong quán thật', () => {
    const cookTime = (star: number, level: number) => {
      const s = game(1)
      Object.assign(s.players[0]!.staff[0]!, { star, level })
      s.players[0]!.menu = ['pho']
      for (let i = 0; i < 4000; i++) {
        seconds(s, 0.25)
        const t = s.players[0]!.staff[0]!.task
        const c = t && s.branches[0]!.customers.find((x) => x.id === t.target)
        if (t?.kind === 'cook' && c?.size === 1) return t.dur
      }
      throw new Error('không thấy ai nấu')
    }
    expect(cookTime(1, 1) / cookTime(5, 5)).toBeCloseTo(staffSpeed(5, 5), 1)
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
    c.wage = fairWage(c.role, c.star, c.level)
    c.load = 1
    expect(moodTarget(c)).toBeLessThan(normal)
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
    while (p.staff.length < CONFIG.staff.capBase) p.staff.push({ ...p.staff[0]!, id: s.nextId++ })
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
  it('ứng viên không còn thì bỏ qua', () => {
    const s = game(1)
    closeHire(s, 999999)
    expect(s.players[0]!.staff.length).toBe(2)
  })
})
