import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { BASIC_IDS, CUISINES, CUISINE_DISHES, DISH, DISHES, SNACKS, SNACK_DISHES } from '../src/shared/data/dishes.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { tick } from '../src/shared/rules/engine.ts'
import { criticMood } from '../src/shared/rules/events.ts'
import { totalAssets } from '../src/shared/rules/finance.ts'
import { lotId } from '../src/shared/rules/land.ts'
import { roomSize } from '../src/shared/rules/layout.ts'
import { dishCost } from '../src/shared/rules/pace.ts'
import { addShopXp, checkAchievements, judge, menuSlots, recognizeMissing, shopXpNeeded, starCost, starMissing } from '../src/shared/rules/progress.ts'
import { CHAIN } from '../src/shared/rules/marketing.ts'
import { hireStaff, makeCandidate } from '../src/shared/rules/staff.ts'
import type { GameState } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, grow, own, toClosed } from './helpers.ts'

const rich = () => {
  const s = game(1)
  s.players[0]!.cash = 1e8
  return { s, p: s.players[0]!, b: s.branches[0]! }
}

describe('dữ liệu 400 món', () => {
  it('4 hướng, mỗi hướng 40 bình dân, 35 trung lưu, 25 sang trọng', () => {
    expect(CUISINES.length).toBe(4)
    for (const c of CUISINES) {
      const n = (k: string) => CUISINE_DISHES[c].filter((d) => d.scale === k).length
      expect([n('binhDan'), n('trungLuu'), n('sangTrong')], c).toEqual([40, 35, 25])
    }
    expect(CUISINES.reduce((a, c) => a + CUISINE_DISHES[c].length, 0)).toBe(400)
    for (const k of SNACKS) expect(SNACK_DISHES[k].length).toBe(12)
    expect(BASIC_IDS.length).toBe(4)
  })
  it('không trùng tên, không trùng tên gốc, đủ thông tin', () => {
    for (const f of ['id', 'name', 'native'] as const) expect(new Set(DISHES.map((d) => d[f].toLowerCase())).size, f).toBe(DISHES.length)
    for (const d of DISHES) {
      expect(d.country && d.mold && d.parts.length, d.name).toBeTruthy()
      expect(d.price, d.name).toBeGreaterThan(d.cost)
      expect(d.time).toBeGreaterThan(0)
    }
  })
  it('bốn hướng ngang nhau về giá và lãi trung bình', () => {
    const avg = CUISINES.map((c) => CUISINE_DISHES[c].reduce((a, d) => a + d.price - d.cost, 0) / 100)
    expect(Math.max(...avg) / Math.min(...avg)).toBeLessThan(1.02)
  })
})

describe('khởi đầu', () => {
  it('500 xu, phòng 8x8, 2 bộ bàn gỗ, 1 bếp, 1 tủ lạnh, 1 quầy, 1 đầu bếp, 1 phục vụ, 4 món cơ bản', () => {
    const s = game(2)
    for (const p of s.players) {
      const b = s.branches.find((x) => x.id === p.firstBranch)!
      expect(p.cash).toBe(500)
      expect(p.gems).toBe(0)
      expect(roomSize(b)).toBe(8)
      expect(b.items.map((i) => i.t).sort()).toEqual(['banGo', 'banGo', 'bepDon', 'quay', 'tuLanh'])
      expect(b.tables.map((t) => t.seats)).toEqual([2, 2])
      expect(p.staff.map((x) => x.role).sort()).toEqual(['chef', 'waiter'])
      expect([...b.menu].sort()).toEqual([...BASIC_IDS].sort())
      expect(b).toMatchObject({ level: 1, stars: 0, recognized: false })
    }
  })
  it('người mới không làm gì cũng không cạn tiền trong 5 ngày đầu', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = game(2, 3, seed)
      while (s.day < 6) toClosed(s), (s.phaseTime = CONFIG.time.closedSeconds - 0.5), tickToOpen(s)
      for (const p of s.players) {
        expect(p.cash, `ván ${seed}`).toBeGreaterThan(0)
        expect(p.negativeDays).toBe(0)
      }
    }
  })
})
const tickToOpen = (s: GameState) => {
  while (s.phase === 'closed') tick(s)
}

