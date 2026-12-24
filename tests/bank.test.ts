import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { debtOf, dailyInterest, interestNext, loanLimit, loanRate, loanRisk, loanTiers, lotLimit, pickSeizure, seizePrice } from '../src/shared/rules/bank.ts'
import { totalAssets } from '../src/shared/rules/finance.ts'
import { lotId } from '../src/shared/rules/land.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import type { GameState } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, own, seconds, toClosed, toDay, until } from './helpers.ts'

const B = CONFIG.bank
/** Chủ nhiều đất: đủ hạn mức để thử mọi mốc lãi */
function rich(n = 1, seed = 42) {
  const s = game(n, 3, seed)
  forceClosed(s)
  const p = s.players[0]!
  p.cash = 5000
  const lots = [lotId(6, 1), lotId(7, 1), lotId(8, 1), lotId(9, 1)]
  for (const id of lots) own(s, 0, id)
  /** Nâng giá đất để hạn mức mỗi lô chừng bằng số này */
  const worth = (each: number) => {
    for (const id of lots) s.lots[id]!.priceMul *= each / lotLimit(s, s.lots[id]!)
  }
  return { s, p, lots, worth }
}
const borrow = (s: GameState, amount: number, lots: number[], who = 0) => applyAction(s, who, { type: 'borrow', amount, lots })
/** Chạy tới cuối giờ mở cửa của một ngày, giữ tiền mặt ở mức cho trước ngay trước lúc chốt sổ */
function closeDay(s: GameState, day: number, cash: number) {
  toDay(s, day)
  // đang đóng cửa thì đợi sáng hôm sau
  until(s, () => s.phase === 'open')
  until(s, () => s.phaseTime > CONFIG.time.openSeconds - 1)
  s.players[0]!.cash = cash
  toClosed(s)
}

describe('vay', () => {
  it('không thế chấp: chỉ tới hạn mức nhỏ, lãi cao; nợ trừ thẳng vào tài sản', () => {
    const { s, p } = rich()
    const assets = totalAssets(s, p)
    expect(borrow(s, B.unsecuredMax + 1, []).ok).toBe(false)
    expect(borrow(s, B.unsecuredMax, []).ok).toBe(true)
    expect(p.loans[0]).toMatchObject({ principal: B.unsecuredMax, rate: B.unsecuredRate, lots: [] })
    expect(totalAssets(s, p)).toBe(assets)
    expect(borrow(s, B.minLoan, []).ok).toBe(false)
  })
  it('hạn mức tính từ giá đất và công trình của đúng các lô đem thế chấp', () => {
    const { s, lots, worth } = rich()
    worth(400)
    const two = lots.slice(0, 2)
    const limit = loanLimit(s, two)
    expect(borrow(s, limit + 1, two).ok).toBe(false)
    expect(borrow(s, limit, two).ok).toBe(true)
    // lô đã thế chấp thì không dùng lại được, không bán được
    expect(borrow(s, 100, [two[0]!]).msg).toMatch('đang thế chấp')
    expect(applyAction(s, 0, { type: 'sellLot', lot: two[0]! }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'sellLot', lot: lots[3]! }).ok).toBe(true)
  })
  it('từ chối số lạ, lô người khác, lô trùng', () => {
    const { s, p, lots } = rich(2)
    const cash = p.cash
    for (const amount of [-5, 0, 1.5, NaN, Infinity, B.minLoan - 1]) expect(borrow(s, amount, []).ok).toBe(false)
    const other = s.lots.find((l) => l.owner === 1)!.id
    for (const l of [[other], [lots[0]!, lots[0]!], [-1], [9999], [1.5], 'x', {}] as never[]) expect(borrow(s, B.minLoan, l).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'repay', loan: 12345, amount: 10 }).ok).toBe(false)
    expect(p.cash).toBe(cash)
  })
  it('từng mốc lãi suất: vay nhiều được lãi thấp, đúng ngay tại mốc', () => {
    const { s, p, lots, worth } = rich()
    worth(9000)
    const tiers = loanTiers(s)
    expect(tiers.map((t) => t.rate)).toEqual(B.tiers.map((t) => t[1]))
    for (const [i, t] of tiers.entries()) {
      if (!t.from) continue
      expect(loanRate(s, t.from)).toBe(t.rate)
      expect(loanRate(s, t.from - 1)).toBe(tiers[i - 1]!.rate)
      if (t.from > loanLimit(s, lots)) continue
      expect(borrow(s, t.from, lots).ok, String(t.from)).toBe(true)
      expect(p.loans[0]!.rate).toBe(t.rate)
      p.cash = 1e6
      expect(applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: 1e7 }).ok).toBe(true)
      expect(p.loans.length).toBe(0)
    }
  })
  it('mức rủi ro theo gánh nặng lãi và phần nợ trên tài sản', () => {
    expect(loanRisk(0, 0, 0)).toBe('xanh')
    expect(loanRisk(10, 100, 0.1)).toBe('xanh')
    expect(loanRisk(30, 100, 0.1)).toBe('vang')
    expect(loanRisk(60, 100, 0.1)).toBe('do')
    expect(loanRisk(10, -5, 0.1)).toBe('do')
    expect(loanRisk(1, 100, 0.8)).toBe('do')
  })
})

