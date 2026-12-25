import { CONFIG } from '../../shared/config.ts'
import { dec, mmss, num, pct, xu } from '../../shared/format.ts'
import { daysToHours, secondsLeft } from '../../shared/rules/pace.ts'
import type { AuctionView, ClientView } from '../../shared/view.ts'
import { dishCost } from '../../shared/rules/pace.ts'
import { dishFits, dishLock } from '../../shared/rules/progress.ts'
import { DISHES, isSnack } from '../../shared/data/dishes.ts'
import { SHIFT_NAMES, shiftOf } from '../../shared/rules/pace.ts'
import { titleOf, rankNeed } from '../../shared/rules/investor.ts'
import { landShare } from '../../shared/rules/ownership.ts'
import type { Feature } from '../../shared/types.ts'
import { S, type PanelId } from '../state.ts'
import { esc } from './html.ts'
import { ICON } from './icons.ts'
import { free, act, badge, kindLow, kindName, lockText, lotName, sizeText } from './bits.ts'
import { lockWarning, touches } from './map.ts'
import { rankTable } from './report.ts'
import { QUALITY_NAMES } from '../three/stage.ts'
import { TUTORIAL } from './tutorial.ts'

export function topBar(v: ClientView): string {
  const L = S.live!
  const r = L.room
  const left = secondsLeft({ totalDays: v.totalDays, day: L.day, phase: L.phase, phaseTime: L.phaseTime })
  const phaseLeft = (L.phase === 'open' ? CONFIG.time.openSeconds : CONFIG.time.closedSeconds) - L.phaseTime
  const hour = L.phase === 'open' ? CONFIG.time.openHour + ((CONFIG.time.closeHour - CONFIG.time.openHour) * L.phaseTime) / CONFIG.time.openSeconds : 22
  return `<div class="stat" title="Tiền mặt">${ICON.xu}<b class="num ${L.cash < 0 ? 'minus' : ''}" id="cash">${num(L.cash)}</b><span class="lb">xu</span></div>
    <div class="stat" title="Kim cương, chỉ dùng để làm đẹp">${ICON.da}<b class="num">${num(L.gems)}</b></div>
    <div class="stat" title="Danh tiếng">${ICON.sao}<b class="num">${dec(L.reputation)}</b></div>
    <div class="stat">${ICON.ngay}<span><b class="num">Ngày ${L.day}${v.totalDays ? `/${v.totalDays}` : ''}</b></span><span class="lb">${L.phase === 'open' ? `${SHIFT_NAMES[shiftOf(hour)].toLowerCase()}, ${Math.floor(hour)} giờ` : 'đóng cửa'}, còn ${mmss(phaseLeft)}</span><span class="sm">${L.phase === 'open' ? 'mở' : 'đóng'} ${mmss(phaseLeft)}</span></div>
    <div class="stat" title="Thời gian còn lại của ván ở tốc độ x1">${ICON.gio}<b class="num">${left === null ? 'Vô tận' : mmss(left)}</b>${left === null ? '' : '<span class="lb">còn lại</span>'}</div>
    ${v.finalStage && v.totalDays ? '<span class="final">Giai đoạn cuối</span>' : ''}
    <span class="grow"></span>
    <button class="rankbtn ${S.panel === 'hoso' ? 'on' : ''}" data-do="nav" data-k="hoso" title="Hồ sơ, khách quen, thành tựu"><span class="rk">${v.me.rank}</span><span class="lb"><b>${titleOf(v.me.rank)}</b><i class="xpb"><i style="width:${v.me.rank >= CONFIG.investor.maxRank ? 100 : Math.round((v.me.xp / rankNeed(v.me.rank)) * 100)}%"></i></i></span></button>
    <div class="speeds" role="group" aria-label="Tốc độ">
      <button class="${r.paused ? 'on' : ''}" data-do="speed" data-v="0" aria-label="${r.paused ? 'Chơi tiếp' : 'Tạm dừng'}">${r.paused ? ICON.chay : ICON.dung}</button>
      ${CONFIG.time.speeds.map((x) => `<button class="${!r.paused && r.speed === x ? 'on' : ''}" data-do="speed" data-v="${x}">x${x}</button>`).join('')}
    </div>
    <button class="ghost" data-do="modal" data-k="caidat" aria-label="Cài đặt">${ICON.caidat}</button>`
}

