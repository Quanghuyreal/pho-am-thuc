import { CONFIG } from '../../shared/config.ts'
import { num, pct, signed, xu } from '../../shared/format.ts'
import type { ClientView } from '../../shared/view.ts'
import { S } from '../state.ts'
import { COLORS, PLAYER_STYLES } from '../theme.ts'
import { badge, head, money, plansBox, profitOf, stepper } from './bits.ts'
import { esc } from './html.ts'

/** Quán nào kéo cả chuỗi đi lên, quán nào kéo xuống */
function shopsToday(v: ClientView) {
  const r = v.branches.map((b) => ({ b, p: profitOf(v, b) })).sort((x, y) => x.p - y.p)
  const row = (x: (typeof r)[number]) => `<tr><td><button class="ghost" data-do="openshop" data-id="${x.b.id}">${esc(x.b.name)}</button></td><td>${money(x.p)}</td></tr>`
  const show = r.length > 6 ? [...r.slice(0, 3), ...r.slice(-3)] : r
  return `<div class="box"><div class="b">Lãi ước tính hôm nay theo quán</div>${r.length > 6 ? '<div class="small soft">Ba quán kém nhất và ba quán tốt nhất.</div>' : ''}<table class="t2">${show.map(row).join('')}</table></div>`
}

/** Cột lãi/lỗ: chiều cột và dấu +/- đều cho biết lãi hay lỗ, không chỉ dựa vào màu */
function profitChart(v: ClientView) {
  const r = v.me.reports.slice(-14)
  if (r.length < 2) return ''
  const W = 300
  const H = 120
  const hi = Math.max(1, ...r.map((x) => x.profit))
  const lo = Math.min(0, ...r.map((x) => x.profit))
  const y = (n: number) => 16 + ((hi - n) / (hi - lo)) * (H - 36)
  const slot = W / r.length
  const bw = Math.min(16, slot - 3)
  const best = r.reduce((a, b) => (b.profit > a.profit ? b : a))
  const lastR = r[r.length - 1]!
  const bars = r
    .map((x, i) => {
      const x0 = i * slot + (slot - bw) / 2
      const [a, b] = [y(Math.max(0, x.profit)), y(Math.min(0, x.profit))]
      const lab = x === lastR || (x === best && r.length - i > 4) ? `<text x="${Math.min(W - 24, Math.max(24, x0 + bw / 2))}" y="${x.profit >= 0 ? a - 4 : b + 14}" text-anchor="middle" font-size="14" font-weight="600" fill="${COLORS.ink}">${signed(x.profit)}</text>` : ''
      return `<g><title>Ngày ${x.day}: ${signed(x.profit)} xu</title><rect x="${i * slot}" y="0" width="${slot}" height="${H - 18}" fill="transparent"/><rect x="${x0}" y="${a}" width="${bw}" height="${Math.max(2, b - a)}" rx="3" fill="${x.profit >= 0 ? COLORS.leaf : COLORS.tomato}"/>${lab}</g>`
    })
    .join('')
  return `<div class="box"><div class="b">Lãi, lỗ mỗi ngày (xu)</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Biểu đồ lãi lỗ ${r.length} ngày gần nhất">${bars}<path d="M0 ${y(0)}H${W}" stroke="${COLORS.ink}" stroke-width="1.5"/><text x="0" y="${H - 5}" font-size="14" fill="${COLORS.inkSoft}">Ngày ${r[0]!.day}</text><text x="${W}" y="${H - 5}" text-anchor="end" font-size="14" fill="${COLORS.inkSoft}">Ngày ${lastR.day}</text></svg></div>`
}
function assetChart(v: ClientView) {
  const h = v.me.history
  if (h.length < 3) return ''
  const W = 300
  const H = 96
  const hi = Math.max(...h.map((x) => x.assets))
  const lo = Math.min(...h.map((x) => x.assets))
  const p = h.map((x, i) => [4 + (i / (h.length - 1)) * (W - 10), 20 + ((hi - x.assets) / Math.max(1, hi - lo)) * (H - 42)] as const)
  const e = p[p.length - 1]!
  const skip = Math.ceil(h.length / 40)
  const hits = h.map((x, i) => (i % skip ? '' : `<rect x="${p[i]![0] - (W / h.length / 2) * skip}" y="0" width="${(W / h.length) * skip}" height="${H - 18}" fill="transparent"><title>Ngày ${x.day}: ${xu(x.assets)}</title></rect>`)).join('')
  return `<div class="box"><div class="row sp"><span class="b">Tổng tài sản</span><span class="num b">${xu(h[h.length - 1]!.assets)}</span></div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Biểu đồ tổng tài sản"><polyline points="${p.map((q) => q.map((z) => z.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${PLAYER_STYLES[v.players[v.you]!.color]!.color}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="4.5" fill="${PLAYER_STYLES[v.players[v.you]!.color]!.color}" stroke="${COLORS.paper}" stroke-width="2"/>${hits}<text x="0" y="${H - 5}" font-size="14" fill="${COLORS.inkSoft}">Ngày ${h[0]!.day}: ${num(h[0]!.assets)}</text><text x="${W}" y="${H - 5}" text-anchor="end" font-size="14" fill="${COLORS.inkSoft}">Ngày ${h[h.length - 1]!.day}</text></svg></div>`
}

