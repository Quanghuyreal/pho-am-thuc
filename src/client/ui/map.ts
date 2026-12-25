import { CONFIG, ZONE_NAMES } from '../../shared/config.ts'
import { CUISINES, isSnack, SCALE_NAMES, SNACKS } from '../../shared/data/dishes.ts'
import { dec, num, pct, xu } from '../../shared/format.ts'
import type { BuildingType, ShopKind } from '../../shared/types.ts'
import type { ClientView, LotView } from '../../shared/view.ts'
import { S } from '../state.ts'
import { lotAdvice } from '../../shared/rules/estimate.ts'
import { peakHour, takeawayIncome } from '../../shared/rules/city.ts'
import { LAYER_IDS, LAYERS, layerRange } from './layers.ts'
import { SMALL } from '../../shared/data/small.ts'
import { shot } from '../three/thumbs.ts'
import { act, lockBox, lockText, nameTag, badge, can, confirmBtn, free, head, kindLow, kindName, lotName, medals, plansBox, rank, sizeName, sizeText } from './bits.ts'
import { esc } from './html.ts'
import { ICON } from './icons.ts'

const N = CONFIG.land.size
export const touches = (v: ClientView, l: LotView) => [l.x > 0 && l.id - 1, l.x < N - 1 && l.id + 1, l.y > 0 && l.id - N, l.y < N - 1 && l.id + N].some((n) => n !== false && v.lots[n]!.owner === v.you)

/** Lô trống kề đất mình, mua thẳng được mà không phải qua phiên định kỳ; rẻ trước */
export const nearLots = (v: ClientView) => v.lots.filter((l) => l.owner === null && !CONFIG.zones[l.zone].special && touches(v, l) && !v.auctions.some((a) => a.lot === l.id)).sort((a, b) => a.price - b.price || a.id - b.id)
/** Danh sách gọn để chọn lô bằng bàn phím hoặc khi khó chạm trúng trên bản đồ */
function nearBox(v: ClientView) {
  const list = nearLots(v)
  if (!list.length || v.me.locks.banDo) return ''
  return `<details class="box near"><summary>Lô trống kề đất của bạn (${list.length})</summary><div class="list">${list.map((l) => `<button class="ghost ${S.lot === l.id ? 'on' : ''}" data-do="gotolot" data-id="${l.id}" aria-pressed="${S.lot === l.id}"><span class="grow">${lotName(l)}, ${sizeName(l).toLowerCase()}${v.me.plans.some((p) => p.kind === 'land' && p.lot === l.id) ? '<br><span class="small soft">đã lên kế hoạch mua</span>' : ''}</span><b class="num">${xu(l.price)}</b></button>`).join('')}</div></details>`
}

/** Lời nhắc bắt buộc trước khi đấu giá khu đặc biệt */
export const lockWarning = (v: ClientView, l: LotView) => {
  const why = v.me.zoneLock[l.zone]
  return why ? `<div class="warn small"><b>Chưa xây được ngay.</b> ${why} Mua bây giờ thì chỉ giữ đất và vẫn đóng thuế mỗi ngày.</div>` : ''
}

function calendar(v: ClientView): string {
  if (v.me.locks.khuDacBiet) return lockBox(v, 'khuDacBiet')
  const s = v.schedule
  const left = s.day - v.day
  const days = [0, 1, 2].map((k) => s.day + k * CONFIG.auction.everyDays).filter((d) => !v.totalDays || d <= v.totalDays)
  if (!days.length) return ''
  return `<div class="box col"><h3>Lịch đấu giá khu đặc biệt</h3>
    <div class="row wrap">${days.map((d, i) => `<span class="tag ${i ? '' : 'hot'}">Ngày ${d}${i ? '' : left <= 0 ? ', tối nay' : `, còn ${left} ngày`}</span>`).join('')}</div>
    ${s.lots?.length === 0 ? '<div>Phiên này không còn lô nào để bán.</div>' : s.lots ? `<div>Các lô lên sàn lúc đóng cửa ngày ${s.day}:</div>${s.lots.map((id) => { const l = v.lots[id]!; return `<div class="row sp"><button class="grow" data-do="lot" data-id="${id}">${lotName(l)}, ${sizeName(l).toLowerCase()}, từ ${xu(l.price)}</button></div>${v.me.zoneLock[l.zone] ? `<div class="small minus">${v.me.zoneLock[l.zone]}</div>` : ''}` }).join('')}` : `<div class="small soft">Danh sách lô được báo trước ${CONFIG.auction.noticeDays} ngày.</div>`}
    <div class="small soft">Trung tâm, khu hành chính, khu nhà giàu chỉ mua được qua phiên này. Ai cũng tham gia được, không cần đất kề bên.</div></div>`
}

