import './style.css'
import { CONFIG } from '../shared/config.ts'
import { DISH, type Cuisine } from '../shared/data/dishes.ts'
import type { LobbyView, Live, SavedGame, VoteKind } from '../shared/protocol.ts'
import { ITEM } from '../shared/data/shop.ts'
import { countAt, groupOf, levelAt, placeLoose, roomSize, setLevel, tableCap } from '../shared/rules/layout.ts'
import { FEATURE_INFO, FEATURES } from '../shared/rules/unlock.ts'
import { cityHour, shiftOf } from '../shared/rules/pace.ts'
import { enhanceCost } from '../shared/rules/staff.ts'
import type { Action, Feature, Placed, Rotation } from '../shared/types.ts'
import type { BranchView, ClientView } from '../shared/view.ts'
import { coin, play, setAudio, setScene, unlockAudio } from './audio.ts'
import { act, send, socket } from './net.ts'
import { S, saveSettings, type PanelId } from './state.ts'
import { applyTheme, FONTS, PLAYER_STYLES, RARITY_STYLES, SIZE } from './theme.ts'
import { demoBranch } from './demo.ts'
import { CityScene } from './three/city.ts'
import { FxScene, type FxPlay } from './three/fx.ts'
import { RoomScene } from './three/room.ts'
import { QUALITY_NAMES, Stage, webglOk } from './three/stage.ts'
import { setOnShot, shootNext } from './three/thumbs.ts'
import { esc, morph } from './ui/html.ts'
import { ICON } from './ui/icons.ts'
import { bankState, loanAt } from './ui/bank.ts'
import { current, lockText, floorButtons } from './ui/bits.ts'
import { goalPlace } from './ui/goalnav.ts'
import { nearLots } from './ui/map.ts'
import { arrangeBar, styled } from './ui/arrange.ts'
import { homeScreen, lobbyScreen, smallMax } from './ui/home.ts'
import { auctionBoard, eventBar, modals, navBar, settingsModal, topBar } from './ui/overlays.ts'
import { firstPage, fitPages, showPart, turnPage, watchPages } from './ui/pages.ts'
import { PANELS } from './ui/panels.ts'
import { skillModal, smashModal } from './ui/staff.ts'
import { coach, TUTORIAL } from './ui/tutorial.ts'

applyTheme()
const ui = document.getElementById('ui')!
ui.innerHTML = '<div id="game" class="hide"><div id="top"></div><div id="eventbar"></div><div id="weather"></div><div id="panel" class="hide"><div id="sheet"></div><div id="pager"></div></div><div id="nav"></div><div id="cam"></div></div><div id="toasts" aria-live="polite"></div><div id="over"></div><div id="front"></div><button id="fxskip" data-do="skipfx">Bỏ qua</button><div id="loading" class="hide"><h1>Phố Ẩm Thực</h1><div class="b" id="loadtext">Đang dựng thành phố...</div><div class="bar" role="progressbar" aria-label="Tiến độ dựng thành phố"><i id="loadbar"></i></div></div>'
const $ = (id: string) => document.getElementById(id)!

// ---------- sân khấu 3D ----------

if (!webglOk()) {
  $('front').innerHTML = `<div class="nogl"><h1>Phố Ẩm Thực</h1><div class="box"><h2>Trình duyệt chưa mở được đồ họa 3D</h2><p>Game cần WebGL 2 để vẽ quán và thành phố. Hãy thử lần lượt:</p><ol><li>Mở game bằng Chrome, Edge hoặc Firefox bản mới.</li><li>Bật "Dùng tính năng tăng tốc đồ họa" (tăng tốc phần cứng) trong phần cài đặt của trình duyệt rồi mở lại.</li><li>Cập nhật trình điều khiển card màn hình.</li></ol><button class="main" onclick="location.reload()">Thử lại</button></div></div>`
  throw new Error('Không mở được WebGL 2')
}
await Promise.all([document.fonts.load(`800 20px ${FONTS.title}`, 'Phở Ẩm Thực'), document.fonts.load(`700 20px ${FONTS.title}`, 'Phở Ẩm Thực'), document.fonts.load(`700 16px ${FONTS.body}`, 'Khu phố')]).catch(() => {})
const stage = new Stage($('stage'))
const quan = new RoomScene()
const bando = new CityScene()
stage.add(quan)
stage.add(bando)
const fx = new FxScene()
stage.add(fx)
fx.onHit = () => play('dap')
stage.extra = shootNext
let shots: ReturnType<typeof setTimeout> | undefined
setOnShot(() => {
  // gom nhiều ảnh vừa chụp vào một lần vẽ giao diện
  clearTimeout(shots)
  shots = setTimeout(render, 60)
})
stage.onQuality = (q) => {
  const rank = ['thap', 'vua', 'cao']
  const lower = rank.indexOf(q) < rank.indexOf(S.quality)
  S.quality = q
  if (stage.auto && lower) toast(`Máy đang chậm, đồ họa tự hạ xuống mức ${QUALITY_NAMES[q]}. Đổi lại trong Cài đặt.`)
}
addEventListener('resize', () => {
  if (S.panel) fitPages($('panel'), $('pager'))
  insets()
})
watchPages($('panel'), () => render())
if (import.meta.env.DEV) Object.assign(window, { S, quan, bando, stage, fx, showFx, lookAtBranch: lookAt })

