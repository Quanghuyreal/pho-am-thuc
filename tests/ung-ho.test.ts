import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { pct, xu } from '../src/shared/format.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { bankrupt, createGame, extendGame, tick } from '../src/shared/rules/engine.ts'
import { totalAssets } from '../src/shared/rules/finance.ts'
import { dailyInterest, interestNext, loanRate, settleBank, unsecuredLeft } from '../src/shared/rules/bank.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { costMul, roundCost } from '../src/shared/rules/pace.ts'
import { branchesOf, buildCost } from '../src/shared/rules/land.ts'
import { demandOf, dropCache } from '../src/shared/rules/restaurant.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { aidDebt, aidLeft, aidLimit, checkSupport, lastPlace, loanHelp, nextCheck, supportOn } from '../src/shared/rules/support.ts'
import type { GameState } from '../src/shared/types.ts'
import type { Live } from '../src/shared/protocol.ts'
import { branchView, viewFor } from '../src/shared/view.ts'
import { forceClosed } from './helpers.ts'

const C = CONFIG.support
const make = (n = 4, hours = 5, small = 0) => createGame({ hours, seed: 42, small, openAll: true, players: Array.from({ length: n }, (_, i) => ({ name: `N${i + 1}`, isAI: false })) })
/** Đặt tổng tài sản của từng đối thủ chính bằng cách chỉnh tiền mặt */
function assets(s: GameState, list: number[]) {
  list.forEach((v, i) => (s.players[i]!.cash += v - totalAssets(s, s.players[i]!)))
}
/** Cho một người đang được giúp, không qua lần xét */
const help = (s: GameState, player: number, since: number) => (s.support = { player, since, limit: aidLimit(s, s.players[player]!) })
/** Xét vào một ngày hẹn với tài sản cho trước */
function check(s: GameState, list: number[]) {
  s.day = s.day < 16 ? 16 : nextCheck(s)
  assets(s, list)
  checkSupport(s)
  return s.support?.player ?? null
}

describe('Bà con ủng hộ: bật và tắt', () => {
  it('bật khi đứng chót và dưới 70% trung bình những người còn lại', () => {
    const s = make()
    expect(check(s, [10000, 10000, 10000, 7000])).toBe(null)
    expect(check(s, [10000, 10000, 10000, 6990])).toBe(3)
    expect(s.support!.since).toBe(s.day)
  })
  it('giữ tới khi đạt 80% hoặc hết chót, không bật tắt liên tục ở giữa hai mốc', () => {
    const s = make()
    check(s, [10000, 10000, 10000, 6000])
    expect(check(s, [10000, 10000, 10000, 7500])).toBe(3)
    expect(check(s, [10000, 10000, 10000, 7990])).toBe(3)
    expect(check(s, [10000, 10000, 10000, 8000])).toBe(null)
    expect(check(s, [10000, 10000, 10000, 7500])).toBe(null)
  })
  it('hết chót thì chuyển sang người chót mới nếu người đó cũng bị bỏ xa', () => {
    const s = make()
    check(s, [10000, 10000, 10000, 5000])
    expect(check(s, [10000, 10000, 4000, 5000])).toBe(2)
    expect(s.notices.filter((n) => n.day === s.day && n.text.includes('Bà con')).map((n) => n.player)).toEqual([3, 2])
    expect(check(s, [10000, 10000, 9500, 9000])).toBe(null)
  })
  it('lần đầu ở 15% ván, rồi cứ 5% một lần; ngày khác không đổi gì', () => {
    const s = make()
    const days: number[] = []
    for (s.day = 1; s.day <= 100; s.day++) {
      s.support = null
      assets(s, [10000, 10000, 10000, 5000])
      checkSupport(s)
      if (s.support) days.push(s.day)
    }
    expect(days).toEqual([16, 21, 26, 31, 36, 41, 46, 51, 56, 61, 66, 71, 76, 81, 86, 91, 96])
    s.day = 17
    expect(nextCheck(s)).toBe(21)
    s.day = 21
    expect(nextCheck(s)).toBe(26)
    s.day = 3
    expect(nextCheck(s)).toBe(16)
  })
  it('chạy qua đêm thật thì tự xét', () => {
    const s = make()
    s.day = 15
    forceClosed(s, CONFIG.time.closedSeconds - CONFIG.time.tick)
    assets(s, [50000, 50000, 50000, 5000])
    tick(s)
    expect(s.day).toBe(16)
    expect(s.support).toMatchObject({ player: 3, since: 16 })
  })
  it('ván 60 ngày, ván ngắn, Vô tận và ván 3 giờ gia hạn không bao giờ bật', () => {
    for (const h of [1, 3, 0]) {
      const s = make(4, h)
      for (s.day = 1; s.day <= 120; s.day++) {
        assets(s, [10000, 10000, 10000, 2000])
        checkSupport(s)
        expect(s.support).toBe(null)
      }
    }
    const s = make(4, 3)
    s.day = 60
    s.status = 'timeUp'
    extendGame(s)
    expect(s.totalDays).toBeGreaterThan(C.overDays)
    expect(supportOn(s)).toBe(false)
    expect(supportOn(make(4, 4))).toBe(true)
  })
  it('tắt công tắc thì không ai được giúp', () => {
    C.on = false
    try {
      expect(check(make(), [10000, 10000, 10000, 1000])).toBe(null)
    } finally {
      C.on = true
    }
  })
  it('người phá sản và nhà đầu tư nhỏ không được tính', () => {
    const s = make(4, 5, 3)
    for (const p of s.players.slice(4)) p.cash = -5000
    expect(check(s, [10000, 10000, 9000, 9000])).toBe(null)
    s.players[3]!.bankrupt = true
    expect(lastPlace(s)!.player).toBe(2)
    expect(check(s, [10000, 10000, 5000])).toBe(2)
  })
  it('đang được giúp mà phá sản thì thôi ngay; còn một mình thì không ai là chót', () => {
    const s = make(3)
    check(s, [10000, 10000, 4000])
    bankrupt(s, s.players[2]!)
    expect(s.support).toBe(null)
    s.players[1]!.bankrupt = true
    expect(lastPlace(s)).toBe(null)
  })
  it('máy và người theo cùng luật', () => {
    const s = make()
    s.players[3]!.isAI = true
    expect(check(s, [10000, 10000, 10000, 4000])).toBe(3)
  })
})

