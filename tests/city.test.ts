import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { DISH } from '../src/shared/data/dishes.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { goodScale, menuFit, peakHour, priceTrend, projectWeight, rollProjects, updateCity } from '../src/shared/rules/city.ts'
import { lotAdvice } from '../src/shared/rules/estimate.ts'
import { landPrice, lotId } from '../src/shared/rules/land.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import type { GameState, ProjectType, Zone } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { game, grow, own, seconds, toClosed, toDay } from './helpers.ts'

const mean = (s: GameState, z: Zone, f: 'density' | 'income') => {
  const l = s.lots.filter((x) => x.zone === z)
  return l.reduce((n, x) => n + x[f], 0) / l.length
}

describe('khu vực', () => {
  it('mỗi khu một mức đông và giàu; mỗi lô trong khu lại khác nhau; cùng mã ván thì giống hệt', () => {
    const s = game(1)
    expect(mean(s, 'nhaGiau', 'income')).toBeGreaterThan(mean(s, 'trungTam', 'income'))
    expect(mean(s, 'trungTam', 'income')).toBeGreaterThan(mean(s, 'sinhVien', 'income'))
    expect(mean(s, 'sinhVien', 'density')).toBeGreaterThan(mean(s, 'khuPho', 'density'))
    expect(mean(s, 'khuPho', 'density')).toBeGreaterThan(mean(s, 'ngoaiO', 'density'))
    // thành phố đối xứng bốn phía cho công bằng, nên mỗi số liệu lặp lại đúng bốn lần
    const one = s.lots.filter((l) => l.zone === 'khuPho')
    expect(new Set(one.map((l) => l.density)).size).toBeGreaterThanOrEqual(one.length / 4)
    expect(game(1).lots).toEqual(s.lots)
    expect(game(1, 3, 43).lots).not.toEqual(s.lots)
  })
  it('khu nghèo hợp món bình dân, khu giàu hợp món sang; giờ cao điểm theo khu', () => {
    const cheap = Object.values(DISH).filter((d) => d.scale === 'binhDan').slice(0, 4).map((d) => d.id)
    const posh = Object.values(DISH).filter((d) => d.scale === 'sangTrong').slice(0, 4).map((d) => d.id)
    expect(menuFit(cheap, 'binhDan', 30)).toBeGreaterThan(menuFit(posh, 'binhDan', 30))
    expect(menuFit(posh, 'sanhAn', 95)).toBeGreaterThan(menuFit(cheap, 'sanhAn', 95))
    expect([30, 60, 95].map(goodScale)).toEqual(['binhDan', 'trungLuu', 'sangTrong'])
    for (const z of Object.keys(CONFIG.zones) as Zone[]) {
      const [a, b] = peakHour(z)
      expect(a).toBeGreaterThanOrEqual(CONFIG.time.openHour - 1)
      expect(b).toBeLessThanOrEqual(CONFIG.time.closeHour + 1)
    }
  })
  it('người chơi thấy số liệu của lô và khoảng lãi ước tính', () => {
    const v = viewFor(game(2), 0)
    for (const l of [v.lots[0]!, v.lots[lotId(7, 7)]!, v.lots[lotId(9, 4)]!]) {
      const a = lotAdvice(v, l)
      expect(l.density).toBeGreaterThan(0)
      expect(a.low).toBeLessThanOrEqual(a.high)
      expect(Number.isFinite(a.plan.guests)).toBe(true)
    }
    expect(JSON.stringify(v)).not.toMatch('"seed"')
  })
})

describe('dự án quy hoạch', () => {
  const plan = (type: ProjectType, chance: number) => {
    const s = game(1)
    const lot = s.lots.find((l) => CONFIG.projects.defs[type].zones.includes(l.zone) && l.x > 2 && l.x < 13 && l.y > 2 && l.y < 13)!.id
    s.projects = [{ id: 999, type, lot, announced: 1, startDay: 4, doneDay: 4 + CONFIG.projects.defs[type].days, chance, status: 'tin' }]
    s.nextProject = 999
    return { s, l: s.lots[lot]! }
  }
  it('báo trước 3 đến 5 ngày kèm khả năng thành, máy chủ không lộ kết quả', () => {
    const s = game(1)
    toDay(s, 6)
    const p = s.projects[0]!
    expect(p.startDay - p.announced).toBeGreaterThanOrEqual(3)
    expect(p.startDay - p.announced).toBeLessThanOrEqual(5)
    expect(p.chance).toBeGreaterThanOrEqual(60)
    expect(p.chance).toBeLessThanOrEqual(90)
    expect(s.notices.some((n) => n.text.startsWith('Tin quy hoạch'))).toBe(true)
  })
  it('làm xong thì khu quanh đó đông hơn, xa thì không đổi; giá đất nhích dần theo', () => {
    const { s, l } = plan('daiHoc', 100)
    const far = s.lots.find((x) => projectWeight(s.projects[0]!, x.x, x.y) === 0)!
    const [d0, f0, p0] = [l.density, far.density, l.priceMul]
    s.day = 4
    rollProjects(s)
    expect(s.projects[0]!.status).toBe('dangLam')
    expect(l.density).toBeLessThan(d0)
    s.day = 7
    rollProjects(s)
    expect(s.projects[0]!.status).toBe('xong')
    expect(l.density / d0).toBeCloseTo(1.35, 1)
    expect(far.density).toBe(f0)
    const first = l.priceMul
    expect(priceTrend(l)).toBeGreaterThan(0)
    for (let i = 0; i < 12; i++) updateCity(s)
    expect(first).toBeLessThan(l.priceMul)
    expect(l.priceMul).toBeGreaterThan(p0)
    expect(priceTrend(l)).toBeLessThan(0.03)
  })
  it('dự án bị hủy thì mọi thứ như cũ', () => {
    const { s, l } = plan('thuongMai', 0)
    const d0 = l.density
    s.day = 4
    rollProjects(s)
    expect(s.projects[0]!.status).toBe('huy')
    expect(l.density).toBe(d0)
  })
  it('giải tỏa làm vắng khách nhưng không lấy đất của ai', () => {
    const { s, l } = plan('giaiToa', 100)
    own(s, 0, l.id)
    const [d0, p0] = [l.density, landPrice(s, l)]
    s.day = 4
    rollProjects(s)
    for (let i = 0; i < 8; i++) updateCity(s)
    expect(l.density).toBeLessThan(d0 * 0.75)
    expect(landPrice(s, l)).toBeLessThan(p0 * 1.05)
    expect(l.owner).toBe(0)
  })
})

