import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { ITEM, nextTier, setId, SHOP, SHOP_GROUPS, STYLE_GROUPS } from '../src/shared/data/shop.ts'
import { applyAction, itemCost, stoveMax, tableMax, upgradeCost } from '../src/shared/rules/actions.ts'
import { beautyOf, itemCounts } from '../src/shared/rules/beauty.ts'
import { decorGain } from '../src/shared/rules/estimate.ts'
import { arrange, footprint, groupOf, LAYOUTS, layoutProblem, openness, placeLoose, roomSize, seating, tableCap } from '../src/shared/rules/layout.ts'
import { satisfaction, spaceBill, spaceSat } from '../src/shared/rules/restaurant.ts'
import type { Placed } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, grow, seconds, toClosed } from './helpers.ts'

const rich = () => {
  const s = game(1)
  s.players[0]!.cash = 1e8
  s.players[0]!.gems = 500
  const b = s.branches[0]!
  const buy = (item: string) => applyAction(s, 0, { type: 'buyItem', branch: b.id, item })
  return { s, p: s.players[0]!, b, buy }
}
const copy = (l: Placed[]) => l.map((i) => ({ ...i }))

describe('cửa hàng', () => {
  it('đủ 11 nhóm; đồ mua bằng kim cương chỉ là đồ làm đẹp', () => {
    expect(Object.keys(SHOP_GROUPS).length).toBe(11)
    for (const g of Object.keys(SHOP_GROUPS)) expect(SHOP.filter((x) => x.group === g).length, g).toBeGreaterThanOrEqual(3)
    for (const x of SHOP) {
      expect((x.xu === undefined) !== (x.gem === undefined), x.id).toBe(true)
      if (x.gem) expect(['san', 'tuong', ...STYLE_GROUPS]).toContain(x.group)
    }
  })
  it('bàn bán theo bộ, mua về là đủ ghế; giá bộ gỗ bằng bàn cộng ghế gỗ trước đây', () => {
    const { b, buy } = rich()
    const seats = () => b.tables.reduce((a, t) => a + t.seats, 0)
    expect(seats()).toBe(4)
    expect(buy('banVuong').ok).toBe(true)
    expect(seats()).toBe(8)
    expect(b.tables.some((t) => t.seats === 4)).toBe(true)
    expect([2, 4, 6].map((n) => ITEM[setId(n, 1)]!.xu)).toEqual([45 + 2 * 14, 100 + 4 * 14, 190 + 6 * 14])
    expect(SHOP.some((x) => x.name.startsWith('Ghế'))).toBe(false)
  })
  it('nâng cấp chỉ trả phần chênh lệch, giữ nguyên chỗ; đủ bốn cấp cho bàn và bếp', () => {
    const { s, p, b } = rich()
    for (const [first, n] of [['banGo', 4], ['banVuong', 4], ['banDai', 4], ['bepDon', 4]] as const) {
      const line = [first as string]
      while (nextTier(line.at(-1)!)) line.push(nextTier(line.at(-1)!)!.id)
      expect(line.length, first).toBe(n)
      for (let k = 1; k < n; k++) {
        const [x, y] = [ITEM[line[k - 1]!]!, ITEM[line[k]!]!]
        expect(y.xu! > x.xu! && (y.level ?? 1) >= (x.level ?? 1) && y.seats === x.seats && ((y.comfort ?? 0) > (x.comfort ?? 0) || y.speed! > x.speed!), y.id).toBe(true)
      }
    }
    const up = (ids: number[]) => applyAction(s, 0, { type: 'upgradeItems', branch: b.id, ids })
    const sets = b.items.filter((i) => groupOf(i.t) === 'ban')
    const ids = sets.map((i) => i.id)
    expect(up(ids).msg).toMatch('cấp 4')
    grow(s, b, { level: 20 })
    const was = copy(b.items)
    const cost = upgradeCost(s, 'banGo')
    expect(cost).toBe(itemCost(s, setId(2, 2)) - itemCost(s, 'banGo'))
    // thiếu tiền cho tất cả thì không nâng món nào
    p.cash = cost * 2 - 1
    expect(up(ids).ok).toBe(false)
    expect(b.items).toEqual(was)
    p.cash = cost * 2
    expect(up(ids).ok).toBe(true)
    expect(p.cash).toBe(0)
    expect(b.items).toEqual(was.map((i) => (ids.includes(i.id) ? { ...i, t: setId(2, 2) } : i)))
    expect(seating(b).comfort).toBeCloseTo(CONFIG.shop.sets.comfort[1]!)
    p.cash = 1e6
    // gửi trùng, gửi món lạ, món không nâng được
    for (const bad of [[], [ids[0]!, ids[0]!], [987654], [b.items.find((i) => i.t === 'quay')!.id]]) expect(up(bad).ok, JSON.stringify(bad)).toBe(false)
    expect(up(ids).ok && up(ids).ok).toBe(true)
    expect(up(ids).ok).toBe(false)
  })
  it('số bàn và số bếp bị giới hạn theo phòng', () => {
    const { s, b, buy } = rich()
    while (buy('banGo').ok);
    expect(b.items.filter((i) => groupOf(i.t) === 'ban').length).toBe(tableMax(b))
    while (buy('bepDon').ok);
    expect(b.items.filter((i) => groupOf(i.t) === 'bep').length).toBe(stoveMax(s, b))
    forceClosed(s)
    applyAction(s, 0, { type: 'expandRoom', branch: b.id })
    expect(buy('banGo').ok).toBe(true)
  })
  it('cần đủ cấp, đủ tiền; mặt hàng lạ bị từ chối', () => {
    const { s, p, b, buy } = rich()
    expect(buy('bepVang').msg).toMatch('cấp 16')
    expect(buy('khongCo').ok).toBe(false)
    expect(buy('gheGo').ok).toBe(false)
    p.cash = 5
    expect(buy('banGo').ok).toBe(false)
    grow(s, b, { level: 20 })
    p.cash = 1e6
    expect(buy('bepVang').ok).toBe(true)
  })
  it('trang trí làm hoá đơn cao hơn và khách hài lòng hơn, có mức trần, món trùng thì thêm ít dần', () => {
    const run = (n: number) => {
      const s = game(1, 3, 8)
      const b = s.branches[0]!
      s.players[0]!.cash = 5000
      const start = s.lots[b.lot]!.invested
      const items = ['denDung', 'denLong', 'binhGom', 'dongHo', 'chauQuat'].slice(0, n)
      for (const item of items) expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item }).ok).toBe(true)
      // tiền trang trí tính vào vốn của quán
      expect(s.lots[b.lot]!.invested - start).toBe(items.reduce((a, x) => a + itemCost(s, x), 0))
      toClosed(s)
      return { each: b.stats.revenue / b.stats.served, sat: b.stats.sat / b.stats.groups, share: beautyOf(b, itemCounts(b.items)).share }
    }
    const [none, some, full] = [run(0), run(2), run(5)]
    expect(none.share).toBe(0)
    expect(some.share).toBeGreaterThan(0.5)
    expect(full.share).toBe(1)
    expect(full.each / none.each).toBeGreaterThan(1.02)
    expect(full.each / none.each).toBeLessThan(1.25)
    const at = { room: 4, floor: '', wall: '', upper: [] }
    const p = [0, 1, 2, 3].map((n) => beautyOf(at, { binhGom: n }).points)
    expect(p[1]! - p[0]!).toBe(ITEM.binhGom!.beauty)
    expect(p[2]! - p[1]!).toBeLessThan(p[1]! - p[0]!)
    expect(p[3]! - p[2]!).toBeLessThan(p[2]! - p[1]!)
    expect(beautyOf(at, { daiPhun: 500, phuDieu: 500, binhPhong: 500, tranhTheu: 500, bo6c4: 20 }).share).toBe(1)
    // hàm hài lòng gốc không nhận trang trí, phần cộng thêm có trần chung
    expect(satisfaction({ quality: 0.6, wait: 0.6, priceRatio: 1, garden: 1, type: 'binhDan' })).toBeGreaterThan(satisfaction({ quality: 0.6, wait: 0.6, priceRatio: 1, garden: 0, type: 'binhDan' }))
    expect(CONFIG.shop.beauty.sat + CONFIG.shop.space.satAiry * 1.6).toBeLessThanOrEqual(CONFIG.shop.moodCap)
  })
  it('đủ độ đẹp mà không cần kim cương; đồ kim cương chỉ ngang một món xu hạng vừa', () => {
    const xu = SHOP.filter((x) => x.beauty && x.xu && (x.group === 'san' || x.group === 'tuong'))
    const best = Math.max(...xu.map((x) => x.beauty!))
    for (const x of SHOP) if (x.gem && x.beauty) expect(x.beauty, x.id).toBeLessThan(best / 2)
    CONFIG.shop.rooms.forEach((_, room) => {
      const counts: Record<string, number> = {}
      for (const [g, max] of [['san', CONFIG.shop.floorDecorMax[room]!], ['tuong', CONFIG.shop.wallDecorMax[room]!]] as const) {
        const list = xu.filter((x) => x.group === g && (x.level ?? 1) <= (room < 2 ? 1 : 20)).sort((x, y) => y.beauty! - x.beauty!)
        for (let k = 0; k < max; k++) counts[list[k % list.length]!.id] = (counts[list[k % list.length]!.id] ?? 0) + 1
      }
      expect(beautyOf({ room, floor: 'sanGo', wall: 'tuongTre', upper: [] }, counts).share, `phòng ${room}`).toBe(1)
    })
  })
  it('cửa hàng cho biết trước món nào lời thêm bao nhiêu; quán đẹp hết mức thì không lời thêm', () => {
    const { s, b, buy } = rich()
    toClosed(s)
    const me = () => viewFor(s, 0).branches[0]!
    const gain = decorGain(viewFor(s, 0), me(), 'denDung')
    expect(gain).toBeGreaterThan(0)
    expect(decorGain(viewFor(s, 0), me(), 'chauCau')).toBeLessThan(gain)
    for (const x of ['denDung', 'denLong', 'binhGom', 'dongHo', 'chauQuat']) expect(buy(x).ok).toBe(true)
    expect(me().beauty.share).toBe(1)
    expect(decorGain(viewFor(s, 0), me(), 'chauCau')).toBe(0)
    void b
  })
  it('bán lại được một phần xu, phải giữ ít nhất một bàn và một bếp', () => {
    const { s, p, b } = rich()
    const stove = b.items.find((i) => i.t === 'bepDon')!
    expect(applyAction(s, 0, { type: 'sellItem', branch: b.id, id: stove.id }).ok).toBe(false)
    const [t1, t2] = b.items.filter((i) => i.t === 'banGo')
    const cash = p.cash
    expect(applyAction(s, 0, { type: 'sellItem', branch: b.id, id: t1!.id }).ok).toBe(true)
    expect(p.cash - cash).toBeLessThan(ITEM.banGo!.xu!)
    expect(p.cash).toBeGreaterThan(cash)
    expect(applyAction(s, 0, { type: 'sellItem', branch: b.id, id: t2!.id }).ok).toBe(false)
  })
  it('bán đồ mua bằng kim cương không nhận lại xu', () => {
    const { s, p, b, buy } = rich()
    const gem = SHOP.find((x) => x.gem && (x.group === 'san' || x.group === 'tuong'))!
    grow(s, b, { level: 20 })
    expect(buy(gem.id).ok).toBe(true)
    const cash = p.cash
    applyAction(s, 0, { type: 'sellItem', branch: b.id, id: b.items.find((i) => i.t === gem.id)!.id })
    expect(p.cash).toBe(cash)
  })
})

