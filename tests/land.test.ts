import { describe, expect, it } from 'vitest'
import { viewFor } from '../src/shared/view.ts'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction, whyNoBuild } from '../src/shared/rules/actions.ts'
import { sessionLots, setMaxBid } from '../src/shared/rules/auction.ts'
import { branchesOf, isSpecial, landPrice, levelValue, lotId, lotSizes, lotValue, makeLots, roomMax, storeyMax } from '../src/shared/rules/land.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { startLevel } from '../src/shared/rules/progress.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { defendFee, takeoverPrice } from '../src/shared/rules/takeover.ts'
import type { GameState, Zone } from '../src/shared/types.ts'
import { forceClosed, game, grow, own, seconds, toClosed, toDay } from './helpers.ts'

const at = (s: GameState, x: number, y: number) => s.lots[lotId(x, y)]!
const zoneLot = (s: GameState, z: Zone) => s.lots.find((l) => l.zone === z && l.owner === null)!

describe('mua đất và xây dựng', () => {
  it('bản đồ 16x16 có 6 khu, đối xứng qua tâm', () => {
    const lots = makeLots()
    // bốn góc phố giống hệt nhau: soi gương ngang hay dọc đều ra cùng khu
    const n = CONFIG.land.size - 1
    for (const l of lots) for (const [x, y] of [[n - l.x, l.y], [l.x, n - l.y]]) expect(lots[lotId(x!, y!)]!.zone).toBe(l.zone)
    expect(lots.length).toBe(256)
    expect(new Set(lots.map((l) => l.zone)).size).toBe(6)
    for (const l of lots) expect(lots[lotId(15 - l.x, 15 - l.y)]!.zone).toBe(l.zone)
    const s = game(1)
    for (const z of Object.keys(CONFIG.zones) as Zone[]) {
      const l = s.lots.find((x) => x.zone === z && Math.abs(x.x - 5) + x.y > 2)!
      // mỗi lô một giá, xê dịch quanh giá gốc của khu theo mật độ và thu nhập riêng
      expect(Math.abs(landPrice(s, l) / CONFIG.zones[z].price - 1), z).toBeLessThan(0.45)
    }
  })
  it('mỗi lô có diện tích: đối xứng như bản đồ, khu nào cũng có vài lô lớn, tỉ lệ theo khu', () => {
    for (const seed of [1, 7, 99]) {
      const lots = makeLots(seed)
      expect(lots.map((l) => l.size)).toEqual(lotSizes(seed))
      for (const l of lots)
        for (const m of [lots[lotId(15 - l.x, 15 - l.y)]!, lots[lotId(15 - l.x, l.y)]!, lots[lotId(l.x, 15 - l.y)]!]) if (m.zone === l.zone) expect(m.size).toBe(l.size)
      const share = (z: Zone, k: number) => lots.filter((l) => l.zone === z && l.size === k).length / lots.filter((l) => l.zone === z).length
      for (const z of Object.keys(CONFIG.zones) as Zone[]) expect(share(z, 2), z).toBeGreaterThan(0)
      for (const z of Object.keys(CONFIG.zones) as Zone[]) expect(share(z, 0), z).toBeGreaterThan(0)
    }
    expect(lotSizes(1)).not.toEqual(lotSizes(2))
    for (const n of [1, 2, 4, 6]) expect(new Set(game(n).lots.filter((l) => l.start).map((l) => l.size))).toEqual(new Set([CONFIG.land.sizes.start]))
  })
  it('ba cỡ lô cùng giá; lô nhỏ xây 4 tầng, vừa 3, lớn 2; cỡ nào cũng lên được 10 sao', () => {
    const s = game(1)
    const b = s.branches[0]!
    const l = s.lots[b.lot]!
    expect(new Set([0, 1, 2].map((size) => landPrice(s, { ...l, size }))).size).toBe(1)
    const area = [0, 1, 2].map((size) => CONFIG.shop.rooms[roomMax({ size })]!.size ** 2 * storeyMax({ size }))
    expect(Math.max(...area) / Math.min(...area)).toBeLessThan(1.2)
    forceClosed(s)
    for (const [size, room, storeys] of [[0, 2, 4], [1, 3, 3], [2, 4, 2]] as const) {
      l.size = size
      grow(s, b, { level: 20, recognized: true, room: 0, stars: 0 })
      b.upper = []
      const costs: number[] = []
      for (;;) {
        s.players[0]!.cash = 1e8
        const cost = viewFor(s, 0).branches[0]!.expandCost
        const put = l.invested
        const r = applyAction(s, 0, { type: 'expandRoom', branch: b.id })
        if (!r.ok) {
          expect(r.msg).toMatch('lớn nhất')
          break
        }
        expect(1e8 - s.players[0]!.cash).toBe(cost)
        expect(l.invested - put).toBe(cost)
        // nới hết phòng rồi mới được lên tầng
        if (b.upper.length) expect(b.room).toBe(room)
        costs.push(cost)
      }
      expect(b.room).toBe(room)
      expect(1 + b.upper.length).toBe(storeys)
      // mỗi tầng đắt hơn tầng trước
      expect([...costs].sort((x, y) => x - y)).toEqual(costs)
      while (applyAction(s, 0, { type: 'buyStar', branch: b.id }).ok) s.players[0]!.cash = 1e8
      expect(b.stars).toBe(10)
    }
  })
  it('ván lưu bản 5: lô nào cũng có diện tích, giá trị đất đang có không giảm, quán đã rộng và nhiều sao thì giữ nguyên', () => {
    const s = game(2, 3, 5)
    const b = s.branches[0]!
    grow(s, b, { room: 4, stars: 9, level: 20, recognized: true })
    own(s, 1, lotId(8, 3))
    const old = JSON.parse(serialize(s))
    old.version = 5
    for (const l of old.lots) delete l.size
    for (const x of old.branches) {
      delete x.upper
      delete x.stats.busy
      delete x.stats.packed
    }
    const t = deserialize(JSON.stringify(old))
    expect(t.lots.every((l) => l.size === 0 || l.size === 1 || l.size === 2)).toBe(true)
    expect(t.lots[b.lot]!.size).toBe(2)
    expect(t.branches[0]!.room).toBe(4)
    expect(t.branches[0]!.stars).toBe(9)
    expect(t.branches.every((x) => x.upper.length === 0)).toBe(true)
    // phòng rộng hơn lô vừa thì theo số tầng của lô lớn
    expect(viewFor(t, 0).branches[0]!.storeyMax).toBe(2)
    expect(t.branches[0]!.items).toEqual(b.items)
    expect(t.lots[s.branches[1]!.lot]!.size).toBe(1)
    expect(t.lots[lotId(8, 3)]!.size).toBe(1)
    toClosed(t)
    expect(t.branches.every((x) => x.stats.busy >= 0)).toBe(true)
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
  it('khu thường: chỉ mua được lô kề, đủ tiền, lúc đóng cửa', () => {
    const s = game(1)
    forceClosed(s)
    const p = s.players[0]!
    p.cash = 5000
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(9, 3) }).ok).toBe(false)
    const l = at(s, 6, 1)
    const price = landPrice(s, l)
    expect(applyAction(s, 0, { type: 'buyLot', lot: l.id }).ok).toBe(true)
    expect(l.owner).toBe(0)
    expect(p.cash).toBe(5000 - price)
    p.cash = 10
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(4, 1) }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'buyLot', lot: 5000 }).ok).toBe(false)
  })
  it('lúc mở cửa thì ghi kế hoạch, đóng cửa mới làm', () => {
    const s = game(1)
    s.players[0]!.cash = 9000
    expect(applyAction(s, 0, { type: 'buyLot', lot: lotId(6, 1) }).ok).toBe(true)
    expect(applyAction(s, 0, { type: 'build', lot: lotId(6, 1), building: 'garden' }).ok).toBe(true)
    expect(at(s, 6, 1).owner).toBe(null)
    toClosed(s)
    expect(at(s, 6, 1)).toMatchObject({ owner: 0, building: 'garden' })
  })
  it('mở thêm quán từ cấp 5, được chọn hướng khác hoặc quán món phụ', () => {
    const s = game(1)
    s.openAll = false
    s.players[0]!.best = 4
    forceClosed(s)
    s.players[0]!.cash = 90000
    const home = s.branches[0]!
    for (const x of [6, 7, 4]) own(s, 0, lotId(x, 1))
    const build = (x: number, building: 'branch' | 'snack', shop: any) => applyAction(s, 0, { type: 'build', lot: lotId(x, 1), building, shop })
    grow(s, home, { level: 4 })
    expect(build(6, 'branch', 'chauAu').msg).toMatch('cấp 5')
    expect(build(6, 'snack', 'che').msg).toMatch('cấp 5')
    grow(s, home, { level: 5 })
    s.players[0]!.best = 5
    expect(build(6, 'branch', 'che').ok).toBe(false)
    expect(build(6, 'branch', 'chauAu').ok).toBe(true)
    expect(build(7, 'snack', 'che').ok).toBe(true)
    const [, b, c] = branchesOf(s, 0)
    // quán mở sau được thừa hưởng một phần kinh nghiệm của quán giỏi nhất
    expect(b).toMatchObject({ kind: 'chauAu', level: startLevel([5]), recognized: false, stars: 0 })
    expect(c!.kind).toBe('che')
    expect(c!.menu.length).toBeGreaterThan(0)
    // quán sau đắt hơn quán trước
    const before = s.players[0]!.cash
    build(4, 'branch', 'chauA')
    expect(before - s.players[0]!.cash).toBeGreaterThan(CONFIG.buildings.branch.cost)
  })
  it('không thao tác được trên quán của người khác', () => {
    const s = game(2)
    forceClosed(s)
    const b = s.branches[1]!
    s.players[0]!.cash = 1e6
    expect(applyAction(s, 0, { type: 'expandRoom', branch: b.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'banGo' }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'saveLayout', branch: b.id, items: b.items }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'buyStar', branch: b.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'build', lot: b.lot, building: 'garden' }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'fire', staff: s.players[1]!.staff[0]!.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'starUp', staff: s.players[1]!.staff[0]!.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'enhance', staff: s.players[1]!.staff[0]!.id }).ok).toBe(false)
    expect(applyAction(s, 0, { type: 'sellLot', lot: b.lot }).ok).toBe(false)
  })
})