/** Chiếu một cảnh 3D ngắn rồi trở lại chỗ cũ; giảm chuyển động thì bỏ qua luôn */
function showFx(p: FxPlay, done: () => void = () => {}) {
  if (S.settings.still || document.hidden || S.edit || stage.view === null) return done()
  document.body.classList.add('fx')
  stage.show(fx)
  fx.play(p, () => {
    document.body.classList.remove('fx')
    showScene()
    done()
  })
}
function showScene(fade = 0) {
  if (fx.on) return
  stage.show(S.screen === 'game' && (S.panel === 'bando' || (S.preview && ITEM[S.preview]?.group === 'matTien')) ? bando : quan, fade)
  insets()
}
/** Dựng sẵn cả thành phố lúc vào ván, để mở bản đồ là có ngay */
async function buildCity(v: ClientView) {
  $('loading').classList.remove('hide')
  await bando.prepare(v, (f) => {
    $('loadbar').style.width = `${Math.round(f * 100)}%`
    $('loadtext').textContent = f < 1 ? `Đang dựng thành phố, ${Math.round(f * 100)}%` : 'Sắp xong...'
  })
  // vẽ thử hai khung để card đồ họa nạp sẵn
  stage.view = bando
  await new Promise((r) => setTimeout(r, 120))
  stage.view = null
  bando.look(v.branches[0]?.lot ?? null)
  showScene()
  $('loading').classList.add('hide')
}
/** Từ bản đồ bay vào một quán */
let diving = 0
function flyTo(lot: number) {
  if (S.settings.still || stage.view !== bando) return showScene()
  bando.dive(lot)
  const me = ++diving
  setTimeout(() => me === diving && showScene(200), 380)
}
function insets() {
  const game = S.screen === 'game'
  const small = innerHeight <= 500
  bando.reduceMotion = S.settings.still
  const bar = S.edit ? (document.querySelector('.arrange') as HTMLElement | null) : null
  const right = bar && small ? bar.offsetWidth : game && S.panel ? $('panel').offsetWidth : 0
  const bottom = bar ? (small ? 6 : bar.offsetHeight + 14) : small ? 52 : 78
  const i = { top: game ? (small ? 48 : SIZE.topbar) + 8 : 0, bottom: game ? bottom : 0, right }
  quan.setInsets(i)
  bando.setInsets(i)
}
quan.onPay = () => S.view && S.live?.branch?.owner === S.view.you && coin()
quan.onStaffClick = (id) => {
  const s = S.view?.me.staff.find((x) => x.id === id)
  if (!s || S.screen !== 'game') return
  S.staffTab = 'doi'
  S.roleFilter = s.role
  openPanel('nhansu')
}
quan.onEditSelect = (id) => {
  if (!S.edit) return
  S.edit.sel = id
  editChanged(false)
}
quan.onEditMove = (id, x, y) => {
  const it = S.edit?.items.find((i) => i.id === id)
  if (!it) return
  it.x = x
  it.y = y
  editChanged()
}
bando.onSelect = (lot) => {
  play('bam')
  S.lot = lot
  S.confirm = ''
  S.kind = null
  bando.select(lot)
  render()
  firstPage($('panel'))
  showPart($('panel'), document.querySelector('.lotbox'))
}

// ---------- vẽ giao diện ----------

function render(force = false) {
  document.body.classList.toggle('still', S.settings.still)
  const inGame = S.screen === 'game' && S.view && S.live
  $('game').classList.toggle('hide', !inGame)
  if (inGame) {
    const v = S.view!
    morph($('top'), topBar(v))
    morph($('nav'), navBar(v))
    morph($('cam'), camBar())
    morph($('eventbar'), eventBar(v))
    $('panel').classList.toggle('hide', !S.panel)
    $('nav').classList.toggle('shift', !!S.panel)
    $('nav').classList.toggle('hide', !!S.edit)
    $('eventbar').classList.toggle('hide', !!S.edit)
    $('eventbar').classList.toggle('slim', !!S.panel)
    if (S.panel) {
      morph($('sheet'), PANELS[S.panel](v), force)
      fitPages($('panel'), $('pager'))
    }
    $('weather').className = v.event?.type === 'muaBao' ? 'rain' : v.event?.type === 'leHoi' ? 'flags' : ''
    const popup = S.skillFor !== null ? skillModal(v) : S.smash ? smashModal(v) : ''
    morph($('over'), (S.edit ? arrangeBar(v) : '') + auctionBoard(v) + (S.edit || popup || (S.panel && innerWidth < 760) ? '' : coach(v)) + popup + modals(v), force)
    morph($('front'), '')
  } else {
    morph($('over'), S.modal ? settingsModal(false) : '')
    morph($('front'), S.screen === 'lobby' && S.lobby ? lobbyScreen() : homeScreen())
  }
}

const camBar = () => ([['xoaytrai', 'Xoay trái'], ['xoayphai', 'Xoay phải'], ['tru', 'Thu nhỏ'], ['cong', 'Phóng to']] as const).map(([k, t]) => `<button data-do="cam" data-k="${k}" aria-label="${t}" title="${t}">${ICON[k]}</button>`).join('') + floorBar()
/** Nút đổi tầng, chỉ có khi đang xem một quán nhiều tầng */
const floorBar = () => {
  const n = 1 + (S.live?.branch?.upper.length ?? 0)
  return n < 2 || S.panel === 'bando' || S.edit ? '' : floorButtons(n, Math.min(S.floor, n - 1))
}
function setFloor(f: number) {
  S.floor = f
  quan.setLevel(f)
}

function openPanel(p: PanelId | null, auto = false) {
  const was = S.panel
  if (S.preview && p !== 'cuahang') setPreview(null)
  S.panel = p
  S.autoOpened = auto
  S.confirm = ''
  S.more = 12
  if (p === 'bando' && was !== 'bando') {
    diving++
    void send('focus', { map: true })
    const lot = S.live?.branch?.lot
    if (lot !== undefined && !S.settings.still) bando.dive(lot, true)
    showScene(S.settings.still ? 0 : 160)
  } else if (was === 'bando' && p !== 'bando') {
    void send('focus', { map: false })
    const lot = S.view?.lots.find((l) => l.branchId !== null && l.branchId === S.focus)?.id
    lot === undefined ? showScene() : flyTo(lot)
  }
  render()
  insets()
  if (was !== p) toTop()
}

export function toast(text: string, tone: 'tin' | 'tot' | 'xau' = 'tin') {
  const box = $('toasts')
  if ([...box.children].some((c) => c.textContent === text)) return
  const el = document.createElement('div')
  el.className = `toast ${tone}`
  el.innerHTML = esc(text)
  box.append(el)
  while (box.children.length > 4) box.firstChild!.remove()
  setTimeout(() => el.remove(), 6000)
}

// ---------- ngắm thử đồ làm đẹp ----------