describe('sắp xếp quán', () => {
  it('mọi mẫu tự sắp xếp đều hợp lệ ở mọi cỡ phòng khi chật kín đồ', () => {
    CONFIG.shop.rooms.forEach((r, room) => {
      const items: Placed[] = []
      const add = (t: string, n: number) => {
        for (let k = 0; k < n; k++) items.push({ id: items.length + 1, t, x: 0, y: 0, r: 0, on: true })
      }
      add('tuLanh', 1)
      add('quay', 1)
      add('bepDon', r.stoves)
      add('banVuong', r.tables)
      add('chauCau', CONFIG.shop.floorDecorMax[room]!)
      add('tranhLang', CONFIG.shop.wallDecorMax[room]!)
      LAYOUTS.forEach((name, style) => {
        const out = arrange(items, r.size, style)
        expect(layoutProblem(out, r.size), `phòng ${r.size} mẫu ${name}`).toBe(null)
        // kiểu thưa cất bớt bàn, đồ không mất
        expect(out.filter((i) => i.on && groupOf(i.t) === 'ban').length, `phòng ${r.size} mẫu ${name}`).toBe(Math.min(r.tables, tableCap(room, style)))
        expect(out.length).toBe(items.length)
        for (const g of ['bep', 'coDinh']) expect(out.filter((i) => groupOf(i.t) === g).every((i) => i.on), `phòng ${r.size} mẫu ${name} thiếu chỗ cho ${g}`).toBe(true)
      })
    })
  })
  it('cất hết vào kho rồi lấy từng món ra: luôn có chỗ và không đè nhau', () => {
    const { b } = rich()
    for (const i of b.items) i.on = false
    for (const i of b.items) expect(placeLoose(b, i), i.t).toBe(true)
    const cells = new Set<string>()
    for (const i of b.items) {
      const [w, h] = footprint(i)
      for (let x = i.x; x < i.x + w; x++) for (let y = i.y; y < i.y + h; y++) {
        expect(cells.has(`${x},${y}`)).toBe(false)
        cells.add(`${x},${y}`)
      }
    }
  })
  it('di chuyển, xoay, cất kho; không cho lưu khi thiếu bếp, chồng nhau hoặc bít lối', () => {
    const { s, b } = rich()
    const save = (items: Placed[]) => applyAction(s, 0, { type: 'saveLayout', branch: b.id, items })
    const size = roomSize(b)
    const edit = (f: (l: Placed[]) => void) => {
      const l = copy(b.items)
      f(l)
      return save(l)
    }
    expect(save(copy(b.items)).ok).toBe(true)
    expect(edit((l) => (l.find((i) => i.t === 'bepDon')!.on = false)).msg).toMatch('bếp')
    expect(edit((l) => (l.find((i) => i.t === 'quay')!.on = false)).msg).toMatch('quầy')
    expect(edit((l) => (l.find((i) => i.t === 'tuLanh')!.on = false)).msg).toMatch('tủ lạnh')
    expect(edit((l) => Object.assign(l.find((i) => i.t === 'tuLanh')!, { x: l.find((i) => i.t === 'bepDon')!.x, y: l.find((i) => i.t === 'bepDon')!.y })).msg).toMatch('chồng')
    expect(edit((l) => (l[0]!.x = 99)).msg).toMatch('ngoài phòng')
    // tủ lạnh đứng ngay cửa thì không ai vào được
    expect(edit((l) => Object.assign(l.find((i) => i.t === 'tuLanh')!, { x: size - 1, y: size - 1 })).msg).toMatch('Cửa')
    // xoay đủ bốn hướng, lưu xong vẫn giữ nguyên hướng
    for (const r of [1, 2, 3, 0] as const) {
      expect(edit((l) => (l.find((i) => i.t === 'bepDon')!.r = r)).ok).toBe(true)
      expect(b.items.find((i) => i.t === 'bepDon')!.r).toBe(r)
    }
    // cất một bàn: chỗ ngồi giảm theo
    const seats = b.tables.length
    expect(edit((l) => (l.find((i) => i.t === 'banGo')!.on = false)).ok).toBe(true)
    expect(b.tables.length).toBe(seats - 1)
    expect(b.autoLayout).toBe(null)
    // bấm tự sắp xếp thì đồ trong kho ra lại
    expect(applyAction(s, 0, { type: 'autoLayout', branch: b.id, style: 1 }).ok).toBe(true)
    expect(b.tables.length).toBe(seats)
  })
  it('không thêm bớt được đồ bằng cách gửi danh sách giả', () => {
    const { s, b } = rich()
    const save = (items: any) => applyAction(s, 0, { type: 'saveLayout', branch: b.id, items }).ok
    expect(save([...copy(b.items), { id: 999, t: 'bepVang', x: 3, y: 3, r: 0, on: true }])).toBe(false)
    const fake = copy(b.items)
    fake.find((i) => i.t === 'bepDon')!.t = 'bepVang'
    expect(save(fake)).toBe(true)
    expect(b.items.some((i) => i.t === 'bepVang')).toBe(false)
    for (const bad of [null, 'x', [], [null, null, null, null, null]]) expect(save(bad)).toBe(false)
  })
  it('độ thoáng tính từ cách bày thật: dày bí hơn, thưa thoáng hơn, phòng còn trống không được thưởng', () => {
    CONFIG.shop.rooms.forEach((r, room) => {
      const fill = (style: number, n = tableCap(room, style)) => arrange([
        ...['tuLanh', 'quay', 'bepDon'].map((t, id) => ({ id, t, x: 0, y: 0, r: 0 as const, on: true })),
        ...Array.from({ length: n }, (_, k) => ({ id: k + 9, t: setId([2, 4, 4][k % 3]!, 1), x: 0, y: 0, r: 0 as const, on: true })),
      ], r.size, style)
      const mood = [0, 1, 2].map((k) => openness(fill(k), room).mood)
      expect(mood[0]!, `phòng ${r.size}`).toBeLessThan(mood[1]!)
      expect(mood[1]!, `phòng ${r.size}`).toBeLessThan(mood[2]!)
      expect(Math.abs(mood[1]!), `phòng ${r.size}`).toBeLessThan(0.25)
      expect(openness(fill(2, 1), room).mood).toBeLessThan(mood[2]!)
      // gọi là kiểu gì cũng vậy: cùng cách bày thì cùng độ thoáng
      const s = game(1)
      const b = s.branches[0]!
      b.room = room
      b.items = fill(0)
      for (const style of [null, 0, 1, 2]) {
        b.autoLayout = style
        expect(viewFor(s, 0).branches[0]!.mood).toBe(mood[0])
      }
    })
  })
  it('được có mất: chật thì khách chi ít hơn, thoáng thì chi nhiều hơn, tổng tác dụng có mức trần', () => {
    for (const type of ['binhDan', 'giaDinh', 'sanhAn', 'khachVoi'] as const) {
      expect(spaceBill(-1, type)).toBeLessThanOrEqual(0)
      expect(spaceBill(1, type)).toBeGreaterThanOrEqual(0)
      expect(spaceSat(0, type)).toBeCloseTo(0)
      expect(Math.abs(spaceSat(1, type))).toBeLessThanOrEqual(CONFIG.shop.moodCap)
    }
    expect(spaceBill(1, 'sanhAn')).toBeGreaterThan(spaceBill(1, 'binhDan'))
    expect(spaceBill(-1, 'sanhAn')).toBeLessThan(spaceBill(-1, 'binhDan'))
  })
  it('số bàn tối đa đi theo kiểu xếp', () => {
    const { s, b } = rich()
    grow(s, b, { room: 4 })
    const set = (style: number) => applyAction(s, 0, { type: 'autoLayout', branch: b.id, style }).ok && tableMax(b)
    const [dense, mid, airy] = [set(0), set(1), set(2)] as number[]
    expect(dense! > mid! && mid! > airy!).toBe(true)
    expect(mid).toBe(CONFIG.shop.rooms[4]!.tables)
  })
  it('sắp xếp giữa giờ mở cửa không làm khách biến mất', () => {
    const { s, b } = rich()
    seconds(s, 60)
    const n = b.customers.length
    applyAction(s, 0, { type: 'autoLayout', branch: b.id, style: 2 })
    expect(b.customers.length).toBe(n)
    for (const t of b.tables) if (t.customer !== null) expect(b.customers.some((c) => c.id === t.customer)).toBe(true)
    toClosed(s)
  })
  it('khung chiếm chỗ xoay được', () => {
    expect(footprint({ t: 'banDai', r: 0 })).toEqual([3, 3])
    expect(footprint({ t: 'banVuong', r: 0 })).toEqual([2, 3])
    expect(footprint({ t: 'banVuong', r: 1 })).toEqual([3, 2])
  })
})
