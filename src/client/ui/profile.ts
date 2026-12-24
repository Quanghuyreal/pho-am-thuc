import { CONFIG } from '../../shared/config.ts'
import { DISHES } from '../../shared/data/dishes.ts'
import { REGULARS } from '../../shared/data/regulars.ts'
import { ACHIEVEMENTS, SHOP } from '../../shared/data/shop.ts'
import { num, pct } from '../../shared/format.ts'
import { gemsFor, rankNeed, titleOf, XP_NAMES, xpPace } from '../../shared/rules/investor.ts'
import { chapters } from '../../shared/rules/regulars.ts'
import type { XpSource } from '../../shared/types.ts'
import type { ClientView } from '../../shared/view.ts'
import { S } from '../state.ts'
import { shot } from '../three/thumbs.ts'
import { act, dishPic, frameTag, head, kindLow, tabs } from './bits.ts'
import { bar, esc } from './html.ts'
import { ICON } from './icons.ts'

const V = CONFIG.investor
const gem = (n: number) => `<span class="gem">${ICON.da}${n}</span>`

function rankTab(v: ClientView) {
  const me = v.me
  const max = me.rank >= V.maxRank
  const need = rankNeed(me.rank)
  const next = V.titles.find(([r]) => r > me.rank)
  const from = (Object.entries(me.xpFrom) as [XpSource, number][]).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1])
  const top = Math.max(1, ...from.map(([, n]) => n))
  const frames = SHOP.filter((i) => i.group === 'khungTen')
  const name = esc(v.players[v.you]!.name)
  return `<div class="box col"><div class="row sp"><div><div class="big">Cấp ${me.rank}</div><div class="soft">${titleOf(me.rank)}</div></div>${frameTag(name, me.frame, me.rank, 'xl')}</div>
      ${bar(max ? 1 : me.xp / need)}<div class="row sp small"><span class="num">${max ? 'Đã đạt cấp cao nhất' : `${num(Math.floor(me.xp))}/${num(need)} điểm`}</span>${max ? '' : `<span class="row">Cấp ${me.rank + 1} tặng ${gem(gemsFor(me.rank + 1))}</span>`}</div>
      ${next ? `<div class="small soft">Danh hiệu kế tiếp ở cấp ${next[0]}: ${next[1]}.</div>` : ''}
      <div class="small soft">Cấp nhà đầu tư chỉ đổi danh hiệu, khung tên và tặng kim cương, không làm quán mạnh hơn.</div></div>
    <div class="box col"><h3>Điểm đến từ đâu</h3>${from.length ? from.map(([k, n]) => `<div class="flow"><span>${XP_NAMES[k]}</span><span class="bar"><i style="width:${Math.max(4, Math.round((n / top) * 100))}%"></i></span><span class="num">${num(Math.round(n))}</span></div>`).join('') : '<div class="soft">Phục vụ khách là có điểm đầu tiên.</div>'}</div>
    <div class="box col"><h3>Khung tên</h3><div class="row wrap"><button class="${me.frame ? '' : 'on'}" ${act({ type: 'wear', slot: 'frame', item: '' })}>Theo cấp</button>${frames.map((f) => (me.styles.includes(f.id) ? `<button class="${me.frame === f.id ? 'on' : ''}" ${act({ type: 'wear', slot: 'frame', item: f.id })}>${f.name.replace('Khung ', '')}</button>` : '')).join('')}</div><button data-do="gostore" data-k="khungTen">Xem khung trong Cửa hàng</button></div>`
}

const R = CONFIG.regular
function regularsTab(v: ClientView) {
  const met = REGULARS.filter((r) => v.me.regulars[r.id])
  const kinds = new Set(v.branches.map((b) => b.kind))
  const card = (r: (typeof REGULARS)[number]) => {
    const n = v.me.regulars[r.id] ?? 0
    const c = chapters(n)
    if (!n) return `<div class="box row reg off"><span class="ava">${ICON.nhansu}</span><div class="grow"><b>Chưa gặp</b><div class="small soft">Hay ghé ${kindLow(r.kind)}${kinds.has(r.kind) ? '. Quán bạn có món này, cứ phục vụ tốt là sẽ gặp' : ''}.</div></div></div>`
    const d = DISHES.find((x) => x.name === r.dish && x.cuisine === r.kind)
    const next = R.steps[c]
    return `<div class="box col reg"><div class="row" style="align-items:flex-start"><span class="ava">${shot(`nguoi:binhDan:${r.look % 40}:vui`, 74, r.name)}</span><div class="grow"><div class="row sp"><b class="t" style="font-size:18px">${r.name}</b><span class="hearts" role="img" aria-label="Thân thiết ${c} trên 3">${ICON.tim.repeat(c)}${`<i>${ICON.tim}</i>`.repeat(3 - c)}</span></div><div class="small soft">${r.job}. Đã ghé ${n} lần vui vẻ${next ? `, thêm ${next - n} lần nữa sẽ kể tiếp` : ''}.</div><div class="row small">${d ? dishPic(d, 40) : ''}<span>Món ruột: ${r.dish}</span></div></div></div>
      ${r.story.slice(0, c).map((t) => `<div class="tale">${t}</div>`).join('')}${c >= 3 ? `<div class="small plus">Đã tặng bạn: ${r.gift}, trưng ở nhà hàng đầu tiên.</div>` : ''}</div>`
  }
  const list = [...REGULARS].sort((a, b) => (v.me.regulars[b.id] ?? 0) - (v.me.regulars[a.id] ?? 0))
  return `<div class="tip small">Đã gặp ${met.length}/${REGULARS.length} khách quen. Khách vui lòng từ ${R.steps[0]} lần thì bắt đầu kể chuyện, từ ${R.friendFrom} lần thì rủ thêm bạn và boa ${pct(R.tip)}, đủ ${R.steps[2]} lần thì tặng quà kỷ niệm.</div>${list.map(card).join('')}`
}

function achievementsTab(v: ClientView) {
  const pace = xpPace(v)
  return `<div class="small soft">Thành tựu cho điểm nhà đầu tư. Đủ điểm thì lên cấp và nhận kim cương.</div>${ACHIEVEMENTS.map((a) => { const done = v.me.achievements.includes(a.id); return `<div class="box row sp ${done ? 'done' : ''}"><div class="grow"><div class="b">${done ? '✓ ' : ''}${a.name}</div><div class="small soft">${a.desc}</div></div><b class="num">+${num(Math.round(a.xp * pace * V.xp.thanhTuu))} điểm</b></div>` }).join('')}`
}

export function profilePanel(v: ClientView): string {
  const t = S.profileTab
  return `${head('Hồ sơ ông bà chủ')}<div class="body">${tabs('profiletab', t, [['cap', 'Cấp nhà đầu tư'], ['khach', 'Khách quen'], ['thanhtuu', 'Thành tựu']])}${t === 'cap' ? rankTab(v) : t === 'khach' ? regularsTab(v) : achievementsTab(v)}</div>`
}
