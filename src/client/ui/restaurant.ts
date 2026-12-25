import { CONFIG, ROLE_NAMES } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { dec, num, pct, xu } from '../../shared/format.ts'
import { SIZE_NAMES } from '../../shared/rules/land.ts'
import { SMALL } from '../../shared/data/small.ts'
import { storeyPlan } from '../../shared/rules/estimate.ts'
import { starCost } from '../../shared/rules/progress.ts'
import type { Role, WagePolicy } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S, type ShopFilter } from '../state.ts'
import { act, lockBox, badge, branchTabs, can, confirmBtn, current, free, head, kindName, lotName, medals, money, plansBox, profitOf, rank, rep, stepper, styleNames, tabs, troubles } from './bits.ts'
import { bar, esc } from './html.ts'
import { promoBox } from './promo.ts'

const R = CONFIG.shop.rooms
const check = (ok: boolean, t: string) => `<div class="req ${ok ? 'ok' : ''}"><i>${ok ? '✓' : '✕'}</i><span>${t}</span></div>`

/** Sổ của quản lý: vì sao tuyển ai, đang vướng gì, và gợi ý đổi người để chủ quán tự quyết */
function managerBox(b: MyBranch): string {
  const t = b.managerTip
  const offered = t && S.view!.market.find((c) => c.id === t.candidate)?.myOffer
  return `${t ? `<div class="tip col"><div>${esc(t.text)}</div>${offered ? '<div class="small">Đã gửi lời mời, chờ trả lời.</div>' : confirmBtn(`doi${t.staff}`, { type: 'hire', candidate: t.candidate, branch: b.id, wage: t.wage, replace: t.staff }, 'Đổi người', 'Đổi thật?', false)}</div>` : ''}
    <div class="b">Sổ của quản lý</div>${b.managerLog.length ? `<div class="mlog">${b.managerLog.map((x) => `<span>Ngày ${x.day}</span><span>${esc(x.text)}</span>`).join('')}</div>` : '<div class="small soft">Mỗi tối quản lý xem lại một lượt. Có việc cần ghi thì hiện ở đây.</div>'}`
}

/** Danh hiệu: được công nhận rồi tới Sao Bếp Vàng, nói rõ còn thiếu gì */
export function titleBox(v: ClientView, b: MyBranch): string {
  if (isSnack(b.kind)) return ''
  const Q = CONFIG.shop.recognize
  if (!b.recognized) {
    const wait = b.criticWait > v.day
    const last = b.recent[b.recent.length - 1]
    return `<div class="box col"><div class="row sp"><h3>Danh hiệu</h3><span class="tag">Chưa được công nhận</span></div>
      <div>Được nhà phê bình công nhận thì bán được món sang trọng và mở đường lên Sao Bếp Vàng.</div>
      ${check(b.level >= Q.level, `Nhà hàng cấp ${Q.level} (đang cấp ${b.level})`)}${check(b.reputation >= Q.reputation, `Danh tiếng từ ${dec(Q.reputation)} (đang ${dec(b.reputation)})`)}${check(!!last && last.groups >= Q.minGroups && last.sat >= Q.satisfaction, `Phục vụ từ ${Q.minGroups} nhóm và hài lòng từ ${pct(Q.satisfaction)} trong ngày được chấm${last ? ` (hôm qua ${num(last.groups)} nhóm, ${pct(last.sat)})` : ''}`)}
      ${b.criticDay ? `<div class="tip">Nhà phê bình sẽ chấm trong ngày ${b.criticDay}. Kết quả có khi đóng cửa.</div>` : wait ? `<div class="warn small">Ngày ${b.criticWait} mới mời lại được.</div>` : `<button class="gold" ${b.recognizeMissing.length ? 'disabled' : ''} data-do="gopromo">Chọn ngày mời nhà phê bình</button>`}</div>`
  }
  if (b.stars >= CONFIG.shop.star.max) return `<div class="box col"><div class="row sp"><h3>Danh hiệu</h3>${medals(b.stars, 26)}</div><div>Đã đạt ${CONFIG.shop.star.max} Sao Bếp Vàng, mức cao nhất!</div></div>`
  const cost = starCost(v, b.stars)
  return `<div class="box col"><div class="row sp"><h3>Danh hiệu</h3>${b.stars ? medals(b.stars, 26) : '<span class="tag">Đã được công nhận</span>'}</div>
    ${b.stars ? '' : check(true, 'Được nhà phê bình công nhận') + check(b.level >= CONFIG.shop.maxLevel, `Nhà hàng cấp ${CONFIG.shop.maxLevel} (đang cấp ${b.level})`)}
    ${check(free(v) >= cost, `Có đủ ${xu(cost)}`)}
    <div class="small">Mỗi sao: nhận ${CONFIG.shop.star.gems} kim cương, mỗi suất bán ra được thêm ${CONFIG.shop.star.perServing} xu, khách đông hơn và không bị thâu tóm.</div>
    <button class="main" ${b.starMissing.length || free(v) < cost ? 'disabled' : ''} ${act({ type: 'buyStar', branch: b.id })}>Lên ${b.stars + 1} Sao Bếp Vàng, ${xu(cost)}</button></div>`
}