/** Quán đang chiếu, kèm món đang ngắm thử; chỉ đổi hình trên máy này */
function shown(b: BranchView): BranchView {
  const it = S.preview ? ITEM[S.preview] : undefined
  if (!it || S.edit || b.owner !== S.view?.you) return b
  if (it.group === 'latSan') return { ...b, floor: it.id }
  if (it.group === 'kieuTuong') return { ...b, wall: it.id }
  if (it.group === 'dongPhuc') return { ...b, uniform: it.id }
  if (it.group === 'bienHieu') return { ...b, sign: it.id }
  if (it.group === 'san' || it.group === 'tuong') {
    const items = b.items.map((i) => ({ ...i }))
    const extra: Placed = { id: -7, t: it.id, x: 0, y: 0, r: 0, on: false }
    items.push(extra)
    setLevel(extra, Math.min(S.floor, b.upper.length))
    if (placeLoose({ items, room: b.room, upper: b.upper }, extra)) return { ...b, items }
  }
  return b
}
function setPreview(id: string | null) {
  const was = S.preview
  S.preview = id
  const v = S.view
  if (!v) return
  const lot = v.branches.find((b) => b.id === S.branch)?.lot ?? null
  const face = id && ITEM[id]?.group === 'matTien' ? id : null
  bando.preview = face && lot !== null ? { lot, facade: face } : null
  bando.apply(v)
  if (face) bando.look(lot, 7)
  if (face || (was && ITEM[was]?.group === 'matTien')) showScene(S.settings.still ? 0 : 160)
  if (S.live?.branch) quan.apply(shown(S.live.branch))
}

// ---------- mục tiêu và phần mới mở ----------

function goGoal() {
  const v = S.view
  const to = v && goalPlace(v)
  if (!v || !to) return
  if (to.branch !== null) pickBranch(to.branch)
  // đang ghé thăm quán người khác thì về quán mình trước
  else if (to.panel === 'quan' && S.focus !== S.branch) lookAt(S.branch)
  S.listMode = false
  if (to.staff) {
    S.staffTab = to.staff.tab
    S.roleFilter = to.staff.role
    S.rarityFilter = S.starFilter = 'all'
  }
  if (to.menu) S.menuTab = to.menu
  if (to.store) S.store = to.store
  openPanel(to.panel)
  if (to.panel === 'bando') {
    const spot = nearLots(v)[0]
    if (spot) bando.onSelect(spot.id)
  }
}
/** Phần nào vừa mở thì xếp vào hàng chờ giới thiệu */
function noteUnlocks(old: ClientView | null, v: ClientView) {
  if (!old) return
  for (const f of FEATURES) if (old.me.locks[f] && !v.me.locks[f] && !S.unlocks.includes(f)) S.unlocks.push(f)
}

// ---------- sắp xếp quán ----------

function editChanged(custom = true) {
  const e = S.edit
  if (e && custom) {
    e.style = null
    e.dirty = true
  }
  quan.setEdit(e ? { items: e.items, sel: e.sel } : null)
  render()
  insets()
}
/** Số món mỗi loại được bày trong phòng này */
function editMax(): Record<string, number> {
  const b = S.view!.branches.find((x) => x.id === S.edit!.branch)!
  // tự bày tay thì được tới số bàn của kiểu dày nhất, độ thoáng tính theo cách bày thật
  return { ban: tableCap(b.room, null), bep: S.edit!.floor ? 0 : b.stoveMax, san: CONFIG.shop.floorDecorMax[b.room]!, tuong: CONFIG.shop.wallDecorMax[b.room]! }
}
function startEdit() {
  const b = S.live?.branch
  const mine = S.view!.branches.find((x) => x.id === S.branch)
  if (!mine || b?.id !== mine.id) {
    lookAt(S.branch)
    return toast('Đang mở quán, bấm lại sau giây lát.')
  }
  openPanel(null)
  setFloor(Math.min(S.floor, b.upper.length))
  S.edit = { branch: mine.id, size: roomSize(mine), floor: S.floor, items: b.items.map((i) => ({ ...i })), sel: null, style: null, dirty: false }
  editChanged(false)
}
function stopEdit() {
  S.edit = null
  editChanged(false)
}

// ---------- đập thẻ ----------

async function hitCard(budget: number | undefined) {
  const m = S.smash!
  const s = S.view!.me.staff.find((x) => x.id === m.id)
  if (!s || m.phase === 'dap') return
  Object.assign(m, { phase: 'dap', result: null, from: { rarity: s.rarity, star: s.star } })
  render()
  const r = await act({ type: 'enhance', staff: m.id, budget })
  if (!r.ok || !r.enhance) {
    m.phase = 'san'
    play('loi')
    if (!r.ok) toast(r.msg, 'xau')
    return render()
  }
  m.result = r.enhance
  const color = (n: number) => RARITY_STYLES[n]![0]
  const was = m.from!
  showFx({ kind: 'dap', from: color(was.rarity), to: color(Math.min(RARITY_STYLES.length - 1, was.rarity + 1)), star: was.star, win: r.enhance.success, fx: S.view!.me.cardFx }, endSmash)
}
function endSmash() {
  const m = S.smash
  if (m?.phase !== 'dap' || !m.result) return
  m.phase = m.result.success ? 'ok' : 'hong'
  play(m.result.success ? 'no' : 'nut')
  render()
}

async function doAct(a: Action) {
  const r = await act(a)
  if (!r.ok) {
    play('loi')
    toast(r.msg, 'xau')
  } else if (r.msg) toast(r.msg, 'tot')
  return r.ok
}

function lookAt(branch: number | null) {
  if (branch !== S.focus) setFloor(0)
  S.focus = branch
  if (branch !== null) void send('focus', { branch })
}

// ---------- nhận dữ liệu ----------

let seenNotice = 0
let readyBefore = new Set<number>()
let bellFor: number | null = null
let auctionsBefore = new Map<number, { lot: number; price: number }>()

