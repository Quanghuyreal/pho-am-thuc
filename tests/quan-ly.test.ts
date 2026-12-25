import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { closeHire } from '../src/shared/rules/engine.ts'
import { delegatedWork, findNeeds, usefulness } from '../src/shared/rules/hiring.ts'
import { staffCap, staffOf } from '../src/shared/rules/land.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { fairWageOf, hireStaff, makeCandidate } from '../src/shared/rules/staff.ts'
import type { Candidate, GameState, LostReason, Role, Staff } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { game, grow } from './helpers.ts'

const H = CONFIG.hiring
const cand = (s: GameState, role: Role, over: Partial<Candidate> = {}) => {
  const c = { ...makeCandidate(s, role), rarity: 0, star: 1, level: 1, skills: [], ...over }
  c.ask = over.ask ?? fairWageOf(c)
  s.market.push(c)
  return c
}
/** Quán có quản lý bậc cao nhất (không chấm sai), mỗi nghề một người, đã giao việc */
function shop(loads: Partial<Record<Role, number>> = {}, lost: Partial<Record<LostReason, number>> = {}, groups = 25) {
  const s = game(2)
  const p = s.players[0]!
  const b = s.branches[0]!
  grow(s, b, { level: 12 })
  p.cash = 1e5
  p.staff = []
  s.market = []
  s.offers = []
  const add = (role: Role, over: Partial<Staff> = {}) => {
    const c = cand(s, role)
    s.market = []
    const x = hireStaff(s, p, c, b.id, fairWageOf(c))
    return Object.assign(x, { rarity: 0, star: 1, level: 1, skills: [], load: loads[role] ?? 0.5 }, over)
  }
  add('manager', { rarity: 6 })
  const crew = { chef: add('chef'), waiter: add('waiter'), cleaner: add('cleaner'), cashier: add('cashier') }
  const none = { ban: 0, don: 0, goiMon: 0, bep: 0, bung: 0, thuNgan: 0 }
  b.recent = [1, 2].map((day) => ({ day, groups, sat: 0.8, lost: { ...none, ...lost } }))
  b.delegated = true
  return { s, p, b, add, crew }
}

describe('quản lý tuyển người', () => {
  it('tìm khâu nghẽn theo lý do khách bỏ về', () => {
    const { s, b } = shop({ cleaner: 0.95 }, { don: 12 })
    const { needs } = findNeeds(s, b, 2)
    expect(needs[0]!.role).toBe('cleaner')
    expect(needs[0]!.why).toContain('bàn chưa kịp dọn')
  })
  it('không nghẽn ở đâu thì không tuyển, dù khách bỏ về vì hết bàn, và ghi lý do', () => {
    const { s, b } = shop({}, { ban: 20 })
    for (const r of ['chef', 'waiter', 'cleaner', 'cashier'] as Role[]) cand(s, r, { rarity: 3 })
    delegatedWork(s)
    expect(s.offers).toHaveLength(0)
    expect(b.managerLog[0]!.text).toContain('hết bàn')
  })
  it('bếp nghẽn vì thiếu bếp nấu thì không thuê thêm đầu bếp', () => {
    const { s, b } = shop({ chef: 1 }, { bep: 10 })
    b.items = b.items.filter((i) => !i.t.startsWith('bep')).concat(b.items.filter((i) => i.t.startsWith('bep') && i.on).slice(0, 1))
    const { needs, note } = findNeeds(s, b, 2)
    expect(needs.some((n) => n.role === 'chef')).toBe(false)
    expect(note).toContain('mua thêm bếp')
  })
  it('chọn người giỏi hơn khi lợi hơn phần lương trả thêm, và ghi một dòng lý do', () => {
    const { s, b } = shop({ waiter: 1 }, { goiMon: 15 }, 12)
    cand(s, 'waiter')
    const good = cand(s, 'waiter', { rarity: 2, star: 3 })
    delegatedWork(s)
    const mine = s.offers.filter((o) => s.market.find((c) => c.id === o.candidateId)!.role === 'waiter')
    expect(mine.map((o) => o.candidateId)).toEqual([good.id])
    expect(b.managerLog.some((x) => x.text.includes(good.name) && x.text.includes('vì'))).toBe(true)
  })
  it('bàn đã hết sức chứa thì không tuyển thêm dù mọi người đều bận', () => {
    const { s, b } = shop({ waiter: 1 }, { goiMon: 15 }, 80)
    cand(s, 'waiter', { rarity: 2 })
    delegatedWork(s)
    expect(s.offers).toHaveLength(0)
    expect(b.managerLog.some((x) => x.text.includes('sức chứa'))).toBe(true)
  })
  it('hai người ngang bậc thì chọn người có skill hợp thực đơn', () => {
    const { s, b } = shop()
    const skill = { skills: ['daoThot'] }
    expect(usefulness({ role: 'chef', rarity: 1, star: 1, level: 1, ...skill }, b)).toBeGreaterThan(usefulness({ role: 'chef', rarity: 1, star: 1, level: 1, skills: [] }, b))
  })
  it('giữ quỹ mấy ngày lương', () => {
    const { s, p, b } = shop({ waiter: 1 }, { goiMon: 15 }, 12)
    cand(s, 'waiter')
    p.cash = p.staff.reduce((a, x) => a + x.wage, 0) * (H.fundDays - 1)
    delegatedWork(s)
    expect(s.offers).toHaveLength(0)
    expect(b.managerLog[0]!.text).toContain('để dành')
  })
  it('thiếu hẳn đầu bếp thì tuyển ngay dù quỹ mỏng', () => {
    const { s, p, crew } = shop()
    p.staff = p.staff.filter((x) => x !== crew.chef)
    const c = cand(s, 'chef')
    p.cash = 400
    delegatedWork(s)
    expect(s.offers.map((o) => o.candidateId)).toContain(c.id)
  })
  it('không bao giờ vượt số chỗ của quán', () => {
    const { s, b, add } = shop({ waiter: 1, chef: 1, cleaner: 1, cashier: 1 }, { goiMon: 30, don: 30 })
    while (staffOf(s, b.id).length < staffCap(b) - 1) add('waiter', { load: 1 })
    for (let i = 0; i < 6; i++) for (const r of ['chef', 'waiter', 'cleaner', 'cashier'] as Role[]) cand(s, r, { rarity: 2 })
    delegatedWork(s)
    expect(s.offers.length).toBeLessThanOrEqual(1)
  })
})

