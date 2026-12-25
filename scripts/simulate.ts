/**
 * Mô phỏng ván toàn máy ở tốc độ cao, chạy song song trên nhiều nhân.
 *   node scripts/simulate.ts [số ván] [de|vua|kho] [h=1,3,10] [n=2,4,6] [m=0,6] [--verbose]
 * tl=15,0,15,1 thử mức "Bà con ủng hộ" khác (khách +15%, lãi vay tối đa 0% mỗi tháng, vay ưu đãi tới 15% tài sản và ít nhất bằng 1 nhà hàng), tl=0 là tắt; cùng số ván thì cùng seed nên so được từng cặp.
 * tu=48 bỏ qua 48 ván đầu, để chạy thêm ván mới mà không lặp lại ván cũ.
 * out=tệp ghi kết quả từng ván ra JSON để so sánh.
 * n = số đối thủ chính, m = số nhà đầu tư nhỏ. Chỗ ngồi, tính cách và hướng món được xáo ngẫu nhiên.
 */
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG, RARITY, ZONE_NAMES } from '../src/shared/config.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, finishGame, tick } from '../src/shared/rules/engine.ts'
import { ranking, reputationOf, storeyUpkeep } from '../src/shared/rules/finance.ts'
import { CUISINES, CUISINE_NAMES, isSnack } from '../src/shared/data/dishes.ts'
import { probe } from '../src/shared/rules/ai.ts'
import { branchesOf, landPrice } from '../src/shared/rules/land.ts'
import { aidDebt } from '../src/shared/rules/support.ts'
import { FEATURES, unlocked } from '../src/shared/rules/unlock.ts'
import type { AiLevel, Cuisine, Personality, Zone } from '../src/shared/types.ts'

interface Job { support?: number[]; small: number; debt?: number; seed: number; hours: number; people: Personality[]; cuisines: Cuisine[]; level: AiLevel }
export interface Result extends Job {
  winner: Personality | null
  /** chỗ ngồi thắng, chỗ đứng cuối nửa ván có thắng hoặc thoát đáy không */
  winSeat: number | null
  /** vị trí khởi đầu thắng, theo thứ tự trong CONFIG.land.starts */
  winSpot: number | null
  lastHalf: 'thang' | 'thoat' | 'cuoi' | null
  /** tài sản người chót so với người nhất: ở nửa ván và cuối ván */
  gapHalf: number
  gapEnd: number
  /** phần ván có người được bà con ủng hộ, số người từng được, và người thắng có từng được không */
  helpShare: number
  helped: number
  winHelped: boolean
  /** tổng nợ vay ưu đãi cao nhất trong ván so với hạn mức lúc đó, và tính bằng xu */
  aidUse: number
  aidPeak: number
  /** số lần mua lại quán của nhà đầu tư nhỏ: cả ván và riêng người thắng */
  buyouts: number
  winBuyouts: number
  smallLeft: number
  /** ngày trung bình đối thủ chính mở hết tính năng, cấp nhà đầu tư cuối ván */
  allOpen: number
  rank: number
  /** mili giây tính cho ngày chậm nhất */
  slowDay: number
  winCuisine: Cuisine | null
  reason: string | null
  day: number
  days: number
  /** thứ hạng dẫn đầu ở nửa ván và tỉ số so với người thứ hai */
  halfLeader: Personality | null
  halfRatio: number
  decidedEarly: boolean
  final: { who: Personality; cuisine: Cuisine; assets: number; lots: number; rep: number; bankrupt: boolean; shops: number; stars: number; level: number; rarity: number; staff: number; good: number; smash: number; dishes: number; tall: number[][]; served: number; day5: number; dayRec: number; dayStar: number }[]
  /** số quán trung bình mỗi người ở 25/50/75/100% ván */
  growth: number[]
  curve: number[][]
  ms: number
  takeovers: number
  auctions: number
  bankSales: number
  /** theo khu: vốn, lãi mỗi ngày, số quán x ngày */
  zones: Record<string, [number, number, number]>
  /** theo cỡ lô (nhỏ, vừa, lớn), sau 40% ván: lãi, phần bàn có khách, phần thời gian kín bàn, số quán x ngày */
  sizes: number[][]
  /** tiếp thị: số lần được chấm theo hẹn, số lần đạt, số lần quảng bá, chăm danh tiếng, số người tiếp thị cuối ván của mỗi đối thủ */
  promo?: [number, number, number, number, number]
  /** khu đem về nhiều lãi nhất cho người thắng */
  winZone: string | null
  /** phần lãi từ quán món phụ, tỉ lệ chuyến 1/2/3 quán, tổng chi tiêu và phần lượt sau */
  snackShare: number
  trips: [number, number, number]
  spend: [number, number]
}