/** Nút chọn lớp dữ liệu; thang màu luôn kèm số ở hai đầu và ở giữa */
function layerBox(v: ClientView) {
  const id = S.layer
  const btn = (k: string, t: string, on: boolean) => `<button class="${on ? 'on' : ''}" data-do="layer" data-k="${k}" aria-pressed="${on}">${t}</button>`
  let scale = ''
  if (id) {
    const L = LAYERS[id]
    const { lo, hi } = layerRange(v, id)
    scale = `<div class="small soft">${L.hint}.</div><div class="scale" style="background:linear-gradient(90deg, ${L.ramp.join(', ')})"></div><div class="row sp num"><span>${L.text(lo)}</span><span>${L.text((lo + hi) / 2)}</span><span>${L.text(hi)}</span></div>`
  }
  return `<div class="box col"><div class="b">Lớp dữ liệu</div><div class="opts">${btn('', 'Phố xá', !id)}${LAYER_IDS.map((k) => btn(k, LAYERS[k].name, id === k)).join('')}</div>${scale}</div>`
}
let memo: { v: ClientView; lot: number; html: string } | null = null
/** Lời khuyên cho lô chưa có quán: khoảng lãi, món hợp, đối thủ. Tính hơi nặng nên nhớ lại theo từng gói dữ liệu. */
function advice(v: ClientView, l: LotView) {
  if (memo?.v === v && memo.lot === l.id) return memo.html
  const a = lotAdvice(v, l)
  const [h0, h1] = peakHour(l.zone)
  const cheap = isSnack(a.plan.shop)
  const html = `<div class="kv">
    <span>Mật độ</span><span>${num(Math.round(l.density))} nhóm/ngày</span>
    <span>Thu nhập</span><span>${num(Math.round(l.income))}/100</span>
    <span>Giờ cao điểm</span><span>${h0} đến ${h1} giờ</span>
    <span>Quy mô món hợp</span><span>${SCALE_NAMES[a.scale].toLowerCase()}</span>
    <span>Xu hướng giá đất</span><span>${Math.abs(l.trend) < 0.01 ? 'đứng yên' : `${l.trend > 0 ? 'còn tăng' : 'còn giảm'} ${pct(Math.abs(l.trend))}`}</span>
    <span>Quán khác trong 3 lô</span><span>${a.rivals.length ? a.rivals.length : 'chưa có'}</span></div>
    ${a.rivals.length ? `<div class="small soft">${a.rivals.slice(0, 3).map((r) => esc(r.shop!.name)).join(', ')}${a.rivals.length > 3 ? ` và ${a.rivals.length - 3} quán khác` : ''}</div>` : ''}
    ${l.shop ? '' : `<div class="tip small">${a.high > 0 ? `<b>Lãi ước tính ${num(a.low)} đến ${num(a.high)} xu mỗi ngày</b> khi quán đã đứng vững, hợp nhất là ${kindLow(a.plan.shop)}${cheap ? '' : ` bán món ${SCALE_NAMES[a.plan.scale].toLowerCase()}`}. Hoàn vốn cả đất lẫn quán chừng ${Math.max(1, Math.round(a.payback * 0.85))} đến ${Math.round(a.payback * 1.6)} ngày.` : 'Mở quán ở đây lúc này khó có lãi.'}</div>`}`
  memo = { v, lot: l.id, html }
  return html
}
function news(v: ClientView) {
  const list = v.projects.filter((p) => p.status !== 'huy' && (p.status !== 'xong' || p.doneDay >= v.day - 3))
  if (!list.length) return ''
  return `<div class="box col"><h3>Tin quy hoạch</h3>${list.map((p) => {
    const D = CONFIG.projects.defs[p.type]
    const l = v.lots[p.lot]!
    const when = p.status === 'tin' ? `Khả năng thành ${p.chance}%, khởi công ngày ${p.startDay}` : p.status === 'dangLam' ? `Đang làm, xong ngày ${p.doneDay}` : `Vừa xong ngày ${p.doneDay}`
    return `<div class="line"><button class="ghost link b" data-do="gotolot" data-id="${p.lot}">${D.name}, ${lotName(l)}</button><div class="small">${when}.</div><div class="small soft">${D.desc}</div></div>`
  }).join('')}</div>`
}