export function rankTable(v: ClientView, r = v.ranking) {
  if (!r) return ''
  return `<table class="t2"><tr><th>Hạng</th><th>Người chơi</th><th>Lô</th><th>Tổng tài sản</th></tr>${r.map((x, i) => `<tr><td><b>${i + 1}</b></td><td>${badge(v, x.player, 22)} ${esc(v.players[x.player]!.name)}${x.player === v.you ? ' (bạn)' : ''}</td><td>${x.lots}</td><td><b>${v.players[x.player]!.bankrupt && !x.assets ? 'Phá sản' : num(x.assets)}</b></td></tr>`).join('')}</table>`
}

export function reportPanel(v: ClientView): string {
  const r = v.me.reports[v.me.reports.length - 1]
  const line = (t: string, n: number) => `<tr><td>${t}</td><td>${n ? money(n) : '0 xu'}</td></tr>`
  const s = r?.stats
  const room = Math.max(0, v.me.creditLimit - v.me.debt)
  return `${head('Báo cáo')}<div class="body">
    ${v.ranking ? `<div class="box"><h3>Bảng xếp hạng tài sản</h3>${rankTable(v)}</div>` : ''}
    ${r && s ? `<div class="ledger"><h3>Sổ thu chi ngày ${r.day}</h3><table class="t2">
      ${line(`Bán món (${s.served} khách)`, s.revenue)}${s.takeaway ? line('Quầy mang đi', s.takeaway) : ''}${line('Nguyên liệu', -s.ingredients)}${line('Tiền lương', -s.wages)}${line('Điện nước, bảo trì', -s.upkeep)}${s.tax ? line('Thuế đất', -s.tax) : ''}${s.interest ? line('Lãi vay', -s.interest) : ''}
      <tr class="sum"><td>${r.profit >= 0 ? 'Lãi' : 'Lỗ'}</td><td>${money(r.profit)}</td></tr></table></div>
      ${r.bottlenecks.length ? `<div class="warn"><div class="b">Điểm nghẽn trong ngày</div>${r.bottlenecks.map((b) => `<div>• ${esc(b)}</div>`).join('')}</div>` : `<div class="tip">Ngày ${r.day} quán chạy trơn tru, không khách nào bỏ về.</div>`}` : '<div class="tip">Hết ngày đầu tiên sẽ có báo cáo ở đây.</div>'}
    ${v.branches.length > 1 ? shopsToday(v) : ''}
    ${profitChart(v)}${assetChart(v)}
    ${plansBox(v)}
    <div class="box col"><h3>Ngân hàng</h3><div class="kv"><span>Đang nợ</span><span>${xu(v.me.debt)}</span><span>Còn vay được</span><span>${xu(room)}</span><span>Lãi mỗi ngày</span><span>${pct(CONFIG.bank.interestPerDay)}</span></div>
      <div class="row sp"><span>Số tiền</span>${stepper('loan', 0, num(S.loan))}</div>
      <div class="row"><button class="gold grow" ${room >= S.loan ? '' : 'disabled'} data-do="act" data-a='{"type":"borrow","amount":${S.loan}}'>Vay</button><button class="good grow" ${v.me.debt > 0 ? '' : 'disabled'} data-do="act" data-a='{"type":"repay","amount":${Math.min(S.loan, v.me.debt)}}'>Trả nợ</button></div>
      <div class="small soft">Số dư âm ${CONFIG.bankruptcy.days} ngày liên tiếp là phá sản.${v.me.negativeDays ? ` <span class="minus">Bạn đã âm ${v.me.negativeDays} ngày.</span>` : ''}</div></div>
    <div class="box"><h3>Tài sản của bạn</h3><table class="t2">${line('Tiền', Math.round(v.me.cash))}${line('Đất và công trình', v.lots.filter((l) => l.owner === v.you).reduce((a, l) => a + l.value, 0))}${line('Thưởng danh tiếng', Math.round(v.me.reputation * CONFIG.win.reputationBonus))}${line('Nợ vay', -v.me.debt)}</table></div>
  </div>`
}