export function runGame(job: Job): Result {
  // `no=`: riêng một người vay theo mức này (0 = không bao giờ vay, 2 = vay hết hạn mức), ba người kia chơi bình thường
  probe.debt = job.debt ?? null
  probe.player = job.seed % job.people.length
  if (job.support) Object.assign(CONFIG.support, { on: job.support.length > 1, demand: job.support[0]! / 100, loanRate: (job.support[1] ?? 0) / 100, aidShare: (job.support[2] ?? 0) / 100, aidShops: job.support[3] ?? 0 })
  const t0 = performance.now()
  const state = createGame({ hours: job.hours, seed: job.seed, small: job.small, players: job.people.map((p, i) => ({ name: `Máy ${i + 1}`, isAI: true, aiLevel: job.level, personality: p, cuisine: job.cuisines[i] })) })
  const mains = state.players.slice(0, state.mains)
  const spots = mains.map((p) => { const l = state.lots[state.branches.find((b) => b.owner === p.id)!.lot]!; return CONFIG.land.starts[mains.length]!.findIndex(([x, y]) => x === l.x && y === l.y) })
  let lastSeat: number | null = null
  let gapHalf = 0
  let helpDays = 0
  let aidUse = 0
  let aidPeak = 0
  const helped = new Set<number>()
  const gapOf = () => {
    const r = ranking(state).filter((x) => !state.players[x.player]!.bankrupt)
    return r.length > 1 ? Math.max(0, r[r.length - 1]!.assets) / Math.max(1, r[0]!.assets) : 1
  }
  const bought = state.players.map(() => 0)
  let smallLeft = 0
  const opened = mains.map(() => 0)
  let slowDay = 0
  let dayT = performance.now()
  const lastBuy = mains.map((p) => p.lastBuyout)
  const marks = state.players.map(() => ({ day5: 0, dayRec: 0, dayStar: 0 }))
  const growth: number[] = []
  let winCuisine: Cuisine | null = null
  const half = Math.floor(state.totalDays / 2)
  let halfLeader: Personality | null = null
  let halfRatio = 0
  let takeovers = 0
  let auctions = 0
  const seen = new Set<number>()
  const curve: number[][] = []
  const zones: Result['zones'] = {}
  const sizes = [0, 1, 2].map(() => [0, 0, 0, 0])
  const mine = state.players.map(() => ({}) as Record<string, number>)
  const trips: Result['trips'] = [0, 0, 0]
  const spend: Result['spend'] = [0, 0]
  let bankSales = 0
  let snack = 0
  let allProfit = 0
  const promo: NonNullable<Result['promo']> = [0, 0, 0, 0, 0]
  const seenPromo = new Set<number>()
  let judged: number[] = []
  let phase = state.phase
  const mainShops = () => state.branches.filter((b) => b.owner < state.mains).length
  const maxTicks = (state.totalDays + 1) * 180 * 4 + 10
  let n = 0
  while (state.status === 'playing') {
    if (++n > maxTicks) throw new Error(`Ván ${job.seed} bị treo ở ngày ${state.day}`)
    const newDay = tick(state)
    aiTick(state)
    if (state.phase !== phase) {
      phase = state.phase
      if (phase === 'open') {
        judged = state.branches.filter((b) => b.criticDay === state.day).map((b) => b.id)
        for (const p of mains) for (const x of p.promos) if (x.kind !== 'pheBinh' && !seenPromo.has(x.id)) (seenPromo.add(x.id), promo[x.kind === 'quangBa' ? 2 : 3]++)
      }
      if (phase === 'closed') {
        promo[0] += judged.length
        promo[1] += state.branches.filter((b) => judged.includes(b.id) && b.recognized).length
        state.trips.count.forEach((n, i) => (trips[i as 0]! += n))
        spend[0] += state.trips.first
        spend[1] += state.trips.more
        if (state.day > state.totalDays * 0.4)
          for (const b of state.branches) {
            const l = state.lots[b.lot]!
            const p = state.players[b.owner]!
            const profit = b.stats.revenue - b.stats.ingredients - p.staff.reduce((a, x) => a + (x.branchId === b.id ? x.wage : 0), 0) - 8 - 6 * b.room - storeyUpkeep(b.upper.length) - 10 * b.stars
            // lô khởi đầu luôn ở ngoại ô, không phải lựa chọn của ai nên không tính
            if (!l.start && b.owner < state.mains) mine[b.owner]![l.zone] = (mine[b.owner]![l.zone] ?? 0) + profit
            allProfit += profit
            if (isSnack(b.kind)) snack += profit
            if (b.level < 6) continue
            if (!isSnack(b.kind)) [profit, b.stats.busy / CONFIG.time.openSeconds, b.stats.packed / CONFIG.time.openSeconds, 1].forEach((x, i) => (sizes[l.size]![i]! += x))
            const z = (zones[l.zone] ??= [0, 0, 0])
            z[0] += landPrice(state, l) + l.invested
            z[1] += profit
            z[2]++
          }
      }
    }
    for (const t of state.takeovers) if (!seen.has(t.id)) seen.add(t.id), takeovers++
    for (const a of state.auctions) if (!seen.has(a.id)) (seen.add(a.id), a.source === 'bank' ? bankSales++ : auctions++)
    if (newDay) {
      if (state.support) {
        const debt = aidDebt(state.players[state.support.player]!)
        helpDays++
        helped.add(state.support.player)
        aidPeak = Math.max(aidPeak, debt)
        if (state.support.limit) aidUse = Math.max(aidUse, debt / state.support.limit)
      }
      const now = performance.now()
      slowDay = Math.max(slowDay, now - dayT)
      dayT = now
      mains.forEach((p, i) => {
        if (!opened[i] && FEATURES.every((f) => unlocked(state, p, f))) opened[i] = state.day - 1
        if (p.lastBuyout !== lastBuy[i]) (lastBuy[i] = p.lastBuyout), bought[i]!++
      })
      for (const p of state.players) if (p.small && p.bankrupt && p.left === state.day - 1) smallLeft++
      state.players.forEach((p, i) => {
        const m = marks[i]!
        for (const b of branchesOf(state, i)) {
          if (!m.day5 && b.level >= 5) m.day5 = state.day - 1
          if (!m.dayRec && b.recognized) m.dayRec = state.day - 1
          if (!m.dayStar && b.stars) m.dayStar = state.day - 1
        }
      })
      if (growth.length < 3 && state.day > ((growth.length + 1) * state.totalDays) / 4) growth.push(mainShops() / state.mains)
      if (state.day % Math.max(1, Math.round(state.totalDays / 10)) === 0) curve.push(mains.map((p) => p.history[p.history.length - 1]?.assets ?? 0))
      if (state.day === half + 1) {
        const r = ranking(state)
        halfLeader = state.players[r[0]!.player]!.personality
        lastSeat = r[r.length - 1]!.player
        gapHalf = gapOf()
        halfRatio = r[1] && r[1].assets > 0 ? r[0]!.assets / r[1].assets : 99
      }
    }
    for (const p of state.players) if (!Number.isFinite(p.cash)) throw new Error('Tiền bị NaN')
  }
  finishGame(state)
  promo[4] = mains.reduce((a, p) => a + p.staff.filter((x) => x.role === 'marketer').length, 0) / mains.length
  growth.push(mainShops() / state.mains)
  if (state.winner !== null) winCuisine = job.cuisines[state.winner]!
  const winner = state.winner === null ? null : state.players[state.winner]!.personality
  // coi là ngã ngũ sớm nếu ván kết thúc trước nửa thời gian, hoặc người dẫn đầu lúc đó đã gấp đôi người thứ hai và rồi thắng thật
  const decidedEarly = state.day <= half || (halfRatio >= 2 && halfLeader === winner)
  const order = ranking(state)
  return {
    ...job, winner, winSeat: state.winner, winSpot: state.winner === null ? null : spots[state.winner]!, buyouts: bought.reduce((a, x) => a + x, 0), winBuyouts: state.winner === null ? 0 : bought[state.winner]!, smallLeft, slowDay,
    gapHalf, gapEnd: gapOf(), helpShare: helpDays / state.day, helped: helped.size, aidUse, aidPeak, winHelped: state.winner !== null && helped.has(state.winner),
    lastHalf: lastSeat === null ? null : state.winner === lastSeat ? 'thang' : order[order.length - 1]!.player !== lastSeat ? 'thoat' : 'cuoi',
    allOpen: opened.reduce((a, x) => a + (x || state.totalDays), 0) / opened.length, rank: mains.reduce((a, p) => a + p.rank, 0) / mains.length,
    winCuisine, growth, reason: state.endReason, day: state.day, days: state.totalDays, halfLeader, halfRatio, decidedEarly, curve, takeovers, auctions, bankSales, zones, sizes, promo, trips, spend, snackShare: snack / Math.max(1, allProfit), winZone: state.winner === null ? null : (Object.entries(mine[state.winner]!).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null), ms: performance.now() - t0,
    final: ranking(state).map((r) => {
      const p = state.players[r.player]!
      const bs = branchesOf(state, p.id)
      return {
        who: p.personality, cuisine: job.cuisines[p.id]!, assets: r.assets, lots: r.lots, rep: reputationOf(state, p), bankrupt: p.bankrupt, shops: bs.length, stars: Math.max(0, ...bs.map((b) => b.stars)), level: Math.max(0, ...bs.map((b) => b.level)),
        rarity: Math.max(0, ...p.staff.map((x) => x.rarity)), staff: p.staff.length, good: p.staff.filter((x) => x.rarity >= 3).length, smash: p.staff.reduce((a, x) => a + x.invested, 0), dishes: p.owned.length, tall: [0, 1, 2].map((k) => [0, 1, 2, 3].map((f) => bs.filter((b) => !isSnack(b.kind) && state.lots[b.lot]!.size === k && b.upper.length === f).length)), served: p.served, ...marks[p.id]!,
      }
    }),
  }
}