export function mapPanel(v: ClientView): string {
  const l = S.lot === null ? null : v.lots[S.lot]!
  const legend = `<div class="box"><table class="t2"><tr><th>Đối thủ chính</th><th>Sao</th><th>Quán</th><th>Lô</th></tr>${v.players
    .filter((p) => !p.small)
    .map((p) => `<tr><td>${badge(v, p.id)} ${nameTag(v, p.id)}${p.id === v.you ? ' (bạn)' : ''}${p.bankrupt ? ' <span class="minus">phá sản</span>' : ''}<div class="small soft">Danh tiếng ${dec(p.reputation)}${p.personality ? `. ${CONFIG.ai.personalities[p.personality].name}` : p.substitute ? '. Máy đang quản lý thay' : ''}</div></td><td>${p.stars}</td><td>${p.branches}</td><td>${p.lots}</td></tr>`)
    .join('')}</table><div class="small soft" style="margin-top:6px">Sao là tổng Sao Bếp Vàng. Chiếm ${v.lotsToWin} lô là thắng ngay${v.totalDays ? '' : ' (không áp dụng ở chế độ Vô tận)'}.</div></div>${smallBox(v)}`
  return `${head('Bản đồ')}<div class="body"><div class="row"><button class="grow" data-do="mapview" data-k="nha">Về quán tôi</button><button class="grow" data-do="mapview" data-k="all">Cả thành phố</button></div>${layerBox(v)}${nearBox(v)}${l ? lotBox(v, l) : '<div class="tip">Chạm vào một lô đất để xem. Viền xanh lá là lô bạn mua được, biểu tượng búa là lô sắp hoặc đang đấu giá. Kéo để xoay, phóng to rồi thì kéo để di chuyển. Cuộn chuột hoặc chụm hai ngón để phóng to.</div>'}${news(v)}${plansBox(v)}${calendar(v)}${legend}</div>`
}

const MOOD = { lai: 'đang có lãi', thuong: 'bình thường', kho: 'đang khó khăn' } as const
/** Mục riêng cho nhà đầu tư nhỏ, không lẫn vào bảng đối thủ chính */
function smallBox(v: ClientView) {
  const list = v.players.filter((p) => p.small && !p.bankrupt)
  if (!list.length) return ''
  return `<div class="box"><div class="b">Nhà đầu tư nhỏ</div><div class="small soft">Không tranh ngôi đầu. Bấm để xem quán, kề đất bạn thì hỏi mua lại được.</div><table class="t2">${list
    .map((p) => {
      const l = v.lots.find((x) => x.owner === p.id && x.shop) ?? v.lots.find((x) => x.owner === p.id)
      return `<tr><td><button class="ghost link b" data-do="gotolot" data-id="${l?.id ?? 0}">${esc(p.name)}</button><div class="small soft">${SMALL[p.small!]!.skill}, ${MOOD[p.mood ?? 'thuong']}</div></td><td>${p.branches} quán</td></tr>`
    })
    .join('')}</table></div>`
}
/** Quán của nhà đầu tư nhỏ: giới thiệu chủ quán và nút hỏi mua */
function buyoutBox(v: ClientView, l: LotView, near: boolean) {
  const p = v.players[l.owner!]!
  const x = SMALL[p.small!]!
  const deal = v.buyouts.find((b) => b.lot === l.id)
  const high = deal ? Math.max(...deal.offers.map((o) => o.price)) : 0
  const price = deal ? Math.max(deal.ask, Math.ceil((high * 1.05) / 10) * 10) : l.ask!
  const why = v.me.locks.khuDacBiet ? `${lockText(v, 'khuDacBiet')}.` : !near ? 'Phải có đất kề bên mới hỏi mua được.' : v.auctions.some((a) => a.lot === l.id) ? 'Lô này đang được đấu giá.' : v.me.buyoutWait > 0 ? `Vừa mua lại một quán, chờ ${v.me.buyoutWait} ngày nữa.` : deal?.offers.some((o) => o.player === v.you) ? `Đã trả giá, chờ ${Math.ceil(deal.endsIn)} giây xem có ai tranh không.` : v.phase === 'open' ? 'Chờ đóng cửa rồi hỏi mua.' : free(v) < price ? `Cần ${xu(price)}.` : ''
  return `<div class="tip"><div class="row" style="align-items:flex-start">${shot(`nguoi:binhDan:${x.look % 40}:${p.mood === 'kho' ? 'met' : 'vui'}`, 64, x.name)}<div class="grow"><b>${esc(x.name)}</b>, ${x.skill.toLowerCase()}<div class="small">“${x.intro}”</div><div class="small">Quán ${MOOD[p.mood ?? 'thuong']}.</div></div></div>
    <div style="margin:8px 0 4px">${l.shop ? 'Đòi' : 'Đòi cho lô đất'} <b>${xu(l.ask!)}</b>, giá trị thật ${xu(l.value)}. ${l.shop ? 'Mua về giữ nguyên cấp, đồ đạc và nhân viên.' : ''}</div>
    ${why ? `<div class="small b">${why}</div>` : confirmBtn('mualai' + l.id, { type: 'buyout', lot: l.id, price }, `Hỏi mua lại, ${xu(price)}`, `Trả ${xu(price)}?`, false, 'main')}</div>`
}

