/**
 * Mô phỏng ván toàn máy ở tốc độ cao, chạy song song trên nhiều nhân.
 *   node scripts/simulate.ts [số ván] [--verbose]
 */
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG } from '../src/shared/config.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, finishGame, tick } from '../src/shared/rules/engine.ts'
import { ranking } from '../src/shared/rules/finance.ts'
import type { AiLevel, Personality } from '../src/shared/types.ts'

interface Job { seed: number; hours: number; people: Personality[]; level: AiLevel }
export interface Result extends Job {
  winner: Personality | null
  reason: string | null
  day: number
  days: number
  /** thứ hạng dẫn đầu ở nửa ván và tỉ số so với người thứ hai */
  halfLeader: Personality | null
  halfRatio: number
  decidedEarly: boolean
  final: { who: Personality; assets: number; lots: number; rep: number; bankrupt: boolean }[]
  curve: number[][]
  ms: number
  takeovers: number
  auctions: number
}

export function runGame(job: Job): Result {
  const t0 = performance.now()
  const state = createGame({ hours: job.hours, seed: job.seed, players: job.people.map((p, i) => ({ name: `Máy ${i + 1}`, isAI: true, aiLevel: job.level, personality: p })) })
  const half = Math.floor(state.totalDays / 2)
  let halfLeader: Personality | null = null
  let halfRatio = 0
  let takeovers = 0
  let auctions = 0
  const seen = new Set<number>()
  const curve: number[][] = []
  const maxTicks = (state.totalDays + 1) * 180 * 4 + 10
  let n = 0
  while (state.status === 'playing') {
    if (++n > maxTicks) throw new Error(`Ván ${job.seed} bị treo ở ngày ${state.day}`)
    const newDay = tick(state)
    aiTick(state)
    for (const t of state.takeovers) if (!seen.has(t.id)) seen.add(t.id), takeovers++
    for (const a of state.auctions) if (!seen.has(a.id)) seen.add(a.id), auctions++
    if (newDay) {
      if (state.day % Math.max(1, Math.round(state.totalDays / 10)) === 0) curve.push(state.players.map((p) => p.history[p.history.length - 1]?.assets ?? 0))
      if (state.day === half + 1) {
        const r = ranking(state)
        halfLeader = state.players[r[0]!.player]!.personality
        halfRatio = r[1] && r[1].assets > 0 ? r[0]!.assets / r[1].assets : 99
      }
    }
    for (const p of state.players) if (!Number.isFinite(p.cash)) throw new Error('Tiền bị NaN')
  }
  finishGame(state)
  const winner = state.winner === null ? null : state.players[state.winner]!.personality
  // coi là ngã ngũ sớm nếu ván kết thúc trước nửa thời gian, hoặc người dẫn đầu lúc đó đã gấp đôi người thứ hai và rồi thắng thật
  const decidedEarly = state.day <= half || (halfRatio >= 2 && halfLeader === winner)
  return {
    ...job, winner, reason: state.endReason, day: state.day, days: state.totalDays, halfLeader, halfRatio, decidedEarly, curve, takeovers, auctions, ms: performance.now() - t0,
    final: ranking(state).map((r) => ({ who: state.players[r.player]!.personality, assets: r.assets, lots: r.lots, rep: state.players[r.player]!.reputation, bankrupt: state.players[r.player]!.bankrupt })),
  }
}

const P = Object.keys(CONFIG.ai.personalities) as Personality[]
export function makeJobs(n: number, hoursList = [1, 3, 10], level: AiLevel | null = null): Job[] {
  const levels: AiLevel[] = ['vua', 'kho', 'de']
  // đủ 24 cách xếp chỗ, để tính cách nào cũng ngồi mọi vị trí và gặp mọi láng giềng
  const seats: Personality[][] = []
  for (const a of P) for (const b of P) for (const c of P) for (const d of P) if (new Set([a, b, c, d]).size === 4) seats.push([a, b, c, d])
  return Array.from({ length: n }, (_, i) => {
    const people = seats[(i * 7 + Math.floor(i / 24)) % 24]!
    return { seed: 1000 + i * 7919, hours: hoursList[i % hoursList.length]!, people, level: level ?? levels[Math.floor(i / 12) % 3]! }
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
  const jobs = makeJobs(n, hs, lv ?? null).sort((a, b) => b.hours - a.hours)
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
  report(results, errors, (performance.now() - t0) / 1000, args.includes('--verbose'))
}

function report(rs: Result[], errors: string[], sec: number, verbose: boolean) {
  const pc = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(0)}%`
  console.log(`Đã chạy ${rs.length} ván trong ${sec.toFixed(1)} giây, lỗi/treo: ${errors.length}`)
  for (const e of errors.slice(0, 3)) console.log(e)
  const groups: [string, Result[]][] = [['Tất cả', rs], ...[1, 3, 10].map((h) => [`Ván ${h} giờ`, rs.filter((r) => r.hours === h)] as [string, Result[]]), ...(['de', 'vua', 'kho'] as const).map((l) => [`Mức ${CONFIG.ai.levels[l].name}`, rs.filter((r) => r.level === l)] as [string, Result[]])]
  for (const [name, g] of groups) {
    if (!g.length) continue
    const wins = P.map((p) => `${CONFIG.ai.personalities[p].name} ${pc(g.filter((r) => r.winner === p).length, g.length)}`).join(' | ')
    console.log(`\n${name} (${g.length} ván): ${wins}`)
    console.log(`  chưa ngã ngũ trước nửa ván: ${pc(g.filter((r) => !r.decidedEarly).length, g.length)}; người dẫn đầu nửa ván thua: ${pc(g.filter((r) => r.halfLeader !== r.winner).length, g.length)}; tỉ số nhất/nhì nửa ván TB: ${(g.reduce((s, r) => s + Math.min(5, r.halfRatio), 0) / g.length).toFixed(2)}`)
    const reasons: Record<string, number> = {}
    for (const r of g) reasons[r.reason ?? '?'] = (reasons[r.reason ?? '?'] ?? 0) + 1
    const f = g.flatMap((r) => r.final)
    console.log(`  kết thúc: ${JSON.stringify(reasons)}; phá sản: ${f.filter((x) => x.bankrupt).length}/${f.length}; thâu tóm TB: ${(g.reduce((s, r) => s + r.takeovers, 0) / g.length).toFixed(1)}; đấu giá TB: ${(g.reduce((s, r) => s + r.auctions, 0) / g.length).toFixed(1)}; lâu nhất ${(Math.max(...g.map((r) => r.ms)) / 1000).toFixed(1)} giây`)
    const alive = f.filter((x) => !x.bankrupt)
    console.log(`  tài sản cuối TB ${Math.round(alive.reduce((s, x) => s + x.assets, 0) / alive.length)}, lô TB ${(alive.reduce((s, x) => s + x.lots, 0) / alive.length).toFixed(1)}, danh tiếng TB ${(alive.reduce((s, x) => s + x.rep, 0) / alive.length).toFixed(2)}`)
  }
  if (verbose) for (const r of rs) console.log(`\n#${r.seed} ${r.hours}h ${r.level} thắng ${r.winner} ngày ${r.day}/${r.days} (${r.reason}) nửa ván x${r.halfRatio.toFixed(2)}\n  ${r.people.join(',')}\n  ${r.curve.map((c) => c.join('/')).join('\n  ')}\n  ${r.final.map((f) => `${f.who}:${f.assets} lô ${f.lots} dt ${f.rep.toFixed(1)}`).join(' ')}`)
}