export function navBar(v: ClientView): string {
  const b: [PanelId, string, string][] = [['quan', 'Nhà hàng', ICON.quan], ['bando', 'Bản đồ', ICON.bando], ['nhansu', 'Nhân sự', ICON.nhansu], ['thucdon', 'Thực đơn', ICON.thucdon], ['cuahang', 'Cửa hàng', ICON.cuahang], ['nganhang', 'Ngân hàng', ICON.nganhang], ['baocao', 'Báo cáo', ICON.baocao]]
  const sad = v.me.staff.filter((s) => s.mood < CONFIG.mood.poachBelow).length
  // chỉ nhắc món học được ngay khi thực đơn còn chỗ trống
  const room = v.branches.filter((b) => b.menu.length < b.menuSlots)
  const money = free(v)
  const dish = room.filter((b) => DISHES.some((d) => dishFits(b, d.id) && !v.me.owned.includes(d.id) && !dishLock(b, d) && dishCost(v, d.id) <= money)).length
  const star = v.branches.filter((b) => !isSnack(b.kind) && (b.recognized ? !b.starMissing.length : !b.recognizeMissing.length && !b.criticDay && b.criticWait <= v.day && b.level >= CONFIG.shop.recognize.level)).length
  const dots: Partial<Record<PanelId, number>> = { nhansu: sad, thucdon: dish, cuahang: star, nganhang: (v.me.overdue ? 1 : 0) + v.me.loans.filter((l) => l.warned).length }
  const need: Partial<Record<PanelId, Feature>> = { bando: 'banDo', cuahang: 'cuaHang', nganhang: 'moRong' }
  const lock = (k: PanelId) => need[k] && v.me.locks[need[k]!]
  return b.map(([k, t, i]) => lock(k) ? `<button class="lockd" data-do="locked" data-f="${need[k]}" aria-label="${t}, mở ở cấp ${lock(k)}">${i}<span>${ICON.khoa} Cấp ${lock(k)}</span></button>` : `<button class="${S.panel === k ? 'on' : ''} ${TUTORIAL[S.tut]?.nav === k && S.panel !== k ? 'pulse' : ''}" data-do="nav" data-k="${k}">${i}${t}${dots[k] ? `<span class="dot">${dots[k]}</span>` : ''}</button>`).join('')
}