describe('gợi ý đổi người', () => {
  const setup = () => {
    // quán chật chỗ, phục vụ quá tải, chợ có người giỏi hơn hẳn
    const x = shop({ waiter: 1 }, { goiMon: 15 })
    while (staffOf(x.s, x.b.id).length < staffCap(x.b)) x.add('cashier', { load: 0.1 })
    const star = cand(x.s, 'waiter', { rarity: 4, star: 3 })
    return { ...x, star }
  }
  it('chỉ gợi ý, không tự cho nghỉ', () => {
    const { s, p, b, crew, star } = setup()
    const before = p.staff.length
    delegatedWork(s)
    expect(b.managerTip).toMatchObject({ staff: crew.waiter.id, candidate: star.id })
    expect(p.staff).toHaveLength(before)
    expect(s.offers).toHaveLength(0)
    expect(viewFor(s, 0).branches[0]!.managerTip).not.toBeNull()
    // ứng viên đi rồi thì gợi ý tự ẩn
    s.market = []
    expect(viewFor(s, 0).branches[0]!.managerTip).toBeNull()
  })
  it('không gợi ý thay người đã được bỏ tiền nâng cấp hoặc đào tạo', () => {
    const { s, b, crew } = setup()
    crew.waiter.invested = 100
    delegatedWork(s)
    expect(b.managerTip?.staff).not.toBe(crew.waiter.id)
  })
  it('chủ quán đồng ý: người mới vào thì người cũ mới nghỉ, quán vẫn đủ chỗ', () => {
    const { s, p, b, crew, star } = setup()
    delegatedWork(s)
    const t = b.managerTip!
    const n = staffOf(s, b.id).length
    expect(applyAction(s, 0, { type: 'hire', candidate: t.candidate, branch: b.id, wage: t.wage, replace: t.staff }).ok).toBe(true)
    expect(p.staff).toContain(crew.waiter)
    closeHire(s, star.id)
    expect(p.staff.some((x) => x.id === crew.waiter.id)).toBe(false)
    expect(p.staff.some((x) => x.name === star.name && x.rarity === 4)).toBe(true)
    expect(staffOf(s, b.id)).toHaveLength(n)
  })
  it('bị người khác trả cao hơn thì người cũ vẫn ở lại', () => {
    const { s, p, b, crew, star } = setup()
    delegatedWork(s)
    const t = b.managerTip!
    applyAction(s, 0, { type: 'hire', candidate: t.candidate, branch: b.id, wage: t.wage, replace: t.staff })
    s.players[1]!.cash = 1e5
    s.offers.push({ candidateId: star.id, playerId: 1, branchId: s.branches.find((x) => x.owner === 1)!.id, wage: t.wage + 50, at: 0 })
    closeHire(s, star.id)
    expect(p.staff).toContain(crew.waiter)
  })
  it('chỉ đổi được người cùng nghề, cùng quán của mình', () => {
    const { s, b, crew, star } = setup()
    const wage = star.ask
    expect(applyAction(s, 0, { type: 'hire', candidate: star.id, branch: b.id, wage, replace: crew.chef.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'hire', candidate: star.id, branch: b.id, wage, replace: s.players[1]!.staff[0]!.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'hire', candidate: star.id, branch: b.id, wage }).ok).toBe(false)
  })
})

describe('ván lưu cũ', () => {
  it('ván từ bản trước mở được, sổ quản lý trống', () => {
    const { s } = shop()
    const old = JSON.parse(serialize(s))
    old.version = 7
    for (const b of old.branches) {
      delete b.managerLog
      delete b.managerTip
    }
    const t = deserialize(JSON.stringify(old))
    expect(t.branches[0]!.managerLog).toEqual([])
    expect(t.branches[0]!.managerTip).toBeNull()
    expect(t.branches[0]!.delegated).toBe(true)
    delegatedWork(t)
  })
})
