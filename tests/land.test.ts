import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { setMaxBid } from '../src/shared/rules/auction.ts'
import { branchesOf, landPrice, lotId, lotValue, makeLots, stationsOf } from '../src/shared/rules/land.ts'
import { defendFee, takeoverPrice } from '../src/shared/rules/takeover.ts'
import type { GameState } from '../src/shared/types.ts'
import { forceClosed, game, own, seconds, toClosed } from './helpers.ts'

const at = (s: GameState, x: number, y: number) => s.lots[lotId(x, y)]!

describe('mua đất và xây dựng', () => {
  it('bản đồ 10x10 có 3 vùng, giá gốc đúng', () => {
    const lots = makeLots()
    expect(lots.length).toBe(100)
    expect(lots.filter((l) => l.zone === 'trungTam').length).toBe(16)
    const s = game(1)
    expect(landPrice(s, at(s, 9, 9))).toBe(1000)
    expect(landPrice(s, at(s, 7, 7))).toBe(3000)
    expect(landPrice(s, at(s, 5, 5))).toBe(8000)
  })
  it('giá đất tăng theo thời gian và mức phát triển xung quanh', () => {
    const s = game(1)
    const l = at(s, 5, 5)
    const p0 = landPrice(s, l)
    s.day = 30
    const p1 = landPrice(s, l)
    expect(p1).toBeGreaterThan(p0)
    at(s, 5, 6).building = 'garden'
    expect(landPrice(s, l)).toBeGreaterThan(p1)
  })
  it('chỉ mua được lô kề, đủ tiền, lúc đóng cửa', () => {
    const s = game(1)
    forceClosed(s)
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(5, 5) }).ok).toBe(false)
    const l = at(s, 2, 0)
    const price = landPrice(s, l)
    expect(applyAction(s, 0, { type: 'buyLot', lot: l.id }).ok).toBe(true)
    expect(l.owner).toBe(0)
    expect(s.players[0]!.cash).toBe(5000 - price)
    s.players[0]!.cash = 10
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(1, 0) }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'buyLot', lot: 5000 }).ok).toBe(false)
  })
  it('lúc mở cửa thì ghi kế hoạch, đóng cửa mới làm', () => {
    const s = game(1)
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(2, 0) }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'build', lot: lotId(2, 0), building: 'garden' }).ok).toBe(true)
    expect(at(s, 2, 0).owner).toBe(null)
    toClosed(s)
    expect(at(s, 2, 0).owner).toBe(0)
    expect(at(s, 2, 0).building).toBe('garden')
  })
  it('công trình phụ có tác dụng, chi nhánh mới hoạt động', () => {
    const s = game(1)
    forceClosed(s)
    s.players[0]!.cash = 50000
    const home = s.branches[0]!
    const tables = home.tables.length
    for (const [x, type] of [[2, 'extension'], [1, 'branch']] as const) {
      expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(x, 0) }).ok).toBe(true)
      expect(applyAction(s, 0, { type: 'build', lot: lotId(x, 0), building: type }).ok).toBe(true)
    }
    expect(home.tables.length).toBe(tables + 4)
    expect(branchesOf(s, 0).length).toBe(2)
    expect(stationsOf(1, 1)).toBe(stationsOf(1, 0) + CONFIG.buildingEffect.kitchenStations)
    expect(applyAction(s, 0, { type: 'build', lot: lotId(2, 0), building: 'garden' }).ok).toBe(false)
  })
  it('nâng cấp thiết bị tối đa 5 cấp', () => {
    const s = game(1)
    forceClosed(s)
    s.players[0]!.cash = 1e6
    const b = s.branches[0]!
    for (let i = 0; i < 4; i++) expect(applyAction(s, 0, { type: 'equip', branch: b.id, equip: 'tables' }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'equip', branch: b.id, equip: 'tables' }).ok).toBe(false)
    expect(b.tables.length).toBe(12)
  })
  it('không thao tác được trên quán của người khác', () => {
    const s = game(2)
    forceClosed(s)
    const b = s.branches[1]!
    expect(applyAction(s, 0, { type: 'equip', branch: b.id, equip: 'tables' }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'build', lot: b.lot, building: 'garden' }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'fire', staff: s.players[1]!.staff[0]!.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'sellLot', lot: b.lot }).ok).toBe(false)
  })
})

/** Hai người cùng kề lô (2,3) */
function contested() {
  const s = game(2)
  forceClosed(s)
  own(s, 0, lotId(2, 2))
  own(s, 1, lotId(1, 3))
  for (const p of s.players) p.cash = 50000
  return { s, lot: lotId(2, 3) }
}