const P = Object.keys(CONFIG.ai.personalities) as Personality[]
export function makeJobs(n: number, hoursList = [1, 3, 10], level: AiLevel | null = null, mains = [4], smalls = [6]): Job[] {
  const levels: AiLevel[] = ['vua', 'kho', 'de']
  let x = 12345
  const rand = (k: number) => ((x = (Math.imul(x, 1103515245) + 12345) >>> 0), Math.floor((x / 4294967296) * k))
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1)
      ;[a[i], a[j]] = [a[j]!, a[i]!]
    }
    return a
  }
  return Array.from({ length: n }, (_, i) => {
    const count = mains[i % mains.length]!
    const j = Math.floor(i / mains.length)
    // mỗi ván đủ bốn tính cách nếu đủ chỗ, thừa chỗ thì lặp lại ngẫu nhiên
    const fill = <T>(all: readonly T[]) => shuffle(shuffle([...all]).concat(shuffle([...all])).slice(0, count))
    return { small: smalls[j % smalls.length]!, people: fill(P), cuisines: fill(CUISINES), seed: 1000 + i * 7919, hours: hoursList[Math.floor(j / smalls.length) % hoursList.length]!, level: level ?? levels[Math.floor(i / 12) % 3]! }
  })
}

if (!isMainThread) parentPort!.on('message', (job: Job) => {
  try {
    parentPort!.postMessage({ ok: runGame(job) })
  } catch (e) {
    parentPort!.postMessage({ err: `${(e as Error).stack}`, job })
  }
})
else if (process.argv[1]?.endsWith('simulate.ts')) {
  const args = process.argv.slice(2)
  const n = Number(args.find((a) => /^\d+$/.test(a)) ?? 100)
  const lv = args.find((a) => ['de', 'vua', 'kho'].includes(a)) as AiLevel | undefined
  const hs = args.find((a) => a.startsWith('h='))?.slice(2).split(',').map(Number)
  // ván dài chạy trước để các nhân cùng xong một lúc
  const debt = args.find((a) => a.startsWith('no='))?.slice(3)
  const list = (k: string) => args.find((a) => a.startsWith(k))?.slice(k.length).split(',').map(Number)
  const jobs = makeJobs(n, hs, lv ?? null, list('n='), list('m=')).map((j) => ({ ...j, debt: debt === undefined ? undefined : Number(debt), support: list('tl=') })).slice(list('tu=')?.[0] ?? 0).sort((a, b) => b.hours - a.hours)
  const t0 = performance.now()
  const results: Result[] = []
  const errors: string[] = []
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(jobs.length, Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done) => {
      const w = new Worker(new URL(import.meta.url))
      const feed = () => (next < jobs.length ? w.postMessage(jobs[next++]) : (w.terminate(), done()))
      w.on('message', (m: { ok?: Result; err?: string; job?: Job }) => {
        if (m.ok) results.push(m.ok)
        else errors.push(`${JSON.stringify(m.job)}\n${m.err}`)
        feed()
      })
      w.on('error', (e) => (errors.push(String(e)), done()))
      feed()
    })),
  )
  results.sort((a, b) => a.seed - b.seed)
  const out = args.find((a) => a.startsWith('out='))?.slice(4)
  if (out) writeFileSync(out, JSON.stringify(results))
  report(results, errors, (performance.now() - t0) / 1000, args.includes('--verbose'))
}