describe('Bà con ủng hộ: tác dụng', () => {
  /** Người chơi 0 nợ 1.000 xu, lãi thường 12% mỗi tháng */
  function debtor(day = 1) {
    const s = make()
    s.day = day
    const p = s.players[0]!
    p.loans = [{ id: 900, principal: 1000, rate: 0.12, lots: [], day, warned: 0 }]
    return { s, p }
  }
  it('giá mở quán không đổi: giá là luật chung của cả phố', () => {
    const s = make()
    const before = (['branch', 'snack', 'kitchen', 'school'] as const).map((k) => buildCost(s, k, 0))
    help(s, 0, 1)
    expect((['branch', 'snack', 'kitchen', 'school'] as const).map((k) => buildCost(s, k, 0))).toEqual(before)
  })
  it('đang được giúp thì không cộng lãi; hết được giúp thì cộng như thường và không tính bù', () => {
    const { s, p } = debtor(31)
    p.cash = 1e6
    help(s, 0, 31)
    for (s.day = 31; s.day <= 35; s.day++) settleBank(s, p)
    expect(p.accrued).toBeCloseTo((1000 * Math.min(0.12, C.loanRate) * 5) / 10, 6)
    s.support = null
    for (s.day = 36; s.day <= 39; s.day++) settleBank(s, p)
    expect(p.accrued).toBeCloseTo((1000 * Math.min(0.12, C.loanRate) * 5) / 10 + 48, 6)
    s.day = 40
    expect(settleBank(s, p)).toBe(Math.round((1000 * Math.min(0.12, C.loanRate) * 5) / 10 + 60))
    expect(p.loans[0]!.rate).toBe(0.12)
  })
  it('lãi đã cộng từ trước khi được giúp vẫn phải trả; người khác vẫn trả đủ', () => {
    const { s, p } = debtor(31)
    settleBank(s, p)
    expect(p.accrued).toBeCloseTo(12, 6)
    help(s, 1, 32)
    s.day = 32
    settleBank(s, p)
    expect(p.accrued).toBeCloseTo(24, 6)
  })
  it('mức lãi khác 0% cũng đặt được: chỉ hạ xuống, không bao giờ tăng', () => {
    const { p } = debtor()
    expect(dailyInterest(p, 0.03)).toBeCloseTo(3, 6)
    expect(dailyInterest(p, 0.5)).toBeCloseTo(12, 6)
  })
  it('tiền lãi báo trước là mức cao nhất có thể, và đúng bằng số bị trừ nếu hết giúp ở ngày xét', () => {
    const { s, p } = debtor(31)
    p.cash = 1e6
    help(s, 0, 31)
    // ngày xét lại kế tiếp là 36 nên chỉ chắc chắn miễn 5 ngày
    const due = interestNext(s, p, loanHelp(s, 0))
    expect(due).toEqual({ day: 40, amount: Math.round(60 + (1000 * Math.min(0.12, C.loanRate) * 5) / 10) })
    expect(viewFor(s, 0).me.bank.interest).toEqual(due)
    let paid = 0
    for (; s.day <= 40; s.day++) {
      if (s.day === 36) s.support = null
      paid += settleBank(s, p)
    }
    expect(paid).toBe(due.amount)
  })
  it('hạn mức vay giữ nguyên; khoản mới vẫn ký lãi thường và lời báo nói rõ cả hai mức', () => {
    const s = make()
    forceClosed(s)
    help(s, 0, 1)
    const B = CONFIG.bank
    expect(applyAction(s, 0, { type: 'borrow', amount: B.unsecuredMax + 1, lots: [] }).ok).toBe(false)
    const r = applyAction(s, 0, { type: 'borrow', amount: B.unsecuredMax, lots: [] })
    expect(r).toMatchObject({ ok: true })
    expect(r.msg).toContain('sau đợt này lãi 18%')
    expect(s.players[0]!.loans[0]!.rate).toBe(B.unsecuredRate)
  })
  it('quán người được giúp đông hơn nhưng không quá mức đặt ra, quán khác không đông thêm', () => {
    const s = make()
    const all = () => Object.fromEntries(s.branches.map((b) => [b.id, demandOf(s, b.id)]))
    const before = all()
    expect(Math.min(...Object.values(before))).toBeGreaterThan(0)
    help(s, 0, 1)
    dropCache(s)
    const after = all()
    const mine = branchesOf(s, 0)[0]!.id
    expect(after[mine]! / before[mine]!).toBeGreaterThan(1)
    expect(after[mine]! / before[mine]!).toBeLessThanOrEqual(1 + C.demand + 1e-9)
    for (const b of s.branches) if (b.owner !== 0) expect(after[b.id]!).toBeLessThanOrEqual(before[b.id]!)
  })
})

