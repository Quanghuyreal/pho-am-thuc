import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { SNACKS } from '../src/shared/data/dishes.ts'
import { skillsOf } from '../src/shared/data/skills.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { createGame } from '../src/shared/rules/engine.ts'
import { staffCap } from '../src/shared/rules/land.ts'
import { CHAIN, criticOdds, marketerMax, promoPower, promoSkill } from '../src/shared/rules/marketing.ts'
import { inviteCost } from '../src/shared/rules/progress.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { fairWageOf, hireStaff, makeCandidate, refreshMarket } from '../src/shared/rules/staff.ts'
import type { GameState, PromoKind, Staff } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, grow, seconds, toClosed, toDay } from './helpers.ts'

const M = CONFIG.marketing
function chain(over: Partial<Staff> = {}) {
  const s = game(2)
  const p = s.players[0]!
  const b = s.branches[0]!
  grow(s, b, { level: 15, reputation: 4.2 })
  p.cash = 1e6
  const c = makeCandidate(s, 'marketer')
  const m = hireStaff(s, p, c, CHAIN, fairWageOf(c))
  Object.assign(m, { rarity: 1, star: 1, level: 1, skills: [], ...over })
  const start = (kind: PromoKind, day = s.day + 1, staff = m.id, branch = b.id) => applyAction(s, 0, { type: 'startPromo', kind, staff, branch, day })
  return { s, p, b, m, start }
}
const cand = (s: GameState) => {
  const c = makeCandidate(s, 'marketer')
  s.market.push(c)
  return c
}

describe('nhân viên tiếp thị', () => {
  it('làm cho cả chuỗi, không chiếm chỗ của quán, bốn quán được một người', () => {
    expect([1, 3, 4, 7, 8].map(marketerMax)).toEqual([1, 1, 1, 1, 2])
    const s = game(1)
    const p = s.players[0]!
    p.cash = 1e6
    const b = s.branches[0]!
    while (p.staff.filter((x) => x.branchId === b.id).length < staffCap(b)) hireStaff(s, p, makeCandidate(s, 'waiter'), b.id, 30)
    const c = cand(s)
    expect(applyAction(s, 0, { type: 'hire', candidate: c.id, branch: b.id, wage: c.ask + 1 }).ok).toBe(true)
    const d = cand(s)
    expect(applyAction(s, 0, { type: 'hire', candidate: d.id, branch: b.id, wage: d.ask + 1 }).msg).toMatch('tối đa 1 người tiếp thị')
    seconds(s, CONFIG.staff.hireWindow + 1)
    const m = p.staff.find((x) => x.role === 'marketer')!
    expect(m.branchId).toBe(CHAIN)
    expect(applyAction(s, 0, { type: 'moveStaff', staff: m.id, branch: b.id }).msg).toMatch('cả chuỗi')
    expect(p.staff.filter((x) => x.branchId === b.id).length).toBe(staffCap(b))
  })
  it('mở ở cấp nhà hàng 5: trước đó chợ không có người tiếp thị và không tuyển được', () => {
    const s = createGame({ hours: 3, seed: 7, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: false }] })
    const p = s.players[0]!
    refreshMarket(s)
    expect(s.market.some((x) => x.role === 'marketer')).toBe(false)
    p.cash = 1e5
    const c = cand(s)
    expect(applyAction(s, 0, { type: 'hire', candidate: c.id, branch: s.branches[0]!.id, wage: c.ask }).msg).toMatch('cấp 5')
    p.best = 5
    refreshMarket(s)
    expect(s.market.filter((x) => x.role === 'marketer').length).toBe(M.market)
  })
  it('giỏi hơn thì chương trình mạnh hơn, nhưng luôn trong khoảng đã định', () => {
    const low = { rarity: 0, star: 1, level: 1, skills: [] }
    const top = { rarity: 6, star: 5, level: 10, skills: skillsOf('marketer').map((k) => k.id) }
    expect(promoSkill(low)).toBeLessThan(promoSkill({ ...low, rarity: 3 }))
    expect(promoPower(low, 'pheBinh').sat).toBeCloseTo(0.03)
    expect(promoPower(top, 'pheBinh').sat).toBeLessThanOrEqual(M.kinds.pheBinh.satMax)
    for (const k of ['quangBa', 'danhTieng'] as const) for (const f of ['demand', 'spend', 'rep'] as const) expect(promoPower(top, k)[f]).toBeGreaterThanOrEqual(promoPower(low, k)[f])
    expect(promoSkill({ ...low, rarity: 3, mood: 5 })).toBeLessThan(promoSkill({ ...low, rarity: 3 }))
  })
})

