import { CONFIG } from '../../shared/config.ts'
import { CUISINES, CUISINE_NAMES, DISH, type Cuisine } from '../../shared/data/dishes.ts'
import { START_SHOPS } from '../../shared/rules/engine.ts'
import { hoursToDays } from '../../shared/rules/pace.ts'
import type { AiLevel } from '../../shared/types.ts'
import { iconSvg } from './icons.ts'
import { S } from '../state.ts'
import { PLAYER_STYLES } from '../theme.ts'
import { dishPic } from './bits.ts'
import { esc } from './html.ts'

export const daysText = (h: number) => `${h} giờ (${hoursToDays(h)} ngày)`

export function hoursPicker(h: number, custom: boolean, endless: boolean | null) {
  return `<div class="col"><div class="b">Chơi trong bao lâu? <span class="soft small">Tính theo tốc độ x1</span></div>
    <div class="opts">${CONFIG.time.hourPresets.map((x) => `<button class="${!custom && !endless && h === x ? 'on' : ''}" data-do="hours" data-h="${x}">${daysText(x)}</button>`).join('')}
    <button class="${custom && !endless ? 'on' : ''}" data-do="hourscustom">Tùy chỉnh</button>${endless === null ? '' : `<button class="${endless ? 'on' : ''}" data-do="endless">Vô tận</button>`}</div>
    ${custom && !endless ? `<label class="row"><input class="grow" type="range" name="gio" min="${CONFIG.time.minHours}" max="${CONFIG.time.maxHours}" step="1" value="${h}" data-do="hourslide" aria-label="Số giờ chơi"/><b style="width:150px" class="right num">${daysText(h)}</b></label>` : ''}</div>`
}

const levels = (cur: AiLevel, attr: (l: AiLevel) => string) => (Object.keys(CONFIG.ai.levels) as AiLevel[]).map((l) => `<button class="${cur === l ? 'on' : ''}" ${attr(l)}>${CONFIG.ai.levels[l].name}</button>`).join('')

/** Ba món tiêu biểu để người chơi hình dung từng hướng */
const SAMPLE: Record<Cuisine, [string, string[]]> = {
  chauA: ['Phở, bún, cơm, mì, dim sum', ['Phở bò', 'Cơm tấm sườn', 'Sushi thượng hạng']],
  chauAu: ['Mì Ý, bánh nướng, thịt hầm, phô mai', ['Mì Ý sốt cà chua', 'Mì lá nướng', 'Súp củ dền']],
  chauMy: ['Bánh mì kẹp, thịt nướng, taco, gà rán', ['Bánh mì kẹp bò phô mai', 'Bánh taco heo nướng', 'Ngô nướng đường phố']],
  trungDong: ['Kebab, cơm thập cẩm, bánh dẹt, món hầm', ['Thịt xiên Adana', 'Gà hầm chanh muối', 'Bánh mì cỏ xạ hương']],
}
const sample = (c: Cuisine) => Object.values(DISH).filter((d) => d.cuisine === c && SAMPLE[c][1].includes(d.name))
export function cuisinePicker(cur: Cuisine, doit = 'cuisine') {
  return `<div class="col"><div class="b">Hướng ẩm thực của quán</div><div class="cuisines">${CUISINES.map((c) => `<button class="${cur === c ? 'on' : ''}" data-do="${doit}" data-k="${c}" aria-pressed="${cur === c}"><span class="row">${sample(c).map((d) => dishPic(d, 44)).join('')}</span><b>${CUISINE_NAMES[c]}</b><span class="small">${SAMPLE[c][0]}</span></button>`).join('')}</div></div>`
}

const count = (what: string, n: number, lo: number, hi: number, text: string) =>
  `<span class="stepper"><button data-do="setup" data-k="${what}" data-d="-1" ${n <= lo ? 'disabled' : ''} aria-label="Bớt">−</button><output>${text}</output><button data-do="setup" data-k="${what}" data-d="1" ${n >= hi ? 'disabled' : ''} aria-label="Thêm">+</button></span>`
