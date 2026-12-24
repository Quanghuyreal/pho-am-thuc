import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { creditLimit, profitOf, totalAssets } from '../src/shared/rules/finance.ts'
import { demandOf, dropCache, satisfaction } from '../src/shared/rules/restaurant.ts'
import { game, grow, seconds, toClosed, toDay } from './helpers.ts'

describe('quán tự vận hành', () => {
  it('chạy trọn một ngày không cần bấm gì, có khách trả tiền', () => {
    const s = game(1)
    toDay(s, 2)
    const p = s.players[0]!
    const r = p.reports[0]!
    expect(r.stats.groups).toBeGreaterThan(3)
    expect(r.stats.revenue).toBeGreaterThan(60)
    expect(s.branches[0]!.customers.length).toBe(0)
    expect(s.day).toBe(2)
  })
  it('sổ thu chi khớp với tiền thật từng xu', () => {
    const s = game(3, 1, 9)
    for (let d = 1; d <= 6; d++) {
      const before = s.players.map((p) => p.cash)
      toClosed(s)
      s.players.forEach((p, i) => {
        const r = p.reports[p.reports.length - 1]!
        expect(p.cash - before[i]!).toBeCloseTo(r.profit, 0)
        expect(profitOf(r.stats)).toBe(r.profit)
      })
      toDay(s, d + 1)
    }
  })
  it('phục vụ kiêm dọn bàn và thu ngân khi thiếu người', () => {
    const s = game(1)
    const kinds = new Set<string>()
    for (let i = 0; i < 110; i++) {
      seconds(s, 1)
      const t = s.players[0]!.staff.find((x) => x.role === 'waiter')!.task
      if (t) kinds.add(t.kind)
    }
    expect([...kinds].sort()).toEqual(['clean', 'pay', 'serve', 'takeOrder'])
  })
  it('không có đầu bếp thì không có khách mới', () => {
    const s = game(1)
    applyAction(s, 0, { type: 'fire', staff: s.players[0]!.staff[0]!.id })
    seconds(s, 60)
    expect(s.branches[0]!.customers.length).toBe(0)
  })
  it('khách bỏ về làm giảm danh tiếng và có trong báo cáo', () => {
    const s = game(1)
    const p = s.players[0]!
    p.staff[0]!.mood = 0
    const b = s.branches[0]!
    grow(s, b, { reputation: 5 })
    toClosed(s)
    const r = p.reports[0]!
    expect(Object.values(r.stats.lost).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(b.reputation).toBeLessThan(5)
    expect(r.bottlenecks[0]).toMatch(/khách/)
  })
  it('nấu ngon, giá rẻ, chờ ngắn thì khách vui hơn', () => {
    const base = { quality: 0.5, wait: 0.5, priceRatio: 1, garden: 0, type: 'binhDan' as const }
    const v = satisfaction(base)
    expect(satisfaction({ ...base, quality: 0.9 })).toBeGreaterThan(v)
    expect(satisfaction({ ...base, wait: 1 })).toBeGreaterThan(v)
    expect(satisfaction({ ...base, priceRatio: 1.5 })).toBeLessThan(v)
    expect(satisfaction({ ...base, type: 'sanhAn' })).toBeLessThan(v)
  })
  it('khách gia đình chỉ đến khi có bàn từ 4 ghế', () => {
    const count = (big: boolean) => {
      const s = game(1)
      s.players[0]!.cash = 5000
      if (big) {
        applyAction(s, 0, { type: 'buyItem', branch: s.branches[0]!.id, item: 'banVuong' })
        applyAction(s, 0, { type: 'buyItem', branch: s.branches[0]!.id, item: 'gheGo', n: 4 })
      }
      const seen = new Set<number>()
      for (let i = 0; i < 118; i++) {
        seconds(s, 1)
        for (const c of s.branches[0]!.customers) if (c.type === 'giaDinh') seen.add(c.id)
      }
      return seen.size
    }
    expect(count(false)).toBe(0)
    expect(count(true)).toBeGreaterThan(0)
  })
  it('đầu bếp giỏi nấu nhanh hơn và ngon hơn, phục vụ giỏi làm khách kiên nhẫn hơn', () => {
    const cook = (rarity: number, level: number) => {
      const s = game(1)
      Object.assign(s.players[0]!.staff[0]!, { rarity, level, skills: [] })
      s.branches[0]!.menu = ['com-trang']
      dropCache(s)
      for (let i = 0; i < 400; i++) {
        seconds(s, 0.5)
        const t = s.players[0]!.staff[0]!.task
        const c = t && s.branches[0]!.customers.find((x) => x.id === t.target)
        if (t?.kind === 'cook' && c?.size === 1) return { dur: t.dur, quality: c.quality }
      }
      throw new Error('không thấy ai nấu')
    }
    const a = cook(0, 1)
    const b = cook(4, 5)
    expect(a.dur / b.dur).toBeCloseTo(1.2 ** 4 * 1.32, 1)
    expect(b.quality).toBeGreaterThan(a.quality + 0.2)
  })
  it('danh tiếng, cấp và sao kéo thêm khách; quán cùng hướng ở gần chia khách', () => {
    const s = game(1)
    const b = s.branches[0]!
    seconds(s, 1)
    const base = demandOf(s, b.id)
    grow(s, b, { reputation: 4.5 })
    const known = demandOf(s, b.id)
    expect(known).toBeGreaterThan(base)
    grow(s, b, { stars: 3 })
    expect(demandOf(s, b.id)).toBeGreaterThan(known)
    const near = game(2)
    const [x, y] = near.branches
    seconds(near, 1)
    // cùng một chỗ, chỉ khác hướng ẩm thực
    grow(near, y!, { lot: x!.lot + 1, kind: 'chauMy' })
    const other = demandOf(near, x!.id)
    grow(near, y!, { kind: x!.kind })
    expect(demandOf(near, x!.id)).toBeLessThan(other)
  })
  it('đầu bếp quá tải thì báo cáo chỉ đúng chỗ nghẽn là bếp', () => {
    const s = game(1)
    const p = s.players[0]!
    const b = s.branches[0]!
    p.cash = 9000
    grow(s, b, { room: 3 })
    for (let i = 0; i < 8; i++) applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'banVuong' })
    applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'gheGo', n: 32 })
    for (let i = 0; i < 3; i++) p.staff.push({ ...p.staff[1]!, id: s.nextId++ })
    grow(s, b, { reputation: 5, level: 15 })
    toClosed(s)
    expect(p.staff[0]!.load).toBeGreaterThan(0.88)
    expect(p.reports[0]!.bottlenecks[0]).toMatch('Đầu bếp bận')
  })
  it('giá chỉ được đặt từ 50% đến 200%', () => {
    const s = game(1)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'trung-ga', price: 25 }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'trung-ga', price: 4 }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'trung-ga', price: 15 }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'trung-ga', price: NaN }).ok).toBe(false)
  })
})