/** Thẻ mục tiêu: luôn có một việc nên làm tiếp, bấm vào là mở đúng chỗ */
function goalCard(v: ClientView) {
  const g = v.me.goalNow
  if (!g) return ''
  return `<button class="chip goal" data-do="goal"><span class="ic">${ICON.muctieu}</span><span class="grow"><span class="b">${esc(g.text)}</span>${g.why ? `<span class="desc small soft">${g.why}</span>` : ''}<span class="row"><span class="bar grow"><i style="width:${Math.round((g.now / Math.max(1, g.need)) * 100)}%"></i></span><span class="small num">${g.need > 1 ? `${num(g.now)}/${num(g.need)}` : ''}</span></span></span><span class="rw">${ICON.xu}<b class="num">+${num(g.reward)}</b></span></button>`
}
export function eventBar(v: ClientView): string {
  const L = S.live!
  let s = goalCard(v)
  const E = CONFIG.events.defs
  if (L.room.paused) s += '<div class="chip now b">Đang tạm dừng. <span class="desc">Bấm nút ▶ ở thanh trên để chơi tiếp.</span></div>'
  if (v.me.support) s += `<button class="chip now help" data-do="modal" data-k="ungho"><span><b>Bà con ủng hộ</b><span class="desc">: sức hút khách +${pct(CONFIG.support.demand)}, vay lãi ${pct(v.me.support.rate)}</span></span></button>`
  if (v.event) s += `<div class="chip now"><b>${E[v.event.type].name}</b> đến hết ngày ${v.event.endDay}. <span class="desc">${E[v.event.type].desc}</span></div>`
  if (v.forecast) s += `<div class="chip"><b>Ngày mai: ${E[v.forecast.type].name}.</b> <span class="desc">${E[v.forecast.type].desc}</span></div>`
  for (const r of L.landRequests) {
    const l = v.lots[r.lot]!
    const near = touches(v, l)
    const me = r.players.includes(v.you)
    s += `<div class="chip">${r.players.map((p) => badge(v, p, 20)).join(' ')} muốn mua lô ${lotName(l)}, còn ${Math.ceil(r.endsIn)} giây.${near && !me ? `<br><button class="gold" style="margin-top:6px" data-do="act" data-a='{"type":"buyLot","lot":${l.id}}'>Tôi cũng muốn, ${xu(l.price)}</button>` : ''}</div>`
  }
  for (const b of L.buyouts) {
    const l = v.lots[b.lot]!
    const high = Math.max(...b.offers.map((o) => o.price))
    const mine = b.offers.some((o) => o.player === v.you)
    const price = Math.max(b.ask, Math.ceil((high * 1.05) / 10) * 10)
    const join = !mine && touches(v, l) && !v.me.locks.khuDacBiet && !v.me.buyoutWait
    if (mine || join) s += `<div class="chip ${mine ? '' : 'now'}">${b.offers.map((o) => badge(v, o.player, 20)).join(' ')} hỏi mua quán của ${esc(v.players[b.seller]!.name)}, ${xu(high)}, còn ${Math.ceil(b.endsIn)} giây.${join ? `<br><button class="gold" style="margin-top:6px" ${free(v) >= price ? '' : 'disabled'} ${act({ type: 'buyout', lot: b.lot, price })}>Tôi trả ${xu(price)}</button>` : ''}</div>`
  }
  for (const t of L.takeovers) if (t.attacker === v.you) s += `<div class="chip">${badge(v, t.attacker, 20)} ${esc(v.players[t.attacker]!.name)} muốn thâu tóm lô ${lotName(v.lots[t.lot]!)} của ${esc(v.players[t.defender]!.name)}, còn ${Math.ceil(t.endsIn)} giây.</div>`
  const mine = L.auctions.filter((a) => a.participants.includes(v.you))
  if (mine.length && S.auctionMin) s += `<button class="gold" data-do="auctionmin">Mở sàn đấu giá, ${mine.length} lô, còn ${Math.ceil(Math.min(...mine.map((a) => a.endsIn)))} giây</button>`
  const fresh = S.news.filter((n) => n.fresh).length
  if (fresh) s += `<button class="chip news" data-do="modal" data-k="tin">Tin trong phố: ${fresh} tin mới</button>`
  const vote = L.room.vote
  if (vote) {
    const what = vote.kind === 'pause' ? 'tạm dừng' : vote.kind === 'resume' ? 'chơi tiếp' : `chạy tốc độ x${vote.value}`
    const mine = vote.yes.includes(v.you)
    s += `<div class="chip now">${esc(v.players[vote.by]!.name)} đề nghị ${what}. ${vote.yes.length}/${vote.need.length} người đồng ý.${mine ? '' : '<div class="row" style="margin-top:6px"><button class="good" data-do="answer" data-yes="1">Đồng ý</button><button data-do="answer" data-yes="">Không</button></div>'}</div>`
  }
  if (!L.room.solo) {
    const off = v.players.filter((p) => p.substitute && !p.isAI)
    if (off.length) s += `<div class="chip">${off.map((p) => esc(p.name)).join(', ')} mất kết nối, máy đang quản lý thay.</div>`
  }
  return s
}

