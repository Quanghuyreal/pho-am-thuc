import { describe, expect, it } from 'vitest'
import { CONFIG, DISHES } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { creditLimit, profitOf, totalAssets } from '../src/shared/rules/finance.ts'
import { satisfaction } from '../src/shared/rules/restaurant.ts'
import { game, seconds, toClosed, toDay } from './helpers.ts'

describe('quán tự vận hành', () => {
  it('chạy trọn một ngày không cần bấm gì, có khách trả tiền', () => {
    const s = game(1)
    toDay(s, 2)
    const p = s.players[0]!
    const r = p.reports[0]!
    expect(r.stats.groups).toBeGreaterThan(4)
    expect(r.stats.revenue).toBeGreaterThan(100)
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
    p.reputation = 5
    toClosed(s)
    const r = p.reports[0]!
    expect(Object.values(r.stats.lost).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(p.reputation).toBeLessThan(5)
    expect(r.bottlenecks[0]).toMatch(/\d+ khách/)
  })
  it('nấu ngon, giá rẻ, chờ ngắn thì khách vui hơn', () => {
    const base = { quality: 0.5, wait: 0.5, priceRatio: 1, decor: 1, garden: 0, type: 'binhDan' as const }
    const v = satisfaction(base)
    expect(satisfaction({ ...base, quality: 0.9 })).toBeGreaterThan(v)
    expect(satisfaction({ ...base, wait: 1 })).toBeGreaterThan(v)
    expect(satisfaction({ ...base, priceRatio: 1.5 })).toBeLessThan(v)
    expect(satisfaction({ ...base, type: 'sanhAn' })).toBeLessThan(v)
  })
  it('có 20 món, 4 món mở sẵn; mở khóa đúng ngày và mất tiền', () => {
    expect(DISHES.length).toBe(20)
    const s = game(1)
    const p = s.players[0]!
    expect(p.unlocked.length).toBe(4)
    expect(applyAction(s, 0, { type: 'unlockDish', dish: 'cuarangme' }).ok).toBe(false)
    s.day = 60
    p.cash = 9999
    expect(applyAction(s, 0, { type: 'unlockDish', dish: 'cuarangme' }).ok).toBe(true)
    expect(p.cash).toBeLessThan(9999)
    expect(p.menu).toContain('cuarangme')
  })
  it('giá chỉ được đặt từ 50% đến 200%', () => {
    const s = game(1)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'pho', price: 61 }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'pho', price: 10 }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'pho', price: 45 }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'setPrice', dish: 'pho', price: NaN }).ok).toBe(false)
  })
})

describe('tiền và ngân hàng', () => {
  it('vay trong hạn mức, có lãi, trả được', () => {
    const s = game(1)
    const p = s.players[0]!
    const limit = creditLimit(s, p)
    expect(applyAction(s, 0, { type: 'borrow', amount: limit + 1 }).ok).toBe(false)
    const assets = totalAssets(s, p)
    expect(applyAction(s, 0, { type: 'borrow', amount: 1000 }).ok).toBe(true)
    expect(p.cash).toBe(CONFIG.start.cash + 1000)
    expect(totalAssets(s, p)).toBe(assets) // nợ được trừ
    toClosed(s)
    expect(p.reports[0]!.stats.interest).toBe(1000 * CONFIG.bank.interestPerDay)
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
