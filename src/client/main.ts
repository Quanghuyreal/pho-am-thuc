import Phaser from 'phaser'
import './style.css'
import { CONFIG, DISH_BY_ID } from '../shared/config.ts'
import type { LobbyView, Live, SavedGame, VoteKind } from '../shared/protocol.ts'
import { cityHour } from '../shared/rules/pace.ts'
import type { Action } from '../shared/types.ts'
import type { BranchView, ClientView } from '../shared/view.ts'
import { initTextures } from './art/textures.ts'
import { play, setAudio, setScene, unlockAudio } from './audio.ts'
import { act, send, socket } from './net.ts'
import { MapScene } from './scenes/MapScene.ts'
import { RestaurantScene } from './scenes/RestaurantScene.ts'
import { S, saveSettings, type PanelId } from './state.ts'
import { applyTheme, FONTS, SIZE } from './theme.ts'
import { demoBranch } from './demo.ts'
import { esc, morph } from './ui/html.ts'
import { homeScreen, lobbyScreen } from './ui/home.ts'
import { auctionBoard, eventBar, modals, navBar, settingsModal, topBar } from './ui/overlays.ts'
import { mapPanel, menuPanel, reportPanel, restaurantPanel, staffPanel } from './ui/panels.ts'
import { coach, TUTORIAL } from './ui/tutorial.ts'

applyTheme()
const ui = document.getElementById('ui')!
ui.innerHTML = '<div id="game" class="hide"><div id="top"></div><div id="eventbar"></div><div id="weather"></div><div id="panel" class="hide"></div><div id="nav"></div></div><div id="toasts" aria-live="polite"></div><div id="over"></div><div id="front"></div>'
const $ = (id: string) => document.getElementById(id)!

// ---------- sân khấu Phaser ----------

const quan = new RestaurantScene()
const bando = new MapScene()
let ready = false
await Promise.all([document.fonts.load(`700 20px ${FONTS.title}`, 'Phở Ẩm Thực'), document.fonts.load(`700 16px ${FONTS.body}`, 'Khu phố')]).catch(() => {})
const dpr = Math.min(window.devicePixelRatio || 1, 2)
const phaser = new Phaser.Game({
  type: Phaser.AUTO, parent: 'stage', banner: false, backgroundColor: '#F6D9A8', disableContextMenu: true,
  audio: { noAudio: true },
  scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr, height: innerHeight * dpr, zoom: 1 / dpr },
})
phaser.events.once('ready', () => {
  initTextures(phaser.textures)
  phaser.registry.set('dpr', dpr)
  phaser.scene.add('map', bando, true)
  phaser.scene.add('restaurant', quan, true)
  ready = true
  showScene()
  render()
})
addEventListener('resize', () => {
  phaser.scale.resize(innerWidth * dpr, innerHeight * dpr)
  phaser.scale.setZoom(1 / dpr)
  insets()
})
if (import.meta.env.DEV) Object.assign(window, { S, quan, bando, phaser })

function showScene() {
  if (!ready) return
  const map = S.screen === 'game' && S.panel === 'bando'
  phaser.scene[map ? 'wake' : 'sleep']('map')
  phaser.scene[map ? 'sleep' : 'wake']('restaurant')
  insets()
}
function insets() {
  if (!ready) return
  const game = S.screen === 'game'
  const small = innerHeight <= 500
  const right = game && S.panel ? $('panel').offsetWidth : 0
  const i = { top: game ? (small ? 48 : SIZE.topbar) + 8 : 0, bottom: game ? (small ? 52 : 78) : 0, right }
  quan.setInsets(i)
  bando.setInsets(i)
}
quan.onStaffClick = (id) => {
  const s = S.view?.me.staff.find((x) => x.id === id)
  if (!s || S.screen !== 'game') return
  S.staffTab = 'doi'
  S.roleFilter = s.role
  openPanel('nhansu')
}
quan.onCoins = () => S.screen === 'game' && play('xu')
bando.onSelect = (lot) => {
  play('bam')
  S.lot = lot
  S.confirm = ''
  bando.select(lot)
  render()
  $('panel').querySelector('.body')?.scrollTo(0, 0)
}

// ---------- vẽ giao diện ----------

const PANELS: Record<PanelId, (v: ClientView) => string> = { quan: restaurantPanel, bando: mapPanel, nhansu: staffPanel, thucdon: menuPanel, baocao: reportPanel }