let lastPrice = 0
let lastAuction = 0
export function auctionBoard(v: ClientView): string {
  const L = S.live!
  const t = L.takeovers.find((x) => x.defender === v.you)
  if (t) {
    const l = v.lots[t.lot]!
    const enough = Math.floor(L.cash) - v.me.committed >= t.fee
    return `<div class="woodboard" role="alertdialog" aria-label="Đề nghị thâu tóm"><h2>${esc(v.players[t.attacker]!.name)} muốn mua đất của bạn!</h2>
      <div>Lô ${lotName(l)}${l.building ? `, có ${l.shop ? `${kindLow(l.shop.kind)} cấp ${l.shop.level}` : CONFIG.buildings[l.building].name.toLowerCase()}` : ''}. Giá trị ${xu(l.value)}.</div>
      <div class="clock" style="margin:10px 0"><i style="width:${(t.endsIn / CONFIG.takeover.defendSeconds) * 100}%"></i></div>
      <div class="soft">Còn ${Math.ceil(t.endsIn)} giây. Không trả lời thì đất sẽ được bán.</div>
      <div class="row wrap" style="margin-top:12px"><button class="main grow" ${enough ? '' : 'disabled'} data-do="act" data-a='{"type":"defend","takeover":${t.id},"keep":true}'>Giữ đất, trả ${xu(t.fee)}</button><button class="gold grow" data-do="act" data-a='{"type":"defend","takeover":${t.id},"keep":false}'>Bán, nhận ${xu(t.price)}</button></div></div>`
  }
  const all = L.auctions.filter((x) => x.participants.includes(v.you))
  if (!all.length || S.auctionMin) return ''
  const a = all.find((x) => x.id === S.auction) ?? all[0]!
  const hit = a.id === lastAuction && a.price !== lastPrice
  lastPrice = a.price
  lastAuction = a.id
  return board(v, a, all, hit)
}
const from = (v: ClientView, a: AuctionView) => {
  const l = v.lots[a.lot]!
  return a.source === 'bankrupt' ? `Đất của người phá sản${l.building ? `, có ${l.shop ? kindLow(l.shop.kind) : CONFIG.buildings[l.building].name.toLowerCase()}` : ''}. ` : a.source === 'buyout' ? `Tranh mua quán của ${l.owner === null ? 'chủ cũ' : esc(v.players[l.owner]!.name)}${l.shop ? `, ${kindLow(l.shop.kind)} cấp ${l.shop.level}` : ''}, giữ nguyên đồ đạc và nhân viên. ` : a.source === 'special' ? 'Phiên định kỳ của thành phố. ' : a.source === 'bank' ? `Ngân hàng bán để thu nợ của ${l.owner === null ? 'chủ cũ' : esc(v.players[l.owner]!.name)}${l.building ? `, có ${l.shop ? kindLow(l.shop.kind) : CONFIG.buildings[l.building].name.toLowerCase()}` : ''}. ` : ''
}
function board(v: ClientView, a: AuctionView, all: AuctionView[], hit: boolean) {
  const l = v.lots[a.lot]!
  const lead = a.leader === v.you
  // tiền đang giữ chỗ cho các lô mình dẫn đầu ở phiên khác
  const held = all.reduce((n, x) => n + (x.leader === v.you && x.id !== a.id ? x.price : 0), 0)
  const cash = Math.floor(S.live!.cash) - v.me.committed + (lead ? a.price : 0)
  const jump = Math.ceil((a.price * 1.25) / 10) * 10
  const list = all.length < 2 ? '' : `<div class="lots">${all.map((x) => `<button class="${x.id === a.id ? 'on' : ''}" data-do="pickauction" data-id="${x.id}"><span>${lotName(v.lots[x.lot]!)}</span><b>${num(x.price)}</b><span class="small">${x.leader === v.you ? 'bạn dẫn' : x.leader === null ? 'chưa ai' : esc(v.players[x.leader]!.name)}, ${Math.ceil(x.endsIn)} giây</span></button>`).join('')}</div>`
  return `<div class="woodboard auction ${list ? 'many' : ''}" role="dialog" aria-label="Đấu giá">${list}<div class="deal"><div class="row top" style="align-items:flex-start"><div class="gavel ${hit && !S.settings.still ? 'hit' : ''}">${ICON.bua}</div><div class="grow"><h2>Lô ${lotName(l)}</h2></div><button class="ghost" style="color:inherit" data-do="auctionmin" aria-label="Thu nhỏ sàn đấu giá">✕</button></div>
    <div class="about"><div class="soft">${from(v, a)}Giá khởi điểm ${xu(a.startPrice)}.</div><div><b>Diện tích</b> ${sizeText(l).toLowerCase()}.</div>${lockWarning(v, l)}</div>
    <div class="bidbox"><div class="row sp"><div class="price">${xu(a.price)}</div><div class="right">${a.leader === null ? 'Chưa ai trả giá' : `${badge(v, a.leader)} ${lead ? '<b>Bạn đang dẫn đầu</b>' : esc(v.players[a.leader]!.name)}`}</div></div>
    <div class="clock"><i style="width:${(a.endsIn / CONFIG.auction.seconds) * 100}%"></i></div>
    <div class="soft">Còn ${Math.ceil(a.endsIn)} giây. Bạn có ${xu(cash)}${held ? `, đã trừ ${xu(held)} giữ chỗ cho lô khác` : ''}.</div>
    <div class="pay"><div class="row bids">
      <button class="main grow" ${lead || cash < a.minNext ? 'disabled' : ''} ${act({ type: 'bid', auction: a.id, amount: a.minNext })}>Trả ${xu(a.minNext)}</button>
      <button class="gold grow" ${lead || cash < jump || jump < a.minNext ? 'disabled' : ''} ${act({ type: 'bid', auction: a.id, amount: jump })}>Trả ${xu(jump)}</button></div>
    <div class="row"><label class="grow" for="maxbid">Tự trả giá đến mức${a.myMax !== null ? ` <b>(đang đặt ${num(a.myMax)}, nhập 0 để bỏ)</b>` : ''}</label><input id="maxbid" type="number" inputmode="numeric" step="100" min="${a.minNext}" data-do="maxbid" value="${esc(S.maxBid)}" placeholder="${a.minNext}"/><button data-do="setmax" data-id="${a.id}" ${cash < a.minNext && a.myMax === null ? 'disabled' : ''}>Đặt</button></div></div></div></div></div>`
}