function lotBox(v: ClientView, l: LotView) {
  const own = l.owner === v.you
  const near = touches(v, l)
  const Z = CONFIG.zones[l.zone]
  let out = ''
  const planned = v.me.plans.some((p) => p.kind === 'land' && p.lot === l.id)
  if (l.owner === null) {
    const wait = v.landRequests.find((r) => r.lot === l.id)
    if (v.auctions.some((a) => a.lot === l.id)) out = '<div class="warn">Lô này đang được đấu giá.</div>'
    else if (Z.special) out = `<div class="tip">${v.schedule.lots?.includes(l.id) ? `Lên sàn đấu giá lúc đóng cửa ngày ${v.schedule.day}, giá khởi điểm ${xu(l.price)}.` : `${Z.name} chỉ bán qua đấu giá, ${CONFIG.auction.everyDays} ngày một phiên. Phiên tới: ngày ${v.schedule.day}.`}</div>${lockWarning(v, l)}`
    else if (planned) out = '<div class="tip">Đã có trong kế hoạch mua khi đóng cửa.</div>'
    else if (!near) out = '<div class="soft">Chỉ mua được lô kề với đất của bạn.</div>'
    else if (wait?.players.includes(v.you)) out = '<div class="tip">Bạn đã đăng ký, đang chờ xem có ai cùng muốn không.</div>'
    else out = `<button class="good" ${can(v, l.price) ? '' : 'disabled'} ${act({ type: 'buyLot', lot: l.id })}>${v.phase === 'open' ? 'Lên kế hoạch mua' : 'Mua lô này'}, ${xu(l.price)}</button>${can(v, l.price) ? '' : `<div class="small minus">Còn thiếu ${xu(l.price - free(v))}.</div>`}`
  }
  if ((own && !l.building) || (planned && l.owner === null)) out += buildList(v, l)
  if (own && l.building) {
    if (l.shop) out += `<button class="gold" data-do="visit" data-id="${l.branchId}">Vào xem quán</button>`
    if (!l.start) out += confirmBtn('pha' + l.id, { type: 'demolish', lot: l.id }, l.shop ? 'Đóng cửa và dỡ quán' : 'Phá công trình', 'Chắc chắn phá?', v.phase === 'open')
  }
  if (own && !l.start && !l.shop) out += confirmBtn('ban' + l.id, { type: 'sellLot', lot: l.id }, `Bán lại cho thành phố (${pct(CONFIG.land.sellBack)} giá đất)`, 'Chắc chắn bán?', v.phase === 'open')
  if (l.owner !== null && !own) {
    if (l.branchId !== null) out += `<button class="gold" data-do="visit" data-id="${l.branchId}">Ghé thăm quán này</button>`
    const q = v.players[l.owner]!
    if (l.ask !== null) out += buyoutBox(v, l, near)
    const price = l.value * CONFIG.takeover.priceFactor
    const why = v.me.locks.thauTom ? `${lockText(v, 'thauTom')}.` : !q.raidable ? `${esc(q.name)} chưa mở phần thâu tóm nên chưa bị thâu tóm được.` : l.start ? 'Lô khởi đầu không thể bị thâu tóm.' : l.shop?.stars ? 'Nhà hàng đã có Sao Bếp Vàng nên không thể bị thâu tóm.' : !near ? 'Phải có đất kề bên mới thâu tóm được.' : l.protectedUntil > v.day ? `Được bảo vệ đến ngày ${l.protectedUntil}.` : v.me.takeoverWait > 0 ? `Chờ ${v.me.takeoverWait} ngày nữa mới thâu tóm tiếp được.` : q.targetWait > 0 ? `${esc(q.name)} vừa nhận đề nghị khác, chờ ${q.targetWait} ngày nữa.` : v.phase === 'open' ? 'Chỉ thâu tóm khi đóng cửa.' : free(v) < price ? `Cần ${xu(price)}.` : ''
    if (!q.small) out += why ? `<div class="soft">Thâu tóm: ${why}</div>` : confirmBtn('thau' + l.id, { type: 'takeover', lot: l.id }, `Đề nghị thâu tóm, ${xu(price)}`, `Đặt cọc ${xu(price)}?`, false, 'main')
  }
  return `<div class="box col lotbox"><h3>${lotName(l)}</h3>${l.shop ? `<div class="row sp"><span class="b">${esc(l.shop.name)}</span>${medals(l.shop.stars)}</div>` : ''}<div class="kv">
    <span>Chủ đất</span><span>${l.owner === null ? 'Chưa có' : `${badge(v, l.owner, 22)} ${esc(v.players[l.owner]!.name)}`}</span>
    <span>Diện tích</span><span>${sizeText(l)}</span>
    <span>Công trình</span><span>${l.shop ? kindName(l.shop.kind) : l.building ? CONFIG.buildings[l.building].name : 'Chưa có'}</span>
    ${l.shop ? `<span>Cấp</span><span>${l.shop.level}</span><span>Danh hiệu</span><span>${rank(l.shop)}</span><span>Danh tiếng</span><span>${dec(l.shop.reputation)}/5</span><span>Mức giá</span><span>${pct(l.shop.price)} giá gợi ý</span>` : ''}
    <span>Giá đất</span><span>${xu(l.price)}</span>
    ${l.building ? `<span>Giá trị cả công trình</span><span>${xu(l.value)}</span>` : ''}
    ${l.protectedUntil > v.day && l.owner !== null ? `<span>Bảo vệ đến</span><span>ngày ${l.protectedUntil}</span>` : ''}</div>${advice(v, l)}${l.pledged ? '<div class="row small"><span class="lock">' + ICON.khoa + '</span><span class="grow">Đang thế chấp ngân hàng nên chưa bán hoặc phá được.</span><button data-do="nav" data-k="nganhang">Xem</button></div>' : ''}${out}</div>`
}