describe('khách đi ăn nhiều quán', () => {
  /** Ba quán sát nhau ở khu đông, đủ người, đủ bàn */
  function street(n = 3) {
    const s = game(1, 3, 5)
    const p = s.players[0]!
    p.cash = 1e6
    toClosed(s)
    grow(s, s.branches[0]!, { level: 20 })
    const kinds = ['chauAu', 'che', 'chauMy'] as const
    for (let i = 0; i < n - 1; i++) {
      own(s, 0, lotId(6 + i, 1))
      expect(applyAction(s, 0, { type: 'build', lot: lotId(6 + i, 1), building: kinds[i] === 'che' ? 'snack' : 'branch', shop: kinds[i]! }).ok).toBe(true)
    }
    for (const l of s.lots) if (Math.abs(l.x - 6) + Math.abs(l.y - 1) < 6) l.density = 60
    let id = 90000
    for (const b of s.branches) for (const role of ['chef', 'chef', 'waiter', 'waiter', 'waiter'] as const) p.staff.push({ ...structuredClone(p.staff.find((x) => x.role === role)!), id: id++, branchId: b.id, task: null, wage: 1 })
    grow(s, s.branches[0]!, {})
    return s
  }
  it('không ai ghé quá ba quán, không quay lại quán cũ, tiền và độ đói chỉ giảm', () => {
    const s = street()
    toDay(s, 2)
    const last = new Map<number, { stops: number; hunger: number; budget: number }>()
    let more = 0
    for (let i = 0; i < 600; i++) {
      seconds(s, 0.2)
      for (const w of [...s.walkers, ...s.branches.flatMap((b) => b.customers)]) {
        const t = w.trip
        expect(t.stops).toBeLessThanOrEqual(3)
        expect(t.budget).toBeGreaterThanOrEqual(0)
        expect(new Set(t.seen).size).toBe(t.seen.length)
        if (t.stops) more++
        const o = last.get(w.id)
        if (o) {
          expect(t.hunger).toBeLessThanOrEqual(o.hunger)
          expect(t.budget).toBeLessThanOrEqual(o.budget)
          expect(t.stops).toBeGreaterThanOrEqual(o.stops)
        }
        last.set(w.id, { stops: t.stops, hunger: t.hunger, budget: t.budget })
      }
      for (const w of s.walkers) expect(w.trip.seen).not.toContain(w.to)
    }
    expect(more).toBeGreaterThan(0)
  })
  it('báo cáo ghi khách đến từ đâu, đi đâu, bao nhiêu ở lại trong chuỗi; hết ngày không ai lang thang', () => {
    const s = street()
    toDay(s, 2)
    toClosed(s)
    expect(s.walkers.length).toBe(0)
    const st = s.players[0]!.reports.at(-1)!.stats
    const sum = (m: Record<string, number>) => Object.values(m).reduce((a, n) => a + n, 0)
    expect(sum(st.tripOut)).toBeGreaterThan(0)
    expect(sum(st.tripIn)).toBeLessThanOrEqual(sum(st.tripOut))
    // cả phố chỉ có chuỗi của mình nên khách đi tiếp đều ở lại trong chuỗi
    expect(st.tripKept).toBe(sum(st.tripOut))
  })
  it('lưu giữa lúc khách đang đi thì tải lại chạy tiếp y hệt', () => {
    const a = street()
    toDay(a, 2)
    for (let i = 0; i < 500 && !a.walkers.length; i++) seconds(a, 0.2)
    expect(a.walkers.length).toBeGreaterThan(0)
    const b = deserialize(serialize(a))
    toDay(a, 3)
    toDay(b, 3)
    expect(serialize(b)).toBe(serialize(a))
  })
})