export function modals(v: ClientView): string {
  const L = S.live!
  if (S.modal === 'tin') return newsModal()
  if (S.modal === 'ungho' && v.me.support) return supportModal(v)
  if (S.modal === 'caidat' || S.modal === 'huongdan' || S.modal === 'thoat') return settingsModal(!L.room.solo)
  if (L.status === 'timeUp') {
    const yes = L.room.extend.includes(v.you)
    const last = v.milestones[v.milestones.length - 1]
    return `<div class="veil"><div class="modal"><h2>Hết giờ rồi! Đã chơi ${v.totalDays} ngày</h2>${last ? rankTable(v, last.ranking) : ''}
      <div>Kết quả tại mốc này đã được ghi lại. Bạn muốn dừng ở đây hay chơi thêm ${CONFIG.time.extendHours} giờ (${CONFIG.time.daysPerHour} ngày)?</div>
      ${L.room.solo ? '' : `<div class="soft">Mọi người phải cùng đồng ý gia hạn. Đã đồng ý: ${L.room.extend.length}/${L.room.connected.length}.</div>`}
      <div class="row wrap"><button class="good grow" ${yes ? 'disabled' : ''} data-do="extend" data-yes="1">${yes ? 'Đang chờ người khác' : 'Gia hạn thêm 1 giờ'}</button><button class="main grow" data-do="extend" data-yes="">Kết thúc ván</button></div></div></div>`
  }
  if (L.status === 'ended' && !S.endClosed) {
    const win = v.winner === v.you
    const why = { time: 'Hết thời gian, người nhiều tài sản nhất thắng.', land: `Đã chiếm ${v.lotsToWin} lô đất của thành phố!`, lastStanding: 'Các đối thủ đều đã phá sản.', bankrupt: 'Bạn đã phá sản.' }[v.endReason ?? 'time']
    return `<div class="veil"><div class="modal wide"><h2>${win ? 'Chúc mừng, bạn thắng rồi!' : v.winner === null ? 'Ván chơi kết thúc' : `${esc(v.players[v.winner]!.name)} chiến thắng`}</h2><div>${why}</div>${rankTable(v)}
      ${v.milestones.length > 1 || (v.milestones[0] && v.milestones[0].day !== v.day) ? `<h3>Kết quả tại các mốc</h3>${v.milestones.map((m) => `<div>Ngày ${m.day} (${daysToHours(m.day)} giờ): ${badge(v, m.ranking[0]!.player, 20)} <b>${esc(v.players[m.ranking[0]!.player]!.name)}</b> dẫn đầu với ${xu(m.ranking[0]!.assets)}</div>`).join('')}` : ''}
      <div class="row"><button class="good grow" data-do="exit">Về màn hình chính</button><button data-do="endclose">Xem lại thành phố</button></div></div></div>`
  }
  return ''
}

/** Giải thích đang được giúp gì và khi nào hết; chỉ người được giúp mở được */
function supportModal(v: ClientView) {
  const C = CONFIG.support
  return `<div class="veil"><div class="modal"><div class="row sp"><h2>Bà con ủng hộ</h2><button class="ghost" data-do="modal" data-k="" aria-label="Đóng">✕</button></div>
    <div>Phố mình thương quán bạn, rủ nhau ghé ăn và ngân hàng cũng góp một tay.</div>
    <div class="box col"><div class="b">Bạn đang được</div><div>Mọi quán của bạn thu hút khách hơn ${pct(C.demand)}.</div><div>${C.loanRate ? `Mọi khoản vay ngân hàng, cũ và mới, chỉ tính lãi tối đa ${pct(C.loanRate)} mỗi tháng.` : 'Mọi khoản vay ngân hàng, cũ và mới, không tính lãi.'}</div><div>${v.me.locks.moRong ? `Vay ưu đãi tới ${xu(v.me.support!.limit)}, không cần thế chấp, khi Ngân hàng mở. ${lockText(v, 'moRong')}.</div>` : `Vay ưu đãi tới ${xu(v.me.support!.limit)}, không cần thế chấp${v.me.support!.debt ? `, còn vay thêm được ${xu(v.me.support!.left)}` : ''}.</div><button data-do="nav" data-k="nganhang">Mở Ngân hàng</button>`}</div>
    <div class="box col"><div class="b">Khi nào hết</div><div>${v.totalDays && v.me.support!.until > v.totalDays ? 'Bà con sẽ ủng hộ tới hết ván.' : `Đầu ngày ${v.me.support!.until} bà con xem lại. Khi bạn đã vượt lên, hoặc tài sản đạt ${pct(C.offFrom)} mức trung bình của các đối thủ chính khác, thì đợt này khép lại.`} Hết đợt, khoản vay còn nợ về lãi thường, không tính bù những ngày đã được bớt và không phải trả gốc ngay.</div></div>
    <div class="small soft">Chỉ mình bạn thấy điều này.</div><button class="good" data-do="modal" data-k="">Cảm ơn bà con</button></div></div>`
}