function buildList(v: ClientView, l: LotView) {
  if (v.me.plans.some((p) => p.kind === 'build' && p.lot === l.id)) return '<div class="tip">Đã có kế hoạch xây trên lô này.</div>'
  const zone = v.me.zoneLock[l.zone]
  const row = (k: BuildingType, name: string, desc: string, off: boolean, shop?: ShopKind) => `<div class="row sp line"><div class="grow"><div class="b">${name}</div><div class="small soft">${desc}</div></div><button class="gold" ${off || !can(v, v.buildCosts[k]) ? 'disabled' : ''} ${act({ type: 'build', lot: l.id, building: k, shop })}>${num(v.buildCosts[k])} xu</button></div>`
  const shops = v.me.branchLock
    ? `<div class="soft">${v.me.branchLock}</div>`
    : `<div class="opts">${[...CUISINES, ...SNACKS].map((k) => `<button class="${S.kind === k ? 'on' : ''}" data-do="kind" data-k="${k}">${kindName(k)}</button>`).join('')}</div>${S.kind ? row(isSnack(S.kind) ? 'snack' : 'branch', `Mở ${kindLow(S.kind)}`, `${CONFIG.buildings[isSnack(S.kind) ? 'snack' : 'branch'].desc}${v.me.owned.some((d) => d.startsWith(S.kind + '-')) ? ' Dùng ngay được các món bạn đã học.' : ''}`, false, S.kind) : '<div class="small soft">Chọn loại quán muốn mở.</div>'}`
  const others = (Object.keys(CONFIG.buildings) as BuildingType[]).filter((k) => k !== 'branch' && k !== 'snack').map((k) => {
    const b = CONFIG.buildings[k]
    const extra = k === 'takeaway' ? ` Khoảng ${num(Math.round((takeawayIncome(l) * v.me.reputation) / 3))} xu mỗi ngày.` : ''
    return row(k, b.name, `${b.desc}${extra} Phí ${b.upkeep} xu/ngày.`, k === 'school' && v.me.school)
  })
  return zone ? `<div class="warn small"><b>Chưa xây được ở ${ZONE_NAMES[l.zone].toLowerCase()}.</b> ${zone} Trong lúc chờ, đất vẫn đóng thuế.</div>` : `<div class="b">Mở quán trên lô này</div><div class="small soft">Lô ${sizeText(l).toLowerCase()}. Quán món phụ thì cỡ lô nào cũng như nhau.</div>${shops}<div class="b">Công trình phụ trợ</div>${others.join('')}`
}
