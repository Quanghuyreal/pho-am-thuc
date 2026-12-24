/** In diễn biến một ván: node scripts/trace.ts [seed] [giờ] [mức] */
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import type { AiLevel, Personality } from '../src/shared/types.ts'
const [seed = '1000', hours = '3', level = 'vua', mode = 'ai'] = process.argv.slice(2)
const people: Personality[] = ['gomDat', 'chamChut', 'sanNguoi', 'thauTom']
const s = createGame({ hours: Number(hours), seed: Number(seed), players: people.map((p, i) => ({ name: `M${i}`, isAI: mode === 'ai', aiLevel: level as AiLevel, personality: p })) })
const step = Math.max(1, Math.round(s.totalDays / 30))
while (s.status === 'playing') {
  const nd = tick(s)
  aiTick(s)
  if (nd && (s.day - 1) % step === 0) {
    console.log(`--- ngày ${s.day - 1}`)
    for (const p of s.players) {
      const r = p.reports[p.reports.length - 1]
      if (!r) continue
      const st = r.stats
      const bs = s.branches.filter((b) => b.owner === p.id)
      const cnt: Record<string, number> = {}
      for (const x of p.staff) cnt[x.role[0]! + x.role[1]] = (cnt[x.role[0]! + x.role[1]] ?? 0) + 1
      const L = st.lost
      console.log(`${p.personality.padEnd(8)} tiền ${String(Math.round(p.cash)).padStart(6)} nợ ${p.debt} ts ${r.assets} lãi ${r.profit} dt ${st.revenue}+${st.takeaway} ng ${st.ingredients} lg ${st.wages} up ${st.upkeep} tax ${st.tax} | nhóm ${st.groups} mất b${L.ban} d${L.don} g${L.goiMon} n${L.bep} s${L.bung} t${L.thuNgan} | dt ${p.reputation.toFixed(2)} giá ${(p.menu.reduce((a, d) => a + p.prices[d]!, 0) / p.menu.length).toFixed(0)} món ${p.menu.length}/${p.unlocked.length} | ${JSON.stringify(cnt)} sao ${(p.staff.reduce((a, x) => a + x.star, 0) / p.staff.length).toFixed(1)} cấp ${(p.staff.reduce((a, x) => a + x.level, 0) / p.staff.length).toFixed(1)} mood ${(p.staff.reduce((a, x) => a + x.mood, 0) / p.staff.length).toFixed(0)} | ${bs.map((b) => `${s.lots[b.lot]!.zone[0]}k${b.equip.kitchen}t${b.equip.tables}d${b.equip.decor}`).join(' ')} lô ${s.lots.filter((l) => l.owner === p.id).map((l) => l.zone[0] + (l.building ?? '-').slice(0, 3)).join(',')}`)
    }
  }
}