function newsModal() {
  const days = [...new Set(S.news.map((n) => n.day))].sort((a, b) => b - a)
  return `<div class="veil"><div class="modal"><div class="row sp"><h2>Tin trong phố</h2><button class="ghost" data-do="modal" data-k="" aria-label="Đóng">✕</button></div>${days.length ? days.map((d) => `<div class="b">Ngày ${d}</div>${S.news.filter((n) => n.day === d).reverse().map((n) => `<div class="line small">${esc(n.text)}</div>`).join('')}`).join('') : '<div class="soft">Chưa có tin nào.</div>'}</div></div>`
}
export function settingsModal(online: boolean) {
  if (S.modal === 'huongdan') return guideModal()
  const s = S.settings
  if (S.modal === 'thoat')
    return `<div class="veil"><div class="modal"><h2>Thoát ván chơi?</h2><div>Ván đã được lưu tự động. ${online ? 'Trong lúc bạn vắng mặt, máy sẽ quản lý thay. Bạn vào lại bằng mục Chơi tiếp hoặc mã phòng.' : 'Bạn chơi tiếp lúc khác ở mục Chơi tiếp.'}</div><div class="row"><button class="main grow" data-do="exit">Thoát</button><button class="grow" data-do="modal" data-k="">Ở lại</button></div></div></div>`
  const range = (k: 'music' | 'sfx', t: string) => `<label class="row sp"><span style="width:130px">${t}</span><input class="grow" type="range" name="${k}" min="0" max="1" step="0.05" value="${s[k]}" data-do="volume" data-k="${k}" aria-label="${t}"/><span class="num" style="width:48px;text-align:right">${pct(s[k])}</span></label>`
  const check = (k: string, t: string, on: boolean) => `<label class="check"><input type="checkbox" name="${k}" data-do="setting" data-k="${k}" ${on ? 'checked' : ''}/> ${t}</label>`
  return `<div class="veil"><div class="modal"><div class="row sp"><h2>Cài đặt</h2><button class="ghost" data-do="modal" data-k="" aria-label="Đóng">✕</button></div>
    ${range('music', 'Nhạc nền')}${range('sfx', 'Tiếng động')}${check('muted', 'Tắt mọi âm thanh', s.muted)}${check('still', 'Giảm chuyển động', s.still)}${check('tags', 'Hiện nhãn độ hiếm và vòng sáng của nhân viên', s.tags)}${check('autoReport', 'Tự mở báo cáo khi đóng cửa', s.autoReport)}
    <div class="col"><span>Đồ họa${s.quality === 'auto' ? ` <span class="small soft">(đang chạy mức ${QUALITY_NAMES[S.quality]})</span>` : ''}</span><div class="tabs">${(['auto', 'thap', 'vua', 'cao'] as const).map((k) => `<button class="${s.quality === k ? 'on' : ''}" data-do="quality" data-k="${k}" aria-pressed="${s.quality === k}">${k === 'auto' ? 'Tự động' : QUALITY_NAMES[k]}</button>`).join('')}</div><div class="small soft">Máy yếu nên để Thấp: bớt người, xe và bóng đổ. Tự động sẽ hạ mức khi máy chạy chậm.</div></div>
    ${S.screen === 'game' && S.live && !S.live.room.solo ? `<div class="box">Mã phòng: <b class="t" style="font-size:22px;letter-spacing:3px">${S.live.room.code}</b></div>` : ''}
    <div class="row wrap"><button class="gold grow" data-do="modal" data-k="huongdan">Cách chơi</button>${S.screen === 'game' ? '<button class="grow" data-do="tutorial">Xem lại hướng dẫn</button><button class="main grow" data-do="modal" data-k="thoat">Thoát ván</button>' : ''}</div></div></div>`
}