describe('khu đặc biệt và phiên đấu giá định kỳ', () => {
  it('không mua thẳng được, kể cả khi kề bên', () => {
    const s = game(1)
    forceClosed(s)
    s.players[0]!.cash = 1e6
    for (const z of ['trungTam', 'hanhChinh', 'nhaGiau'] as Zone[]) {
      const l = zoneLot(s, z)
      own(s, 0, l.id + 1)
      expect(isSpecial(z)).toBe(true)
      expect(applyAction(s, 0, { type: 'buyLot', lot: l.id }).msg).toMatch('đấu giá')
    }
  })
  it('4 ngày một phiên, công bố trước 2 ngày, mọi lô mở cùng lúc, ai cũng tham gia được', () => {
    const s = game(3)
    for (const p of s.players) p.cash = 50000
    expect(s.schedule.day).toBe(4)
    expect(sessionLots(s)).toBe(null)
    toDay(s, 2)
    const lots = [...sessionLots(s)!]
    expect(lots.length).toBeGreaterThanOrEqual(3)
    for (const id of lots) expect(isSpecial(s.lots[id]!.zone)).toBe(true)
    toDay(s, 4)
    expect(s.auctions.length).toBe(0)
    toClosed(s)
    expect(s.auctions.map((a) => a.lot).sort()).toEqual([...lots].sort())
    for (const a of s.auctions) {
      expect(a.participants).toEqual([0, 1, 2])
      expect(a.source).toBe('special')
    }
    const a = s.auctions[0]!
    expect(applyAction(s, 2, { type: 'bid', auction: a.id, amount: a.price }).ok).toBe(true)
    seconds(s, 21)
    expect(s.lots[a.lot]!.owner).toBe(2)
    // lô không ai mua vẫn thuộc thành phố, phiên sau cách đúng 4 ngày
    expect(s.lots[lots.find((x) => x !== a.lot)!]!.owner).toBe(null)
    expect(s.schedule.day).toBe(8)
  })
  it('thắng rồi vẫn phải đủ điều kiện của nhà hàng đầu tiên mới được xây', () => {
    const s = game(1)
    forceClosed(s)
    const p = s.players[0]!
    p.cash = 1e6
    const home = s.branches[0]!
    const need = { hanhChinh: { level: 10 }, trungTam: { level: 15 }, nhaGiau: { level: 15, recognized: true } } as const
    for (const [z, over] of Object.entries(need) as [Zone, object][]) {
      const l = zoneLot(s, z)
      own(s, 0, l.id)
      grow(s, home, { level: z === 'nhaGiau' ? 20 : (over as { level: number }).level - 1, recognized: false })
      expect(whyNoBuild(s, p, l, 'branch', 'chauA'), z).toMatch('nhà hàng đầu tiên')
      expect(whyNoBuild(s, p, l, 'garden'), z).toMatch('nhà hàng đầu tiên')
      grow(s, home, over)
      expect(applyAction(s, 0, { type: 'build', lot: l.id, building: 'branch', shop: 'chauA' }).ok, z).toBe(true)
    }
  })
})