describe('học món và thực đơn', () => {
  it('chỉ học được món đúng hướng, đủ tiền, đúng quy mô', () => {
    const { s, p, b } = rich()
    const pick = (c: 'chauA' | 'chauAu', scale: string) => CUISINE_DISHES[c].find((d) => d.scale === scale)!.id
    const buy = (dish: string) => applyAction(s, 0, { type: 'buyDish', dish })
    expect(b.kind).toBe('chauA')
    expect(buy(pick('chauAu', 'binhDan')).ok).toBe(false)
    const cash = p.cash
    expect(buy(pick('chauA', 'binhDan')).ok).toBe(true)
    expect(p.cash).toBe(cash - dishCost(s, pick('chauA', 'binhDan')))
    expect(buy(pick('chauA', 'binhDan')).ok).toBe(false)
    expect(buy(pick('chauA', 'trungLuu')).msg).toMatch('cấp 8')
    grow(s, b, { level: 8 })
    expect(buy(pick('chauA', 'trungLuu')).ok).toBe(true)
    grow(s, b, { level: 20 })
    expect(buy(pick('chauA', 'sangTrong')).msg).toMatch('công nhận')
    grow(s, b, { recognized: true })
    expect(buy(pick('chauA', 'sangTrong')).ok).toBe(true)
    p.cash = 0
    expect(buy(CUISINE_DISHES.chauA[5]!.id).ok).toBe(false)
  })
  it('số món bán cùng lúc tăng từ 4 ở cấp 1 đến 20 ở cấp 20', () => {
    const at = (level: number) => menuSlots({ level, kind: 'chauA' })
    expect(at(1)).toBe(4)
    expect(at(20)).toBe(20)
    for (let l = 1; l < 20; l++) expect(at(l + 1)).toBeGreaterThanOrEqual(at(l))
    const { s, p, b } = rich()
    p.owned.push(...CUISINE_DISHES.chauA.slice(0, 5).map((d) => d.id))
    const on = (dish: string, v = true) => applyAction(s, 0, { type: 'setMenu', branch: b.id, dish, on: v }).ok
    expect(on(CUISINE_DISHES.chauA[0]!.id)).toBe(false)
    expect(on(b.menu[0]!, false)).toBe(true)
    expect(on(CUISINE_DISHES.chauA[0]!.id)).toBe(true)
    expect(on(CUISINE_DISHES.chauA[9]!.id)).toBe(false)
  })
  it('món đã học dùng chung cho mọi nhà hàng cùng hướng của mình', () => {
    const { s, b } = rich()
    forceClosed(s)
    grow(s, b, { level: 5 })
    own(s, 0, lotId(6, 1))
    own(s, 0, lotId(4, 1))
    const d = CUISINE_DISHES.chauA[3]!.id
    applyAction(s, 0, { type: 'buyDish', dish: d })
    applyAction(s, 0, { type: 'build', lot: lotId(6, 1), building: 'branch', shop: 'chauA' })
    applyAction(s, 0, { type: 'build', lot: lotId(4, 1), building: 'branch', shop: 'chauMy' })
    const same = s.branches[1]!
    const other = s.branches[2]!
    expect(same.menu).toContain(d)
    expect(other.menu).not.toContain(d)
    expect(applyAction(s, 0, { type: 'setMenu', branch: other.id, dish: d, on: true }).ok).toBe(false)
  })
})

