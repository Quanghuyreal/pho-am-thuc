/** Đo thời gian hoàn vốn từng khu và tác dụng của luật khách đi nhiều quán: node scripts/zones.ts */
import { CONFIG, ZONE_NAMES } from '../src/shared/config.ts'
import { SCALE_NAMES } from '../src/shared/data/dishes.ts'
import { createGame } from '../src/shared/rules/engine.ts'
import { bestPlan, demandMap, matureShop, payback } from '../src/shared/rules/estimate.ts'
import type { Zone } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'

/** Trung bình các lô của mỗi khu: phương án tốt nhất và số ngày hoàn vốn */
export function zoneTable(seed = 1, day = 1) {
  const s = createGame({ hours: 3, seed, players: [{ name: 'A', isAI: false }] })
  s.day = day
  const v = viewFor(s, 0)
  const dm = demandMap(v)
  return (Object.keys(CONFIG.zones) as Zone[]).map((zone) => {
    const lots = v.lots.filter((l) => l.zone === zone && l.owner === null)
    const plans = lots.map((l) => ({ l, p: bestPlan(v, l, dm) }))
    const avg = (f: (x: (typeof plans)[number]) => number) => plans.reduce((a, x) => a + f(x), 0) / plans.length
    const scales = (['binhDan', 'trungLuu', 'sangTrong'] as const).map((k) => {
      const ps = lots.map((l) => matureShop(v, l, 'chauA', k, dm))
      return { scale: k, gain: ps.reduce((a, p) => a + p.gain, 0) / ps.length, days: lots.reduce((a, l, i) => a + (l.price + ps[i]!.cost), 0) / ps.reduce((a, p) => a + p.gain, 0) }
    })
    return { zone, n: lots.length, price: avg((x) => x.l.price), gain: avg((x) => x.p.gain), guests: avg((x) => x.p.guests), days: avg((x) => x.l.price + x.p.cost) / avg((x) => x.p.gain), best: [...new Set(plans.map((x) => x.p.shop))].slice(0, 3), scales }
  })
}
if (process.argv[1]?.endsWith('zones.ts')) {
  for (const day of [1, 20, 40]) {
    console.log(`\nNgày ${day}`)
    for (const z of zoneTable(1, day)) console.log(`${ZONE_NAMES[z.zone].padEnd(27)} ${z.n} lô, giá ${Math.round(z.price)}, khách ${Math.round(z.guests)}, lãi ${Math.round(z.gain)}/ngày, hoàn vốn ${z.days.toFixed(1)} ngày (${z.best}); ${z.scales.map((x) => `${SCALE_NAMES[x.scale]} ${Math.round(x.gain)} (${x.gain > 0 ? x.days.toFixed(1) : '-'})`).join(', ')}`)
  }
}
void payback