export const smallMax = (mains: number) => Math.min(CONFIG.start.maxSmall, CONFIG.start.maxTotal - mains)
const smallRow = (n: number, mains: number) => `<div class="row sp wrap"><div class="grow"><div class="b">Nhà đầu tư nhỏ</div><div class="small soft">Máy chơi, mỗi người tối đa ${CONFIG.small.maxShops} quán, không tính vào người thắng. Bạn có thể mua lại quán của họ.</div></div>${count('small', Math.min(n, smallMax(mains)), 0, smallMax(mains), `${Math.min(n, smallMax(mains))} người`)}</div>`
const openAllRow = (on: boolean) => `<label class="check"><input type="checkbox" name="mohet" data-do="openall" ${on ? 'checked' : ''}/><span>Mở hết tính năng từ đầu <span class="small soft">(dành cho người đã quen; bỏ trống thì mở dần theo cấp nhà hàng)</span></span></label>`

export function homeScreen(): string {
  const f = S.form
  const tabs = [['may', 'Chơi với máy'], ['ban', 'Chơi với bạn'], ['tiep', `Chơi tiếp${S.saves.length ? ` (${S.saves.length})` : ''}`]] as const
  const who = `<div class="grid2"><label>Tên của bạn<input id="f-name" data-do="form" data-k="name" maxlength="16" value="${esc(f.name)}" placeholder="Ông Chủ Nhỏ" autocomplete="off"/></label><label>Tên quán<input id="f-shop" data-do="form" data-k="shop" maxlength="22" value="${esc(f.shop)}" placeholder="${START_SHOPS[0]}" autocomplete="off"/></label></div>`
  let body = ''
  if (S.homeTab === 'may') {
    const bots = f.bots.filter((b) => b.on).length
    const D = CONFIG.start
    body = `${who}${cuisinePicker(f.cuisine)}<div class="box row sp wrap"><div class="grow"><div class="b">Chơi nhanh</div><div class="small soft">${D.defaultPlayers} đối thủ chính (kể cả bạn), ${D.defaultSmall} nhà đầu tư nhỏ, ${daysText(3)}. Tính năng mở dần để dễ làm quen.</div></div><button class="main" style="font-size:20px;min-height:54px" data-do="quick">Chơi ngay</button></div>
      <button data-do="moresetup" aria-expanded="${f.more}">${f.more ? 'Ẩn phần tự chỉnh' : 'Tự chỉnh số người, thời gian, độ khó'}</button>
      ${f.more ? `<div class="row sp wrap"><div class="grow"><div class="b">Đối thủ chính</div><div class="small soft">Những người tranh ngôi đầu, tính cả bạn.</div></div>${count('mains', bots + 1, D.minPlayers, D.maxPlayers, `${bots + 1} người`)}</div>
      <div class="bots">${f.bots.map((b, i) => (b.on ? `<div class="row"><span class="pcolor">${iconSvg(PLAYER_STYLES[i + 1]!.color, PLAYER_STYLES[i + 1]!.icon, 28)}</span><span style="width:58px">Máy ${i + 1}</span><div class="tabs" style="width:230px">${levels(b.level, (l) => `data-do="botlevel" data-i="${i}" data-l="${l}"`)}</div></div>` : '')).join('')}</div>
      ${smallRow(f.small, bots + 1)}${openAllRow(f.openAll)}${hoursPicker(f.hours, f.custom, f.endless)}
      ${f.endless ? '<div class="small soft">Vô tận: không giới hạn ngày, chiếm nhiều đất cũng không kết thúc, chỉ thua khi phá sản.</div>' : ''}
      <button class="main" style="font-size:20px;min-height:54px" data-do="solo">Mở quán thôi!</button>` : ''}`
  } else if (S.homeTab === 'ban') {
    body = `${who}${cuisinePicker(f.cuisine)}<div class="grid2"><div class="box col"><h3>Vào phòng của bạn bè</h3><input id="f-code" data-do="form" data-k="code" maxlength="6" value="${esc(f.code)}" placeholder="Mã 6 ký tự" style="text-transform:uppercase;letter-spacing:4px;font-weight:700" autocomplete="off" aria-label="Mã phòng"/><button class="good" data-do="join">Vào phòng</button></div>
      <div class="box col"><h3>Tạo phòng mới</h3><div class="grow">Bạn nhận một mã 6 ký tự để gửi cho bạn bè. Chỗ trống có thể thêm máy.</div><button class="main" data-do="create">Tạo phòng</button></div></div>`
  } else {
    body = S.saves.length
      ? S.saves
          .map((g) => `<div class="box row sp wrap"><div class="grow"><b>${g.solo ? 'Chơi với máy' : `Phòng ${g.code}`}</b>${g.problem ? '' : `, ngày ${g.day}${g.totalDays ? `/${g.totalDays}` : ' (Vô tận)'}`}${g.status === 'ended' ? ', đã kết thúc' : ''}${g.problem ? `<div class="small minus">${esc(g.problem)}</div>` : ''}<div class="small soft">${g.names.map(esc).join(', ')}. Lưu lúc ${new Date(g.updated).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</div></div>${g.problem ? '' : `<button class="good" data-do="resume" data-code="${g.code}">${g.status === 'ended' ? 'Xem lại' : 'Chơi tiếp'}</button>`}${g.solo ? (S.confirm === g.code ? `<button class="main" data-do="delsave" data-code="${g.code}">Xóa thật?</button>` : `<button data-do="confirm" data-key="${g.code}">Xóa</button>`) : ''}</div>`)
          .join('')
      : '<div class="tip">Chưa có ván nào được lưu. Ván chơi tự lưu sau mỗi ngày trong game.</div>'
  }
  return `<div id="home"><div class="homebox"><div class="row sp wrap"><div><div class="logo">Phố Ẩm Thực</div><div class="soft">Từ quán vỉa hè đến ông chủ của cả con phố</div></div><button data-do="modal" data-k="caidat">Cài đặt</button></div>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="${S.homeTab === k ? 'on' : ''}" data-do="hometab" data-k="${k}">${t}</button>`).join('')}</div>${S.online ? '' : '<div class="warn">Đang kết nối với máy chủ...</div>'}${body}</div></div>`
}

export function lobbyScreen(): string {
  const l = S.lobby!
  const me = l.seats.find((s) => s.you)!
  const url = `${location.origin}/?phong=${l.code}`
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname)
  return `<div id="home"><div class="homebox"><div class="row sp wrap"><div><div class="soft">Mã phòng, gửi cho bạn bè</div><div class="code">${l.code}</div></div><button class="gold" data-do="copy" data-t="${esc(local ? l.code : url)}">${local ? 'Chép mã phòng' : 'Chép đường dẫn mời'}</button></div>
    <div class="col">${l.seats
      .map((s) => `<div class="box row wrap"><span class="pcolor">${iconSvg(PLAYER_STYLES[s.id]!.color, PLAYER_STYLES[s.id]!.icon, 34)}</span><div class="grow"><b>${esc(s.name)}</b>${s.you ? ' (bạn)' : ''}${s.host ? ' <span class="tag">Chủ phòng</span>' : ''}<div class="small soft">${esc(s.shop)}, món ${CUISINE_NAMES[s.cuisine]}${s.isAI ? `. ${CONFIG.ai.personalities[s.personality].name}` : ''}</div></div>${s.isAI ? (me.host ? `<div class="tabs" style="width:220px">${levels(s.level, (x) => `data-do="lobbylevel" data-seat="${s.id}" data-l="${x}"`)}</div><button data-do="removeseat" data-seat="${s.id}" aria-label="Bớt máy này">✕</button>` : `<span class="tag">Máy, mức ${CONFIG.ai.levels[s.level].name}</span>`) : ''}</div>`)
      .join('')}
    ${l.seats.length < CONFIG.start.maxPlayers && me.host ? `<button data-do="addbot">Thêm máy (đang có ${l.seats.length}/${CONFIG.start.maxPlayers} đối thủ chính)</button>` : ''}</div>
    ${cuisinePicker(me.cuisine, 'lobbycuisine')}
    ${me.host ? smallRow(l.small, l.seats.length) + openAllRow(l.openAll) + hoursPicker(l.hours, S.form.custom || !CONFIG.time.hourPresets.includes(l.hours), null) : `<div class="tip">Thời lượng: <b>${daysText(l.hours)}</b>. Nhà đầu tư nhỏ: <b>${Math.min(l.small, smallMax(l.seats.length))}</b>. ${l.openAll ? 'Mở hết tính năng từ đầu.' : 'Tính năng mở dần theo cấp nhà hàng.'} Đang chờ chủ phòng bắt đầu.</div>`}
    <div class="row"><button data-do="leave">Rời phòng</button>${me.host ? `<button class="main grow" style="font-size:19px" ${l.seats.length < 2 ? 'disabled' : ''} data-do="start">${l.seats.length < 2 ? 'Chờ thêm người hoặc thêm máy' : 'Bắt đầu'}</button>` : ''}</div></div></div>`
}