function render() {
  document.body.classList.toggle('still', S.settings.still)
  const inGame = S.screen === 'game' && S.view && S.live
  $('game').classList.toggle('hide', !inGame)
  if (inGame) {
    const v = S.view!
    morph($('top'), topBar(v))
    morph($('nav'), navBar(v))
    morph($('eventbar'), eventBar(v))
    $('panel').classList.toggle('hide', !S.panel)
    $('nav').classList.toggle('shift', !!S.panel)
    if (S.panel) morph($('panel'), PANELS[S.panel](v))
    $('weather').className = v.event?.type === 'muaBao' ? 'rain' : v.event?.type === 'leHoi' ? 'flags' : ''
    morph($('over'), auctionBoard(v) + (S.panel && innerWidth < 760 ? '' : coach(v)) + modals(v))
    morph($('front'), '')
  } else {
    morph($('over'), S.modal ? settingsModal(false) : '')
    morph($('front'), S.screen === 'lobby' && S.lobby ? lobbyScreen() : homeScreen())
  }
}

function openPanel(p: PanelId | null, auto = false) {
  const was = S.panel
  S.panel = p
  S.autoOpened = auto
  S.confirm = ''
  if (p === 'bando' || was === 'bando') showScene()
  render()
  insets()
  if (was !== p) $('panel').querySelector('.body')?.scrollTo(0, 0)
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

async function doAct(a: Action) {
  const r = await act(a)
  if (!r.ok) {
    play('loi')
    toast(r.msg, 'xau')
  } else if (r.msg) toast(r.msg, 'tot')
  return r.ok
}

function lookAt(branch: number | null) {
  S.focus = branch
  if (branch !== null) void send('focus', { branch })
}

// ---------- nhận dữ liệu ----------

let seenNotice = 0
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
    S.tut = S.settings.tutorialDone || v.day > 1 ? -1 : 0
    lookAt(S.branch)
    S.panel = null
    showScene()
  }
  if (!v.branches.some((b) => b.id === S.branch)) {
    S.branch = v.branches[0]?.id ?? null
    lookAt(S.branch)
  }
  for (const n of v.notices) {
    if (n.id <= seenNotice) continue
    seenNotice = n.id
    toast(n.text, n.tone)
    if (/lên cấp/.test(n.text)) {
      play('lencap')
      quan.confetti()
    } else if (n.tone === 'xau') play('loi')
  }
  if (old && !first) {
    if (old.phase === 'open' && v.phase === 'closed') {
      play('chuong')
      if (S.settings.autoReport && !S.panel && v.status === 'playing') openPanel('baocao', true)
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
  bando.setHour(hour)
  if (l.branch) quan.apply(l.branch, S.view.players[l.branch.owner]!.color)
  for (const a of l.auctions) {
    const b = auctionsBefore.get(a.id)
    if (a.participants.includes(S.view.you) && (!b || b.price !== a.price)) play('bua')
    if (!b) S.maxBid = ''
  }
  const mine = l.auctions.some((a) => a.participants.includes(S.view!.you))
  for (const [id, a] of auctionsBefore)
    if (!l.auctions.some((x) => x.id === id)) {
      // phiên vừa xong: chờ gói toàn cảnh rồi xem ai được
      setTimeout(() => {
        if (S.view?.lots[a.lot]?.owner === S.view?.you) {
          play('thang')
          ;(S.panel === 'bando' ? domConfetti : () => quan.confetti())()
        }
      }, 700)
    }
  auctionsBefore = new Map(l.auctions.map((a) => [a.id, { lot: a.lot, price: a.price }]))
  const cooks = l.branch?.staff.filter((s) => s.role === 'chef' && s.task).length ?? 0
  setScene({ playing: l.room.running > 0 && l.phase === 'open' && S.panel !== 'bando', cooking: cooks, busy: Math.min(1, (l.branch?.customers.length ?? 0) / 10), auction: mine })
  render()
})

function domConfetti() {
  if (S.settings.still) return
  const cs = ['#D9432F', '#F2A922', '#4C8C4A', '#4E8FCB', '#E3508F']
  for (let i = 0; i < 60; i++) {
    const e = document.createElement('i')
    e.style.cssText = `position:fixed;top:-20px;left:${Math.random() * 100}vw;width:9px;height:14px;background:${cs[i % 5]};z-index:60;pointer-events:none`
    document.body.append(e)
    e.animate([{ transform: 'none' }, { transform: `translate(${Math.random() * 200 - 100}px, 110vh) rotate(${Math.random() * 900}deg)` }], { duration: 1500 + Math.random() * 1400 }).onfinish = () => e.remove()
  }
}