describe('đấu giá', () => {
  function opened() {
    const { s, lot } = contested()
    expect(applyAction(s, 0, { type: 'buyLot', lot }).ok).toBe(true)
    expect(s.lots[lot]!.owner).toBe(null)
    expect(applyAction(s, 1, { type: 'buyLot', lot }).ok).toBe(true)
    seconds(s, CONFIG.land.requestWindow)
    const a = s.auctions[0]!
    expect(a.participants).toEqual([0, 1])
    return { s, lot, a }
  }
  it('chỉ một người đăng ký thì mua thẳng', () => {
    const { s, lot } = contested()
    const price = landPrice(s, s.lots[lot]!)
    applyAction(s, 0, { type: 'buyLot', lot })
    seconds(s, CONFIG.land.requestWindow + 1)
    expect(s.lots[lot]!.owner).toBe(0)
    expect(s.players[0]!.cash).toBe(50000 - price)
    expect(s.auctions.length).toBe(0)
  })
  it('kéo dài 20 giây, mỗi lần tăng ít nhất 10%, người cao nhất được đất', () => {
    const { s, lot, a } = opened()
    expect(a.endsIn).toBeLessThanOrEqual(20)
    expect(a.endsIn).toBeGreaterThan(19)
    const low = Math.ceil(a.price * 1.1) - 1
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: low }).ok).toBe(false)
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: low + 1 }).ok).toBe(true)
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: low * 2 }).ok).toBe(false)
    seconds(s, 21)
    expect(s.lots[lot]!.owner).toBe(1)
    expect(s.players[1]!.cash).toBe(50000 - low - 1)
    expect(s.players[0]!.cash).toBe(50000)
  })
  it('giá tối đa tự trả thay, thắng với giá vừa đủ và không vượt mức đặt', () => {
    const { s, lot, a } = opened()
    expect(setMaxBid(s, a, s.players[0]!, 9000)).toBe(null)
    expect(setMaxBid(s, a, s.players[1]!, 6000)).toBe(null)
    expect(a.leader).toBe(0)
    expect(a.price).toBeLessThanOrEqual(6000 * 1.1)
    seconds(s, 21)
    expect(s.lots[lot]!.owner).toBe(0)
  })
  it('không trả giá quá số tiền đang có, và tiền đang dẫn đầu bị giữ lại', () => {
    const { s, a } = opened()
    s.players[1]!.cash = 4000
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: 4001 }).ok).toBe(false)
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: 3900 }).ok).toBe(true)
    expect(applyAction(s, 1, { type: 'buyLot', lot: lotId(1, 4) }).ok).toBe(false)
  })
})

describe('thâu tóm', () => {
  function setup() {
    const { s, lot } = contested()
    own(s, 1, lot)
    s.lots[lot]!.building = 'garden'
    s.lots[lot]!.invested = 1000
    return { s, lot, l: s.lots[lot]! }
  }
  it('không trả phí trong 30 giây thì đất đổi chủ, chủ cũ nhận đủ tiền', () => {
    const { s, lot, l } = setup()
    const price = takeoverPrice(s, l)
    expect(price).toBe(2 * lotValue(s, l))
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(true)
    expect(s.players[0]!.cash).toBe(50000 - price)
    seconds(s, 29)
    expect(l.owner).toBe(1)
    seconds(s, 2)
    expect(l.owner).toBe(0)
    expect(l.building).toBe('garden')
    expect(s.players[1]!.cash).toBe(50000 + price)
    expect(l.protectedUntil).toBe(s.day + 5)
  })
  it('trả phí 30% thì giữ được đất, người đề nghị được hoàn tiền', () => {
    const { s, lot, l } = setup()
    applyAction(s, 0, { type: 'takeover', lot })
    const t = s.takeovers[0]!
    expect(defendFee(t)).toBe(Math.round(t.price * 0.3))
    expect(applyAction(s, 0, { type: 'defend', takeover: t.id, keep: true }).ok).toBe(false)
    expect(applyAction(s, 1, { type: 'defend', takeover: t.id, keep: true }).ok).toBe(true)
    expect(l.owner).toBe(1)
    expect(s.players[0]!.cash).toBe(50000)
    expect(s.players[1]!.cash).toBe(50000 - defendFee(t))
  })
  it('mỗi người tối đa 1 lần mỗi 3 ngày', () => {
    const { s, lot } = setup()
    applyAction(s, 0, { type: 'takeover', lot })
    applyAction(s, 1, { type: 'defend', takeover: s.takeovers[0]!.id, keep: true })
    for (const [d, can] of [[0, false], [2, false], [3, true]] as const) {
      s.day = 1 + d
      expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(can)
    }
  })
  it('lô khởi đầu, lô không kề và lô vừa đổi chủ được bảo vệ', () => {
    const { s, lot, l } = setup()
    const start = s.lots.find((x) => x.start && x.owner === 1)!
    own(s, 0, start.id === 0 ? 1 : start.id - 1)
    expect(applyAction(s, 0, { type: 'takeover', lot: start.id }).ok).toBe(false)
    own(s, 1, lotId(8, 5))
    expect(applyAction(s, 0, { type: 'takeover', lot: lotId(8, 5) }).ok).toBe(false)
    l.protectedUntil = s.day + 5
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(false)
    s.day += 5
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(true)
  })
  it('chi nhánh bị thâu tóm: quán sang chủ mới, nhân viên về quán cũ', () => {
    const { s, lot, l } = setup()
    l.building = null
    applyAction(s, 1, { type: 'build', lot, building: 'branch' })
    const b = s.branches.find((x) => x.lot === lot)!
    const st = s.players[1]!.staff[0]!
    st.branchId = b.id
    s.players[0]!.cash = 1e6
    applyAction(s, 0, { type: 'takeover', lot })
    seconds(s, 31)
    expect(b.owner).toBe(0)
    expect(st.branchId).toBe(branchesOf(s, 1)[0]!.id)
  })
})