socket.on('view', (v: ClientView) => {
  const first = !S.view || S.screen !== 'game'
  const old = S.view
  S.view = v
  if (first) {
    S.screen = 'game'
    S.lobby = null
    S.endClosed = false
    S.branch = v.branches[0]?.id ?? null
    S.lot = null
    seenNotice = v.notices[v.notices.length - 1]?.id ?? 0
    S.unlocks = []
    S.news = []
    S.preview = null
    bando.preview = null
    for (const n of v.notices) if (n.player === null) S.news.push({ id: n.id, day: n.day, text: n.text, fresh: false })
    S.tut = S.settings.tutorialDone || v.day > 1 ? -1 : 0
    lookAt(S.branch)
    S.panel = null
    showScene()
    void buildCity(v)
  }
  if (!v.branches.some((b) => b.id === S.branch)) {
    S.branch = v.branches[0]?.id ?? null
    lookAt(S.branch)
  }
  if (S.edit && !v.branches.some((b) => b.id === S.edit!.branch)) stopEdit()
  S.picked = S.picked.filter((id) => v.branches.some((b) => b.id === id))
  for (const n of v.notices) {
    if (n.id <= seenNotice) continue
    seenNotice = n.id
    // tin của mình và tin chung cả phố thì hiện ngay, chuyện của người khác thì gom vào Tin trong phố
    if (n.player === null) {
      const other = !!n.about && !n.about.includes(v.you)
      S.news.push({ id: n.id, day: n.day, text: n.text, fresh: other })
      if (S.news.length > 80) S.news.shift()
      if (other) continue
    }
    // phần mới mở đã có thẻ giới thiệu riêng
    if (n.text.startsWith('Đã mở: ')) continue
    toast(n.text, n.tone)
    if (/lên cấp|Sao Bếp Vàng|công nhận/.test(n.text) && n.tone === 'tot') {
      play('lencap')
      const b = v.branches.find((x) => x.stars > (old?.branches.find((y) => y.id === x.id)?.stars ?? x.stars))
      if (b && !v.auctions.some((a) => a.participants.includes(v.you))) showFx({ kind: 'sao', shop: b.kind, stars: b.stars }, () => bando.burst(b.lot))
      else quan.confetti()
    } else if (n.tone === 'xau') play('loi')
  }
  if (!first) noteUnlocks(old, v)
  if (old && !first) {
    if (old.phase === 'open' && v.phase === 'closed') {
      play('chuong')
      if (S.settings.autoReport && !S.panel && !S.edit && !S.smash && v.status === 'playing') openPanel('baocao', true)
    }
    if (old.day !== v.day && S.autoOpened) openPanel(null)
    if (!old.finalStage && v.finalStage) toast('Giai đoạn cuối! Xem bảng xếp hạng tài sản ở mục Báo cáo.', 'tin')
    if (old.status !== 'ended' && v.status === 'ended') {
      play(v.winner === v.you ? 'thang' : 'chuong')
      if (v.winner === v.you) quan.confetti()
    }
  }
  bando.apply(v)
  render()
})

socket.on('live', (l: Live) => {
  if (S.screen === 'home' || !S.view) return
  S.live = l
  const hour = cityHour(l)
  quan.setClock({ hour, open: l.phase === 'open', speed: l.status === 'playing' ? l.room.running : 0 })
  bando.setWalkers(l.walkers, l.status === 'playing' ? l.room.running : 0)
  stage.hour = hour
  const rain = l.event?.type === 'muaBao'
  quan.rain = rain
  bando.rain = rain
  if (l.branch) quan.apply(shown(l.branch), S.view.players[l.branch.owner]!.color)
  // món vừa nấu xong thì bếp bấm chuông
  const ready = new Set(l.branch?.customers.filter((c) => c.food === 'ready').map((c) => c.id))
  if (l.branch?.id === bellFor && S.panel !== 'bando' && [...ready].some((id) => !readyBefore.has(id))) play('chuongBep')
  readyBefore = ready
  bellFor = l.branch?.id ?? null
  for (const a of l.auctions) {
    const b = auctionsBefore.get(a.id)
    if (a.participants.includes(S.view.you) && (!b || b.price !== a.price)) play('bua')
    if (!b && a.participants.includes(S.view.you)) {
      S.auctionMin = false
      if (!auctionsBefore.size) S.maxBid = ''
    }
  }
  const mine = l.auctions.some((a) => a.participants.includes(S.view!.you))
  for (const [id, a] of auctionsBefore)
    if (!l.auctions.some((x) => x.id === id)) {
      // phiên vừa xong: chờ gói toàn cảnh rồi xem ai được
      setTimeout(() => {
        if (S.view?.lots[a.lot]?.owner === S.view?.you) {
          play('thang')
          const v = S.view!
          // còn phiên khác đang chạy thì không che màn hình
          if (S.live?.auctions.some((x) => x.participants.includes(v.you)) || S.smash) S.panel === 'bando' ? bando.burst(a.lot) : quan.confetti()
          else showFx({ kind: 'dat', color: PLAYER_STYLES[v.players[v.you]!.color]!.color }, () => bando.burst(a.lot))
        }
      }, 700)
    }
  auctionsBefore = new Map(l.auctions.map((a) => [a.id, { lot: a.lot, price: a.price }]))
  const cooks = l.branch?.staff.filter((s) => s.role === 'chef' && s.task).length ?? 0
  setScene({ playing: l.room.running > 0 && l.phase === 'open' && S.panel !== 'bando', cooking: cooks, busy: Math.min(1, (l.branch?.customers.length ?? 0) / 10), auction: mine, shift: shiftOf(hour), rain, map: S.panel === 'bando' })
  render()
})

socket.on('lobby', (l: LobbyView) => {
  S.lobby = l
  S.screen = 'lobby'
  render()
})
socket.on('connect', () => {
  S.online = true
  // mất mạng giữa ván thì tự vào lại phòng
  const code = S.screen === 'game' ? S.live?.room.code : S.screen === 'lobby' ? S.lobby?.code : null
  if (code) void send('join', { code, name: S.form.name, shop: S.form.shop, cuisine: S.form.cuisine }).then((r) => {
    if (r.ok) S.focus !== null && lookAt(S.focus)
    else goHome()
  })
  void loadSaves()
})
socket.on('disconnect', () => {
  S.online = false
  if (S.screen === 'game') toast('Mất kết nối, đang thử vào lại...', 'xau')
  render()
})
async function loadSaves() {
  const r = await send<{ games: SavedGame[] }>('saves')
  if (r.ok) S.saves = r.games
  if (S.screen === 'home') render()
}