describe('Bà con ủng hộ: vay ưu đãi', () => {
  function helped(cash?: number) {
    const s = make()
    forceClosed(s)
    const p = s.players[0]!
    if (cash !== undefined) p.cash = cash
    help(s, 0, 1)
    return { s, p, limit: s.support!.limit }
  }
  const aid = (s: GameState, amount: number, who = 0) => applyAction(s, who, { type: 'borrowAid', amount })
  it('hạn mức là số lớn hơn giữa phần tài sản và giá gốc nhà hàng, không tính phần đắt thêm theo chuỗi', () => {
    const { s, p } = helped()
    const shop = roundCost(C.aidShops * CONFIG.buildings.branch.cost * costMul(s))
    assets(s, [1000])
    expect(aidLimit(s, p)).toBe(shop)
    assets(s, [100000])
    expect(aidLimit(s, p)).toBe(Math.max(shop, roundCost(C.aidShare * 100000)))
  })
  it('vay được đúng tới hạn mức, không thế chấp, không đụng vào 100 xu vay thường', () => {
    const { s, p, limit } = helped()
    const [cash, free] = [p.cash, unsecuredLeft(p)]
    expect(aid(s, limit + 1).ok).toBe(false)
    for (const bad of [0, -5, 1.5, NaN, CONFIG.bank.minLoan - 1]) expect(aid(s, bad).ok).toBe(false)
    expect(aid(s, 100).ok).toBe(true)
    expect(aid(s, limit - 100).ok).toBe(true)
    expect(aid(s, CONFIG.bank.minLoan).ok).toBe(false)
    expect(p.cash).toBe(cash + limit)
    expect(p.loans).toHaveLength(1)
    expect(p.loans[0]).toMatchObject({ principal: limit, lots: [], aid: true, rate: loanRate(s, limit) })
    expect([aidDebt(p), aidLeft(s, p), unsecuredLeft(p)]).toEqual([limit, 0, free])
    expect(applyAction(s, 0, { type: 'borrow', amount: CONFIG.bank.unsecuredMax, lots: [] }).ok).toBe(true)
  })
  it('ngoài đợt, người khác, hoặc Ngân hàng chưa mở thì lệnh bị từ chối', () => {
    const { s, p } = helped()
    expect(aid(s, 100, 1).ok).toBe(false)
    s.support = null
    expect(aid(s, 100).ok).toBe(false)
    help(s, 0, 1)
    s.openAll = false
    p.best = 1
    expect(aid(s, 100).ok).toBe(false)
    expect(p.loans).toEqual([])
    s.support = null
    s.day = 15
    check(s, [3000, 10000, 10000, 10000])
    expect(s.notices.at(-1)!.text).toMatch(/khi Ngân hàng mở.*đạt cấp/)
  })
  it('hết đợt: không vay thêm được, phần còn nợ tính lãi theo biểu có thế chấp, không đòi gốc, không tính bù; được giúp lại thì về 0%', () => {
    const { s, p, limit } = helped(1e6)
    s.day = 31
    aid(s, limit)
    const rate = loanRate(s, limit)
    expect(rate).toBeLessThan(CONFIG.bank.unsecuredRate)
    for (; s.day <= 35; s.day++) settleBank(s, p)
    expect(p.accrued).toBeCloseTo((limit * C.loanRate * 5) / 10, 6)
    s.support = null
    for (; s.day <= 37; s.day++) settleBank(s, p)
    const two = (limit * (C.loanRate * 5 + rate * 2)) / 10
    expect(p.accrued).toBeCloseTo(two, 6)
    expect(p.loans[0]!.principal).toBe(limit)
    expect(p.overdue).toBe(null)
    help(s, 0, 38)
    settleBank(s, p)
    expect(p.accrued).toBeCloseTo(two + (limit * C.loanRate) / 10, 6)
    expect(aidLeft(s, p)).toBe(Math.max(0, s.support!.limit - limit))
  })
  it('hạn mức tính lại mỗi lần xét; giảm thì không đòi lại phần đã vay', () => {
    const s = make()
    forceClosed(s)
    check(s, [60000, 100000, 100000, 100000])
    const first = s.support!.limit
    expect(first).toBe(aidLimit(s, s.players[0]!))
    aid(s, first)
    check(s, [30000, 100000, 100000, 100000])
    expect(s.support!.limit).toBe(aidLimit(s, s.players[0]!))
    expect(s.support!.limit).toBeLessThan(first)
    expect(aidDebt(s.players[0]!)).toBe(first)
    expect(aidLeft(s, s.players[0]!)).toBe(0)
  })
  it('vay thêm sau khi trả bớt không làm lãi phần cũ tăng', () => {
    const { s, p, limit } = helped(1e6)
    s.support!.limit = limit * 10
    aid(s, limit * 10)
    const low = p.loans[0]!.rate
    applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: limit * 10 - 100 })
    aid(s, 100)
    expect(p.loans[0]!.rate).toBe(low)
  })
  it('gộp khoản ưu đãi với khoản khác thì thành khoản thường, phải đủ tài sản thế chấp', () => {
    const { s, p } = helped(1e6)
    aid(s, 100)
    applyAction(s, 0, { type: 'borrow', amount: 50, lots: [] })
    const ids = p.loans.map((l) => l.id)
    expect(applyAction(s, 0, { type: 'mergeLoans', loans: ids, lots: [] }).ok).toBe(false)
    const home = branchesOf(s, 0)[0]!.lot
    s.lots[home]!.invested += 50000
    expect(applyAction(s, 0, { type: 'mergeLoans', loans: ids, lots: [home] })).toMatchObject({ ok: true })
    expect(p.loans).toHaveLength(1)
    expect(p.loans[0]).toMatchObject({ principal: 150, lots: [home] })
    expect(aidDebt(p)).toBe(0)
  })
  it('phá sản khi còn nợ ưu đãi thì ván vẫn chạy tiếp', () => {
    const { s, p, limit } = helped()
    aid(s, limit)
    bankrupt(s, p)
    expect(s.support).toBe(null)
    expect(p.bankrupt).toBe(true)
    for (let i = 0; i < 2000; i++) tick(s)
    expect(totalAssets(s, p)).toBe(0)
    for (const q of [0, 1]) viewFor(s, q)
  })
  it('lưu rồi mở lại còn nguyên; ván lưu lúc chưa có hạn mức thì tự tính', () => {
    const { s, limit } = helped()
    aid(s, 100)
    expect(deserialize(serialize(s))).toEqual(s)
    const old = JSON.parse(serialize(s))
    delete old.support.limit
    expect(deserialize(JSON.stringify(old)).support!.limit).toBeGreaterThan(0)
    expect(aidLeft(s, s.players[0]!)).toBe(limit - 100)
  })
  it('đối thủ không thấy khoản này', () => {
    const { s } = helped()
    const plain = [1, 2, 3].map((i) => JSON.stringify(viewFor(s, i)))
    aid(s, 200)
    const id = s.players[0]!.loans[0]!.id
    expect(id).toBeGreaterThan(0)
    for (const i of [1, 2, 3]) {
      expect(JSON.stringify(viewFor(s, i))).toBe(plain[i - 1])
      expect(viewFor(s, i).me.loans).toEqual([])
    }
  })
  it('vay rồi giữ tiền mặt hoặc xoay vòng vay trả thì tài sản không tăng', () => {
    const { s, p, limit } = helped()
    const total = totalAssets(s, p)
    for (let i = 0; i < 5; i++) {
      expect(aid(s, limit).ok).toBe(true)
      expect(totalAssets(s, p)).toBe(total)
      expect(applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: limit }).ok).toBe(true)
    }
    expect(totalAssets(s, p)).toBe(total)
    aid(s, limit)
    checkSupport(s)
    expect(totalAssets(s, p)).toBe(total)
  })
  it('máy đang được giúp thì vay để làm ăn, không vay khi không được giúp', () => {
    const run = (on: boolean) => {
      const s = createGame({ hours: 5, seed: 7, small: 2, openAll: true, players: Array.from({ length: 4 }, (_, i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho' as const, personality: 'chamChut' as const })) })
      if (on) help(s, 0, 1)
      let peak = 0
      for (let i = 0; i < 6 * 180 * 4; i++) {
        tick(s)
        aiTick(s)
        peak = Math.max(peak, aidDebt(s.players[0]!))
      }
      return peak
    }
    expect(run(true)).toBeGreaterThan(0)
    expect(run(false)).toBe(0)
  })
})

describe('Bà con ủng hộ: không lợi dụng được', () => {
  it('vay miễn lãi rồi để đó hoặc trả lại ngay thì tài sản không tăng, nên không vay để thoát đáy hay để kiếm lời được', () => {
    const s = make()
    forceClosed(s)
    help(s, 0, 1)
    const p = s.players[0]!
    const [cash, total] = [p.cash, totalAssets(s, p)]
    for (let i = 0; i < 3; i++) {
      expect(applyAction(s, 0, { type: 'borrow', amount: 100, lots: [] }).ok).toBe(true)
      expect(totalAssets(s, p)).toBe(total)
      expect(applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: 100 }).ok).toBe(true)
    }
    expect([p.cash, totalAssets(s, p), p.loans.length]).toEqual([cash, total, 0])
  })
})

