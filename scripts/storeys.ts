/**
 * Đo mỗi tầng lầu lời thêm bao nhiêu ở ba cỡ lô: node scripts/storeys.ts [số ván nền] [ngày bắt đầu...]
 * Lấy một ván toàn máy đang chạy giữa chừng, chọn quán đông nhất của từng đối thủ, rồi chạy tiếp từ đúng trạng thái đó với phòng rộng hết mức của lô nhỏ, vừa, lớn và 1 tới 4 tầng.
 * Mọi tầng đều kê đủ bàn kiểu Cân bằng và đủ người. Lãi = tiền món - nguyên liệu - tiền công theo giờ làm thật - phí mỗi ngày của phòng và tầng.
 */
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG, ZONE_NAMES } from '../src/shared/config.ts'
import { CUISINES, isSnack } from '../src/shared/data/dishes.ts'
import { setId } from '../src/shared/data/shop.ts'
import { expandCost, itemCost, layMax, layOut, tableMax } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { storeyPlan } from '../src/shared/rules/estimate.ts'
import { storeyUpkeep } from '../src/shared/rules/finance.ts'
import { dropIndex } from '../src/shared/rules/land.ts'
import { refitTables, roomSize } from '../src/shared/rules/layout.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import type { GameState, Personality, Role, Zone } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'

const P = Object.keys(CONFIG.ai.personalities) as Personality[]
const Z = CONFIG.land.sizes
const DAYS = 6
interface Row { at: number; zone: Zone; size: number; storeys: number; profit: number; groups: number; busy: number; packed: number; lost: number; cost: number; guess: number; real: string }

