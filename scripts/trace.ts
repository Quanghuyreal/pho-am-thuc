/** Xem diễn biến một ván toàn máy: node scripts/trace.ts [giờ] [mức] [seed] [cách mấy ngày in một lần] */
import { CONFIG, RARITY } from '../src/shared/config.ts'
import { CUISINES, CUISINE_DISHES } from '../src/shared/data/dishes.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { debtOf } from '../src/shared/rules/bank.ts'
import { ranking } from '../src/shared/rules/finance.ts'
import { branchesOf, lotsOf } from '../src/shared/rules/land.ts'
import type { AiLevel, Personality } from '../src/shared/types.ts'

const [h = '3', lv = 'kho', seed = '1', every = '10'] = process.argv.slice(2)
const P = Object.keys(CONFIG.ai.personalities) as Personality[]
const C = CUISINES.filter((c) => CUISINE_DISHES[c].length)
const s = createGame({ hours: Number(h), seed: Number(seed), players: P.map((p, i) => ({ name: p, isAI: true, aiLevel: lv as AiLevel, personality: p, cuisine: C[i % C.length] })) })
const t0 = performance.now()
let nd = false
while (s.status === 'playing') {
  nd = tick(s)
  aiTick(s)
  if (!nd || (s.day > 6 && s.day % Number(every))) continue
  console.log(`--- ngày ${s.day}/${s.totalDays}  ${((performance.now() - t0) / 1000).toFixed(1)}s  quán ${s.branches.length}`)
  for (const p of s.players) {
    const bs = branchesOf(s, p.id)
    const top = bs.reduce((a, b) => (b.stars * 100 + b.level > a.stars * 100 + a.level ? b : a), bs[0]!)
    const r = p.reports[p.reports.length - 1]
    const rar = RARITY.map((n, i) => [n, p.staff.filter((x) => x.rarity === i).length]).filter((x) => x[1]).map((x) => x.join('')).join(' ')
    console.log(`${p.name.padEnd(9)} tiền ${Math.round(p.cash)} nợ ${debtOf(p)} ts ${p.history[p.history.length - 1]?.assets} lô ${lotsOf(s, p.id).length} quán ${bs.length} lãi ${r?.profit} thu ${r?.stats.revenue} khách ${r?.stats.served} lương ${r?.stats.wages} mất ${r ? JSON.stringify(r.stats.lost) : ''}${p.bankrupt ? ' PHÁ SẢN' : ''}`)
    if (top) console.log(`          tốt nhất: ${top.kind} cấp ${top.level} sao ${top.stars}${top.recognized ? ' (CN)' : ''} dt ${top.reputation.toFixed(2)} phòng ${top.room} bàn ${top.tables.length} bếp ${top.items.filter((i) => i.t.startsWith('bep')).length} món ${top.menu.length}; nv ${p.staff.length}: ${rar}; đã học ${p.owned.length}`)
  }
}
const kinds: Record<string, number> = {}
for (const l of s.lots) if (l.owner !== null) kinds[l.building ?? 'trống'] = (kinds[l.building ?? 'trống'] ?? 0) + 1
console.log('công trình', JSON.stringify(kinds))
console.log('KẾT THÚC', s.day, s.endReason, ranking(s).map((r) => `${s.players[r.player]!.name}:${r.assets} (${r.lots} lô)`).join('  '), `${((performance.now() - t0) / 1000).toFixed(1)}s`)
