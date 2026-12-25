import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { setId } from '../src/shared/data/shop.ts'
import { applyAction, stoveMax, tableMax } from '../src/shared/rules/actions.ts'
import { beautyOf } from '../src/shared/rules/beauty.ts'
import { storeyPlan } from '../src/shared/rules/estimate.ts'
import { upkeep } from '../src/shared/rules/finance.ts'
import { staffCap } from '../src/shared/rules/land.ts'
import { arrange, countAt, groupOf, landingOf, layoutProblem, LAYOUTS, levelAt, roomSize, stairsOf, storeysOf, tableCap, tablesAt } from '../src/shared/rules/layout.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import type { Branch, GameState, Placed } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, grow, toClosed, until } from './helpers.ts'

const at = (id: number, t: string, f = 0): Placed => ({ id, t, x: 0, y: 0, r: 0, on: true, ...(f && { f }) })
/** Quán đã xây `n` tầng ở lô cỡ `size` */
function tall(n: number, size = 1) {
  const s = game(1)
  const p = s.players[0]!
  const b = s.branches[0]!
  forceClosed(s)
  s.lots[b.lot]!.size = size
  grow(s, b, { level: 20, room: CONFIG.land.sizes.room[size]! })
  for (let k = 1; k < n; k++) {
    p.cash = 1e7
    expect(applyAction(s, 0, { type: 'expandRoom', branch: b.id }).ok).toBe(true)
  }
  p.cash = 1e7
  return { s, p, b }
}
const sound = (b: Branch) => {
  for (let f = 0; f < storeysOf(b); f++) expect(layoutProblem(b.items, roomSize(b), 99, f, b.upper.length > 0), `tầng ${f + 1}`).toBe(null)
}
const fill = (s: GameState, b: Branch, item = 'banVuong') => {
  let n = 0
  while (applyAction(s, 0, { type: 'buyItem', branch: b.id, item }).ok) if (++n > 200) throw new Error('mua mãi không đầy')
}