function goHome() {
  S.screen = 'home'
  S.view = null
  S.live = null
  S.lobby = null
  S.panel = null
  S.modal = null
  S.edit = null
  S.smash = null
  S.skillFor = null
  S.preview = null
  bando.preview = null
  quan.rain = bando.rain = false
  S.unlocks = []
  S.picked = []
  S.tut = -1
  quan.setEdit(null)
  auctionsBefore.clear()
  showScene()
  startDemo()
  render()
  void loadSaves()
}

// quán mẫu chạy phía sau màn hình chính
let demo: BranchView | null = null
function startDemo() {
  demo = demoBranch()
  quan.setClock({ hour: 18.2, open: true, speed: 1 })
  stage.hour = 18.2
  quan.apply(demo, 0)
}

// ---------- thao tác ----------

type D = DOMStringMap
const wageStep = (v: number) => Math.max(1, Math.round(v * 0.05))

const DO: Record<string, (d: D, el: HTMLElement) => unknown> = {
  // màn hình ngoài
  hometab: (d) => ((S.homeTab = d.k as typeof S.homeTab), (S.confirm = ''), d.k === 'tiep' && loadSaves()),
  hours: (d) => setHours(Number(d.h), false),
  hourscustom: () => ((S.form.custom = true), (S.form.endless = false)),
  endless: () => (S.form.endless = true),
  botlevel: (d) => (S.form.bots[Number(d.i)]!.level = d.l as 'de'),
  setup: (d) => {
    const f = S.form
    const lobby = S.screen === 'lobby' && S.lobby
    if (d.k === 'mains') {
      const n = Math.min(CONFIG.start.maxPlayers, Math.max(CONFIG.start.minPlayers, f.bots.filter((b) => b.on).length + 1 + Number(d.d)))
      f.bots.forEach((b, i) => (b.on = i < n - 1))
      f.small = Math.min(f.small, smallMax(n))
      return
    }
    const max = smallMax(lobby ? lobby.seats.length : f.bots.filter((b) => b.on).length + 1)
    const n = Math.min(max, Math.max(0, Math.min(max, lobby ? lobby.small : f.small) + Number(d.d)))
    if (lobby) return send('lobby', { small: n })
    f.small = n
  },
  moresetup: () => (S.form.more = !S.form.more),
  quick: () => startSolo({ hours: CONFIG.time.defaultHours, small: CONFIG.start.defaultSmall, openAll: false, bots: Array.from({ length: CONFIG.start.defaultPlayers - 1 }, () => ({ level: 'vua', personality: null })) }),
  solo: () => {
    const f = S.form
    return startSolo({ hours: f.endless ? 0 : f.hours, small: f.small, openAll: f.openAll, bots: f.bots.filter((b) => b.on).map((b) => ({ level: b.level, personality: null })) })
  },
  create: async () => {
    saveSettings()
    const r = await send('create', { name: S.form.name || 'Chủ phòng', shop: S.form.shop, cuisine: S.form.cuisine, hours: S.form.hours, small: S.form.small, openAll: S.form.openAll })
    if (!r.ok) toast(r.msg, 'xau')
  },
  join: () => joinRoom(S.form.code),
  resume: (d) => joinRoom(d.code!),
  delsave: async (d) => {
    await send('deleteSave', { code: d.code })
    S.confirm = ''
    await loadSaves()
  },
  copy: async (d) => {
    try {
      await navigator.clipboard.writeText(d.t!)
      toast('Đã chép, gửi cho bạn bè nhé!', 'tot')
    } catch {
      toast(`Hãy chép tay: ${d.t}`)
    }
  },
  cuisine: (d) => (S.form.cuisine = d.k as Cuisine),
  lobbycuisine: (d) => ((S.form.cuisine = d.k as Cuisine), send('lobby', { cuisine: d.k })),
  addbot: () => send('lobby', { addBot: { level: 'vua' } }),
  removeseat: (d) => send('lobby', { removeSeat: Number(d.seat) }),
  lobbylevel: (d) => send('lobby', { botLevel: { seat: Number(d.seat), level: d.l } }),
  start: async () => {
    const r = await send('start')
    if (!r.ok) toast(r.msg, 'xau')
  },
  leave: async () => {
    await send('leave')
    goHome()
  },
  exit: async () => {
    await send('leave')
    goHome()
  },

  // trong ván
  goal: () => goGoal(),
  locked: (d) => toast(`${FEATURE_INFO[d.f as Feature].name}: ${lockText(S.view!, d.f as Feature)}.`),
  unlockgo: (d) => {
    S.unlocks.shift()
    openPanel(d.k as PanelId)
  },
  unlockskip: () => S.unlocks.shift(),
  profiletab: (d) => ((S.profileTab = d.k as typeof S.profileTab), toTop()),
  preview: (d) => {
    const it = ITEM[d.id!]
    if (it?.group === 'hieuUng') {
      const color = RARITY_STYLES[3]![0]
      return showFx({ kind: 'dap', from: color, to: RARITY_STYLES[4]![0], star: 5, win: true, fx: it.id })
    }
    setPreview(S.preview === d.id ? null : d.id!)
  },
  nav: (d) => {
    const p = d.k as PanelId
    // bấm từ một bảng nổi thì đóng nó lại và luôn mở đúng phần được chỉ tới
    const jump = !!S.modal
    S.modal = null
    if (p === 'quan' && S.focus !== S.branch) {
      lookAt(S.branch)
      return openPanel('quan')
    }
    if (p !== 'bando' && S.focus !== S.branch) lookAt(S.branch)
    openPanel(S.panel === p && !jump ? null : p)
  },
  close: () => openPanel(null),
  home: () => lookAt(S.branch),
  branch: (d) => pickBranch(Number(d.id)),
  openshop: (d) => {
    pickBranch(Number(d.id))
    S.listMode = false
    openPanel('quan')
  },
  listmode: (d) => ((S.listMode = d.k === 'ds'), toTop()),
  page: (d) => void turnPage(Number(d.d)),
  staffopen: (d) => (S.staffOpen = S.staffOpen === Number(d.id) ? null : Number(d.id)),
  promokind: (d) => (S.promoKind = d.k as typeof S.promoKind),
  gopromo: () => {
    S.promoKind = 'pheBinh'
    S.listMode = false
    if (S.panel !== 'quan') openPanel('quan')
    render()
    showPart($('panel'), document.getElementById('tiepthi'))
  },
  findmarketer: () => {
    S.staffTab = 'cho'
    S.roleFilter = 'marketer'
    S.rarityFilter = S.starFilter = 'all'
    openPanel('nhansu')
  },
  shopfilter: (d) => (S.shopFilter = d.k as typeof S.shopFilter),
  pickall: (d) => (S.picked = S.picked.length ? [] : d.ids!.split(',').filter(Boolean).map(Number)),
  lot: (d) => bando.onSelect(Number(d.id)),
  gotolot: (d) => {
    if (S.panel !== 'bando') openPanel('bando')
    bando.onSelect(Number(d.id))
    bando.look(Number(d.id))
    render()
    showPart($('panel'), document.querySelector('.lotbox'))
  },
  layer: (d) => ((S.layer = (d.k || null) as typeof S.layer), bando.setLayer(S.layer)),
  cam: (d) => {
    const r = (stage.view ?? quan).rig
    if (d.k === 'cong' || d.k === 'tru') r.zoom(d.k === 'cong' ? 1.35 : 1 / 1.35)
    else r.turn(d.k === 'xoaytrai' ? -1 : 1)
  },
  quality: (d) => {
    S.settings.quality = d.k as typeof S.settings.quality
    stage.auto = true
    saveSettings()
    applySettings()
  },
  bankmode: (d) => {
    S.bank = { ...S.bank, mode: d.k as 'vay', loan: null, lots: d.k === 'gop' ? S.view!.me.loans.flatMap((l) => l.lots) : [], merge: d.k === 'gop' ? S.view!.me.loans.map((l) => l.id) : [] }
  },
  bankswap: (d) => {
    const l = S.view!.me.loans.find((x) => x.id === Number(d.id))!
    S.bank = { ...S.bank, mode: 'doi', loan: l.id, lots: [...l.lots] }
  },
  bankall: () => {
    const { list, lots } = bankState(S.view!)
    S.bank.lots = lots.length === list.length ? [] : list.map((l) => l.id)
    S.confirm = ''
  },
  mapview: (d) => bando.look(d.k === 'nha' ? (S.view!.branches.find((b) => b.id === S.branch)?.lot ?? null) : null),
  kind: (d) => (S.kind = d.k as typeof S.kind),
  more: () => (S.more += 12),
  branchfilter: (d) => ((S.branchFilter = d.k as typeof S.branchFilter), (S.more = 12)),
  menutab: (d) => ((S.menuTab = d.k as typeof S.menuTab), (S.more = 12), toTop()),
  settier: (d) => (S.setTier = Number(d.k)),
  gostore: (d) => {
    S.store = d.k as typeof S.store
    S.confirm = ''
    if (S.preview) setPreview(null)
    if (S.panel !== 'cuahang') openPanel('cuahang')
  },
  editwelcome: () => (S.welcoming = true),
  welcome: async (d) => {
    const text = (document.getElementById('welcome') as HTMLInputElement).value
    if (await doAct({ type: 'setWelcome', branch: Number(d.id), text })) S.welcoming = false
  },

  // đập thẻ và skill
  smash: (d) => (S.smash = { id: Number(d.id), phase: 'san', result: null, budget: 0, from: null }),
  hit: (d) => hitCard(d.budget ? Number(d.budget) : undefined),
  skipfx: () => fx.finish(),
  skipsmash: () => (fx.on ? fx.finish() : endSmash()),
  closesmash: () => (endSmash(), (S.smash = null)),
  skill: (d) => (S.skillFor = Number(d.id)),
  closeskill: () => (S.skillFor = null),
  learn: async (d) => {
    const s = S.view!.me.staff.find((x) => x.id === Number(d.id))
    if ((await doAct({ type: 'learnSkill', staff: Number(d.id), skill: d.k! })) && s && s.slots - s.skills.length <= 1) S.skillFor = null
  },

  // sắp xếp quán
  arrange: () => {
    if (S.preview) setPreview(null)
    startEdit()
  },
  floor: (d) => {
    if (S.edit?.dirty) return toast('Lưu cách bày tầng này hoặc bấm Thôi trước khi sang tầng khác.', 'xau')
    setFloor(Number(d.f))
    if (S.edit) startEdit()
  },
  editrotate: () => {
    const it = S.edit!.items.find((i) => i.id === S.edit!.sel)
    if (it) it.r = ((it.r + 1) % 4) as Rotation
    editChanged()
  },
  editstore: () => {
    const it = S.edit!.items.find((i) => i.id === S.edit!.sel)
    if (it) it.on = false
    S.edit!.sel = null
    editChanged()
  },
  editclear: () => {
    for (const i of S.edit!.items) if (levelAt(i) === S.edit!.floor) i.on = false
    S.edit!.sel = null
    editChanged()
  },
  editplace: (d) => {
    const e = S.edit!
    const it = e.items.find((i) => i.id === Number(d.id))!
    const g = groupOf(it.t)!
    const { room, upper } = S.view!.branches.find((b) => b.id === e.branch)!
    if (countAt(e.items, g, e.floor) >= (editMax()[g] ?? 99)) return toast('Phòng này đã đủ số lượng loại đồ đó.', 'xau')
    setLevel(it, e.floor)
    if (!placeLoose({ items: e.items, room, upper }, it)) return toast('Không còn chỗ trống, hãy dời bớt đồ.', 'xau')
    e.sel = it.id
    editChanged()
  },
  edittemplate: (d) => {
    const e = S.edit!
    // giống hệt cách máy chủ tự sắp xếp, nên hình xem trước là hình thật
    const b = S.view!.branches.find((x) => x.id === e.branch)!
    e.items = styled(b, e.items, e.size, Number(d.i), e.floor)
    e.sel = null
    e.style = Number(d.i)
    e.dirty = true
    editChanged(false)
  },
  editcancel: () => stopEdit(),
  editsave: async () => {
    const e = S.edit!
    const a: Action = e.style === null ? { type: 'saveLayout', branch: e.branch, items: e.items, floor: e.floor } : { type: 'autoLayout', branch: e.branch, style: e.style, floor: e.floor }
    if (await doAct(a)) stopEdit()
  },
  visit: (d) => {
    const id = Number(d.id)
    if (S.view?.branches.some((b) => b.id === id)) S.branch = id
    lookAt(id)
    openPanel('quan')
  },
  act: async (d) => {
    S.confirm = ''
    await doAct(JSON.parse(d.a!) as Action)
  },
  confirm: (d) => (S.confirm = d.key!),
  unconfirm: () => (S.confirm = ''),
  stafftab: (d) => ((S.staffTab = d.k as typeof S.staffTab), (S.more = 12), toTop()),
  hire: async (d) => {
    const c = S.view!.market.find((x) => x.id === Number(d.id))
    const b = current(S.view!)
    if (c && b && (await doAct({ type: 'hire', candidate: c.id, branch: b.id, wage: Number(d.wage) }))) delete S.wageEdit[c.id]
  },
  poach: async (d) => {
    const b = current(S.view!)
    if (b) await doAct({ type: 'poach', staff: Number(d.id), branch: b.id, wage: Number(d.wage) })
  },
  editname: () => (S.renaming = true),
  rename: async (d) => {
    const name = (document.getElementById('rename') as HTMLInputElement).value
    if (await doAct({ type: 'renameBranch', branch: Number(d.id), name })) S.renaming = false
  },
  step: (d) => step(d.what!, d.id!, Number(d.d)),
  allprice: async (d) => {
    for (const id of S.view!.branches.find((b) => b.id === S.branch)?.menu ?? []) priceStep(id, Number(d.d))
  },
  speed: async (d) => {
    const x = Number(d.v)
    const paused = S.live!.room.paused
    const kind: VoteKind = x === 0 ? (paused ? 'resume' : 'pause') : 'speed'
    let r = await send('propose', { kind, value: x })
    if (r.ok && kind === 'speed' && paused && S.live!.room.solo) r = await send('propose', { kind: 'resume', value: 0 })
    if (!r.ok) toast(r.msg, 'xau')
    else if (!S.live!.room.solo && S.live!.room.connected.length > 1) toast('Đã gửi đề nghị, chờ mọi người đồng ý.')
  },
  answer: (d) => send('answer', { yes: !!d.yes }),
  extend: (d) => send('extend', { yes: !!d.yes }),
  setmax: (d) => {
    const v = (document.getElementById('maxbid') as HTMLInputElement).value.trim()
    // ô trống mà gửi 0 thì thành xóa mức đang đặt, nên hỏi lại
    if (!v) return toast('Nhập số xu tối đa bạn muốn trả, hoặc 0 để bỏ mức đang đặt.')
    return doAct({ type: 'maxBid', auction: Number(d.id), amount: Math.round(Number(v)) })
  },
  pickauction: (d) => ((S.auction = Number(d.id)), (S.maxBid = '')),
  auctionmin: () => (S.auctionMin = !S.auctionMin),
  modal: (d) => {
    S.modal = (d.k || null) as typeof S.modal
    if (d.k === 'tin') for (const n of S.news) n.fresh = false
  },
  endclose: () => (S.endClosed = true),
  tutorial: () => ((S.tut = 0), (S.modal = null)),
  tutnext: () => {
    S.tut++
    if (!TUTORIAL[S.tut]) endTutorial()
  },
  tutskip: () => endTutorial(),
}
async function startSolo(o: { hours: number; small: number; openAll: boolean; bots: { level: string; personality: null }[] }) {
  const f = S.form
  saveSettings()
  const r = await send('solo', { name: f.name || 'Ông Chủ Nhỏ', shop: f.shop, cuisine: f.cuisine, ...o })
  if (!r.ok) toast(r.msg, 'xau')
}
function pickBranch(id: number) {
  if (S.preview && id !== S.branch) setPreview(null)
  if (id !== S.branch) setFloor(0)
  S.branch = id
  S.more = 12
  S.renaming = S.welcoming = false
  S.confirm = ''
  lookAt(id)
}
const toTop = () => {
  firstPage($('panel'))
  if (S.panel) fitPages($('panel'), $('pager'))
}
function endTutorial() {
  S.tut = -1
  S.settings.tutorialDone = true
  saveSettings()
}
function setHours(h: number, custom: boolean) {
  S.form.hours = h
  S.form.custom = custom
  S.form.endless = false
  if (S.screen === 'lobby') void send('lobby', { hours: h })
}
async function joinRoom(code: string) {
  saveSettings()
  const r = await send('join', { code, name: S.form.name || 'Khách quen', shop: S.form.shop, cuisine: S.form.cuisine })
  if (!r.ok) toast(r.msg, 'xau')
}

