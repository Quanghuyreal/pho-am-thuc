/**
 * Hoàn vốn đồ trang trí ở những quán đông khách do máy điều hành: node scripts/decor.ts [số ván] [ngày xem...]
 * Mỗi quán: giá mua đủ độ đẹp từ đầu (món đáng tiền nhất trước) chia cho phần lời thêm ước tính khi đẹp đủ mức.
 */
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { CONFIG } from '../src/shared/config.ts'
import { CUISINES, isSnack } from '../src/shared/data/dishes.ts'
import { ITEM, setId } from '../src/shared/data/shop.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { beautyOf, itemCounts } from '../src/shared/rules/beauty.ts'
import { itemCost } from '../src/shared/rules/actions.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { beautyGain, upgradeGain } from '../src/shared/rules/estimate.ts'
import type { Personality } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { decorate } from './layouts.ts'

interface Row { day: number; room: number; cost: number; gain: number; share: number; groups: number; decor: number; tier: number; sets: { cost: number; gain: number; ok: boolean }[] }
const P = Object.keys(CONFIG.ai.personalities) as Personality[]
function run(seed: number, days: number[]): Row[] {
  const s = createGame({ hours: 3, seed, small: 6, players: [0, 1, 2, 3, 4].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho', personality: P[(i + seed) % 4]!, cuisine: CUISINES[(i + seed) % 4] })) })
  const out: Row[] = []
  while (s.status === 'playing' && s.day <= Math.max(...days)) {
    const was = s.phase
    tick(s)
    if (was === 'open' && s.phase === 'closed' && days.includes(s.day))
      for (const p of s.players) {
        if (p.small !== null || p.bankrupt) continue
        const v = viewFor(s, p.id)
        for (const b of v.branches) {
          // quán đông: mỗi bàn đón từ ba lượt khách trở lên
          if (isSnack(b.kind) || b.stats.groups < b.tables * 3) continue
          const real = s.branches.find((x) => x.id === b.id)!
          const bare = { ...structuredClone(real), floor: 'sanXiMang', wall: 'tuongVoi', items: real.items.filter((i) => ITEM[i.t]?.group !== 'san' && ITEM[i.t]?.group !== 'tuong') }
          const sets = real.items.filter((i) => ITEM[i.t]?.group === 'ban')
          const decor = real.items.length - bare.items.length
          // nâng cả loạt bàn ghế từ cấp k lên k + 1, giữ nguyên đồ trang trí quán đang có
          const lift = [1, 2, 3].map((k) => {
            const items = real.items.map((i) => (ITEM[i.t]?.group === 'ban' ? { ...i, t: setId(ITEM[i.t]!.seats!, k) } : i))
            const ids = items.filter((i) => i.on && ITEM[i.t]?.group === 'ban').map((i) => i.t)
            const decor = itemCounts(items)
            const at = { ...b, decor, beauty: beautyOf(b, decor) }
            return { cost: ids.reduce((a, t) => a + itemCost(s, setId(ITEM[t]!.seats!, k + 1)) - itemCost(s, t), 0), gain: upgradeGain(v, at, ids), ok: b.level >= CONFIG.shop.sets.level[k]! }
          })
          out.push({ sets: lift, day: s.day, room: b.room, cost: decorate(s, bare, 1), gain: beautyGain(v, b, 1), share: b.beauty.share, groups: b.stats.groups, decor, tier: sets.reduce((a, i) => a + ITEM[i.t]!.tier!, 0) / Math.max(1, sets.length) })
        }
      }
    aiTick(s)
  }
  return out
}
if (!isMainThread) parentPort!.on('message', ([seed, days]: [number, number[]]) => parentPort!.postMessage(run(seed, days)))
else {
  const [games = '10', ...at] = process.argv.slice(2)
  const days = at.length ? at.map(Number) : [12, 20, 30, 40]
  const rows: Row[] = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(Number(games), Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((done) => {
    const w = new Worker(new URL(import.meta.url))
    const feed = () => (next < Number(games) ? w.postMessage([++next, days]) : (void w.terminate(), done()))
    w.on('message', (r: Row[]) => (rows.push(...r), feed()))
    feed()
  })))
  const mid = (l: number[]) => [0.25, 0.5, 0.75].map((q) => l.sort((a, b) => a - b)[Math.floor(q * (l.length - 1))]!.toFixed(1)).join(' / ')
  const avg = (l: Row[], f: (r: Row) => number) => l.reduce((a, r) => a + f(r), 0) / l.length
  const line = (name: string, l: Row[]) => l.length && console.log(`${name.padEnd(16)} ${String(l.length).padStart(4)} quán, hoàn vốn ${mid(l.map((r) => r.cost / r.gain))} ngày (1/4, giữa, 3/4), vốn ${avg(l, (r) => r.cost).toFixed(0)}, lời thêm ${avg(l, (r) => r.gain).toFixed(0)}/ngày; máy đã đẹp ${(100 * avg(l, (r) => r.share)).toFixed(0)}%, ${avg(l, (r) => r.decor).toFixed(1)} món trang trí, bàn cấp ${avg(l, (r) => r.tier).toFixed(2)}, ${avg(l, (r) => r.groups).toFixed(0)} nhóm`)
  console.log(`${games} ván 3 giờ, chỉ tính nhà hàng đông khách (từ 3 lượt mỗi bàn)`)
  line('Tất cả', rows)
  for (const d of days) line(`Ngày ${d}`, rows.filter((r) => r.day === d))
  for (const k of [0, 1, 2]) {
    const l = rows.filter((r) => r.sets[k]!.ok)
    if (l.length) console.log(`Bàn ghế cấp ${k + 1} lên ${k + 2}: ${l.length} quán đủ cấp, hoàn vốn ${mid(l.map((r) => (r.sets[k]!.gain > 0 ? r.sets[k]!.cost / r.sets[k]!.gain : 999)))} ngày, vốn ${avg(l, (r) => r.sets[k]!.cost).toFixed(0)}, lời thêm ${avg(l, (r) => r.sets[k]!.gain).toFixed(0)}/ngày`)
  }
  CONFIG.shop.rooms.forEach((r, k) => line(`Phòng ${r.size}x${r.size}`, rows.filter((x) => x.room === k)))
}