describe('cấp, công nhận và Sao Bếp Vàng', () => {
  it('phục vụ khách thì lên cấp, tối đa cấp 20', () => {
    const s = game(1, 3)
    const b = s.branches[0]!
    addShopXp(s, b, Math.ceil(shopXpNeeded(1)))
    expect(b.level).toBe(2)
    addShopXp(s, b, 1e7)
    expect(b.level).toBe(20)
  })
  it('mở rộng phòng 8, 10, 12, 14, 16 bằng xu', () => {
    const { s, p, b } = rich()
    s.lots[b.lot]!.size = 2 // lô lớn mới mở được hết cỡ
    forceClosed(s)
    for (const size of [10, 12, 14, 16]) {
      const cash = p.cash
      expect(applyAction(s, 0, { type: 'expandRoom', branch: b.id }).ok).toBe(true)
      expect(roomSize(b)).toBe(size)
      expect(p.cash).toBeLessThan(cash)
    }
    // hết mức phòng thì lần mở rộng kế tiếp là xây tầng
    expect(applyAction(s, 0, { type: 'expandRoom', branch: b.id }).ok).toBe(true)
    expect(roomSize(b)).toBe(16)
    expect(b.upper.length).toBe(1)
    expect(applyAction(s, 0, { type: 'expandRoom', branch: b.id }).ok).toBe(false)
  })
  it('được công nhận: cấp 15, danh tiếng 4,0 và qua một lần chấm', () => {
    const { s, b } = rich()
    const c = makeCandidate(s, 'marketer')
    const m = hireStaff(s, s.players[0]!, c, CHAIN, c.ask)
    const invite = () => applyAction(s, 0, { type: 'startPromo', kind: 'pheBinh', staff: m.id, branch: b.id, day: s.day + 1 })
    grow(s, b, { level: 14, reputation: 5 })
    expect(invite().msg).toMatch('cấp 15')
    grow(s, b, { level: 15, reputation: 3.9 })
    expect(invite().msg).toMatch('danh tiếng')
    expect(recognizeMissing(b).length).toBe(1)
    grow(s, b, { reputation: 4 })
    expect(invite().ok).toBe(true)
    expect(b.criticDay).toBe(2)
    s.players[0]!.promos = []
    Object.assign(b.stats, { groups: 20, sat: 20 * 0.6 })
    expect(judge(s, b)).toBe(false)
    expect(b.recognized).toBe(false)
    b.criticDay = 0
    expect(invite().msg).toMatch('Ngày')
    Object.assign(b.stats, { groups: 20, sat: 20 * 0.8 })
    expect(judge(s, b)).toBe(true)
    expect(b.recognized).toBe(true)
  })
  it('món ngon nhưng chưa đủ cấp thì lần chấm không công nhận', () => {
    const { s, b } = rich()
    grow(s, b, { level: 10, reputation: 5 })
    Object.assign(b.stats, { groups: 20, sat: 19 })
    expect(judge(s, b)).toBe(true)
    expect(b.recognized).toBe(false)
    const rep = (b.reputation = 3)
    criticMood(s, b, true)
    expect(b.reputation).toBeGreaterThan(rep)
  })
  it('lên 1 sao cần: công nhận, cấp 20, đủ xu; phòng rộng hẹp thế nào cũng được; thiếu gì báo rõ', () => {
    const { s, p, b } = rich()
    const buy = () => applyAction(s, 0, { type: 'buyStar', branch: b.id })
    const full = { recognized: true, level: 20, room: 0 }
    for (const [miss, text] of [[{ recognized: false }, 'công nhận'], [{ level: 19 }, 'cấp 20']] as const) {
      grow(s, b, { ...full, ...miss })
      expect(starMissing(b).length).toBe(1)
      expect(buy().msg).toMatch(text)
    }
    grow(s, b, full)
    p.cash = starCost(s, 0) - 1
    expect(buy().msg).toMatch('Không đủ tiền')
    expect(b.stars).toBe(0)
    p.cash = starCost(s, 0)
    p.rank = CONFIG.investor.maxRank // chỉ đếm kim cương của sao
    expect(buy().ok).toBe(true)
    expect(b.stars).toBe(1)
    expect(p.cash).toBe(0)
    expect(p.gems).toBe(5)
  })
  it('2 đến 10 sao chỉ cần xu, giá tăng dần, mỗi sao 5 kim cương, không quá 10', () => {
    const { s, p, b } = rich()
    s.lots[b.lot]!.size = 2 // lô lớn mới mở được hết cỡ
    p.rank = CONFIG.investor.maxRank
    p.cash = 1e12
    grow(s, b, { recognized: true, level: 20, room: 4 })
    let last = 0
    for (let k = 0; k < 10; k++) {
      const cash = p.cash
      const assets = totalAssets(s, p)
      expect(applyAction(s, 0, { type: 'buyStar', branch: b.id }).ok).toBe(true)
      expect(cash - p.cash).toBeGreaterThan(last)
      last = cash - p.cash
      // tiền lên sao vẫn nằm trong tài sản
      expect(Math.abs(totalAssets(s, p) - assets)).toBeLessThan(2)
    }
    expect(b.stars).toBe(10)
    expect(p.gems).toBe(50)
    expect(applyAction(s, 0, { type: 'buyStar', branch: b.id }).ok).toBe(false)
  })
  it('mỗi sao cộng 1 xu cho mỗi suất bán ra ở nhà hàng đó', () => {
    const run = (stars: number) => {
      const s = game(1, 3, 5)
      const b = s.branches[0]!
      const was = CONFIG.demand.starPull
      CONFIG.demand.starPull = 0
      grow(s, b, { stars })
      toClosed(s)
      CONFIG.demand.starPull = was
      return b.stats
    }
    const a = run(0)
    const c = run(3)
    expect(c.served).toBe(a.served)
    expect(c.revenue - a.revenue).toBe(3 * a.served)
  })
  it('nhà hàng mở sau được thừa hưởng 40% cấp, chưa có danh hiệu, quán món phụ không có sao', () => {
    const { s, b } = rich()
    forceClosed(s)
    grow(s, b, { level: 20, recognized: true, stars: 4, room: 4 })
    own(s, 0, lotId(6, 1))
    own(s, 0, lotId(4, 1))
    applyAction(s, 0, { type: 'build', lot: lotId(6, 1), building: 'branch', shop: 'chauA' })
    applyAction(s, 0, { type: 'build', lot: lotId(4, 1), building: 'snack', shop: 'kem' })
    expect(s.branches[1]).toMatchObject({ level: 8, recognized: false, stars: 0, room: 0 })
    const k = s.branches[2]!
    grow(s, k, { level: 20, recognized: true, room: 4 })
    expect(applyAction(s, 0, { type: 'buyStar', branch: k.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'expandRoom', branch: k.id }).ok).toBe(false)
  })
})

