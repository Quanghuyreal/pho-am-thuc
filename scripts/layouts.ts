/**
 * Đo ba kiểu xếp quán ở từng khu: node scripts/layouts.ts [số ván nền] [số ngày đo] [phòng 0..4] [ngày bắt đầu] [kieu|ban|dep]
 * Thêm `ban` thì đo bốn cấp bộ bàn ghế ở kiểu Cân bằng thay cho ba kiểu xếp; thêm `dep` thì đo trang trí đủ nửa mức, đủ mức so với không trang trí, kèm số ngày hoàn vốn.
 * Lấy một ván toàn máy đang chạy giữa chừng, đặt thêm cùng một quán đã đứng vững vào lô trống của từng khu, rồi chạy tiếp từ đúng trạng thái đó với từng kiểu xếp.
 * Lãi = tiền món - nguyên liệu - tiền công theo giờ làm thật. `doi` = số khách bỏ về.
 */
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG, ZONE_NAMES } from '../src/shared/config.ts'
import { CUISINES } from '../src/shared/data/dishes.ts'
import { isGear, isInvest, setId, SHOP } from '../src/shared/data/shop.ts'
import { itemCost, makeBranch, tableMax } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { beautyOf, itemCounts } from '../src/shared/rules/beauty.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { bestLayout, sampleMenu, wantOf } from '../src/shared/rules/estimate.ts'
import { arrange, decorMax, LAYOUTS, refitTables, roomSize, storeysOf } from '../src/shared/rules/layout.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { fairPrice, goodScale } from '../src/shared/rules/city.ts'
import type { Branch, GameState, Personality, Placed, Role, Zone } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'

const P = Object.keys(CONFIG.ai.personalities) as Personality[]
const ZONES = Object.keys(CONFIG.zones) as Zone[]
type Mode = 'kieu' | 'ban' | 'dep'
export interface Row { zone: Zone; style: number; cost: number; profit: number; groups: number; lost: number; sat: number; rep: number; bill: number; want: number; guess: number; pick: number }

