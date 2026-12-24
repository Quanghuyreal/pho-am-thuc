/** Đo tốc độ máy chủ khi cả phố có 12 nhà đầu tư và 100 quán đang hoạt động: node scripts/perf.ts [số quán] */
import { CONFIG } from '../src/shared/config.ts'
import { makeBranch } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { arrange, refitTables } from '../src/shared/rules/layout.ts'
import { dropIndex } from '../src/shared/rules/land.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { CUISINES } from '../src/shared/data/dishes.ts'
import { fairWageOf } from '../src/shared/rules/staff.ts'
import { viewFor } from '../src/shared/view.ts'

const want = Number(process.argv[2] ?? 100)
const s = createGame({ hours: 10, seed: 7, small: 6, openAll: true, players: [0, 1, 2, 3, 4, 5].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho' as const })) })
for (let i = 0; s.branches.length < want; i++) {
  const p = s.players[i % 6]!
  const l = s.lots.find((x) => x.owner === null && !x.building && (x.id * 7 + i) % 3 === 0) ?? s.lots.find((x) => x.owner === null)!
  l.owner = p.id
  l.building = 'branch'
  const kind = CUISINES[(i >> 2) % 4]!
  const b = makeBranch(s, p.id, l.id, `Quán ${i}`, kind)
  Object.assign(b, { level: 12, reputation: 4, room: 2 })
  // đủ bàn ghế cho 24 khách và 3 bếp
  for (let k = 0; k < 6; k++) b.items.push({ id: s.nextId++, t: k < 4 ? 'banVuong' : 'bepDon', x: 0, y: 0, r: 0, on: true })
  b.chairs = { gheGo: 20 }
  b.items = arrange(b.items, 12)
  refitTables(b)
  const home = p.staff.slice(0, 2)
  for (const x of [...home, home[1]!, home[0]!, home[1]!]) p.staff.push({ ...structuredClone(x), id: s.nextId++, branchId: b.id, star: 3, rarity: 2, level: 6 })
  for (const x of p.staff) x.wage = fairWageOf(x)
}
for (const p of s.players) p.cash = 50000
dropIndex(s)
dropCache(s)
const times: number[] = []
let ai = 0
const slow: string[] = []
let dayCost = 0
const end = 2 * (CONFIG.time.openSeconds + CONFIG.time.closedSeconds)
for (let t = 0; t < end; t += CONFIG.time.tick) {
  const a = performance.now()
  tick(s)
  const b = performance.now()
  aiTick(s)
  ai += performance.now() - b
  const took = performance.now() - a
  times.push(took)
  dayCost += took / 2
  if (took > 60) slow.push(`${s.phase === 'open' ? 'mở' : 'đóng'} ${s.phaseTime.toFixed(1)}s: luật ${(b - a).toFixed(0)} ms, máy ${(took - b + a).toFixed(0)} ms`)
}
times.sort((a, b) => a - b)
const avg = times.reduce((a, b) => a + b, 0) / times.length
const v0 = performance.now()
let size = 0
for (let i = 0; i < 40; i++) size = JSON.stringify(viewFor(s, i % 6)).length
const view = (performance.now() - v0) / 40
const perSec = 4 / CONFIG.time.tick
console.log(`${s.branches.length} quán, ${s.players.reduce((a, p) => a + p.staff.length, 0)} nhân viên, ${times.length} nhịp`)
console.log(`một nhịp: trung bình ${avg.toFixed(2)} ms (máy chơi ${(ai / times.length).toFixed(2)} ms), 99% dưới ${times[Math.floor(times.length * 0.99)]!.toFixed(1)} ms, lâu nhất ${times.at(-1)!.toFixed(1)} ms`)
console.log(`ở tốc độ x4 cần ${(avg * perSec).toFixed(0)} ms tính toán cho mỗi giây thật (${((avg * perSec) / 10).toFixed(1)}% một nhân)`)
console.log(`tính trọn một ngày: ${(dayCost / 1000).toFixed(2)} giây, trong khi một ngày ở x4 dài ${(CONFIG.time.openSeconds + CONFIG.time.closedSeconds) / 4} giây`)
console.log(`gói toàn cảnh: ${view.toFixed(1)} ms, ${(size / 1024).toFixed(0)} KB trước khi nén`)
if (slow.length) console.log(`nhịp chậm (${slow.length}):\n  ${slow.slice(0, 12).join('\n  ')}`)