describe('lãi hằng tháng', () => {
  it('trừ đúng một lần vào cuối tháng, cộng dồn từng ngày', () => {
    const { s, p } = rich()
    s.phase = 'open'
    s.phaseTime = 0
    borrow(s, 100, [])
    const next = interestNext(s, p)
    expect(next).toEqual({ day: B.monthDays, amount: Math.round(100 * B.unsecuredRate) })
    for (let d = 1; d <= B.monthDays; d++) {
      closeDay(s, d, 3000)
      const r = p.reports.at(-1)!
      expect(r.stats.interest, `ngày ${d}`).toBe(d === B.monthDays ? next.amount : 0)
    }
    expect(p.accrued).toBe(0)
    expect(debtOf(p)).toBe(100)
  }, 20000)
  it('vay giữa tháng chỉ chịu lãi những ngày còn lại; trả xong thì chỉ còn phần đã cộng', () => {
    const { s, p } = rich()
    toDay(s, 7)
    p.cash = 3000
    borrow(s, 100, [])
    // ngày 7, 8, 9, 10
    expect(interestNext(s, p).amount).toBe(Math.round((100 * B.unsecuredRate * 4) / B.monthDays))
    closeDay(s, 7, 3000)
    expect(p.accrued).toBeCloseTo(dailyInterest(p), 6)
    applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: 100 })
    expect(interestNext(s, p).amount).toBe(Math.round((100 * B.unsecuredRate) / B.monthDays))
  })
  it('nhắc trước 2 ngày', () => {
    const { s } = rich()
    borrow(s, 100, [])
    closeDay(s, B.monthDays - B.noticeDays, 3000)
    expect(s.notices.some((n) => n.player === 0 && /2 ngày nữa ngân hàng trừ/.test(n.text))).toBe(true)
  }, 20000)
})