describe('Bà con ủng hộ: bí mật và lưu ván', () => {
  it('đối thủ nhận đúng y dữ liệu cũ, không có dấu vết nào', () => {
    const s = make(4, 5, 2)
    const before = [1, 2, 3].map((i) => JSON.stringify(viewFor(s, i)))
    const [ids, live] = [s.branches.map((b) => b.id), s.branches.map((b) => JSON.stringify(branchView(s, b.id)))]
    s.day = 16
    const day = [1, 2, 3].map((i) => JSON.stringify(viewFor(s, i)))
    expect(day).not.toEqual(before)
    assets(s, [3000, 10000, 10000, 10000])
    const plain = [1, 2, 3].map((i) => JSON.stringify(viewFor(s, i)))
    checkSupport(s)
    expect(s.support?.player).toBe(0)
    expect([1, 2, 3].map((i) => JSON.stringify(viewFor(s, i)))).toEqual(plain)
    expect(ids.map((id) => JSON.stringify(branchView(s, id)))).toEqual(live)
    for (const i of [1, 2, 3]) expect(viewFor(s, i).me.support).toBe(null)
    expect(viewFor(s, 0).me.support).toMatchObject({ since: 16, until: 21 })
    expect(viewFor(s, 0).notices.at(-1)!.text).toContain('Bà con ủng hộ')
  })
  it('lưu rồi mở lại vẫn đang được giúp; ván lưu từ trước khi có luật thì mở được và tới hẹn mới xét', () => {
    const s = make()
    check(s, [10000, 10000, 10000, 5000])
    const again = deserialize(serialize(s))
    expect(again).toEqual(s)
    expect(viewFor(again, 3).me.support).toEqual(viewFor(s, 3).me.support)
    const old = JSON.parse(serialize(s))
    delete old.support
    const loaded = deserialize(JSON.stringify(old))
    expect(loaded.support).toBe(null)
    expect(viewFor(loaded, 3).me.support).toBe(null)
    expect(check(loaded, [10000, 10000, 10000, 5000])).toBe(3)
  })
})