const wageTimers = new Map<string, ReturnType<typeof setTimeout>>()
const priceRange = (id: string) => [Math.ceil(DISH[id]!.price * CONFIG.policy.minPrice), Math.floor(DISH[id]!.price * CONFIG.policy.maxPrice)] as const
let priceTimer: ReturnType<typeof setTimeout> | undefined
/** Đang kéo thì chỉ đổi số trên màn hình; ngừng tay một chút mới gửi, để không gửi hàng chục lần */
function pricePick(id: string, to: number, wait = 350) {
  const [lo, hi] = priceRange(id)
  S.priceEdit[id] = Math.min(hi, Math.max(lo, Math.round(to)))
  clearTimeout(priceTimer)
  priceTimer = setTimeout(() => void sendPrices(), wait)
}
async function sendPrices() {
  clearTimeout(priceTimer)
  for (const [dish, price] of Object.entries(S.priceEdit)) {
    if (price !== S.view!.me.prices[dish]) await doAct({ type: 'setPrice', dish, price })
    // trong lúc gửi mà kéo tiếp thì giữ số mới
    if (S.priceEdit[dish] === price) {
      S.view!.me.prices[dish] = price
      delete S.priceEdit[dish]
    }
  }
  render()
}
function priceStep(id: string, d: number) {
  const base = DISH[id]!.price
  pricePick(id, (S.priceEdit[id] ?? S.view!.me.prices[id] ?? base) + d * Math.max(1, Math.round(base * 0.05)))
}
function step(what: string, id: string, d: number) {
  const v = S.view!
  if (what === 'price') return priceStep(id, d)
  if (what === 'bulkMul') return (S.bulkMul = Math.min(1.5, Math.max(0.7, Math.round((S.bulkMul + d * 0.05) * 20) / 20)))
  if (what === 'budget') {
    const s = v.me.staff.find((x) => x.id === S.smash?.id)
    if (!s) return
    const cost = enhanceCost(v, s.rarity)
    return (S.smash!.budget = Math.max(cost, (S.smash!.budget || cost * 5) + d * cost))
  }
  if (what === 'branchPrice') {
    const b = v.branches.find((x) => x.id === Number(id))!
    b.priceMul = Math.min(1.5, Math.max(0.7, Math.round((b.priceMul + d * 0.05) * 20) / 20))
    return doAct({ type: 'setBranchPrice', branch: b.id, mul: b.priceMul })
  }
  // lương: của mình thì gửi sau khi ngừng bấm; ứng viên thì chỉ đổi số đề nghị
  const n = Number(id)
  const mine = v.me.staff.find((s) => s.id === n)
  const cand = v.market.find((c) => c.id === n)
  const po = v.poachable.find((c) => c.id === n)
  const now = S.wageEdit[n] ?? mine?.wage ?? (cand ? (cand.myOffer ?? Math.max(cand.ask, cand.fair)) : (po?.myOffer ?? po?.need ?? 0))
  const fair = mine?.fair ?? cand?.fair ?? now
  const lo = mine ? Math.ceil(fair * CONFIG.staff.minWageFactor) : (cand?.ask ?? po?.need ?? 1)
  const next = Math.min(Math.floor(fair * CONFIG.staff.maxWageFactor), Math.max(lo, now + d * wageStep(fair)))
  S.wageEdit[n] = next
  if (mine) {
    clearTimeout(wageTimers.get(id))
    wageTimers.set(id, setTimeout(async () => {
      await doAct({ type: 'setWage', staff: n, wage: S.wageEdit[n]! })
      setTimeout(() => (delete S.wageEdit[n], render()), 400)
    }, 500))
  }
}

