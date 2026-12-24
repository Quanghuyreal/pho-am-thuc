import { CONFIG, DISH_BY_ID, DISHES, KIND_NAMES, ROLE_NAMES, ZONE_NAMES } from '../../shared/config.ts'
import { dec, num, pct, signed, xu } from '../../shared/format.ts'
import { staffSpeed } from '../../shared/rules/staff.ts'
import type { BuildingType, EquipKind, Role, WagePolicy } from '../../shared/types.ts'
import type { ClientView, LotView, MyBranch } from '../../shared/view.ts'
import { iconSvg } from '../art/buildings.ts'
import { S } from '../state.ts'
import { COLORS, PLAYER_STYLES } from '../theme.ts'
import { esc, pips } from './html.ts'
import { staffCard } from './staffCard.ts'

export const TIERS = ['', 'Quán vỉa hè', 'Quán bình dân', 'Nhà hàng', 'Nhà hàng sang trọng']
const free = (v: ClientView) => Math.floor(S.live?.cash ?? v.me.cash) - v.me.committed
const money = (n: number) => `<span class="num ${n > 0 ? 'plus' : n < 0 ? 'minus' : ''}">${signed(n)} xu</span>`
export const badge = (v: ClientView, id: number, size = 26) => {
  const st = PLAYER_STYLES[v.players[id]!.color]!
  return `<span style="display:inline-flex;vertical-align:middle" title="${st.iconName}">${iconSvg(st.color, st.icon, size)}</span>`
}
export const lotName = (l: LotView) => `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
const head = (t: string) => `<header><h2>${t}</h2><button class="ghost" data-do="close" aria-label="Đóng bảng">✕</button></header>`
const can = (v: ClientView, cost: number) => (v.phase === 'open' ? true : free(v) >= cost)
const when = (v: ClientView) => (v.phase === 'open' ? 'Lên kế hoạch' : 'Làm ngay')

// ---------- nhà hàng ----------

const EQUIP: Record<EquipKind, [string, string]> = {
  kitchen: ['Thiết bị bếp', 'Thêm 1 chỗ nấu, nấu nhanh hơn 8% và ngon hơn'],
  tables: ['Bàn ghế', 'Thêm bàn và thêm 2 chỗ cho nhân viên'],
  decor: ['Trang trí', 'Khách đến nhiều hơn 7% và hài lòng hơn'],
}

function branchTabs(v: ClientView) {
  if (v.branches.length < 2) return ''
  return `<div class="opts">${v.branches.map((b) => `<button class="${b.id === S.branch ? 'on' : ''}" data-do="branch" data-id="${b.id}">${esc(b.name)}</button>`).join('')}</div>`
}

export function plansBox(v: ClientView) {
  if (!v.me.plans.length) return ''
  const text = v.me.plans.map((p) => {
    if (p.kind === 'land') return `Mua lô ${lotName(v.lots[p.lot]!)}, ${xu(v.lots[p.lot]!.price)}`
    if (p.kind === 'build') return `Xây ${CONFIG.buildings[p.building].name.toLowerCase()} ở ${lotName(v.lots[p.lot]!)}, ${xu(v.buildCosts[p.building])}`
    if (p.kind === 'equip') return `Nâng ${EQUIP[p.equip][0].toLowerCase()} cho ${esc(v.branches.find((b) => b.id === p.branch)?.name ?? '')}`
    return `Đào tạo ${esc(v.me.staff.find((s) => s.id === p.staff)?.name ?? '')}`
  })
  return `<div class="tip"><div class="b">Kế hoạch khi đóng cửa</div>${text.map((t, i) => `<div class="row sp"><span>${i + 1}. ${t}</span><button class="ghost" data-do="act" data-a='${JSON.stringify({ type: 'cancelPlan', index: i })}' aria-label="Bỏ kế hoạch">✕</button></div>`).join('')}</div>`
}

export function restaurantPanel(v: ClientView): string {
  const other = S.live?.branch && S.live.branch.owner !== v.you ? S.live.branch : null
  if (other) {
    const o = v.players[other.owner]!
    return `${head('Quán đối thủ')}<div class="body">
      <div class="box col"><h3>${badge(v, o.id)} ${esc(other.name)}</h3><div>Chủ quán: <b>${esc(o.name)}</b></div>
      <div class="kv"><span>Loại quán</span><span>${TIERS[other.tier]}</span><span>Danh tiếng</span><span>${dec(o.reputation)} sao</span><span>Mức giá</span><span>${pct(o.priceLevel)} giá gợi ý</span><span>Số bàn</span><span>${other.tables.length}</span><span>Nhân viên</span><span>${other.staff.length} người</span></div></div>
      <button class="gold" data-do="home">Về quán của tôi</button></div>`
  }
  const b = v.branches.find((x) => x.id === S.branch) ?? v.branches[0]
  if (!b) return `${head('Nhà hàng')}<div class="body"><div class="warn">Bạn không còn quán nào. Hãy xây chi nhánh mới trên đất của mình.</div></div>`
  const lost = Object.values(b.stats.lost).reduce((a, n) => a + n, 0)
  const staff = v.me.staff.filter((s) => s.branchId === b.id)
  const live = S.live?.branch?.id === b.id ? S.live.branch : null
  const queue = live?.customers.filter((c) => c.state === 'queue').length ?? 0
  const missing = (['chef', 'waiter', 'cleaner', 'cashier'] as Role[]).filter((r) => !staff.some((s) => s.role === r))
  const extras = [b.extras.extension && `${b.extras.extension} phòng ăn mở rộng`, b.extras.kitchen && `${b.extras.kitchen} bếp phụ`, b.extras.garden && `${b.extras.garden} sân vườn`, b.extras.parking && `${b.extras.parking} bãi xe`, b.extras.takeaway && `${b.extras.takeaway} quầy mang đi`].filter(Boolean)
  return `${head('Nhà hàng')}<div class="body">
    ${branchTabs(v)}
    <div class="box col">
      ${S.renaming ? `<div class="row"><input id="rename" maxlength="22" value="${esc(b.name)}" aria-label="Tên quán"/><button class="good" data-do="rename" data-id="${b.id}">Lưu</button></div>` : `<div class="row sp"><h3>${esc(b.name)}</h3><button class="ghost" data-do="editname">Đổi tên</button></div>`}
      <div class="row wrap"><span class="tag">${TIERS[b.tier]}</span><span class="tag">${lotName(v.lots[b.lot]!)}</span></div>
      <div class="kv">
        <span>${v.phase === 'open' ? 'Hôm nay đã phục vụ' : 'Hôm nay phục vụ'}</span><span>${num(b.stats.served)} khách</span>
        <span>Tiền món</span><span>${xu(b.stats.revenue)}</span>
        <span>Khách bỏ về</span><span class="${lost ? 'minus' : ''}">${lost}</span>
        <span>Đang xếp hàng</span><span>${queue} nhóm</span>
        <span>Số bàn, chỗ nấu</span><span>${b.tables} bàn, ${b.stations} bếp</span>
        <span>Nhân viên</span><span>${staff.length} / ${b.staffCap} người</span>
      </div>
      ${extras.length ? `<div class="small soft">Có thêm: ${extras.join(', ')}.</div>` : ''}
    </div>
    ${missing.length ? `<div class="warn small">Còn thiếu ${missing.map((r) => ROLE_NAMES[r].toLowerCase()).join(', ')}. ${missing.includes('chef') || missing.includes('waiter') ? 'Không có đầu bếp hoặc phục vụ thì quán không đón được khách.' : 'Phục vụ đang làm thay nhưng chậm hơn.'}</div>` : ''}
    <h3>Nâng cấp</h3>
    ${(Object.keys(EQUIP) as EquipKind[]).map((k) => equipRow(v, b, k)).join('')}
    ${plansBox(v)}
    <h3>Chính sách</h3>
    <div class="box col">
      <div class="row sp"><span>Mức giá ở quán này<br><span class="small soft">so với thực đơn chung</span></span>${stepper('branchPrice', b.id, `${Math.round(b.priceMul * 100)}%`)}</div>
      <div><div class="b">Mức lương chung</div><div class="tabs" style="margin-top:6px">${(['thap', 'chuan', 'cao'] as WagePolicy[]).map((w) => `<button class="${v.me.wagePolicy === w ? 'on' : ''}" data-do="act" data-a='{"type":"setWagePolicy","policy":"${w}"}'>${{ thap: 'Thấp', chuan: 'Chuẩn', cao: 'Cao' }[w]}</button>`).join('')}</div></div>
      <button data-do="act" data-a='{"type":"fairWages"}'>Áp dụng mức lương chung cho mọi người</button>
      <label class="check"><input type="checkbox" data-do="delegate" data-id="${b.id}" ${b.delegated ? 'checked' : ''}/> Giao cho quản lý tự tuyển người và chỉnh lương</label>
    </div>
  </div>`
}
export const stepper = (what: string, id: number | string, text: string) => `<span class="stepper"><button data-do="step" data-what="${what}" data-id="${id}" data-d="-1" aria-label="Giảm">−</button><output>${text}</output><button data-do="step" data-what="${what}" data-id="${id}" data-d="1" aria-label="Tăng">+</button></span>`

function equipRow(v: ClientView, b: MyBranch, k: EquipKind) {
  const lv = b.equip[k]
  const max = lv >= CONFIG.equipment.maxLevel
  const planned = v.me.plans.filter((p) => p.kind === 'equip' && p.branch === b.id && p.equip === k).length
  return `<div class="box row sp"><div class="grow"><div class="b">${EQUIP[k][0]} ${pips(lv, 5)}</div><div class="small soft">${EQUIP[k][1]}</div>${planned ? '<div class="small plus">Đã lên kế hoạch</div>' : ''}</div>
    ${max ? '<span class="tag">Cao nhất</span>' : `<button class="gold" ${can(v, b.equipCost[k]) ? '' : 'disabled'} data-do="act" data-a='${JSON.stringify({ type: 'equip', branch: b.id, equip: k })}'>${num(b.equipCost[k])} xu</button>`}</div>`
}

// ---------- bản đồ ----------

export function mapPanel(v: ClientView): string {
  const l = S.lot === null ? null : v.lots[S.lot]!
  const legend = `<div class="box"><table class="t2"><tr><th>Người chơi</th><th>Sao</th><th>Quán</th><th>Lô</th></tr>${v.players
    .map((p) => `<tr><td>${badge(v, p.id)} <b>${esc(p.name)}</b>${p.id === v.you ? ' (bạn)' : ''}${p.bankrupt ? ' <span class="minus">phá sản</span>' : ''}${p.personality ? `<div class="small soft">${CONFIG.ai.personalities[p.personality].name}</div>` : p.substitute ? '<div class="small soft">Máy đang quản lý thay</div>' : ''}</td><td>${dec(p.reputation)}</td><td>${p.branches}</td><td>${p.lots}</td></tr>`)
    .join('')}</table><div class="small soft" style="margin-top:6px">Chiếm ${Math.ceil(v.lots.length * CONFIG.win.landShare)} lô là thắng ngay${v.totalDays ? '' : ' (không áp dụng ở chế độ Vô tận)'}.</div></div>`
  return `${head('Bản đồ')}<div class="body">${l ? lotBox(v, l) : '<div class="tip">Chạm vào một lô đất để xem. Lô viền xanh lá là lô bạn mua được, số trên lô là giá đất.</div>'}${plansBox(v)}${legend}</div>`
}

function lotBox(v: ClientView, l: LotView) {
  const own = l.owner === v.you
  const near = [l.x > 0 && l.id - 1, l.x < 9 && l.id + 1, l.y > 0 && l.id - 10, l.y < 9 && l.id + 10].some((n) => n !== false && v.lots[n]!.owner === v.you)
  let act = ''
  const planned = v.me.plans.some((p) => p.kind === 'land' && p.lot === l.id)
  if (l.owner === null) {
    const wait = v.landRequests.find((r) => r.lot === l.id)
    if (v.auctions.some((a) => a.lot === l.id)) act = '<div class="warn">Lô này đang được đấu giá.</div>'
    else if (planned) act = '<div class="tip">Đã có trong kế hoạch mua khi đóng cửa.</div>'
    else if (!near) act = '<div class="soft">Chỉ mua được lô kề với đất của bạn.</div>'
    else if (wait?.players.includes(v.you)) act = '<div class="tip">Bạn đã đăng ký, đang chờ xem có ai cùng muốn không.</div>'
    else act = `<button class="good" ${can(v, l.price) ? '' : 'disabled'} data-do="act" data-a='{"type":"buyLot","lot":${l.id}}'>${v.phase === 'open' ? 'Lên kế hoạch mua' : 'Mua lô này'}, ${xu(l.price)}</button>${can(v, l.price) ? '' : `<div class="small minus">Còn thiếu ${xu(l.price - free(v))}.</div>`}`
  }
  if ((own && !l.building) || (planned && l.owner === null)) act += buildList(v, l)
  if (own && l.building) {
    if (l.building === 'branch') act += `<button class="gold" data-do="visit" data-id="${l.branchId}">Vào xem quán</button>`
    if (!l.start) act += confirmBtn('pha' + l.id, { type: 'demolish', lot: l.id }, 'Phá công trình', 'Chắc chắn phá?', v.phase === 'open')
  }
  if (own && !l.start && l.building !== 'branch') act += confirmBtn('ban' + l.id, { type: 'sellLot', lot: l.id }, `Bán lại cho thành phố (${pct(CONFIG.land.sellBack)} giá đất)`, 'Chắc chắn bán?', v.phase === 'open')
  if (l.owner !== null && !own) {
    if (l.branchId) act += `<button data-do="visit" data-id="${l.branchId}">Ghé xem quán này</button>`
    const price = l.value * CONFIG.takeover.priceFactor
    const why = l.start ? 'Lô khởi đầu không thể bị thâu tóm.' : !near ? 'Phải có đất kề bên mới thâu tóm được.' : l.protectedUntil > v.day ? `Được bảo vệ đến ngày ${l.protectedUntil}.` : v.me.takeoverWait > 0 ? `Chờ ${v.me.takeoverWait} ngày nữa mới thâu tóm tiếp được.` : v.phase === 'open' ? 'Chỉ thâu tóm khi đóng cửa.' : free(v) < price ? `Cần ${xu(price)}.` : ''
    act += why ? `<div class="soft">Thâu tóm: ${why}</div>` : confirmBtn('thau' + l.id, { type: 'takeover', lot: l.id }, `Đề nghị thâu tóm, ${xu(price)}`, `Đặt cọc ${xu(price)}?`, false, 'main')
  }
  return `<div class="box col"><h3>${lotName(l)}</h3><div class="kv">
    <span>Chủ đất</span><span>${l.owner === null ? 'Chưa có' : `${badge(v, l.owner, 22)} ${esc(v.players[l.owner]!.name)}`}</span>
    <span>Công trình</span><span>${l.building ? (l.building === 'branch' ? TIERS[l.tier] : CONFIG.buildings[l.building].name) : 'Chưa có'}</span>
    <span>Giá đất</span><span>${xu(l.price)}</span>
    ${l.building ? `<span>Giá trị cả công trình</span><span>${xu(l.value)}</span>` : ''}
    ${l.protectedUntil > v.day && l.owner !== null ? `<span>Bảo vệ đến</span><span>ngày ${l.protectedUntil}</span>` : ''}</div>${act}</div>`
}

function buildList(v: ClientView, l: LotView) {
  if (v.me.plans.some((p) => p.kind === 'build' && p.lot === l.id)) return '<div class="tip">Đã có kế hoạch xây trên lô này.</div>'
  return `<div class="b">Xây gì trên lô này?</div>${(Object.keys(CONFIG.buildings) as BuildingType[])
    .map((k) => {
      const b = CONFIG.buildings[k]
      const cost = v.buildCosts[k]
      const extra = k === 'takeaway' ? ` Khoảng ${num((CONFIG.buildingEffect.takeawayIncome[l.zone] * v.me.reputation) / 3)} xu mỗi ngày.` : ''
      const off = (k === 'school' && v.me.school) || !can(v, cost)
      return `<div class="row sp" style="border-top:1px solid var(--c-line);padding-top:8px"><div class="grow"><div class="b">${b.name}</div><div class="small soft">${b.desc}${extra} Phí ${b.upkeep} xu/ngày.</div></div><button class="gold" ${off ? 'disabled' : ''} data-do="act" data-a='${JSON.stringify({ type: 'build', lot: l.id, building: k })}'>${num(cost)} xu</button></div>`
    })
    .join('')}`
}
const confirmBtn = (key: string, a: object, text: string, sure: string, off: boolean, cls = '') =>
  S.confirm === key ? `<div class="row"><button class="main grow" data-do="act" data-a='${JSON.stringify(a)}'>${sure}</button><button data-do="unconfirm">Thôi</button></div>` : `<button class="${cls}" ${off ? 'disabled' : ''} data-do="confirm" data-key="${key}">${text}${off ? ' (khi đóng cửa)' : ''}</button>`

// ---------- nhân sự ----------

export function staffPanel(v: ClientView): string {
  const tabs = [['doi', `Đội của tôi (${v.me.staff.length})`], ['cho', `Chợ việc (${v.market.length})`], ['moi', `Mời về (${v.poachable.length})`]] as const
  const filter = `<select data-do="role" aria-label="Lọc theo vị trí"><option value="all">Mọi vị trí</option>${(Object.keys(ROLE_NAMES) as Role[]).map((r) => `<option value="${r}" ${S.roleFilter === r ? 'selected' : ''}>${ROLE_NAMES[r]}</option>`).join('')}</select>`
  const ok = (r: Role) => S.roleFilter === 'all' || S.roleFilter === r
  const b = v.branches.find((x) => x.id === S.branch) ?? v.branches[0]
  let body = ''
  if (S.staffTab === 'doi') {
    const list = v.me.staff.filter((s) => ok(s.role) && (v.branches.length < 2 || s.branchId === b?.id))
    body = branchTabs(v) + `<div class="small soft">Tổng lương ${xu(v.me.wages)} mỗi ngày.${b ? ` ${esc(b.name)}: ${v.me.staff.filter((s) => s.branchId === b.id).length}/${b.staffCap} chỗ.` : ''}</div>`
    body += list
      .map((s) => {
        const wage = S.wageEdit[s.id] ?? s.wage
        const trained = s.trainedDay === v.day
        const planned = v.me.plans.some((p) => p.kind === 'train' && p.staff === s.id)
        const foot = `<div class="row sp" style="margin-top:8px"><span class="small">Lương hợp lý ${num(s.fair)}<br>Bận rộn ${pct(s.load)}</span>${stepper('wage', s.id, num(wage))}</div>
        <div class="row wrap" style="margin-top:8px">
          ${s.level >= 10 ? '<span class="tag">Cấp cao nhất</span>' : `<button class="good grow" ${trained || planned || !can(v, s.trainCost) ? 'disabled' : ''} data-do="act" data-a='{"type":"train","staff":${s.id}}'>${planned ? 'Sẽ học khi đóng cửa' : trained ? 'Đã học hôm nay' : `Đào tạo ${num(s.trainCost)} xu`}</button>`}
          ${confirmBtn('nghi' + s.id, { type: 'fire', staff: s.id }, 'Cho nghỉ', 'Cho nghỉ thật?', false)}
          ${v.branches.length > 1 ? `<select data-do="move" data-id="${s.id}" aria-label="Chuyển chi nhánh">${v.branches.map((x) => `<option value="${x.id}" ${x.id === s.branchId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
        </div>`
        return staffCard({ ...s, speed: staffSpeed(s.star, s.level), wage: s.wage, mood: s.mood }, foot)
      })
      .join('')
    if (!list.length) body += '<div class="tip">Chưa có ai ở vị trí này. Hãy sang Chợ việc để tuyển.</div>'
  } else if (S.staffTab === 'cho') {
    body = branchTabs(v) + `<div class="tip small">Chợ dùng chung cho mọi người chơi, mỗi ngày làm mới một lần. Ai trả lương cao hơn sẽ được.</div>`
    body += v.market
      .filter((c) => ok(c.role))
      .map((c) => {
        const wage = S.wageEdit[c.id] ?? c.myOffer ?? Math.max(c.ask, c.fair)
        const rivals = c.rivals ? `<span class="minus small">${c.rivals} quán khác đang mời</span>` : '<span class="small soft">Chưa ai mời</span>'
        const foot = `<div class="row sp" style="margin-top:8px"><span>${rivals}${c.endsIn !== null ? `<br><span class="small">Chọn quán sau ${Math.ceil(c.endsIn)} giây</span>` : ''}</span>${stepper('wage', c.id, num(wage))}</div>
        <div class="row" style="margin-top:8px"><button class="good grow" data-do="hire" data-id="${c.id}" data-wage="${wage}">${c.myOffer !== null ? `Đã mời ${num(c.myOffer)} xu${wage !== c.myOffer ? ', đổi giá' : ''}` : `Mời với lương ${num(wage)} xu`}</button>${c.myOffer !== null ? `<button data-do="act" data-a='{"type":"cancelHire","candidate":${c.id}}'>Rút lại</button>` : ''}</div>`
        return staffCard({ ...c, speed: staffSpeed(c.star, c.level), wage: c.ask, wageLabel: 'Muốn ít nhất', mood: null }, foot)
      })
      .join('')
  } else {
    body = '<div class="tip small">Nhân viên đang chán nản ở quán đối thủ. Cuối ngày họ sẽ sang nếu chủ cũ không kịp tăng lương.</div>'
    body += v.poachable
      .filter((s) => ok(s.role))
      .map((s) => {
        const wage = S.wageEdit[s.id] ?? s.myOffer ?? s.need
        return staffCard({ ...s, speed: staffSpeed(s.star, s.level), wage: s.need, wageLabel: 'Trả ít nhất' }, `<div class="row sp" style="margin-top:8px"><span class="small">Đang làm cho<br>${badge(v, s.owner, 20)} ${esc(v.players[s.owner]!.name)}</span>${stepper('wage', s.id, num(wage))}</div><button class="good" style="width:100%;margin-top:8px" data-do="poach" data-id="${s.id}" data-wage="${wage}">${s.myOffer !== null ? `Đã mời ${num(s.myOffer)} xu` : 'Mời về làm'}</button>`)
      })
      .join('')
    if (!v.poachable.length) body += '<div class="box">Hiện không có ai muốn đổi chỗ làm.</div>'
  }
  return `${head('Nhân sự')}<div class="body"><div class="tabs">${tabs.map(([k, t]) => `<button class="${S.staffTab === k ? 'on' : ''}" data-do="stafftab" data-k="${k}">${t}</button>`).join('')}</div>${filter}${body}</div>`
}

// ---------- thực đơn ----------

export function menuPanel(v: ClientView): string {
  const last = v.me.reports[v.me.reports.length - 1]
  const mine = DISHES.filter((d) => v.me.unlocked.includes(d.id))
  const locked = v.dishes.filter((d) => !v.me.unlocked.includes(d.id))
  const row = (id: string) => {
    const d = DISH_BY_ID[id]!
    const on = v.me.menu.includes(id)
    const price = v.me.prices[id] ?? d.price
    const r = price / d.price
    return `<div class="dish ${on ? '' : 'off'}"><div class="row sp"><span class="nm">${d.name}</span><label class="check" style="min-height:44px"><input type="checkbox" data-do="dish" data-id="${id}" ${on ? 'checked' : ''}/> Bán</label></div>
      <div class="row sp"><span class="small">Vốn ${num(d.cost)}, lãi <span class="${price > d.cost ? 'plus' : 'minus'}">${signed(price - d.cost)}</span><br><span class="soft">${r > 1.25 ? 'Khá đắt' : r < 0.85 ? 'Rẻ' : 'Giá vừa phải'}${last?.stats.dishes[id] ? `, hôm trước bán ${last.stats.dishes[id]} phần` : ''}</span></span>${stepper('price', id, num(price))}</div></div>`
  }
  const next = locked
    .map((d) => {
      const x = DISH_BY_ID[d.id]!
      const ready = v.day >= d.day
      return `<div class="box row sp"><div class="grow"><div class="b">${x.name}</div><div class="small soft">${KIND_NAMES[x.kind]}, giá gợi ý ${num(x.price)} xu, vốn ${num(x.cost)} xu</div></div>${ready ? `<button class="gold" ${free(v) >= d.cost ? '' : 'disabled'} data-do="act" data-a='{"type":"unlockDish","dish":"${d.id}"}'>Học ${num(d.cost)} xu</button>` : `<span class="tag">Từ ngày ${d.day}</span>`}</div>`
    })
    .join('')
  const kinds = [...new Set(mine.map((d) => d.kind))]
  return `${head('Thực đơn')}<div class="body">
    <div class="menu-paper"><h3>Thực đơn hôm nay</h3><div class="small" style="text-align:center">Đang bán ${v.me.menu.length} món, dùng chung cho mọi chi nhánh</div>
    ${kinds.map((k) => `<div style="margin-top:14px;font:700 16px var(--f-title);color:var(--c-tomato-deep)">${KIND_NAMES[k]}</div>${mine.filter((d) => d.kind === k).map((d) => row(d.id)).join('')}`).join('')}</div>
    ${v.me.menu.length > CONFIG.policy.menuFreeDishes ? `<div class="warn small">Bán hơn ${CONFIG.policy.menuFreeDishes} món thì bếp chậm lại, mỗi món thêm mất ${pct(CONFIG.policy.menuSlow)}.</div>` : ''}
    <button data-do="allprice" data-d="-1">Giảm giá tất cả 5%</button><button data-do="allprice" data-d="1">Tăng giá tất cả 5%</button>
    ${locked.length ? `<h3>Món mới để học</h3>${next}` : '<div class="tip">Bạn đã học hết 20 món!</div>'}</div>`
}

// ---------- báo cáo ----------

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
    ${profitChart(v)}${assetChart(v)}
    ${plansBox(v)}
    <div class="box col"><h3>Ngân hàng</h3><div class="kv"><span>Đang nợ</span><span>${xu(v.me.debt)}</span><span>Còn vay được</span><span>${xu(room)}</span><span>Lãi mỗi ngày</span><span>${pct(CONFIG.bank.interestPerDay)}</span></div>
      <div class="row sp"><span>Số tiền</span>${stepper('loan', 0, num(S.loan))}</div>
      <div class="row"><button class="gold grow" ${room >= S.loan ? '' : 'disabled'} data-do="act" data-a='{"type":"borrow","amount":${S.loan}}'>Vay</button><button class="good grow" ${v.me.debt > 0 ? '' : 'disabled'} data-do="act" data-a='{"type":"repay","amount":${Math.min(S.loan, v.me.debt)}}'>Trả nợ</button></div>
      <div class="small soft">Số dư âm ${CONFIG.bankruptcy.days} ngày liên tiếp là phá sản.${v.me.negativeDays ? ` <span class="minus">Bạn đã âm ${v.me.negativeDays} ngày.</span>` : ''}</div></div>
    <div class="box"><h3>Tài sản của bạn</h3><table class="t2">${line('Tiền', Math.round(v.me.cash))}${line('Đất và công trình', v.lots.filter((l) => l.owner === v.you).reduce((a, l) => a + l.value, 0))}${line('Thưởng danh tiếng', Math.round(v.me.reputation * CONFIG.win.reputationBonus))}${line('Nợ vay', -v.me.debt)}</table></div>
  </div>`
}
export { when }