describe('tiền và ngân hàng', () => {
  it('vay trong hạn mức, có lãi, trả được', () => {
    const s = game(1)
    const p = s.players[0]!
    const limit = creditLimit(s, p)
    expect(applyAction(s, 0, { type: 'borrow', amount: limit + 1 }).ok).toBe(false)
    const assets = totalAssets(s, p)
    expect(applyAction(s, 0, { type: 'borrow', amount: 300 }).ok).toBe(true)
    expect(p.cash).toBe(CONFIG.start.cash + 300)
    expect(totalAssets(s, p)).toBe(assets) // nợ được trừ
    toClosed(s)
    expect(p.reports[0]!.stats.interest).toBe(300 * CONFIG.bank.interestPerDay)
    expect(applyAction(s, 0, { type: 'repay', amount: 5000 }).ok).toBe(true)
    expect(p.debt).toBe(0)
  })
  it('từ chối số tiền âm hoặc lẻ', () => {
    const s = game(1)
    for (const amount of [-5, 0, 1.5, NaN, Infinity]) {
      expect(applyAction(s, 0, { type: 'borrow', amount }).ok).toBe(false)
      expect(applyAction(s, 0, { type: 'repay', amount }).ok).toBe(false)
    }
    expect(s.players[0]!.cash).toBe(CONFIG.start.cash)
  })
})
