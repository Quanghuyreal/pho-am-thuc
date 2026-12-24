import { CONFIG, ZONE_NAMES } from '../../shared/config.ts'
import { CUISINES, isSnack, SNACKS } from '../../shared/data/dishes.ts'
import { dec, num, pct, xu } from '../../shared/format.ts'
import type { BuildingType, ShopKind } from '../../shared/types.ts'
import type { ClientView, LotView } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, badge, can, confirmBtn, free, head, kindName, lotName, medals, plansBox, rank } from './bits.ts'
import { esc } from './html.ts'

const N = CONFIG.land.size
export const touches = (v: ClientView, l: LotView) => [l.x > 0 && l.id - 1, l.x < N - 1 && l.id + 1, l.y > 0 && l.id - N, l.y < N - 1 && l.id + N].some((n) => n !== false && v.lots[n]!.owner === v.you)

/** Lời nhắc bắt buộc trước khi đấu giá khu đặc biệt */
export const lockWarning = (v: ClientView, l: LotView) => {
  const why = v.me.zoneLock[l.zone]
  return why ? `<div class="warn small"><b>Chưa xây được ngay.</b> ${why} Mua bây giờ thì chỉ giữ đất và vẫn đóng thuế mỗi ngày.</div>` : ''
}

function calendar(v: ClientView): string {
  const s = v.schedule
  const left = s.day - v.day
  const days = [0, 1, 2].map((k) => s.day + k * CONFIG.auction.everyDays).filter((d) => !v.totalDays || d <= v.totalDays)
  if (!days.length) return ''
  return `<div class="box col"><h3>Lịch đấu giá khu đặc biệt</h3>
    <div class="row wrap">${days.map((d, i) => `<span class="tag ${i ? '' : 'hot'}">Ngày ${d}${i ? '' : left <= 0 ? ', tối nay' : `, còn ${left} ngày`}</span>`).join('')}</div>
    ${s.lots?.length === 0 ? '<div>Phiên này không còn lô nào để bán.</div>' : s.lots ? `<div>Các lô lên sàn lúc đóng cửa ngày ${s.day}:</div>${s.lots.map((id) => { const l = v.lots[id]!; return `<div class="row sp"><button class="grow" data-do="lot" data-id="${id}">${lotName(l)}, từ ${xu(l.price)}</button></div>${v.me.zoneLock[l.zone] ? `<div class="small minus">${v.me.zoneLock[l.zone]}</div>` : ''}` }).join('')}` : `<div class="small soft">Danh sách lô được báo trước ${CONFIG.auction.noticeDays} ngày.</div>`}
    <div class="small soft">Trung tâm, khu hành chính, khu nhà giàu chỉ mua được qua phiên này. Ai cũng tham gia được, không cần đất kề bên.</div></div>`
}