describe('gộp khoản và đổi tài sản', () => {
  it('gộp: một khoản, lãi theo số tiền mới, phí 2%', () => {
    const { s, p, lots, worth } = rich()
    worth(1200)
    const from = loanTiers(s)[1]!.from
    const half = Math.ceil(from / 2)
    borrow(s, half, lots.slice(0, 2))
    borrow(s, half, lots.slice(2))
    expect(p.loans.map((l) => l.rate)).toEqual([B.tiers[0]![1], B.tiers[0]![1]])
    const ids = p.loans.map((l) => l.id)
    const cash = p.cash
    expect(applyAction(s, 0, { type: 'mergeLoans', loans: [ids[0]!], lots }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'mergeLoans', loans: ids, lots: [] }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'mergeLoans', loans: ids, lots }).ok).toBe(true)
    expect(p.loans).toHaveLength(1)
    expect(p.loans[0]).toMatchObject({ principal: half * 2, rate: B.tiers[1]![1] })
    expect(cash - p.cash).toBe(Math.ceil(half * 2 * B.mergeFee))
  })
  it('đổi tài sản: phải đủ hạn mức, lô cũ được giải phóng', () => {
    const { s, p, lots, worth } = rich()
    worth(300)
    borrow(s, 280, [lots[0]!])
    const loan = p.loans[0]!.id
    s.lots[lots[2]!]!.priceMul /= 3
    expect(applyAction(s, 0, { type: 'setCollateral', loan, lots: [lots[2]!] }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'setCollateral', loan, lots: [lots[1]!] }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'sellLot', lot: lots[0]! }).ok).toBe(true)
  })
})

describe('không trả được lãi', () => {
  it('có 2 ngày xoay xở, trả đủ thì không mất gì', () => {
    const { s, p } = rich()
    // vay lúc đã đóng cửa ngày 1 nên tháng này còn 9 ngày chịu lãi
    borrow(s, 100, [])
    const due = Math.round((100 * B.unsecuredRate * 9) / B.monthDays)
    closeDay(s, B.monthDays, -5)
    expect(p.overdue).toEqual({ amount: due, by: B.monthDays + B.graceDays })
    p.cash = 500
    expect(applyAction(s, 0, { type: 'payInterest' }).ok).toBe(true)
    expect(p.overdue).toBe(null)
    expect(p.cash).toBe(500 - due)
    expect(s.auctions.length).toBe(0)
  }, 20000)
  it('thứ tự bán: món nhỏ nhất đủ bù, không thế chấp trước, thế chấp sau, lô khởi đầu cuối cùng', () => {
    const { s, p, lots } = rich()
    const price = (id: number) => seizePrice(s, s.lots[id]!)
    lots.forEach((id, i) => (s.lots[id]!.priceMul *= 1 + i * 0.6))
    borrow(s, 50, [lots[0]!])
    expect(pickSeizure(s, p, 30)!.id).toBe(lots[1])
    expect(pickSeizure(s, p, price(lots[1]!) + 1)!.id).toBe(lots[2])
    for (const id of lots.slice(1)) own(s, null as never, id)
    expect(pickSeizure(s, p, 30)!.id).toBe(lots[0])
    p.loans = []
    own(s, null as never, lots[0]!)
    expect(pickSeizure(s, p, 30)!.id).toBe(s.branches[0]!.lot)
  })
  it('không ai trả giá thì ngân hàng thu lô với giá khởi điểm, lô về thành phố, nợ vẫn được trừ', () => {
    const { s, p } = rich(2)
    borrow(s, 100, [])
    p.overdue = { amount: 18, by: s.day + 1 }
    closeDay(s, s.day, -40)
    seconds(s, 2)
    const a = s.auctions.find((x) => x.source === 'bank')!
    const cash = p.cash
    expect(a.leader).toBe(null)
    seconds(s, CONFIG.auction.seconds + 1)
    expect(s.auctions.some((x) => x.id === a.id)).toBe(false)
    expect(s.lots[a.lot]).toMatchObject({ owner: null, building: null })
    expect(p.overdue).toBe(null)
    expect(p.cash).toBeGreaterThan(cash)
    expect(p.cash - cash).toBeLessThanOrEqual(a.startPrice)
  })
  it('quá hạn thì bán đấu giá từ 70%, trừ nợ xong tiền dư về chủ', () => {
    const { s, p } = rich(2)
    s.players[1]!.cash = 50000
    borrow(s, 100, [])
    p.overdue = { amount: 18, by: s.day + 1 }
    closeDay(s, s.day, -40)
    seconds(s, 2)
    const a = s.auctions.find((x) => x.source === 'bank')!
    expect(a.startPrice).toBe(seizePrice(s, s.lots[a.lot]!))
    expect(a.participants).toEqual([1])
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: a.price }).ok).toBe(true)
    const cash = p.cash
    seconds(s, 21)
    expect(s.lots[a.lot]!.owner).toBe(1)
    // đã thu đủ thì không bán thêm lô nào nữa, kể cả khi tiền mặt trước đó đang âm
    expect(p.overdue).toBe(null)
    expect(s.auctions.length).toBe(0)
    expect(p.cash - cash).toBeGreaterThan(a.price - 25)
    expect(p.cash - cash).toBeLessThanOrEqual(a.price)
    expect(debtOf(p)).toBe(100)
  }, 20000)
  it('đất mất giá quá nhiều: cảnh báo 5 ngày', () => {
    const { s, p, lots, worth } = rich()
    worth(500)
    borrow(s, 480, [lots[0]!])
    s.lots[lots[0]!]!.priceMul /= 12
    p.cash = 5000
    closeDay(s, 1, 5000)
    expect(p.loans[0]!.warned).toBe(2)
    expect(s.notices.some((n) => n.player === 0 && /giá trị thế chấp/.test(n.text))).toBe(true)
    expect(applyAction(s, 0, { type: 'repay', loan: p.loans[0]!.id, amount: 470 }).ok).toBe(true)
    closeDay(s, 3, 5000)
    expect(p.loans[0]!.warned).toBe(0)
  }, 20000)
})