socket.on('lobby', (l: LobbyView) => {
  S.lobby = l
  S.screen = 'lobby'
  render()
})
socket.on('connect', () => {
  S.online = true
  // mất mạng giữa ván thì tự vào lại phòng
  const code = S.screen === 'game' ? S.live?.room.code : S.screen === 'lobby' ? S.lobby?.code : null
  if (code) void send('join', { code, name: S.form.name, shop: S.form.shop }).then((r) => {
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
  S.tut = -1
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
  quan.setClock({ hour: 18.6, open: true, speed: 1 })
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
  solo: async () => {
    const f = S.form
    saveSettings()
    const r = await send('solo', { name: f.name || 'Ông Chủ Nhỏ', shop: f.shop, hours: f.endless ? 0 : f.hours, bots: f.bots.filter((b) => b.on).map((b) => ({ level: b.level, personality: null })) })
    if (!r.ok) toast(r.msg, 'xau')
  },
  create: async () => {
    saveSettings()
    const r = await send('create', { name: S.form.name || 'Chủ phòng', shop: S.form.shop, hours: S.form.hours })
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
  nav: (d) => {
    const p = d.k as PanelId
    if (p === 'quan' && S.focus !== S.branch) {
      lookAt(S.branch)
      return openPanel('quan')
    }
    openPanel(S.panel === p ? null : p)
  },
  close: () => openPanel(null),
  home: () => lookAt(S.branch),
  branch: (d) => ((S.branch = Number(d.id)), lookAt(S.branch)),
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
  stafftab: (d) => (S.staffTab = d.k as typeof S.staffTab),
  hire: async (d) => {
    const c = S.view!.market.find((x) => x.id === Number(d.id))
    if (c && (await doAct({ type: 'hire', candidate: c.id, branch: S.branch!, wage: Number(d.wage) }))) delete S.wageEdit[c.id]
  },
  poach: (d) => doAct({ type: 'poach', staff: Number(d.id), branch: S.branch!, wage: Number(d.wage) }),
  editname: () => (S.renaming = true),
  rename: async (d) => {
    const name = (document.getElementById('rename') as HTMLInputElement).value
    if (await doAct({ type: 'renameBranch', branch: Number(d.id), name })) S.renaming = false
  },
  step: (d) => step(d.what!, d.id!, Number(d.d)),
  allprice: async (d) => {
    const v = S.view!
    for (const id of v.me.menu) await priceStep(id, Number(d.d))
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
    const v = (document.getElementById('maxbid') as HTMLInputElement).value
    return doAct({ type: 'maxBid', auction: Number(d.id), amount: Math.round(Number(v)) })
  },
  modal: (d) => (S.modal = (d.k || null) as typeof S.modal),
  endclose: () => (S.endClosed = true),
  tutorial: () => ((S.tut = 0), (S.modal = null)),
  tutnext: () => {
    S.tut++
    if (!TUTORIAL[S.tut]) endTutorial()
  },
  tutskip: () => endTutorial(),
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
  const r = await send('join', { code, name: S.form.name || 'Khách quen', shop: S.form.shop })
  if (!r.ok) toast(r.msg, 'xau')
}

const wageTimers = new Map<string, ReturnType<typeof setTimeout>>()
async function priceStep(id: string, d: number) {
  const base = DISH_BY_ID[id]!.price
  const now = S.view!.me.prices[id] ?? base
  const price = Math.min(Math.floor(base * CONFIG.policy.maxPrice), Math.max(Math.ceil(base * CONFIG.policy.minPrice), now + d * Math.max(1, Math.round(base * 0.05))))
  S.view!.me.prices[id] = price
  await doAct({ type: 'setPrice', dish: id, price })
}
function step(what: string, id: string, d: number) {
  const v = S.view!
  if (what === 'price') return priceStep(id, d)
  if (what === 'loan') return (S.loan = Math.min(50000, Math.max(100, S.loan + d * (S.loan >= 5000 ? 1000 : S.loan + d * 500 > 0 ? 500 : 100))))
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
  else if (d.do === 'setting') {
    S.settings[d.k as 'muted'] = el.checked
    saveSettings()
    applySettings()
  } else if (d.do === 'bot') S.form.bots[Number(d.i)]!.on = el.checked
  else if (d.do === 'dish') void doAct({ type: 'setMenu', dish: d.id!, on: el.checked })
  else if (d.do === 'delegate') void doAct({ type: 'delegate', branch: Number(d.id), on: el.checked })
  else if (d.do === 'role') S.roleFilter = el.value
  else if (d.do === 'move') void doAct({ type: 'moveStaff', staff: Number(d.id), branch: Number(el.value) })
  el.blur()
  render()
})
ui.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
  if (e.target.id === 'f-code') void joinRoom(S.form.code)
  if (e.target.id === 'maxbid') (document.querySelector('[data-do="setmax"]') as HTMLElement).click()
  if (e.target.id === 'rename') (document.querySelector('[data-do="rename"]') as HTMLElement).click()
})
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || S.screen !== 'game') return
  if (e.key === 'Escape') {
    if (S.modal) S.modal = null
    else if (S.panel) openPanel(null)
    render()
  }
})

function applySettings() {
  setAudio(S.settings)
  quan.reduceMotion = bando.reduceMotion = S.settings.still
}
applySettings()
startDemo()
render()
// kết nối sau khi mọi trình nghe đã sẵn sàng, nếu không sẽ lỡ sự kiện đầu tiên
socket.connect()