ui.addEventListener('click', async (e) => {
  unlockAudio()
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')
  if (!el || el.matches('input,select')) return
  if ((el as HTMLButtonElement).disabled) return
  play('bam')
  await DO[el.dataset.do!]?.(el.dataset, el)
  render()
})
addEventListener('pointerdown', unlockAudio)

ui.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  const d = el.dataset
  if (d.do === 'form') S.form[d.k as 'name'] = d.k === 'code' ? el.value.toUpperCase() : el.value
  else if (d.do === 'maxbid') S.maxBid = el.value
  else if (d.do === 'bankamount') {
    S.bank.amount = loanAt(bankState(S.view!).limit, Number(el.value))
    S.confirm = ''
    render()
  }
  else if (d.do === 'aidamount') {
    S.bank.aid = loanAt(S.view!.me.support?.left ?? 0, Number(el.value))
    S.confirm = ''
    render()
  }
  else if (d.do === 'price') {
    pricePick(d.id!, Number(el.value))
    render()
  }
  else if (d.do === 'dishq') {
    S.dishQuery = el.value
    S.more = 12
    render()
  }
  else if (d.do === 'hourslide') {
    setHours(Number(el.value), true)
    render()
  } else if (d.do === 'volume') {
    S.settings[d.k as 'music'] = Number(el.value)
    setAudio(S.settings)
    render()
  }
})
ui.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement
  const d = el.dataset
  if (d.do === 'volume') saveSettings()
  else if (d.do === 'price') void sendPrices()
  else if (d.do === 'setting') {
    S.settings[d.k as 'muted'] = el.checked
    saveSettings()
    applySettings()
  } else if (d.do === 'openall') {
    if (S.screen === 'lobby') void send('lobby', { openAll: el.checked })
    else S.form.openAll = el.checked
  }
  else if (d.do === 'dishq') return
  else if (d.do === 'banklot' || d.do === 'bankmerge') {
    const k = d.do === 'banklot' ? 'lots' : 'merge'
    const id = Number(d.id)
    S.bank[k] = el.checked ? [...S.bank[k], id] : S.bank[k].filter((x) => x !== id)
    S.confirm = ''
  }
  else if (d.do === 'pick') S.picked = el.checked ? [...S.picked, Number(d.id)] : S.picked.filter((x) => x !== Number(d.id))
  else if (d.do === 'branchsel') pickBranch(Number(el.value))
  else if (d.do === 'pickset') {
    S[d.k as 'roleFilter'] = el.value
    S.more = 12
  }
  else if (d.do === 'delegate') void doAct({ type: 'delegate', branch: Number(d.id), on: el.checked })
  else if (d.do === 'move') void doAct({ type: 'moveStaff', staff: Number(d.id), branch: Number(el.value) }).then(() => render(true))
  el.blur()
  render(true)
})
ui.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
  if (e.target.id === 'f-code') void joinRoom(S.form.code)
  if (e.target.id === 'maxbid') (document.querySelector('[data-do="setmax"]') as HTMLElement).click()
  if (e.target.id === 'welcome') (document.querySelector('[data-do="welcome"]') as HTMLElement).click()
  if (e.target.id === 'rename') (document.querySelector('[data-do="rename"]') as HTMLElement).click()
})
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || S.screen !== 'game') return
  if (e.key === 'Escape') {
    if (S.modal) S.modal = null
    else if (S.skillFor !== null) S.skillFor = null
    else if (S.smash) DO.closesmash!({}, ui)
    else if (S.edit) stopEdit()
    else if (S.panel) openPanel(null)
    render()
  }
})

function applySettings() {
  setAudio(S.settings)
  quan.reduceMotion = bando.reduceMotion = S.settings.still
  quan.showTags = S.settings.tags
  const q = S.settings.quality
  if (q === 'auto') stage.setQuality(stage.auto ? stage.quality : 'vua', true)
  else stage.setQuality(q, false)
}
applySettings()
startDemo()
showScene()
render()
// kết nối sau khi mọi trình nghe đã sẵn sàng, nếu không sẽ lỡ sự kiện đầu tiên
socket.connect()