function report(rs: Result[], errors: string[], sec: number, verbose: boolean) {
  const pc = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(0)}%`
  console.log(`Đã chạy ${rs.length} ván trong ${sec.toFixed(1)} giây, lỗi/treo: ${errors.length}`)
  for (const e of errors.slice(0, 3)) console.log(e)
  const groups: [string, Result[]][] = [['Tất cả', rs], ...[...new Set(rs.map((r) => r.hours))].sort((a, b) => a - b).map((h) => [`Ván ${h} giờ`, rs.filter((r) => r.hours === h)] as [string, Result[]]), ...[2, 3, 4, 5, 6].flatMap((k) => [0, 1].map((m) => [`${k} đối thủ, ${m ? 'có' : 'không'} nhà đầu tư nhỏ`, rs.filter((r) => r.people.length === k && !!r.small === !!m)] as [string, Result[]])), ...(['de', 'vua', 'kho'] as const).map((l) => [`Mức ${CONFIG.ai.levels[l].name}`, rs.filter((r) => r.level === l)] as [string, Result[]])]
  for (const [name, g] of groups) {
    if (!g.length) continue
    const wins = P.map((p) => `${CONFIG.ai.personalities[p].name} ${pc(g.filter((r) => r.winner === p).length, g.length)}`).join(' | ')
    console.log(`\n${name} (${g.length} ván): ${wins}`)
    console.log(`  chưa ngã ngũ trước nửa ván: ${pc(g.filter((r) => !r.decidedEarly).length, g.length)}; người dẫn đầu nửa ván thua: ${pc(g.filter((r) => r.halfLeader !== r.winner).length, g.length)}; tỉ số nhất/nhì nửa ván TB: ${(g.reduce((s, r) => s + Math.min(5, r.halfRatio), 0) / g.length).toFixed(2)}`)
    const ns = [...new Set(g.map((r) => r.people.length))]
    if (ns.length === 1) {
      const k = ns[0]!
      const seat = Array.from({ length: k }, (_, i) => g.filter((r) => r.winSeat === i).length)
      const spot = Array.from({ length: k }, (_, i) => g.filter((r) => r.winSpot === i).length)
      console.log(`  thắng theo vị trí khởi đầu: ${CONFIG.land.starts[k]!.map((q, i) => `(${q}) ${pc(spot[i]!, g.length)}`).join(' / ')} (cao nhất gấp ${((Math.max(...spot) * k) / g.length).toFixed(2)} lần)`)
      console.log(`  thắng theo chỗ ngồi: ${seat.map((x) => pc(x, g.length)).join(' / ')} (trung bình ${pc(1, k)}, cao nhất gấp ${((Math.max(...seat) * k) / g.length).toFixed(2)} lần)`)
    }
    // tính cách có thể ngồi nhiều chỗ nên so theo số lượt ngồi
    console.log(`  tỉ lệ thắng mỗi lượt ngồi: ${P.map((p) => `${CONFIG.ai.personalities[p].name} ${pc(g.filter((r) => r.winner === p).length, g.reduce((a, r) => a + r.people.filter((x) => x === p).length, 0))}`).join(' | ')}; theo hướng: ${CUISINES.map((c) => `${CUISINE_NAMES[c]} ${pc(g.filter((r) => r.winCuisine === c).length, g.reduce((a, r) => a + r.cuisines.filter((x) => x === c).length, 0))}`).join(' | ')}`)
    const zero = g.filter((r) => r.small && !r.winBuyouts).length
    console.log(`  người chót nửa ván: thắng ${pc(g.filter((r) => r.lastHalf === 'thang').length, g.length)}, thoát đáy ${pc(g.filter((r) => r.lastHalf === 'thoat').length, g.length)}; mua lại quán TB ${(g.reduce((a, r) => a + r.buyouts, 0) / g.length).toFixed(1)}, thắng mà không mua lại quán nào ${pc(zero, g.filter((r) => r.small).length)}; nhà đầu tư nhỏ rời phố TB ${(g.reduce((a, r) => a + r.smallLeft, 0) / g.length).toFixed(1)}`)
    console.log(`  tài sản người chót so với người nhất: nửa ván ${pc(g.reduce((a, r) => a + r.gapHalf, 0), g.length)}, cuối ván ${pc(g.reduce((a, r) => a + r.gapEnd, 0), g.length)}; Bà con ủng hộ: ${pc(g.filter((r) => r.helped).length, g.length)} ván có, chiếm ${pc(g.reduce((a, r) => a + r.helpShare, 0), g.length)} thời gian, người thắng từng được giúp ${pc(g.filter((r) => r.winHelped).length, g.length)}`)
    console.log(`  mở hết tính năng ở ${pc(g.reduce((a, r) => a + r.allOpen / r.days, 0), g.length)} ván; cấp nhà đầu tư TB ${(g.reduce((a, r) => a + r.rank, 0) / g.length).toFixed(1)}; ngày tính lâu nhất ${(Math.max(...g.map((r) => r.slowDay)) / 1000).toFixed(2)} giây`)
    const reasons: Record<string, number> = {}
    for (const r of g) reasons[r.reason ?? '?'] = (reasons[r.reason ?? '?'] ?? 0) + 1
    const f = g.flatMap((r) => r.final)
    console.log(`  kết thúc: ${JSON.stringify(reasons)}; phá sản: ${f.filter((x) => x.bankrupt).length}/${f.length}; thâu tóm TB: ${(g.reduce((s, r) => s + r.takeovers, 0) / g.length).toFixed(1)}; đấu giá TB: ${(g.reduce((s, r) => s + r.auctions, 0) / g.length).toFixed(1)}; lâu nhất ${(Math.max(...g.map((r) => r.ms)) / 1000).toFixed(1)} giây`)
    const alive = f.filter((x) => !x.bankrupt)
    console.log(`  tài sản cuối TB ${Math.round(alive.reduce((s, x) => s + x.assets, 0) / alive.length)}, quán TB ${(alive.reduce((s, x) => s + x.shops, 0) / alive.length).toFixed(1)}, lô TB ${(alive.reduce((s, x) => s + x.lots, 0) / alive.length).toFixed(1)}, danh tiếng TB ${(alive.reduce((s, x) => s + x.rep, 0) / alive.length).toFixed(2)}`)
    const avg = (k: (x: (typeof f)[number]) => number, l = alive) => (l.length ? l.reduce((s, x) => s + k(x), 0) / l.length : 0)
    const mark = (k: 'day5' | 'dayRec' | 'dayStar') => {
      const l = alive.filter((x) => x[k])
      return `${pc(l.length, alive.length)} (ngày ${avg((x) => x[k], l).toFixed(0)})`
    }
    const first = g.map((r) => r.final[0]!)
    console.log(`  hướng thắng: ${CUISINES.map((c) => `${CUISINE_NAMES[c]} ${pc(g.filter((r) => r.winCuisine === c).length, g.length)}`).join(' | ')}`)
    const zs = (Object.keys(CONFIG.zones) as Zone[]).map((z) => ({ z, t: g.reduce((a, r) => [a[0]! + (r.zones[z]?.[0] ?? 0), a[1]! + (r.zones[z]?.[1] ?? 0), a[2]! + (r.zones[z]?.[2] ?? 0)], [0, 0, 0]) }))
    const days = zs.reduce((a, x) => a + x.t[2]!, 0)
    console.log(`  hoàn vốn theo khu: ${zs.map((x) => `${ZONE_NAMES[x.z]} ${x.t[1]! > 0 ? (x.t[0]! / x.t[1]!).toFixed(1) : '-'} ngày (${pc(x.t[2]!, days)} số quán, thắng ${pc(g.filter((r) => r.winZone === x.z).length, g.length)})`).join(' | ')}`)
    const mk = g.reduce((a, r) => a.map((v, i) => v + (r.promo?.[i] ?? 0)), [0, 0, 0, 0, 0])
    console.log(`  tiếp thị: ${(mk[4]! / g.length).toFixed(1)} người mỗi chuỗi lúc hết ván; mỗi ván hẹn nhà phê bình ${(mk[0]! / g.length).toFixed(1)} lần, đạt ${pc(mk[1]!, mk[0]!)}, quảng bá ${(mk[2]! / g.length).toFixed(1)} lần, chăm danh tiếng ${(mk[3]! / g.length).toFixed(1)} lần`)
    // ai chuộng cỡ lô nào: cỡ có nhiều nhà hàng nhất lúc hết ván
    const fav = (x: (typeof f)[number]) => { const n = x.tall.map((t) => t.reduce((a, y) => a + y, 0)); return n.indexOf(Math.max(...n)) }
    console.log(`  theo cỡ lô: ${CONFIG.land.sizes.names.map((name, k) => {
      const t = g.reduce((a, r) => a.map((v, i) => v + r.sizes[k]![i]!), [0, 0, 0, 0])
      const by = [0, 1, 2, 3].map((n) => f.reduce((a, x) => a + x.tall[k]![n]!, 0))
      return `${name}: lãi ${Math.round(t[0]! / Math.max(1, t[3]!))}/ngày, bàn có khách ${pc(t[1]!, t[3]!)}, kín bàn ${pc(t[2]!, t[3]!)}, số tầng cuối ván ${by.slice(0, CONFIG.land.sizes.storeys[k]).map((n, i) => `${i + 1}: ${pc(n, by.reduce((a, y) => a + y, 0))}`).join(' ')}, người chuộng cỡ này ${f.filter((x) => fav(x) === k).length}, thắng ${pc(first.filter((x) => fav(x) === k).length, f.filter((x) => fav(x) === k).length)}`
    }).join(' | ')}`)
    const tr = g.reduce((a, r) => a.map((v, i) => v + r.trips[i]!), [0, 0, 0])
    const all = tr[0]! + tr[1]! + tr[2]!
    console.log(`  chuyến ăn 1/2/3 quán: ${tr.map((x) => pc(x, all)).join(' / ')}; chi tiêu lượt sau ${pc(g.reduce((a, r) => a + r.spend[1], 0), g.reduce((a, r) => a + r.spend[0] + r.spend[1], 0))}; tổng chi tiêu TB ${Math.round(g.reduce((a, r) => a + r.spend[0] + r.spend[1], 0) / g.length)}; lãi từ quán phụ ${pc(g.reduce((a, r) => a + r.snackShare, 0), g.length)}; ngân hàng bán TB ${(g.reduce((s, r) => s + r.bankSales, 0) / g.length).toFixed(1)}`)
    console.log(`  số quán ở 25/50/75/100% ván: ${[0, 1, 2, 3].map((i) => (g.reduce((s, r) => s + (r.growth[i] ?? r.growth[r.growth.length - 1]!), 0) / g.length).toFixed(1)).join(' / ')}; nhiều nhất cả phố: ${Math.max(...g.map((r) => r.final.reduce((s, x) => s + x.shops, 0)))}`)
    console.log(`  cấp 5: ${mark('day5')}; công nhận: ${mark('dayRec')}; 1 sao: ${mark('dayStar')}; sao quán tốt nhất TB ${avg((x) => x.stars).toFixed(1)} (người thắng ${avg((x) => x.stars, first).toFixed(1)}, cao nhất ${Math.max(...f.map((x) => x.stars))})`)
    console.log(`  nhân viên TB ${avg((x) => x.staff).toFixed(0)}, bậc S trở lên ${avg((x) => x.good).toFixed(1)}, bậc cao nhất TB ${avg((x) => x.rarity).toFixed(1)} (cao nhất ${RARITY[Math.max(...f.map((x) => x.rarity))]}), xu đã đầu tư vào người ${avg((x) => x.smash).toFixed(0)}, món đã học ${avg((x) => x.dishes).toFixed(0)}`)
  }
  if (rs[0]?.debt !== undefined) console.log(`Người vay mức ${rs[0].debt} thắng ${pc(rs.filter((r) => r.winner === r.people[r.seed % r.people.length]).length, rs.length)}; phá sản ${pc(rs.filter((r) => r.final.find((f) => f.who === r.people[r.seed % r.people.length])?.bankrupt).length, rs.length)}`)
  if (verbose) for (const r of rs) console.log(`\n#${r.seed} ${r.hours}h ${r.level} thắng ${r.winner} ngày ${r.day}/${r.days} (${r.reason}) nửa ván x${r.halfRatio.toFixed(2)}\n  ${r.people.join(',')}\n  ${r.curve.map((c) => c.join('/')).join('\n  ')}\n  ${r.final.map((f) => `${f.who}:${f.assets} quán ${f.shops} lô ${f.lots} sao ${f.stars} dt ${f.rep.toFixed(1)}`).join(' ')}`)
}