export function mapPanel(v: ClientView): string {
  const l = S.lot === null ? null : v.lots[S.lot]!
  const legend = `<div class="box"><table class="t2"><tr><th>Người chơi</th><th>Sao</th><th>Quán</th><th>Lô</th></tr>${v.players
    .map((p) => `<tr><td>${badge(v, p.id)} <b>${esc(p.name)}</b>${p.id === v.you ? ' (bạn)' : ''}${p.bankrupt ? ' <span class="minus">phá sản</span>' : ''}<div class="small soft">Danh tiếng ${dec(p.reputation)}${p.personality ? `. ${CONFIG.ai.personalities[p.personality].name}` : p.substitute ? '. Máy đang quản lý thay' : ''}</div></td><td>${p.stars}</td><td>${p.branches}</td><td>${p.lots}</td></tr>`)
    .join('')}</table><div class="small soft" style="margin-top:6px">Sao là tổng Sao Bếp Vàng. Chiếm ${Math.ceil(v.lots.length * CONFIG.win.landShare)} lô là thắng ngay${v.totalDays ? '' : ' (không áp dụng ở chế độ Vô tận)'}.</div></div>`
  return `${head('Bản đồ')}<div class="body"><div class="row"><button class="grow" data-do="mapview" data-k="nha">Về quán tôi</button><button class="grow" data-do="mapview" data-k="all">Cả thành phố</button></div>${l ? lotBox(v, l) : '<div class="tip">Chạm vào một lô đất để xem. Viền xanh lá là lô bạn mua được, biểu tượng búa là lô sắp hoặc đang đấu giá. Kéo để di chuyển, cuộn chuột hoặc chụm hai ngón để phóng to.</div>'}${plansBox(v)}${calendar(v)}${legend}</div>`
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
    const price = l.value * CONFIG.takeover.priceFactor
    const why = l.start ? 'Lô khởi đầu không thể bị thâu tóm.' : l.shop?.stars ? 'Nhà hàng đã có Sao Bếp Vàng nên không thể bị thâu tóm.' : !near ? 'Phải có đất kề bên mới thâu tóm được.' : l.protectedUntil > v.day ? `Được bảo vệ đến ngày ${l.protectedUntil}.` : v.me.takeoverWait > 0 ? `Chờ ${v.me.takeoverWait} ngày nữa mới thâu tóm tiếp được.` : v.phase === 'open' ? 'Chỉ thâu tóm khi đóng cửa.' : free(v) < price ? `Cần ${xu(price)}.` : ''
    out += why ? `<div class="soft">Thâu tóm: ${why}</div>` : confirmBtn('thau' + l.id, { type: 'takeover', lot: l.id }, `Đề nghị thâu tóm, ${xu(price)}`, `Đặt cọc ${xu(price)}?`, false, 'main')
  }
  return `<div class="box col"><h3>${lotName(l)}</h3>${l.shop ? `<div class="row sp"><span class="b">${esc(l.shop.name)}</span>${medals(l.shop.stars)}</div>` : ''}<div class="kv">
    <span>Chủ đất</span><span>${l.owner === null ? 'Chưa có' : `${badge(v, l.owner, 22)} ${esc(v.players[l.owner]!.name)}`}</span>
    <span>Công trình</span><span>${l.shop ? kindName(l.shop.kind) : l.building ? CONFIG.buildings[l.building].name : 'Chưa có'}</span>
    ${l.shop ? `<span>Cấp</span><span>${l.shop.level}</span><span>Danh hiệu</span><span>${rank(l.shop)}</span><span>Danh tiếng</span><span>${dec(l.shop.reputation)}/5</span><span>Mức giá</span><span>${pct(l.shop.price)} giá gợi ý</span>` : ''}
    <span>Giá đất</span><span>${xu(l.price)}</span>
    ${l.building ? `<span>Giá trị cả công trình</span><span>${xu(l.value)}</span>` : ''}
    ${l.protectedUntil > v.day && l.owner !== null ? `<span>Bảo vệ đến</span><span>ngày ${l.protectedUntil}</span>` : ''}</div>${out}</div>`
}

function buildList(v: ClientView, l: LotView) {
  if (v.me.plans.some((p) => p.kind === 'build' && p.lot === l.id)) return '<div class="tip">Đã có kế hoạch xây trên lô này.</div>'
  const zone = v.me.zoneLock[l.zone]
  const row = (k: BuildingType, name: string, desc: string, off: boolean, shop?: ShopKind) => `<div class="row sp line"><div class="grow"><div class="b">${name}</div><div class="small soft">${desc}</div></div><button class="gold" ${off || !can(v, v.buildCosts[k]) ? 'disabled' : ''} ${act({ type: 'build', lot: l.id, building: k, shop })}>${num(v.buildCosts[k])} xu</button></div>`
  const shops = v.me.branchLock
    ? `<div class="soft">${v.me.branchLock}</div>`
    : `<div class="opts">${[...CUISINES, ...SNACKS].map((k) => `<button class="${S.kind === k ? 'on' : ''}" data-do="kind" data-k="${k}">${kindName(k)}</button>`).join('')}</div>${S.kind ? row(isSnack(S.kind) ? 'snack' : 'branch', `Mở ${kindName(S.kind).toLowerCase()}`, `${CONFIG.buildings[isSnack(S.kind) ? 'snack' : 'branch'].desc}${v.me.owned.some((d) => d.startsWith(S.kind + '-')) ? ' Dùng ngay được các món bạn đã học.' : ''}`, false, S.kind) : '<div class="small soft">Chọn loại quán muốn mở.</div>'}`
  const others = (Object.keys(CONFIG.buildings) as BuildingType[]).filter((k) => k !== 'branch' && k !== 'snack').map((k) => {
    const b = CONFIG.buildings[k]
    const extra = k === 'takeaway' ? ` Khoảng ${num((CONFIG.buildingEffect.takeawayIncome[l.zone] * v.me.reputation) / 3)} xu mỗi ngày.` : ''
    return row(k, b.name, `${b.desc}${extra} Phí ${b.upkeep} xu/ngày.`, k === 'school' && v.me.school)
  })
  return zone ? `<div class="warn small"><b>Chưa xây được ở ${ZONE_NAMES[l.zone].toLowerCase()}.</b> ${zone} Trong lúc chờ, đất vẫn đóng thuế.</div>` : `<div class="b">Mở quán trên lô này</div>${shops}<div class="b">Công trình phụ trợ</div>${others.join('')}`
}