describe('chương trình tiếp thị', () => {
  it('phải có người tiếp thị mới mời được nhà phê bình; hẹn trước ít nhất một ngày; giữ mức phí cũ', () => {
    const { s, p, b, m, start } = chain()
    const chef = p.staff.find((x) => x.role === 'chef')!
    expect(start('pheBinh', 2, chef.id).msg).toMatch('tiếp thị')
    expect(start('pheBinh', s.day).msg).toMatch('trước ít nhất một ngày')
    const cash = p.cash
    expect(start('pheBinh', s.day + 2).ok).toBe(true)
    expect(cash - p.cash).toBe(inviteCost(s))
    expect(b.criticDay).toBe(s.day + 2)
    expect(start('quangBa').msg).toMatch(m.name)
  })
  it('điều kiện mời giữ như cũ: cấp 15, danh tiếng 4,0, chưa được công nhận, không phải quán món phụ', () => {
    const { s, b, start } = chain()
    grow(s, b, { level: 14 })
    expect(start('pheBinh').msg).toMatch('cấp 15')
    grow(s, b, { level: 15, reputation: 3.5 })
    expect(start('pheBinh').msg).toMatch('danh tiếng')
    grow(s, b, { reputation: 4.2, recognized: true })
    expect(start('pheBinh').msg).toMatch('đã được công nhận')
    grow(s, b, { recognized: false, kind: SNACKS[0]! })
    expect(start('pheBinh').msg).toMatch('Chỉ nhà hàng')
  })
  it('hủy trước ngày chạy thì hoàn đủ phí; đang chạy thì không hủy được', () => {
    const { s, p, b, start } = chain()
    const cash = p.cash
    start('pheBinh')
    expect(applyAction(s, 0, { type: 'cancelPromo', promo: p.promos[0]!.id }).ok).toBe(true)
    expect([p.cash, b.criticDay, p.promos.length]).toEqual([cash, 0, 0])
    start('quangBa')
    p.promos[0]!.day = s.day
    expect(applyAction(s, 0, { type: 'cancelPromo', promo: p.promos[0]!.id }).msg).toMatch('đang chạy')
  })
  it('ngày được chấm: có kết quả lúc đóng cửa, hôm sau nhân viên quán mệt hơn, rồi phải nghỉ mới mời lại được', () => {
    const run = (promo: boolean) => {
      const { s, p, b, start } = chain()
      if (promo) expect(start('pheBinh').ok).toBe(true)
      toDay(s, 2)
      toClosed(s)
      return { s, p, b, start, mood: p.staff.filter((x) => x.branchId === b.id).reduce((a, x) => a + x.mood, 0) }
    }
    const a = run(true)
    const c = run(false)
    expect(a.b.criticDay).toBe(0)
    expect(a.b.recognized || a.b.criticWait > a.s.day).toBe(true)
    expect(a.p.promos.length).toBe(0)
    expect(a.mood).toBeLessThan(c.mood)
    a.b.recognized = false
    a.b.criticWait = 0
    expect(a.start('pheBinh').msg).toMatch('Phải nghỉ')
    expect(a.start('quangBa').ok).toBe(true)
  })
  it('quảng bá làm khách tìm đến nhiều hơn, chăm danh tiếng làm danh tiếng lên nhanh hơn, hết hạn thì thôi', () => {
    const rate = (kind?: PromoKind) => {
      const { s, p, b, start } = chain({ rarity: 4, star: 5 })
      grow(s, b, { reputation: 3, level: 5 })
      if (kind) {
        expect(start(kind).ok).toBe(true)
        Object.assign(p.promos[0]!, { day: 1, end: 1 })
      }
      b.items.push(...Array.from({ length: 3 }, (_, i) => ({ ...b.items.find((x) => x.t.startsWith('bep'))!, id: 9000 + i })))
      toClosed(s)
      const last = p.reports[p.reports.length - 1]!
      return { each: last.stats.revenue / b.yesterdayGroups, groups: b.yesterdayGroups, rep: b.reputation, left: p.promos.length }
    }
    const none = rate()
    expect(rate('quangBa').groups).toBeGreaterThan(none.groups)
    // khách được mời gọi thêm món: cùng một lượng khách (tắt phần kéo khách) thì tiền món vẫn cao hơn, nên quán kín bàn cũng có lợi
    const K = M.kinds.quangBa as { demand: [number, number] }
    const pull = K.demand
    K.demand = [0, 0]
    const same = rate('quangBa')
    K.demand = pull
    expect(same.groups).toBe(none.groups)
    expect(same.each / none.each).toBeGreaterThan(1 + M.kinds.quangBa.spend[0] * 0.8)
    expect(same.each / none.each).toBeLessThan(1 + M.kinds.quangBa.spend[1])
    expect(rate('danhTieng').rep).toBeGreaterThan(none.rep)
    expect(rate('danhTieng').left).toBe(0)
  })
  it('người tiếp thị nghỉ giữa chừng thì chương trình dừng, lịch hẹn nhà phê bình vẫn giữ', () => {
    const { s, p, b, m, start } = chain()
    start('pheBinh')
    expect(applyAction(s, 0, { type: 'fire', staff: m.id }).ok).toBe(true)
    expect(p.promos.length).toBe(0)
    expect(b.criticDay).toBe(s.day + 1)
  })
  it('khả năng đạt: tính từ mấy ngày gần nhất, người tiếp thị làm tăng thêm, chưa có số liệu thì nói chưa có', () => {
    const d = (groups: number, sat: number) => Array.from({ length: 4 }, (_, i) => ({ day: i + 1, groups: groups + (i % 2), sat: sat + (i % 2) * 0.02 }))
    expect(criticOdds([])).toBe(null)
    expect(criticOdds(d(30, 0.8))!.chance).toBeGreaterThan(0.95)
    expect(criticOdds(d(30, 0.55))!.chance).toBeLessThan(0.05)
    expect(criticOdds(d(4, 0.8))!.chance).toBeLessThan(0.05)
    expect(criticOdds(d(30, 0.68), 0.05)!.chance).toBeGreaterThan(criticOdds(d(30, 0.68))!.chance + 0.2)
  })
  it('mỗi ngày mở cửa đều ghi lại số nhóm và mức hài lòng để người chơi xem trước khi hẹn', () => {
    const s = game(1)
    toDay(s, 3)
    expect(viewFor(s, 0).branches[0]!.recent.map((x) => x.day)).toEqual([1, 2])
  })
})

describe('ván cũ chưa có tiếp thị', () => {
  it('bản 6 mở được; quán đã được công nhận hoặc đang có hẹn thì giữ nguyên', () => {
    const s = game(2)
    toDay(s, 2)
    forceClosed(s)
    s.branches[0]!.recognized = true
    s.branches[1]!.criticDay = 3
    const old = JSON.parse(serialize(s))
    old.version = 6
    for (const p of old.players) {
      delete p.promos
      delete p.promoRest
    }
    for (const b of old.branches) delete b.recent
    const t = deserialize(JSON.stringify(old))
    expect(t.branches[0]!.recognized).toBe(true)
    expect(t.branches[1]!.criticDay).toBe(3)
    grow(t, t.branches[1]!, { level: 15, reputation: 4.5 })
    toDay(t, 4)
    // vẫn được chấm dù không có người tiếp thị
    expect(t.branches[1]!.criticDay).toBe(0)
    expect(t.branches[1]!.recognized || t.branches[1]!.criticWait > 0).toBe(true)
    expect(deserialize(serialize(t)).players[0]!.promos).toEqual([])
  })
})
