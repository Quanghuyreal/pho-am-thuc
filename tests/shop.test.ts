import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { ITEM, SHOP, SHOP_GROUPS, STYLE_GROUPS } from '../src/shared/data/shop.ts'
import { applyAction, stoveMax, tableMax } from '../src/shared/rules/actions.ts'
import { arrange, footprint, groupOf, LAYOUTS, layoutProblem, placeLoose, roomSize } from '../src/shared/rules/layout.ts'
import { satisfaction } from '../src/shared/rules/restaurant.ts'
import type { Placed } from '../src/shared/types.ts'
import { forceClosed, game, grow, seconds, toClosed } from './helpers.ts'

const rich = () => {
  const s = game(1)
  s.players[0]!.cash = 1e8
  s.players[0]!.gems = 500
  const b = s.branches[0]!
  const buy = (item: string, n?: number) => applyAction(s, 0, { type: 'buyItem', branch: b.id, item, n })
  return { s, p: s.players[0]!, b, buy }
}
const copy = (l: Placed[]) => l.map((i) => ({ ...i }))

describe('cửa hàng', () => {
  it('đủ 12 nhóm; đồ mua bằng kim cương chỉ là đồ làm đẹp', () => {
    expect(Object.keys(SHOP_GROUPS).length).toBe(12)
    for (const g of Object.keys(SHOP_GROUPS)) expect(SHOP.filter((x) => x.group === g).length, g).toBeGreaterThanOrEqual(3)
    for (const x of SHOP) {
      expect((x.xu === undefined) !== (x.gem === undefined), x.id).toBe(true)
      if (x.gem) expect(['san', 'tuong', ...STYLE_GROUPS]).toContain(x.group)
    }
  })
  it('bàn và ghế quyết định chỗ ngồi: bàn không có ghế thì không ngồi được', () => {
    const { b, buy } = rich()
    const seats = () => b.tables.reduce((a, t) => a + t.seats, 0)
    expect(seats()).toBe(4)
    expect(buy('banVuong').ok).toBe(true)
    expect(seats()).toBe(4)
    expect(buy('gheGo', 4).ok).toBe(true)
    expect(seats()).toBe(8)
    expect(b.tables.some((t) => t.seats === 4)).toBe(true)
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
    expect(buy('gheGo', -3).ok).toBe(false)
    expect(buy('gheGo', 1.5).ok).toBe(false)
    p.cash = 5
    expect(buy('banGo').ok).toBe(false)
    grow(s, b, { level: 20 })
    p.cash = 1e6
    expect(buy('bepVang').ok).toBe(true)
  })
  it('đồ trang trí không ảnh hưởng gì tới kinh doanh', () => {
    const run = (deco: boolean) => {
      const s = game(1, 3, 8)
      const b = s.branches[0]!
      s.players[0]!.cash = 5000
      s.players[0]!.gems = 100
      const styles = ['sanGo', 'tuongHoa']
      if (deco) {
        for (const item of ['chauCau', 'chauQuat', 'tranhLang', 'denLong']) expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item }).ok).toBe(true)
        for (const item of styles) {
          expect(applyAction(s, 0, { type: 'buyStyle', item }).ok).toBe(true)
          expect(applyAction(s, 0, { type: 'setStyle', branch: b.id, item }).ok).toBe(true)
        }
      }
      toClosed(s)
      return [b.stats.revenue, b.stats.groups, Math.round(b.reputation * 1e6)]
    }
    expect(run(true)).toEqual(run(false))
    // hàm hài lòng không còn nhận trang trí
    expect(satisfaction({ quality: 0.6, wait: 0.6, priceRatio: 1, garden: 1, type: 'binhDan' })).toBeGreaterThan(satisfaction({ quality: 0.6, wait: 0.6, priceRatio: 1, garden: 0, type: 'binhDan' }))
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
        for (const g of ['ban', 'bep', 'coDinh']) expect(out.filter((i) => groupOf(i.t) === g).every((i) => i.on), `phòng ${r.size} mẫu ${name} thiếu chỗ cho ${g}`).toBe(true)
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
  it('vị trí chỉ để nhìn: đổi chỗ không làm kết quả kinh doanh khác đi', () => {
    const run = (style: number) => {
      const s = game(1, 3, 21)
      const b = s.branches[0]!
      applyAction(s, 0, { type: 'autoLayout', branch: b.id, style })
      toClosed(s)
      return [b.stats.revenue, b.stats.groups]
    }
    expect(run(2)).toEqual(run(0))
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