describe('liên quan tới luật khác', () => {
  it('thâu tóm lô đang thế chấp: trả ngân hàng trước, dư mới về chủ cũ', () => {
    const { s, p, lots, worth } = rich(2)
    worth(300)
    own(s, 1, lotId(6, 2))
    s.players[1]!.cash = 1e6
    const loan = 250
    borrow(s, loan, [lots[0]!])
    const cash = p.cash
    const r = applyAction(s, 1, { type: 'takeover', lot: lots[0]! })
    expect(r.ok, r.msg).toBe(true)
    const price = s.takeovers[0]!.price
    seconds(s, 31)
    expect(s.lots[lots[0]!]!.owner).toBe(1)
    expect(debtOf(p)).toBe(0)
    expect(p.cash - cash).toBe(price - loan)
  })
  it('phá sản xóa khoản vay, đất được đem đấu giá', () => {
    const { s, p, lots, worth } = rich(3)
    worth(300)
    borrow(s, 250, [lots[0]!])
    p.negativeDays = CONFIG.bankruptcy.days - 1
    closeDay(s, 1, -1e6)
    expect(p.bankrupt).toBe(true)
    expect(p.loans).toEqual([])
    seconds(s, 1)
    expect(s.auctions[0]!.source).toBe('bankrupt')
    expect([...s.auctionQueue, ...s.auctions.map((a) => a.lot)]).toContain(lots[0])
  })
  it('đối thủ không thấy lô nào đang thế chấp hay khoản nợ của mình', () => {
    const { s, lots, worth } = rich(2)
    worth(300)
    borrow(s, 250, [lots[0]!])
    expect(viewFor(s, 0).lots[lots[0]!]!.pledged).toBe(true)
    const v = viewFor(s, 1)
    expect(v.lots[lots[0]!]!.pledged).toBe(false)
    expect(JSON.stringify(v.players)).not.toMatch('loans')
  })
  it('lưu và tải khi đang nợ: khoản vay, lãi cộng dồn còn nguyên, chạy tiếp y hệt', () => {
    const { s, lots, worth } = rich(2)
    worth(300)
    borrow(s, 250, [lots[0]!])
    borrow(s, 100, [])
    closeDay(s, 3, 2000)
    const t = deserialize(serialize(s))
    expect(t.players[0]!.loans).toEqual(s.players[0]!.loans)
    expect(t.players[0]!.accrued).toBe(s.players[0]!.accrued)
    toDay(s, B.monthDays + 1)
    toDay(t, B.monthDays + 1)
    expect(serialize(t)).toBe(serialize(s))
  }, 30000)
})
