/**
 * Quản lý được giao việc tuyển người có đáng tin không: lấy quán của máy ở ván toàn máy, bớt người đi,
 * rồi cho cùng quán đó chạy với cách tuyển cũ, cách tuyển mới (quản lý bậc C, B, S) và không tuyển ai.
 *   node scripts/managers.ts [số ván] [ngày bắt đầu đo...]
 */
import { CONFIG } from '../src/shared/config.ts'
import { CUISINES, isSnack } from '../src/shared/data/dishes.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { menuMargin } from '../src/shared/rules/estimate.ts'
import { staffNeed } from '../src/shared/rules/hiring.ts'
import { wageBill } from '../src/shared/rules/finance.ts'
import { staffCap, staffOf } from '../src/shared/rules/land.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { fairWageOf, hireStaff, makeCandidate, staffSpeed } from '../src/shared/rules/staff.ts'
import type { Branch, GameState, Role } from '../src/shared/types.ts'

const games = Number(process.argv[2] ?? 4)
const days = process.argv.slice(3).map(Number)
const AT = days.length ? days : [6, 12, 20]
// quản lý bậc cao làm cả quán nhanh hơn; bỏ phần đó để chỉ so cách tuyển
CONFIG.staff.manager.perRarity = 0
const RUN = 10
/** Mấy ngày đầu để tuyển cho đủ, chưa tính */
const SKIP = 5
const day = (s: GameState, n: number) => {
  for (const to = s.day + n; s.day < to && s.status === 'playing'; ) tick(s)
}
/** Cách tuyển trước đây: đủ số người theo khách hôm qua, chọn người nhanh nhất */
function oldWay(s: GameState, b: Branch) {
  const p = s.players[b.owner]!
  const staff = staffOf(s, b.id)
  let pending = 0
  for (const x of staff) x.wage = fairWageOf(x)
  for (const [role, n] of Object.entries(staffNeed(s, b)) as [Role, number][]) {
    if (role === 'manager' || staff.filter((x) => x.role === role).length >= n || staff.length + pending >= staffCap(b)) continue
    const c = s.market.filter((x) => x.role === role && p.cash > x.ask * 5).sort((x, y) => staffSpeed(y) - staffSpeed(x))[0]
    if (!c) continue
    pending++
    s.offers.push({ candidateId: c.id, playerId: p.id, branchId: b.id, wage: Math.max(c.ask, fairWageOf(c)), at: s.clock })
    s.offerEnds[c.id] ??= CONFIG.staff.hireWindow
  }
}
const WAYS = [['không tuyển', 0], ['cách cũ', 1], ['mới, quản lý C', 0], ['mới, quản lý B', 1], ['mới, quản lý S', 3], ['S, nghe gợi ý', 3]] as const
const sum = WAYS.map(() => ({ n: 0, profit: 0, wage: 0, groups: 0, lost: 0, staff: 0, tips: 0 }))
const wins = WAYS.map(() => 0)
for (let g = 0; g < games; g++) {
  const s = createGame({ hours: 3, seed: 500 + g * 31, small: 6, players: [0, 1, 2, 3].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho' as const, cuisine: CUISINES[(i + g) % 4]! })) })
  for (const at of AT) {
    while (s.day < at && s.status === 'playing') (tick(s), aiTick(s))
    const text = serialize(s)
    const seen = new Set<number>()
    for (const { id } of s.branches.filter((b) => s.players[b.owner]!.small === null && !isSnack(b.kind) && b.yesterdayGroups > 10 && !seen.has(b.owner) && seen.add(b.owner))) {
      const out = WAYS.map(([name, rank], w) => {
        const t = deserialize(text)
        const b = t.branches.find((x) => x.id === id)!
        const p = t.players[b.owner]!
        p.wagePolicy = 'chuan'
        p.cash = Math.max(p.cash, 6000, wageBill(p) * 8)
        p.promos = []
        // quán thiếu người: mỗi nghề chỉ còn một người kém nhất, rồi thêm một quản lý
        const mine = staffOf(t, id).sort((x, y) => staffSpeed(x) - staffSpeed(y))
        const kept = new Set<Role>()
        const keep = mine.filter((x) => x.role !== 'manager' && !kept.has(x.role) && kept.add(x.role))
        p.staff = p.staff.filter((x) => x.branchId !== id || keep.includes(x))
        const boss = makeCandidate(t, 'manager')
        Object.assign(hireStaff(t, p, boss, id, 0), { rarity: rank, star: 1, level: 1, skills: [], wage: 0 })
        dropCache(t)
        for (const x of t.branches) x.delegated = false
        b.delegated = w >= 2
        const r = { profit: 0, wage: 0, groups: 0, lost: 0, staff: 0, tips: 0 }
        for (let d = 0; d < RUN; d++) {
          for (const now = t.day; t.day === now && t.phase === 'open'; ) tick(t)
          const wage = staffOf(t, id).reduce((a, x) => a + (x.role === 'manager' ? 0 : x.wage), 0)
          if (d >= SKIP) {
            r.profit += (b.stats.revenue - b.stats.ingredients - wage) / (RUN - SKIP)
            r.wage += wage / (RUN - SKIP)
            r.groups += b.stats.groups / (RUN - SKIP)
            r.lost += Object.values(b.stats.lost).reduce((a, x) => a + x, 0) / (RUN - SKIP)
          }
          day(t, 1)
          // cùng tuyển vào buổi tối, từ cùng một chợ
          if (w === 1) oldWay(t, b)
          // chủ quán bấm Đổi người mỗi khi quản lý gợi ý
          if (w === 5 && b.managerTip) applyAction(t, p.id, { type: 'hire', candidate: b.managerTip.candidate, branch: id, wage: b.managerTip.wage, replace: b.managerTip.staff })
          if (b.managerTip) r.tips++
        }
        r.staff = staffOf(t, id).length - 1
        return r
      })
      if (process.env.CHI_TIET) {
        const b = s.branches.find((x) => x.id === id)!
        const l = s.lots[b.lot]!
        console.log(`ngày ${at} ${l.zone} cấp ${b.level} ${b.tables.length} bàn, lãi mỗi khách ${(menuMargin(b.menu, l) * b.priceMul).toFixed(1)}: ${out.map((r) => `${r.profit.toFixed(0)}/${r.groups.toFixed(0)}/${r.staff}`).join('  ')}`)
      }
      wins[out.findIndex((r) => r.profit === Math.max(...out.map((x) => x.profit)))]!++
      out.forEach((r, i) => {
        sum[i]!.n++
        for (const k of Object.keys(r) as (keyof typeof r)[]) sum[i]![k] += r[k]
      })
    }
  }
}
console.log(`${sum[0]!.n} quán, đo ngày ${SKIP + 1} đến ${RUN} sau khi giao việc. Lời = doanh thu trừ nguyên liệu và lương (không tính lương quản lý).`)
WAYS.forEach(([name], i) => {
  const r = sum[i]!
  const f = (v: number, n = 0) => (v / r.n).toFixed(n)
  console.log(`${name.padEnd(16)} lời ${f(r.profit)}/ngày, lương ${f(r.wage)}, ${f(r.groups, 1)} nhóm, mất ${f(r.lost, 1)} khách, ${f(r.staff, 1)} người, gợi ý đổi người ${f(r.tips, 1)} lần, tốt nhất ở ${wins[i]} quán`)
})