function guideModal() {
  const li = (t: string, d: string) => `<div><b>${t}</b><br>${d}</div>`
  return `<div class="veil"><div class="modal wide"><div class="row sp"><h2>Cách chơi</h2><button class="ghost" data-do="modal" data-k="" aria-label="Đóng">✕</button></div>
    ${li('Bạn là ông bà chủ, không phải phục vụ.', 'Nhân viên tự nấu, bưng, dọn, thu tiền. Bạn quyết định thuê ai, trả lương bao nhiêu, bán món gì, giá nào, xây gì và mua đất ở đâu.')}
    ${li('Mỗi ngày có hai phần.', 'Mở cửa 2 phút: khách vào ăn, bạn theo dõi, tuyển người, đổi giá, lên kế hoạch. Đóng cửa 1 phút: xem báo cáo, mua đất, đấu giá, xây dựng, đào tạo.')}
    ${li('Món ăn.', 'Mỗi nhà hàng theo một hướng ẩm thực với 100 món, học dần bằng xu. Món đã học dùng chung cho mọi quán cùng hướng. Món trung lưu mở từ cấp 8, món sang trọng mở khi quán được công nhận.')}
    ${li('Cấp quán và Sao Bếp Vàng.', 'Phục vụ khách thì quán lên cấp, tối đa cấp 20. Đủ cấp 15 và danh tiếng 4,0 thì nhờ nhân viên tiếp thị hẹn ngày cho nhà phê bình tới chấm. Sau đó lên cấp 20 và có đủ xu thì lên Sao Bếp Vàng, tối đa 10 sao.')}
    ${li('Nhân viên và đập thẻ.', 'Bậc từ C, B, A, S, SS, SSS đến SSS+. Mỗi bậc có 5 sao, lên sao bằng xu. Đủ 5 sao thì đập thẻ để lên bậc: thất bại chỉ mất xu và lần sau tỉ lệ cao hơn. Nâng cấp xong thì lương hợp lý cũng tăng.')}
    ${li('Nhân viên tiếp thị.', `Mở ở cấp 5, làm cho cả chuỗi, cứ ${CONFIG.marketing.perShops} quán được một người. Vào Nhà hàng, mục Tiếp thị để chọn quán và ngày: đón nhà phê bình (hôm đó cả quán làm nhanh hơn, khách vui hơn), quảng bá để kéo khách, hoặc chăm danh tiếng. Quán đang kín bàn thì đừng quảng bá, khách tới thêm cũng không có chỗ.`)}
    ${li('Quản lý.', `Quán có quản lý thì vào Nhà hàng, mục Chính sách, tích Giao cho quản lý. Mỗi tối họ tìm chỗ nghẽn, tuyển người đáng tiền nhất, để dành ${CONFIG.hiring.fundDays} ngày lương và ghi lý do vào sổ. Họ chỉ gợi ý đổi người, còn cho ai nghỉ là do bạn.`)}
    ${li('Cửa hàng và sắp xếp.', 'Mua bộ bàn ghế và bếp để đón được nhiều khách hơn, rồi nâng cấp tại chỗ cho đẹp hơn. Xếp dày thì có thêm bàn, thoáng đẹp thì khách chi nhiều hơn: bấm Sắp xếp để xem kiểu nào hợp khu của bạn, hoặc tự kéo đồ đến chỗ mình thích. Đồ trang trí làm khách trả thêm tới 8%: mỗi món ghi sẵn lời thêm bao nhiêu xu mỗi ngày.')}
    ${li('Xây thêm tầng.', 'Phòng rộng hết mức của lô thì xây lên tầng, làm lúc đóng cửa. Bếp, quầy và tủ lạnh ở tầng 1, các tầng trên bày bàn và đồ trang trí, mỗi tầng một kiểu xếp. Trước khi xây, xem bàn kín bao nhiêu phần trăm thời gian: quán vắng thì xây thêm chỉ tốn phí.')}
    ${li('Mở dần theo cấp.', 'Cửa hàng, bản đồ, nâng sao, mở thêm quán, khu đặc biệt và thâu tóm mở lần lượt khi nhà hàng đầu tiên lên cấp. Máy cũng theo đúng mốc đó. Muốn có đủ ngay thì chọn Mở hết từ đầu lúc tạo ván.')}
    ${li('Mục tiêu.', 'Thẻ ở góc trên bên trái luôn chỉ một việc đáng làm nhất lúc này. Bấm vào để mở đúng chỗ, làm xong có thưởng xu.')}
    ${li('Cấp nhà đầu tư và kim cương.', 'Phục vụ khách, mở quán, học món, nâng nhân viên đều cho điểm. Lên cấp thì nhận kim cương. Kim cương chỉ mua đồ làm đẹp, không đổi được ra xu. Món trang trí bằng kim cương cũng chỉ ngang món mua bằng xu.')}
    ${li('Khách quen.', 'Có 24 vị khách có tên và món ruột riêng. Phục vụ tốt nhiều lần thì họ ghé thường hơn, rủ bạn, kể chuyện và tặng quà kỷ niệm. Xem sổ khách quen ở nút cấp trên thanh trên cùng.')}
    ${li('Đọc điểm nghẽn.', 'Báo cáo cho biết khách bỏ về vì bếp, bàn, dọn bàn hay phục vụ. Sửa đúng chỗ đó trước.')}
    ${li('Đất đai.', `Ngoại ô và khu phố: mua lô kề với đất mình, nhiều người cùng muốn thì đấu giá. Trung tâm, khu hành chính, khu nhà giàu: chỉ bán qua phiên đấu giá ${CONFIG.auction.everyDays} ngày một lần, ai cũng dự được, nhưng phải đủ điều kiện mới xây được. Lô lớn cho phòng rộng sớm nhưng chỉ xây 2 tầng, lô vừa 3 tầng, lô nhỏ phòng hẹp mà lên được 4 tầng. Muốn lô của đối thủ thì đề nghị thâu tóm với giá gấp đôi; mỗi chủ đất chỉ nhận một đề nghị mỗi ${CONFIG.takeover.targetDays} ngày.`)}
    ${li('Nhà đầu tư nhỏ.', `Họ có tối đa ${CONFIG.small.maxShops} quán và không tranh ngôi đầu. Quán của họ kề đất bạn thì hỏi mua lại được, mỗi ${CONFIG.small.cooldownDays} ngày một quán, giữ nguyên cấp, đồ đạc và nhân viên. Quán đang khó khăn thì đòi giá mềm hơn.`)}
    ${li('Mỗi khu một kiểu khách.', 'Khu sinh viên đông mà ít tiền, khu nhà giàu vắng mà tiêu nhiều. Mở Bản đồ, bấm các lớp Mật độ, Thu nhập, Giá đất để so từng lô. Tin quy hoạch báo trước chỗ sắp đông lên hoặc vắng đi, nhưng dự án có thể bị hủy.')}
    ${li('Khách đi nhiều quán.', `Khách ăn xong còn đói và còn tiền thì đi tiếp, nhiều nhất ${CONFIG.trip.maxStops} quán. Mở quán món phụ gần quán chính để giữ khách trong chuỗi của mình.`)}
    ${li('Ngân hàng.', `Thế chấp đất để vay, vay nhiều thì lãi thấp. Lãi trừ mỗi ${CONFIG.bank.monthDays} ngày. Thiếu tiền lãi quá ${CONFIG.bank.graceDays} ngày thì ngân hàng bán đấu giá đất của bạn.`)}
    ${li('Xem quán và bản đồ.', 'Cuộn hoặc chụm hai ngón để phóng to. Kéo để xoay; đã phóng to thì kéo để dời khung nhìn, còn xoay bằng chuột phải hoặc hai nút xoay ở góc màn hình.')}
    ${CONFIG.support.on ? li('Bà con ủng hộ.', `Ở ván dài hơn ${CONFIG.support.overDays / CONFIG.time.daysPerHour} giờ, đối thủ chính đứng cuối và bị bỏ xa được phố giúp nhẹ: quán thu hút khách hơn ${pct(CONFIG.support.demand)}, khoản vay ngân hàng ${CONFIG.support.loanRate ? `lãi tối đa ${pct(CONFIG.support.loanRate)} mỗi tháng` : 'không tính lãi'} và có thêm phần vay ưu đãi không cần thế chấp, cho tới khi đuổi kịp. Người và máy theo cùng một luật; ai đang được giúp thì chỉ người đó biết.`) : ''}
    ${li('Thắng thua.', `Hết giờ, ai có tổng tài sản cao nhất thì thắng. Chiếm ${S.view ? `${S.view.lotsToWin} lô` : `${pct(landShare(4))} số lô (ít hơn khi có 5, 6 đối thủ)`} là thắng ngay. Số dư âm ${CONFIG.bankruptcy.days} ngày liên tiếp là phá sản.`)}
    <button class="good" data-do="modal" data-k="">Đã hiểu</button></div></div>`
}