describe('quán nhiều tầng', () => {
  it('tầng nào, kiểu nào cũng xếp đủ số bàn, không đè cầu thang, đi được tới mọi bàn', () => {
    for (const room of [2, 3, 4]) {
      const r = CONFIG.shop.rooms[room]!
      LAYOUTS.forEach((name, style) => {
        const cap = tableCap(room, style)
        const sets = Array.from({ length: cap }, (_, k) => setId([4, 4, 2, 4, 6][k % 5]!, 1))
        const ground = arrange([at(1, 'tuLanh'), at(2, 'quay'), ...Array.from({ length: r.stoves + 1 }, (_, k) => at(10 + k, 'bepDon')), ...sets.map((t, k) => at(100 + k, t))], r.size, style, 0, true)
        const up = arrange([...ground, ...sets.map((t, k) => at(200 + k, t, 1))], r.size, style, 1)
        for (const f of [0, 1]) {
          expect(layoutProblem(up, r.size, 99, f, true), `${name} ${r.size} tầng ${f + 1}`).toBe(null)
          expect(tablesAt(up, f), `${name} ${r.size} tầng ${f + 1}`).toBe(cap)
        }
      })
    }
  })
  it('xây tầng: phải rộng hết phòng trước, tầng mới dùng được ngay, thêm chỗ cho bàn, bếp, người, phí mỗi ngày tăng dần', () => {
    for (const size of [0, 1, 2]) {
      const one = tall(1, size)
      const top = CONFIG.land.sizes.storeys[size]!
      let last = { tables: tableMax(one.b), staff: staffCap(one.b), fee: 0 }
      let step = 0
      for (let n = 2; n <= top; n++) {
        const { s, p, b } = tall(n, size)
        sound(b)
        const now = { tables: tableMax(b), staff: staffCap(b), fee: upkeep(s, p) }
        expect(now.tables).toBeGreaterThan(last.tables)
        expect(now.staff).toBeGreaterThan(last.staff)
        expect(stoveMax(s, b)).toBeGreaterThan(CONFIG.shop.rooms[b.room]!.stoves)
        if (n > 2) {
          expect(now.fee - last.fee).toBeGreaterThan(step)
          step = now.fee - last.fee
        }
        last = now
        fill(s, b)
        expect(b.tables.length).toBe(tableMax(b))
        sound(b)
        expect(new Set(b.tables.map(levelAt)).size).toBe(n)
      }
    }
  })
  it('mỗi tầng một kiểu xếp; đổi kiểu tầng này không đụng tầng khác', () => {
    const { s, b } = tall(3)
    fill(s, b)
    const ground = JSON.stringify(b.items.filter((i) => !levelAt(i)))
    expect(applyAction(s, 0, { type: 'autoLayout', branch: b.id, style: 2, floor: 1 }).ok).toBe(true)
    expect(b.upper).toEqual([2, 1])
    expect(JSON.stringify(b.items.filter((i) => !levelAt(i) && i.on))).toBe(ground)
    expect(tablesAt(b.items, 1)).toBe(tableCap(b.room, 2))
    const h = viewFor(s, 0).branches[0]!.halls
    expect(h[1]!.mood).toBeGreaterThan(h[2]!.mood)
    expect(applyAction(s, 0, { type: 'autoLayout', branch: b.id, style: 0, floor: 1 }).ok).toBe(true)
    fill(s, b)
    expect(tablesAt(b.items, 1)).toBe(tableCap(b.room, 0))
    for (const floor of [3, -1, 1.5]) expect(applyAction(s, 0, { type: 'autoLayout', branch: b.id, style: 1, floor }).ok).toBe(false)
    sound(b)
  })
  it('tự bày tầng lầu: không đặt bếp, không chặn cầu thang, không vượt số tầng', () => {
    const { s, b } = tall(2)
    fill(s, b)
    applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'bepDon' })
    const size = roomSize(b)
    const edit = (f: (l: Placed[]) => void) => {
      const items = b.items.map((i) => ({ ...i }))
      f(items)
      return applyAction(s, 0, { type: 'saveLayout', branch: b.id, items, floor: 1 })
    }
    const up = (l: Placed[]) => l.find((i) => levelAt(i) === 1 && groupOf(i.t) === 'ban')!
    expect(edit((l) => (l.find((i) => groupOf(i.t) === 'bep')!.f = 1)).msg).toMatch('tầng trệt')
    expect(edit((l) => (l.find((i) => groupOf(i.t) === 'ban')!.f = 2)).ok).toBe(false)
    const [sx, sy] = stairsOf(size)[0]!
    expect(edit((l) => Object.assign(up(l), { x: sx - 1, y: sy })).ok).toBe(false)
    const [lx, ly] = landingOf(size)
    applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'chauCau' })
    expect(edit((l) => Object.assign(l.find((i) => i.t === 'chauCau')!, { on: true, f: 1, x: lx, y: ly })).msg).toMatch('Cầu thang')
    // dời được một bàn thì tầng đó thành tự bày, tầng trệt vẫn để máy xếp
    expect(edit((l) => (up(l).on = false)).ok).toBe(true)
    expect(b.upper).toEqual([null])
    expect(b.autoLayout).not.toBe(null)
  })
  it('đồ trang trí chia đều các tầng, tầng nào cũng có mức riêng; quán cao cần đẹp nhiều hơn', () => {
    const { s, b } = tall(2)
    const max = CONFIG.shop.floorDecorMax[b.room]!
    for (let k = 0; k < max * 2; k++) expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'chauCau' }).ok, `cây ${k}`).toBe(true)
    expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'chauCau' }).ok).toBe(false)
    expect(countAt(b.items, 'san', 0)).toBeLessThanOrEqual(max)
    expect(countAt(b.items, 'san', 1)).toBeGreaterThan(max / 2)
    sound(b)
    expect(beautyOf(b, {}).cap).toBeGreaterThan(beautyOf({ ...b, upper: [] }, {}).cap)
  })
  it('chạy trọn ngày với khách ở các tầng; lưu rồi mở lại vẫn y nguyên', () => {
    const { s, b } = tall(3, 1)
    fill(s, b)
    until(s, () => s.phase === 'open')
    toClosed(s)
    expect(b.stats.groups).toBeGreaterThan(0)
    expect(b.stats.busy).toBeGreaterThan(0)
    expect(b.stats.busy).toBeLessThanOrEqual(CONFIG.time.openSeconds + 1)
    expect(b.lastFull![0]).toBeCloseTo(Math.min(1, b.stats.busy / CONFIG.time.openSeconds))
    const t = deserialize(serialize(s))
    expect(t.branches[0]!.items).toEqual(b.items)
    expect(t.branches[0]!.upper).toEqual(b.upper)
    toClosed(t)
  })
  it('trước khi xây: quán vắng thì báo lãi âm, quán kín bàn thì thấy lời hơn', () => {
    const { s, b } = tall(1)
    fill(s, b)
    const see = (groups: number, busy: number, packed: number, ban: number) => {
      Object.assign(b.stats, { groups, served: groups * 2, revenue: groups * 80, ingredients: groups * 26, })
      b.lastFull = [busy, packed, ban]
      b.yesterdayGroups = groups
      const v = viewFor(s, 0)
      return storeyPlan(v, v.branches[0]!)
    }
    const quiet = see(15, 0.15, 0, 0)
    const busy = see(tableMax(b) * 6, 0.95, 0.7, 60)
    expect(quiet.full).toBeCloseTo(0.15)
    expect(busy.packed).toBeCloseTo(0.7)
    expect(busy.gain).toBeGreaterThan(quiet.gain)
    expect(busy.cost).toBeGreaterThan(CONFIG.shop.storey.cost[b.room]! * 0.9)
  })
})