function base(seed: number, until: number): GameState {
  const s = createGame({ hours: 3, seed, small: 6, players: [0, 1, 2, 3, 4].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho', personality: P[(i + seed) % 4]!, cuisine: CUISINES[(i + seed) % 4] })) })
  while (s.day < until && s.status === 'playing') {
    tick(s)
    aiTick(s)
  }
  return s
}
/** Đặt một quán đứng vững vào lô trống của khu này */
export function plant(s: GameState, zone: Zone, room: number) {
  const p = s.players[0]!
  p.isAI = false
  p.cash = 1e7
  // cuối ván có khu đã kín quán: lấy tạm lô chỉ có công trình phụ
  const free = s.lots.filter((l) => l.zone === zone && !l.building)
  const lots = free.length ? free : s.lots.filter((l) => l.zone === zone && l.building !== 'branch' && l.building !== 'snack')
  const l = lots[(s.seed * 7) % lots.length]!
  l.owner = 0
  l.protectedUntil = 999
  l.building = 'branch'
  const kind = CUISINES[s.seed % 4]!
  const b = makeBranch(s, 0, l.id, 'Đo', kind)
  const scale = goodScale(l.income)
  Object.assign(b, { level: 12, reputation: 3.8, room, recognized: true, menu: sampleMenu(kind, scale), priceMul: fairPrice(l.income) })
  const item = (t: string): Placed => ({ id: s.nextId++, t, x: 0, y: 0, r: 0, on: true })
  b.items = b.items.filter((i) => i.t === 'quay' || i.t === 'tuLanh')
  for (let i = 0; i < CONFIG.shop.rooms[room]!.stoves; i++) b.items.push(item('bepGas'))
  const n: Record<Role, number> = { chef: CONFIG.shop.rooms[room]!.stoves, waiter: 4 + room, cleaner: 2 + room, cashier: 2, manager: 1, marketer: 0 }
  for (const role of Object.keys(n) as Role[]) for (let i = 0; i < n[role]; i++) p.staff.push({ ...structuredClone(p.staff[0]!), id: s.nextId++, role, branchId: b.id, rarity: 2, star: 3, level: 4, skills: [], task: null, mood: 90, wage: CONFIG.staff.baseWage[role] * 1.6, load: 0, busy: 0 })
  return b
}
/** Mua đồ trang trí, món đáng tiền nhất trước, tới khi đẹp đủ `share`; trả về số xu đã tốn */
export function decorate(s: GameState, b: Branch, share: number) {
  let cost = 0
  for (;;) {
    const now = beautyOf(b, itemCounts(b.items)).share
    if (now >= share) return cost
    const pick = SHOP.filter((x) => isInvest(x.id) && !isGear(x.id) && b.level >= (x.level ?? 1) && b.items.filter((i) => SHOP.find((q) => q.id === i.t)?.group === x.group).length < decorMax(b.room, x.group) * storeysOf(b))
      .map((x) => ({ x, v: (beautyOf(b, itemCounts([...b.items, { id: 0, t: x.id, x: 0, y: 0, r: 0, on: true }])).share - now) / itemCost(s, x.id) }))
      .sort((p, q) => q.v - p.v)[0]
    if (!pick || pick.v <= 0) return cost
    cost += itemCost(s, pick.x.id)
    b.items.push({ id: s.nextId++, t: pick.x.id, x: 0, y: 0, r: 0, on: true })
  }
}
const KINDS = { kieu: [0, 1, 2], ban: [0, 1, 2, 3], dep: [0, 1, 2] }
function measure(seed: number, days: number, room: number, at: number, mode: Mode): Row[] {
  const start = JSON.stringify(base(seed, at))
  const out: Row[] = []
  for (const k of KINDS[mode]) {
    const style = mode === 'kieu' ? k : 1
    // sáu khu đo cùng lúc; các đối thủ giữ nguyên quán như lúc bắt đầu nên ba lần đo chỉ khác nhau ở cách xếp
    const s = JSON.parse(start) as GameState
    const all = ZONES.map((zone) => {
      const b = plant(s, zone, room)
      b.autoLayout = style
      const cap = tableMax(b)
      for (let i = 0; i < cap; i++) b.items.push({ id: s.nextId++, t: setId([4, 2, 4, 6, 4][i % 5]!, mode === 'ban' ? k + 1 : 1), x: 0, y: 0, r: 0, on: true })
      const cost = mode === 'dep' ? decorate(s, b, k / 2) : 0
      b.items = arrange(b.items, roomSize(b), style)
      refitTables(b)
      return { b, r: { zone, style: k, cost, profit: 0, groups: 0, lost: 0, sat: 0, rep: 0, bill: 0, want: 0, guess: 0, pick: 0 } as Row }
    })
    dropCache(s)
    // danh tiếng cần ít hôm để về mức ứng với độ hài lòng mới
    const from = s.day + 5
    let phase = s.phase
    while (s.day < from + days) {
      tick(s)
      if (s.phase === phase) continue
      phase = s.phase
      if (phase !== 'closed' || s.day < from) continue
      for (const { b, r } of all) {
        const x = b.stats
        r.profit += (x.revenue - x.ingredients - s.players[0]!.staff.filter((q) => q.branchId === b.id).reduce((a, q) => a + q.load * q.wage, 0)) / days
        r.groups += x.groups / days
        r.bill += x.revenue / Math.max(1, x.served) / days
        r.lost += Object.values(x.lost).reduce((a, n) => a + n, 0) / days
        r.sat += x.sat / Math.max(1, x.groups) / days
      }
      if (s.day === from + days - 1) {
        const v = viewFor(s, 0)
        for (const { b, r } of all) {
          const mine = v.branches.find((x) => x.id === b.id)!
          const g = bestLayout(v, mine)
          Object.assign(r, { rep: b.reputation, want: wantOf(v, mine), guess: g.gains[style]!, pick: g.style })
        }
      }
    }
    out.push(...all.map((x) => x.r))
  }
  return out
}

if (!isMainThread && !process.argv[1]?.endsWith('decor.ts')) parentPort!.on('message', ([seed, days, room, at, mode]: [number, number, number, number, Mode]) => parentPort!.postMessage(measure(seed, days, room, at, mode)))
else if (process.argv[1]?.endsWith('layouts.ts')) {
  const [games = '10', days = '5', room = '2', at = '20', mode = 'kieu'] = process.argv.slice(2)
  const rows: Row[] = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(Number(games), Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done) => {
    const w = new Worker(new URL(import.meta.url))
    const feed = () => (next < Number(games) ? w.postMessage([++next, Number(days), Number(room), Number(at), mode]) : (void w.terminate(), done()))
    w.on('message', (r: Row[]) => (rows.push(...r), feed()))
    feed()
  })))
  const size = CONFIG.shop.rooms[Number(room)]!.size
  console.log(`Phòng ${size} x ${size}, ${games} ván nền, mỗi quán đo ${days} ngày. Các dòng so với ${{ kieu: 'kiểu Cân bằng', ban: 'bộ gỗ', dep: 'không trang trí' }[mode as Mode]} theo từng cặp (± sai số chuẩn).`)
  for (const zone of ZONES) {
    const of = (k: number) => rows.filter((r) => r.zone === zone && r.style === k)
    const avg = (l: Row[], f: (r: Row) => number) => l.reduce((a, r) => a + f(r), 0) / l.length
    const mid = of(mode === 'kieu' ? 1 : 0)
    console.log(`${ZONE_NAMES[zone]}`)
    for (const k of KINDS[mode as Mode]) {
      const l = of(k)
      const d = l.map((r, i) => r.profit - mid[i]!.profit)
      const m = d.reduce((a, x) => a + x, 0) / d.length
      const se = Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / d.length / Math.max(1, d.length - 1))
      const b = avg(mid, (r) => r.profit)
      console.log(`  ${(mode === 'ban' ? `Bộ bàn cấp ${k + 1}` : mode === 'dep' ? ['Không', 'Nửa mức', 'Đủ mức'][k]! : LAYOUTS[k]!).padEnd(12)} lãi ${avg(l, (r) => r.profit).toFixed(0).padStart(5)} (${((100 * m) / b).toFixed(1).padStart(5)}% ± ${((100 * se) / b).toFixed(1)}), ước tính ${((100 * avg(l, (r) => r.guess)) / avg(mid, (r) => r.guess) - 100).toFixed(1)}%, nhóm ${avg(l, (r) => r.groups).toFixed(1)}, muốn tới ${avg(l, (r) => r.want).toFixed(0)}, khách bỏ ${avg(l, (r) => r.lost).toFixed(1)}, hài lòng ${avg(l, (r) => r.sat).toFixed(3)}, danh tiếng ${avg(l, (r) => r.rep).toFixed(2)}, mỗi khách ${avg(l, (r) => r.bill).toFixed(1)}${mode === 'dep' && k ? `; vốn ${avg(l, (r) => r.cost).toFixed(0)} xu, hoàn vốn ${(avg(l, (r) => r.cost) / m).toFixed(1)} ngày` : ''}`)
    }
  }
}