/** Nới phòng, hết mức của lô thì xây thêm tầng; trước khi xây cho biết bàn có đang kín không và ước tính lời lỗ */
function growBox(v: ClientView, b: MyBranch, planned: boolean): string {
  const lot = SIZE_NAMES[v.lots[b.lot]!.size]!.toLowerCase()
  if (planned) return `<div class="small plus">Đã lên kế hoạch ${b.room < b.roomMax ? 'mở rộng phòng' : `xây tầng ${b.storeys + 1}`} khi đóng cửa.</div>`
  const btn = (text: string) => `<button class="good" ${can(v, b.expandCost) ? '' : 'disabled'} ${act({ type: 'expandRoom', branch: b.id })}>${text}, ${xu(b.expandCost)}</button>`
  if (b.room < b.roomMax) return `${btn(`Mở rộng lên ${R[b.room + 1]!.size} x ${R[b.room + 1]!.size}`)}<div class="small soft">Thêm chỗ cho ${R[b.room + 1]!.tables} bàn, ${R[b.room + 1]!.stoves} bếp và ${CONFIG.staff.cap[b.room + 1]} nhân viên. Lô đất ${lot} cho phòng tới ${R[b.roomMax]!.size} x ${R[b.roomMax]!.size} ô rồi xây được ${b.storeyMax} tầng.</div>`
  if (b.storeys >= b.storeyMax) return `<div class="small soft">Quán đã lớn hết mức của lô đất ${lot}: phòng ${R[b.room]!.size} x ${R[b.room]!.size} ô, ${b.storeyMax} tầng.</div>`
  const s = storeyPlan(v, b)
  const gain = Math.round(s.gain / 10) * 10
  const quiet = s.known && (gain <= 0 || s.packed < 0.1)
  // tầng đang có còn trống nhiều thì mua thêm bàn đã
  if (b.tables < b.tableMax * 0.75) return `<div class="small soft">Đang bày ${b.tables}/${b.tableMax} bàn. Mua thêm bàn ghế cho kín các tầng đang có rồi hãy xây tầng ${b.storeys + 1}.</div>`
  return `<div class="tip col small"><b>Xây tầng ${b.storeys + 1}</b>
    <div class="kv">${s.known ? `<span>Bàn có khách, ngày gần nhất</span><span>${pct(s.full)}</span><span>Thời gian kín hết bàn</span><span>${pct(s.packed)}</span><span>Khách bỏ về vì hết bàn</span><span class="${s.lost ? 'minus' : ''}">${num(s.lost)} khách</span>` : ''}<span>Vốn, tính cả bàn ghế</span><span>${xu(s.cost)}</span><span>Lời thêm mỗi ngày</span><span class="${gain > 0 ? 'plus' : 'minus'}">${gain > 0 ? '+' : ''}${num(gain)} xu</span>${gain > 0 ? `<span>Lấy lại vốn sau khoảng</span><span>${num(Math.ceil(s.cost / gain))} ngày</span>` : ''}</div>
    ${!s.known ? '<div class="b">Chưa đo xong bàn kín tới đâu. Đợi hết một ngày mở cửa rồi hãy quyết định.</div>' : quiet ? '<div class="minus b">Quán còn nhiều bàn trống, xây thêm tầng bây giờ dễ lỗ. Hãy kéo thêm khách trước.</div>' : ''}
    <div>Thêm ${s.more} bàn, ${CONFIG.shop.storey.stoves} bếp, chỗ cho ${Math.round(CONFIG.staff.cap[b.room]! * CONFIG.shop.storey.staff)} người. Phí mỗi ngày thêm ${xu(CONFIG.shop.storey.upkeep[b.storeys - 1]!)}, bưng món lên lầu chậm hơn nên cần thêm phục vụ.</div></div>${btn(`Xây tầng ${b.storeys + 1}`)}`
}