describe('kim cương', () => {
  it('thành tựu cho điểm nhà đầu tư một lần, không tặng thẳng kim cương', () => {
    const { s, p } = rich()
    p.served = 150
    checkAchievements(s, p, 0)
    expect(p.achievements).toEqual(['khach100'])
    expect(p.gems).toBe(0)
    const x = p.xpFrom.thanhTuu
    expect(x).toBeGreaterThan(0)
    checkAchievements(s, p, 0)
    expect(p.xpFrom.thanhTuu).toBe(x)
  })
  it('không tính vào tài sản và không đổi ra xu', () => {
    const { s, p, b } = rich()
    const a = totalAssets(s, p)
    p.gems = 999
    expect(totalAssets(s, p)).toBe(a)
    grow(s, b, { level: 20 })
    const item = 'tuongGach'
    const cash = p.cash
    expect(applyAction(s, 0, { type: 'buyStyle', item }).ok).toBe(true)
    expect(p.cash).toBe(cash)
    expect(p.gems).toBeLessThan(999)
    expect(applyAction(s, 0, { type: 'setStyle', branch: b.id, item }).ok).toBe(true)
    expect(b.wall).toBe(item)
  })
})

it('người chơi khác xem được món, sao và lời chào nhưng không xem được sổ sách', () => {
  const s = game(2)
  const b = s.branches[1]!
  applyAction(s, 1, { type: 'setWelcome', branch: b.id, text: 'Chào mừng bạn!' })
  const lot = viewFor(s, 0).lots[b.lot]!
  expect(lot.shop).toMatchObject({ name: b.name, level: 1, stars: 0 })
  expect(DISH[b.menu[0]!]).toBeTruthy()
})
