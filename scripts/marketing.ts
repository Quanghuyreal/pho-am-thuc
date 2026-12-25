/**
 * Chương trình tiếp thị đáng bao nhiêu: node scripts/marketing.ts [số ván] [ngày xem...]
 * Lấy quán thật của máy ở ngày đó, chạy tiếp cùng một ván khi có và khi không có chương trình rồi so số khách, tiền lời, độ hài lòng.
 */
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG } from '../src/shared/config.ts'
import { CUISINES, isSnack } from '../src/shared/data/dishes.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { CHAIN, criticOdds, PROMO_NAMES, promoCost, promoPower } from '../src/shared/rules/marketing.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { fairWageOf, hireStaff, makeCandidate } from '../src/shared/rules/staff.ts'
import type { GameState, Personality, PromoKind } from '../src/shared/types.ts'

const WATCH = 6
const PRICES = [1, 1.3, 1.5, 1.7, 1.9]
const RANKS = [{ rarity: 1, star: 2, level: 2 }, { rarity: 3, star: 3, level: 5 }]
interface Row { kind: PromoKind; rank: number; full: number; groups: number; more: number; profit: number; cost: number; wage: number; rep: number; sat: number; satMore: number; odds: number; pass: boolean; passBare: boolean; start: number; price: number }
const P = Object.keys(CONFIG.ai.personalities) as Personality[]
const day = (s: GameState, days: number) => {
  // chỉ chạy luật, không cho máy quyết định gì thêm, để hai bên chỉ khác nhau chương trình
  const end = s.day + days
  while (s.day < end && s.status === 'playing') tick(s)
}
function run(seed: number, days: number[]): Row[] {
  const s = createGame({ hours: 3, seed, small: 6, players: [0, 1, 2, 3, 4].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho', personality: P[(i + seed) % 4]!, cuisine: CUISINES[(i + seed) % 4] })) })
  const out: Row[] = []
  for (const at of days) {
    while (s.day < at && s.status === 'playing') (tick(s), aiTick(s))
    const text0 = serialize(s)
    const pick = s.players.filter((p) => p.small === null && !p.bankrupt).map((p) => s.branches.filter((b) => b.owner === p.id && !isSnack(b.kind) && b.recent.some((d) => d.groups > 0)).sort((x, y) => ((x.id * 7919 + at) % 97) - ((y.id * 7919 + at) % 97))[0]).filter((b) => !!b)
    for (const price of PRICES) {
    // bán đắt hơn thì khách kém vui hơn: có đủ quán từ rất tốt tới sát mức để xem ngày chấm
    let text = text0
    if (price > 1) {
      const t = deserialize(text0)
      for (const b of pick) t.branches.find((x) => x.id === b.id)!.priceMul *= price
      day(t, 4)
      text = serialize(t)
    }
    const now = deserialize(text).branches
    const play = (kind: PromoKind | null, rank: number) => {
      const t = deserialize(text)
      for (const q of t.players) q.promos = []
      const got = pick.map((b) => {
        const p = t.players[b.owner]!
        const m = hireStaff(t, p, makeCandidate(t, 'marketer'), CHAIN, 0)
        Object.assign(m, RANKS[rank]!, { skills: [], wage: 0, mood: 90 })
        const power = kind && promoPower(m, kind)
        if (kind) p.promos.push({ id: t.nextId++, kind, staff: m.id, branch: b.id, day: t.day, end: t.day + power!.days - 1, paid: 0 })
        return { m, cost: kind ? promoCost(t, m, kind) : 0, wage: fairWageOf(m) * (power?.days ?? 0), sat: power?.sat ?? 0 }
      })
      const profit = pick.map(() => 0)
      const groups = pick.map(() => 0)
      let sat: number[] = []
      let first: number[] = []
      for (let d = 0; d < WATCH; d++) {
        while (t.phase === 'open' && t.status === 'playing') tick(t)
        pick.forEach((b, i) => {
          const x = t.branches.find((y) => y.id === b.id)
          if (!x) return
          profit[i]! += x.stats.revenue - x.stats.ingredients
          groups[i]! += x.stats.groups
        })
        if (!d) sat = pick.map((b) => { const x = t.branches.find((y) => y.id === b.id)!; return x.stats.groups ? x.stats.sat / x.stats.groups : 0 })
        if (!d) first = pick.map((b) => t.branches.find((y) => y.id === b.id)!.stats.groups)
        day(t, 1)
      }
      return { got, profit, groups, sat, first, rep: pick.map((b) => t.branches.find((y) => y.id === b.id)?.reputation ?? 0) }
    }
    const R = CONFIG.shop.recognize
    const bare = play(null, 0)
    if (price > 1 && s.status !== 'playing') continue
    for (const kind of (price > 1 ? ['pheBinh'] : Object.keys(PROMO_NAMES)) as PromoKind[]) RANKS.forEach((_, rank) => {
      const r = play(kind, rank)
      pick.forEach((b, i) => out.push({
        kind, rank, full: b.lastFull?.[0] ?? 0, groups: bare.groups[i]! / WATCH, more: r.groups[i]! - bare.groups[i]!, profit: r.profit[i]! - bare.profit[i]!, cost: r.got[i]!.cost, wage: r.got[i]!.wage, rep: r.rep[i]! - bare.rep[i]!,
        sat: bare.sat[i]!, satMore: r.sat[i]! - bare.sat[i]!, odds: criticOdds(now.find((x) => x.id === b.id)!.recent, r.got[i]!.sat)?.chance ?? 0, pass: r.first[i]! >= R.minGroups && r.sat[i]! >= R.satisfaction, passBare: bare.first[i]! >= R.minGroups && bare.sat[i]! >= R.satisfaction, start: b.reputation, price,
      }))
    })
    }
  }
  return out
}
if (!isMainThread) parentPort!.on('message', ([seed, days]: [number, number[]]) => parentPort!.postMessage(run(seed, days)))
else {
  const [games = '10', ...at] = process.argv.slice(2)
  const days = at.length ? at.map(Number) : [6, 12, 20, 30, 40]
  const rows: Row[] = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(Number(games), Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done) => {
    const w = new Worker(new URL(import.meta.url))
    const feed = () => (next < Number(games) ? w.postMessage([++next, days]) : (void w.terminate(), done()))
    w.on('message', (r: Row[]) => (rows.push(...r), feed()))
    feed()
  })))
  const avg = (l: Row[], f: (r: Row) => number) => l.reduce((a, r) => a + f(r), 0) / Math.max(1, l.length)
  console.log(`${games} ván 3 giờ, ngày ${days.join(', ')}; theo dõi ${WATCH} ngày kể từ khi chạy`)
  for (const kind of Object.keys(PROMO_NAMES) as PromoKind[]) {
    console.log(`\n${PROMO_NAMES[kind]}`)
    RANKS.forEach((k, rank) => {
      const every = rows.filter((r) => r.kind === kind && r.rank === rank)
      const all = every.filter((r) => r.price === 1)
      const by = kind === 'danhTieng' ? ([['danh tiếng <3,3', all.filter((r) => r.start < 3.3)], ['3,3 đến 3,8', all.filter((r) => r.start >= 3.3 && r.start < 3.8)], ['từ 3,8', all.filter((r) => r.start >= 3.8)]] as const) : ([['bàn vắng (<85%)', all.filter((r) => r.full < 0.85)], ['bàn kín (>85%)', all.filter((r) => r.full >= 0.85)]] as const)
      for (const [name, l] of by)
        if (l.length) console.log(`  người ${['B', 'S'][rank]} cấp ${k.level}, ${name.padEnd(17)} ${String(l.length).padStart(3)} quán, ${avg(l, (r) => r.groups).toFixed(0)} nhóm/ngày: thêm ${avg(l, (r) => r.more).toFixed(0)} nhóm, lời thêm ${avg(l, (r) => r.profit).toFixed(0)} xu, phí ${avg(l, (r) => r.cost).toFixed(0)}, lương ${avg(l, (r) => r.wage).toFixed(0)}, danh tiếng ${avg(l, (r) => r.rep) >= 0 ? '+' : ''}${avg(l, (r) => r.rep).toFixed(2)}`)
      if (kind === 'pheBinh')
        for (const [name, a, b] of [['dưới 60%', 0, 0.6], ['60-65%', 0.6, 0.65], ['65-70%', 0.65, 0.7], ['70-75%', 0.7, 0.75], ['từ 75%', 0.75, 2]] as const) {
          const l = every.filter((r) => r.sat >= a && r.sat < b)
          if (l.length) console.log(`  người ${['B', 'S'][rank]}, quán đang hài lòng ${name.padEnd(8)} ${String(l.length).padStart(4)} quán: hài lòng +${(100 * avg(l, (r) => r.satMore)).toFixed(1)}%, đạt ${(100 * avg(l, (r) => +r.passBare)).toFixed(0)}% khi không có người, ${(100 * avg(l, (r) => +r.pass)).toFixed(0)}% khi có; game dự báo ${(100 * avg(l, (r) => r.odds)).toFixed(0)}%`)
        }
    })
  }
}