const FILTERS: [ShopFilter, string][] = [['tatca', 'Tất cả'], ['vande', 'Có vấn đề'], ['lo', 'Đang lỗ'], ['sao', 'Có sao']]
/** Bảng tóm tắt cho người có nhiều quán: lọc, chọn nhiều quán rồi áp dụng chính sách một lần */
function shopList(v: ClientView): string {
  const rows = v.branches.map((b) => ({ b, bad: troubles(v, b), profit: profitOf(v, b) }))
  const list = rows.filter((r) => S.shopFilter === 'tatca' || (S.shopFilter === 'vande' ? r.bad.length : S.shopFilter === 'lo' ? r.profit < 0 : r.b.stars > 0))
  const picked = S.picked.filter((id) => v.branches.some((b) => b.id === id))
  return `<div class="tabs">${FILTERS.map(([k, t]) => `<button class="${S.shopFilter === k ? 'on' : ''}" data-do="shopfilter" data-k="${k}">${t}${k === 'vande' ? ` (${rows.filter((r) => r.bad.length).length})` : ''}</button>`).join('')}</div>
    <div class="row sp"><button data-do="pickall" data-ids="${list.map((r) => r.b.id).join(',')}">${picked.length ? 'Bỏ chọn' : `Chọn cả ${list.length} quán`}</button><span class="small soft">Đã chọn ${picked.length}</span></div>
    ${picked.length ? `<div class="box col"><div class="b">Áp dụng cho ${picked.length} quán đã chọn</div>
      <div class="row sp"><span>Mức giá</span>${stepper('bulkMul', 0, `${Math.round(S.bulkMul * 100)}%`)}</div>
      <button class="gold" ${act({ type: 'bulk', branches: picked, mul: S.bulkMul })}>Đặt mức giá này</button>
      <button ${act({ type: 'bulk', branches: picked, autoMenu: true })}>Tự chọn thực đơn lời nhất</button>
      <div class="row"><button class="grow" ${act({ type: 'bulk', branches: picked, delegated: true })}>Giao cho quản lý</button><button class="grow" ${act({ type: 'bulk', branches: picked, delegated: false })}>Tự lo lại</button></div></div>` : ''}
    ${list.map(({ b, bad, profit }) => `<div class="box shoprow"><label class="check"><input type="checkbox" name="chon" data-do="pick" data-id="${b.id}" ${picked.includes(b.id) ? 'checked' : ''} aria-label="Chọn ${esc(b.name)}"/></label>
      <button class="ghost grow" data-do="openshop" data-id="${b.id}"><span class="grow"><span class="b">${esc(b.name)}</span> ${medals(b.stars, 18)}<br><span class="small soft">${kindName(b.kind)}, cấp ${b.level}, danh tiếng ${dec(b.reputation)}</span>${bad.length ? `<br><span class="small minus">${bad.slice(0, 2).join(', ')}</span>` : ''}</span><span class="right small">${num(b.stats.served)} khách<br>${money(profit)}</span></button></div>`).join('') || '<div class="tip">Không có quán nào trong nhóm này.</div>'}`
}