function measure(seed: number, at: number): Row[] {
  const s0 = createGame({ hours: 3, seed, small: 6, players: [0, 1, 2, 3, 4].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho', personality: P[(i + seed) % 4]!, cuisine: CUISINES[(i + seed) % 4] })) })
  while (s0.day < at && s0.status === 'playing') {
    tick(s0)
    aiTick(s0)
  }
  const pick = s0.players.filter((p) => !p.bankrupt && p.small === null).map((p) => s0.branches.filter((b) => b.owner === p.id && !isSnack(b.kind)).sort((a, b) => b.yesterdayGroups - a.yesterdayGroups)[0]?.id).filter((id) => id !== undefined)
  const start = JSON.stringify(s0)
  const out: Row[] = []
  Z.names.forEach((_, size) => {
    for (let n = 1; n <= Z.storeys[size]!; n++) {
      const s = JSON.parse(start) as GameState
      const all = pick.map((id) => {
        const b = s.branches.find((x) => x.id === id)!
        const p = s.players[b.owner]!
        const real = `phòng ${b.room}, ${1 + b.upper.length} tầng, ${b.tables.length} bàn`
        s.lots[b.lot]!.size = size
        Object.assign(b, { room: Z.room[size]!, autoLayout: 1, upper: [] })
        let cost = 0
        for (let k = 1; k < n; k++) {
          cost = expandCost(s, b)
          b.upper.push(1)
        }
        dropIndex(s)
        const have = b.items.filter((i) => i.t.startsWith('bo') || i.t.startsWith('ban')).length
        for (let k = have; k < tableMax(b); k++) b.items.push({ id: s.nextId++, t: setId([4, 2, 4, 6, 4][k % 5]!, 1), x: 0, y: 0, r: 0, on: false })
        const stoves = b.items.filter((i) => i.t.startsWith('bep')).length
        const max = layMax(s, b)
        for (let k = stoves; k < max.bep; k++) b.items.push({ id: s.nextId++, t: 'bepGas', x: 0, y: 0, r: 0, on: false })
        for (let f = 0; f < n; f++) b.items = layOut(b.items, roomSize(b), 1, max, f, n > 1)
        refitTables(b)
        // đủ người cho mọi tầng, tay nghề như người đang có
        const need: Record<Role, number> = { chef: max.bep, waiter: 3 + Math.ceil(b.tables.length / 5), cleaner: 1 + Math.ceil(b.tables.length / 6), cashier: 1 + Math.ceil(b.tables.length / 18), manager: 1, marketer: 0 }
        for (const role of Object.keys(need) as Role[]) {
          const mine = p.staff.filter((x) => x.branchId === b.id && x.role === role)
          const like = mine[0] ?? p.staff.find((x) => x.role === role) ?? p.staff[0]!
          for (let k = mine.length; k < need[role]; k++) p.staff.push({ ...structuredClone(like), id: s.nextId++, role, branchId: b.id, skills: [], task: null, load: 0, busy: 0 })
        }
        p.cash = 1e6
        cost += n > 1 ? CONFIG.shop.rooms[b.room]!.tables * itemCost(s, 'banVuong') : 0
        return { b, r: { at, zone: s.lots[b.lot]!.zone, size, storeys: n, profit: 0, groups: 0, busy: 0, packed: 0, lost: 0, cost, guess: 0, real } as Row }
      })
      dropIndex(s)
      dropCache(s)
      const from = s.day + 4
      let phase = s.phase
      while (s.day < from + DAYS && s.status === 'playing') {
        tick(s)
        if (s.phase === phase) continue
        phase = s.phase
        if (phase !== 'closed' || s.day < from) continue
        for (const { b, r } of all) {
          const x = b.stats
          r.profit += (x.revenue - x.ingredients - s.players[b.owner]!.staff.filter((q) => q.branchId === b.id).reduce((a, q) => a + q.load * q.wage, 0) - CONFIG.shop.upkeepPerRoom * b.room - storeyUpkeep(n - 1)) / DAYS
          r.groups += x.groups / DAYS
          r.busy += x.busy / CONFIG.time.openSeconds / DAYS
          r.packed += x.packed / CONFIG.time.openSeconds / DAYS
          r.lost += (x.lost.ban + x.lost.don) / DAYS
          if (s.day === from + DAYS - 1) {
            const v = viewFor(s, b.owner)
            r.guess = storeyPlan(v, v.branches.find((q) => q.id === b.id)!).gain
          }
        }
      }
      out.push(...all.map((x) => x.r))
    }
  })
  return out
}

if (!isMainThread) parentPort!.on('message', ([seed, at]: [number, number]) => parentPort!.postMessage(measure(seed, at)))
else {
  const [games = '10', ...rest] = process.argv.slice(2)
  const days = rest.length ? rest.map(Number) : [20, 40]
  const jobs = days.flatMap((d) => Array.from({ length: Number(games) }, (_, k) => [k + 1, d] as const))
  const rows: Row[] = []
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done) => {
    const w = new Worker(new URL(import.meta.url))
    const feed = () => (jobs.length ? w.postMessage(jobs.shift()) : (void w.terminate(), done()))
    w.on('message', (r: Row[]) => (rows.push(...r), feed()))
    feed()
  })))
  const avg = (l: Row[], f: (r: Row) => number) => l.reduce((a, r) => a + f(r), 0) / Math.max(1, l.length)
  const table = (name: string, all: Row[]) => {
    console.log(`\n${name} (${all.length / 9} quán)`)
    Z.names.forEach((label, size) => {
      let was = 0
      let guess = 0
      for (let n = 1; n <= Z.storeys[size]!; n++) {
        const l = all.filter((r) => r.size === size && r.storeys === n)
        if (!l.length) continue
        const p = avg(l, (r) => r.profit)
        const more = p - was
        const cost = avg(l, (r) => r.cost)
        console.log(`  lô ${label.padEnd(4)} ${n} tầng: lãi ${p.toFixed(0).padStart(5)}/ngày, ${avg(l, (r) => r.groups).toFixed(0).padStart(3)} nhóm, bàn có khách ${(100 * avg(l, (r) => r.busy)).toFixed(0)}%, kín bàn ${(100 * avg(l, (r) => r.packed)).toFixed(0)}%, mất vì bàn ${avg(l, (r) => r.lost).toFixed(0)}${n > 1 ? `; tầng này +${more.toFixed(0)}/ngày (dự tính ${guess.toFixed(0)}), vốn ${cost.toFixed(0)}, hoàn vốn ${more > 0 ? (cost / more).toFixed(1) : 'không bao giờ'} ngày` : ''}`)
        was = p
        guess = avg(l, (r) => r.guess)
      }
    })
  }
  for (const d of days) table(`Ngày ${d}`, rows.filter((r) => r.at === d))
  for (const z of Object.keys(CONFIG.zones) as Zone[]) if (rows.some((r) => r.zone === z)) table(ZONE_NAMES[z], rows.filter((r) => r.zone === z))
  const real = new Map<string, number>()
  for (const r of rows) if (r.size === 0 && r.storeys === 1) real.set(`${r.at}: ${r.real}`, (real.get(`${r.at}: ${r.real}`) ?? 0) + 1)
  console.log('\nQuán của máy lúc bắt đầu đo:', [...real].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${n}x ${k}`).join(' | '))
}