describe('Bà con ủng hộ: giao diện', async () => {
  const g = globalThis as Record<string, unknown>
  g.localStorage = { getItem: () => null, setItem: () => {} }
  g.matchMedia = () => ({ matches: false })
  g.location = { search: '', origin: 'http://localhost', hostname: 'localhost' }
  const { S } = await import('../src/client/state.ts')
  const { PANELS } = await import('../src/client/ui/panels.ts')
  const { eventBar, modals } = await import('../src/client/ui/overlays.ts')
  function show(s: GameState, you = 0) {
    const v = viewFor(s, you)
    S.view = v
    S.screen = 'game'
    S.branch = v.branches[0]!.id
    S.live = {
      day: s.day, phase: s.phase, phaseTime: s.phaseTime, status: s.status, cash: v.me.cash, gems: v.me.gems, reputation: v.me.reputation, event: s.event, branch: branchView(s, v.branches[0]!.id), auctions: v.auctions, takeovers: v.takeovers, landRequests: v.landRequests, buyouts: v.buyouts, walkers: [],
      room: { code: 'ABCDEF', solo: true, speed: 1, running: 1, paused: false, vote: null, extend: [], connected: [0] },
    } as Live
    return v
  }
  it('người được giúp thấy nhãn, bảng giải thích và lãi đã bớt trong Ngân hàng; người khác không thấy gì', () => {
    const s = make()
    forceClosed(s)
    help(s, 0, 1)
    applyAction(s, 0, { type: 'borrow', amount: 60, lots: [] })
    let v = show(s)
    const low = pct(C.loanRate)
    expect(eventBar(v)).toContain('Bà con ủng hộ')
    expect(eventBar(v)).toContain(`vay lãi ${low}`)
    S.modal = 'ungho'
    expect(modals(v)).toContain('Đầu ngày 16')
    expect(modals(v)).toContain('80%')
    expect(modals(v)).toContain('không tính bù')
    let bank = PANELS.nganhang(v)
    expect(bank).toContain(`<b>${low}</b> trong đợt ủng hộ, sau đó 18% mỗi tháng`)
    expect(bank).toContain('Đang nợ 60 xu')
    expect(bank).toContain('Vay ưu đãi Bà con ủng hộ')
    expect(bank).toContain(`${xu(s.support!.limit)} trên ${xu(s.support!.limit)}`)
    expect(bank).toContain('Hết đợt, phần còn nợ tính lãi')
    expect(modals(v)).toContain(xu(s.support!.limit))
    S.confirm = ''
    S.bank.aid = Infinity
    applyAction(s, 0, { type: 'borrowAid', amount: s.support!.limit })
    expect(PANELS.nganhang(show(s))).toContain('Bạn đã vay hết phần ưu đãi')
    applyAction(s, 0, { type: 'repay', loan: s.players[0]!.loans.find((l) => l.aid)!.id, amount: s.support!.limit })
    v = show(s, 1)
    expect(eventBar(v)).not.toContain('Bà con')
    expect(modals(v)).toBe('')
    expect(PANELS.nganhang(v)).not.toContain('ủng hộ')
    s.support = null
    v = show(s)
    bank = PANELS.nganhang(v)
    expect(bank).toContain('Đang nợ 60 xu')
    expect(bank).toContain('18% mỗi tháng')
    expect(bank).not.toContain('ủng hộ')
    expect(eventBar(v)).not.toContain('Bà con')
    S.modal = null
  })
})