export function restaurantPanel(v: ClientView): string {
  const other = S.live?.branch && S.live.branch.owner !== v.you ? S.live.branch : null
  if (other) {
    const o = v.players[other.owner]!
    return `${head('Ghé thăm quán')}<div class="body">
      <div class="box col"><h3>${esc(other.name)}</h3><div>${badge(v, o.id)} Quán của <b>${esc(o.name)}</b></div>${o.small ? `<div class="small soft">${esc(SMALL[o.small]!.intro)}</div>` : ''}<div class="quote">${esc(other.welcome)}</div>
      ${isSnack(other.kind) ? '' : `<div class="starboard" role="img" aria-label="${other.stars}/10 Sao Bếp Vàng">${Array.from({ length: 10 }, (_, i) => `<i aria-hidden="true" class="${i < other.stars ? 'on' : ''}">${medals(1, 28)}</i>`).join('')}</div>`}
      <div class="kv"><span>Loại quán</span><span>${kindName(other.kind)}</span><span>Danh hiệu</span><span>${rank(other)}</span><span>Cấp</span><span>${other.level}</span><span>Danh tiếng</span><span>${rep(other.reputation)}</span><span>Phòng ăn</span><span>${R[other.room]!.size} x ${R[other.room]!.size} ô${other.upper.length ? `, ${other.upper.length + 1} tầng` : ''}, ${other.tables.length} bàn</span><span>Số món đang bán</span><span>${other.menu.length}</span><span>Nhân viên</span><span>${other.staff.length} người</span></div></div>
      <div class="small soft">Khách ghé thăm chỉ ngắm quán, không xem được sổ sách.</div>
      <button class="gold" data-do="home">Về quán của tôi</button></div>`
  }
  const b = current(v)
  if (!b) return `${head('Nhà hàng')}<div class="body"><div class="warn">Bạn không còn quán nào. Hãy xây quán mới trên đất của mình.</div></div>`
  const listTabs = v.branches.length > 1 ? tabs('listmode', S.listMode ? 'ds' : 'xem', [['xem', 'Quán đang xem'], ['ds', `Mọi quán (${v.branches.length})`]]) : ''
  if (S.listMode && v.branches.length > 1) return `${head('Nhà hàng')}<div class="body">${listTabs}${shopList(v)}${plansBox(v)}</div>`

  const lost = Object.values(b.stats.lost).reduce((a, n) => a + n, 0)
  const staff = v.me.staff.filter((s) => s.branchId === b.id)
  const live = S.live?.branch?.id === b.id ? S.live.branch : null
  const queue = live?.customers.filter((c) => c.state === 'queue').length ?? 0
  const missing = (['chef', 'waiter', 'cleaner', 'cashier'] as Role[]).filter((r) => !staff.some((s) => s.role === r))
  const extras = [b.extras.kitchen && `${b.extras.kitchen} bếp phụ`, b.extras.garden && `${b.extras.garden} sân vườn`, b.extras.parking && `${b.extras.parking} bãi xe`, b.extras.takeaway && `${b.extras.takeaway} quầy mang đi`].filter(Boolean)
  const planned = v.me.plans.some((p) => p.kind === 'expand' && p.branch === b.id)
  const maxLv = b.level >= CONFIG.shop.maxLevel
  return `${head('Nhà hàng')}<div class="body">
    ${listTabs}${branchTabs(v)}
    <div class="box col">
      ${S.renaming ? `<div class="row"><input id="rename" maxlength="22" value="${esc(b.name)}" aria-label="Tên quán"/><button class="good" data-do="rename" data-id="${b.id}">Lưu</button></div>` : `<div class="row sp"><h3>${esc(b.name)}</h3><button class="ghost" data-do="editname">Đổi tên</button></div>`}
      <div class="row wrap"><span class="tag">${kindName(b.kind)}</span><span class="tag">${lotName(v.lots[b.lot]!)}</span></div>
      <div class="row"><b class="t" style="font-size:19px;white-space:nowrap">Cấp ${b.level}</b><div class="grow">${bar(maxLv ? 1 : b.xp / b.xpNeed)}</div><span class="small num">${maxLv ? 'cao nhất' : `${num(b.xp)}/${num(b.xpNeed)}`}</span></div>
      <div class="kv two">
        <span>Danh tiếng</span><span>${rep(b.reputation)}</span>
        <span>Đã phục vụ</span><span>${num(b.stats.served)} khách</span>
        <span>Tiền món</span><span>${xu(b.stats.revenue)}</span>
        <span>Khách bỏ về</span><span class="${lost ? 'minus' : ''}">${num(lost)} khách</span>
        <span>Xếp hàng</span><span>${queue} nhóm</span>
        <span>Nhân viên</span><span>${staff.length} / ${b.staffCap} người</span>
      </div>
      ${extras.length ? `<div class="small soft">Có thêm: ${extras.join(', ')}.</div>` : ''}
    </div>
    ${missing.length ? `<div class="warn small">Còn thiếu ${missing.map((r) => ROLE_NAMES[r].toLowerCase()).join(', ')}. ${missing.includes('chef') || missing.includes('waiter') ? 'Không có đầu bếp hoặc phục vụ thì quán không đón được khách.' : 'Phục vụ đang làm thay nhưng chậm hơn.'}</div>` : ''}
    <div class="box col"><div class="row sp"><h3>Phòng ăn</h3><span class="tag">${R[b.room]!.size} x ${R[b.room]!.size} ô${b.storeys > 1 ? `, ${b.storeys} tầng` : ''}</span></div>
      <div class="kv two"><span>Bàn đang dùng</span><span>${b.tables} / ${b.tableMax}</span><span>Chỗ ngồi</span><span>${b.seats}</span><span>Bếp</span><span>${b.stoves.length} / ${b.stoveMax}</span><span>Độ thoáng</span><span>${Math.round(b.open * 100)}%</span><span>Kiểu bày</span><span class="all">${styleNames(b)}</span><span>Độ đẹp</span><span class="all">${pct(b.beauty.share)}, hoá đơn thêm ${dec(b.beauty.share * CONFIG.shop.beauty.bill * 100)}%</span></div>
      ${b.bigTable ? '' : `<div class="small minus">Chưa có bàn nào đủ ${CONFIG.customers.familySeats} chỗ nên khách gia đình không vào.</div>`}
      ${v.me.locks.cuaHang ? lockBox(v, 'cuaHang') : `<div class="row"><button class="gold grow" data-do="gostore" data-k="ban">Mua đồ</button><button class="grow" data-do="arrange">Sắp xếp</button></div>`}
      ${v.me.locks.cuaHang || isSnack(b.kind) ? '' : growBox(v, b, planned)}</div>
    ${titleBox(v, b)}
    ${promoBox(v, b)}
    ${plansBox(v)}
    <div class="box col"><h3>Chính sách</h3>
      <div class="row sp"><span>Mức giá ở quán này<br><span class="small soft">so với giá từng món</span></span>${stepper('branchPrice', b.id, `${Math.round(b.priceMul * 100)}%`)}</div>
      <div><div class="b">Mức lương chung</div><div class="tabs" style="margin-top:6px">${(['thap', 'chuan', 'cao'] as WagePolicy[]).map((w) => `<button class="${v.me.wagePolicy === w ? 'on' : ''}" ${act({ type: 'setWagePolicy', policy: w })}>${{ thap: 'Thấp', chuan: 'Chuẩn', cao: 'Cao' }[w]}</button>`).join('')}</div></div>
      <button ${act({ type: 'fairWages' })}>Áp dụng mức lương chung cho mọi người</button>
      <label class="check"><input type="checkbox" name="quanly" data-do="delegate" data-id="${b.id}" ${b.delegated ? 'checked' : ''}/> Giao cho quản lý tự tuyển người và chỉnh lương</label>
      ${b.delegated ? managerBox(b) : ''}
    </div>
    <div class="box col"><h3>Bảng chào khách</h3>${S.welcoming ? `<div class="row"><input id="welcome" maxlength="40" value="${esc(live?.welcome ?? '')}" aria-label="Lời chào"/><button class="good" data-do="welcome" data-id="${b.id}">Lưu</button></div>` : `<div class="quote">${esc(live?.welcome ?? '')}</div><button data-do="editwelcome">Đổi lời chào</button>`}</div>
  </div>`
}