/** Hai người cùng kề lô (7,1) */
function contested() {
  const s = game(2)
  forceClosed(s)
  own(s, 0, lotId(7, 0))
  own(s, 1, lotId(8, 1))
  for (const p of s.players) p.cash = 50000
  return { s, lot: lotId(7, 1) }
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
    const nextLot = lotId(8, 2)
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: 4001 }).ok).toBe(false)
    expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: 3900 }).ok).toBe(true)
    expect(applyAction(s, 1, { type: 'buyLot', lot: nextLot }).ok).toBe(false)
  })
})

describe('thâu tóm', () => {
  function setup() {
    const { s, lot } = contested()
    own(s, 1, lot)
    s.lots[lot]!.building = 'garden'
    s.lots[lot]!.invested = 1000
    dropCache(s)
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
    const fee = defendFee(s, t)
    expect(fee).toBe(Math.round(t.price * 0.3))
    expect(applyAction(s, 0, { type: 'defend', takeover: t.id, keep: true }).ok).toBe(false)
    expect(applyAction(s, 1, { type: 'defend', takeover: t.id, keep: true }).ok).toBe(true)
    expect(l.owner).toBe(1)
    expect(s.players[0]!.cash).toBe(50000)
    expect(s.players[1]!.cash).toBe(50000 - fee)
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
    own(s, 0, start.id - 1)
    expect(applyAction(s, 0, { type: 'takeover', lot: start.id }).ok).toBe(false)
    own(s, 1, lotId(2, 13))
    expect(applyAction(s, 0, { type: 'takeover', lot: lotId(2, 13) }).ok).toBe(false)
    l.protectedUntil = s.day + 5
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(false)
    s.day += 5
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(true)
  })
  it('chi nhánh bị thâu tóm: quán sang chủ mới, nhân viên về quán cũ', () => {
    const { s, lot, l } = setup()
    l.building = null
    dropCache(s)
    grow(s, branchesOf(s, 1)[0]!, { level: 5 })
    applyAction(s, 1, { type: 'build', lot, building: 'branch', shop: 'chauAu' })
    const b = s.branches.find((x) => x.lot === lot)!
    const st = s.players[1]!.staff[0]!
    st.branchId = b.id
    dropCache(s)
    s.players[0]!.cash = 1e6
    // cấp nhà hàng làm giá thâu tóm đắt lên
    const cheap = takeoverPrice(s, l) - 2 * levelValue(s, b)
    grow(s, b, { level: 12 })
    expect(takeoverPrice(s, l) - cheap).toBe(2 * levelValue(s, b))
    applyAction(s, 0, { type: 'takeover', lot })
    seconds(s, 31)
    expect(b.owner).toBe(0)
    for (const d of b.menu) expect(s.players[0]!.owned).toContain(d)
    expect(b.menu.length).toBeGreaterThan(0)
    expect(st.branchId).toBe(branchesOf(s, 1)[0]!.id)
  })
  it('nhà hàng có Sao Bếp Vàng thì không thể bị thâu tóm', () => {
    const { s, lot, l } = setup()
    l.building = null
    dropCache(s)
    grow(s, branchesOf(s, 1)[0]!, { level: 5 })
    applyAction(s, 1, { type: 'build', lot, building: 'branch', shop: 'chauA' })
    s.players[0]!.cash = 1e6
    const b = s.branches.find((x) => x.lot === lot)!
    grow(s, b, { stars: 1 })
    expect(applyAction(s, 0, { type: 'takeover', lot }).msg).toMatch('Sao Bếp Vàng')
    grow(s, b, { stars: 0 })
    expect(applyAction(s, 0, { type: 'takeover', lot }).ok).toBe(true)
  })
})
