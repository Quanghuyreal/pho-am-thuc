import { CONFIG } from '../shared/config.ts'
import type { BotSetup, Live, LobbyView, Reply, RoomInfo, VoteKind } from '../shared/protocol.ts'
import { CUISINES } from '../shared/data/dishes.ts'
import { applyAction } from '../shared/rules/actions.ts'
import { aiTick } from '../shared/rules/ai.ts'
import { createGame, extendGame, finishGame, START_SHOPS, tick } from '../shared/rules/engine.ts'
import { reputationOf } from '../shared/rules/finance.ts'
import { normalizeHours } from '../shared/rules/pace.ts'
import type { Action, AiLevel, Cuisine, GameState, Personality } from '../shared/types.ts'
import { branchView, viewFor } from '../shared/view.ts'
import type { RoomFile, RoomStore, Seat } from './roomfile.ts'

const PERSONAS = Object.keys(CONFIG.ai.personalities) as Personality[]
const BOT_NAMES = ['Ông Bảy Râu', 'Bà Năm Chợ', 'Chú Tư Xe Lam', 'Cô Út Mắm', 'Cậu Hai Lúa', 'Dì Sáu Bún']
const VOTE_SECONDS = 30
const clean = (s: unknown, max: number, fallback: string) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) || fallback

export interface Conn {
  socket: { emit(ev: string, data: unknown): unknown }
  token: string
  room: Room | null
  seat: number
  focus: number | null
  /** đang mở bản đồ nên cần biết khách đi lại giữa các quán */
  map: boolean
  /** cần gửi lại toàn cảnh ngay vì vừa có thay đổi */
  dirty: boolean
}

export class Room {
  code: string
  solo: boolean
  hours: number
  small: number = CONFIG.start.defaultSmall
  openAll = false
  seats: Seat[] = []
  state: GameState | null = null
  conns = new Set<Conn>()
  speed = 1
  paused = false
  extendYes = new Set<number>()
  vote: { kind: VoteKind; value: number; by: number; yes: Set<number>; endsAt: number } | null = null
  idleSince = Date.now()
  private acc = 0
  private lastView = 0
  private store: RoomStore

  constructor(store: RoomStore, code: string, solo: boolean, hours: number) {
    this.store = store
    this.code = code
    this.solo = solo
    this.hours = hours
  }

  static restore(store: RoomStore, f: RoomFile): Room {
    const r = new Room(store, f.code, f.solo, f.hours)
    r.seats = f.seats
    r.small = f.small ?? 0
    r.openAll = f.openAll ?? true
    r.state = f.state
    r.paused = f.solo
    for (const p of f.state.players) if (!p.isAI) p.substitute = true
    return r
  }

  // ---------- phòng chờ ----------

  /** hướng ẩm thực chưa ai chọn, để phòng có đủ món khác nhau */
  private freeCuisine(): Cuisine {
    const free = CUISINES.filter((c) => !this.seats.some((s) => s.cuisine === c))
    return free[Math.floor(Math.random() * free.length)] ?? 'chauA'
  }
  addHuman(token: string, name: unknown, shop: unknown, cuisine?: unknown): number {
    const i = this.seats.length
    this.seats.push({ token, name: clean(name, 16, `Người chơi ${i + 1}`), shop: clean(shop, 22, START_SHOPS[i]!), isAI: false, level: 'vua', personality: 'chamChut', cuisine: CUISINES.includes(cuisine as Cuisine) ? (cuisine as Cuisine) : this.freeCuisine() })
    return i
  }
  addBot(b: Partial<BotSetup>): Reply {
    if (this.seats.length >= CONFIG.start.maxPlayers) return { ok: false, msg: `Phòng đã đủ ${CONFIG.start.maxPlayers} đối thủ chính.` }
    const level: AiLevel = b.level && Object.hasOwn(CONFIG.ai.levels, b.level) ? b.level : 'vua'
    const used = this.seats.filter((s) => s.isAI).map((s) => s.personality)
    const free = PERSONAS.filter((p) => !used.includes(p))
    const pool = free.length ? free : PERSONAS
    const personality = b.personality && PERSONAS.includes(b.personality) ? b.personality : pool[Math.floor(Math.random() * pool.length)]!
    const names = BOT_NAMES.filter((n) => !this.seats.some((s) => s.name === n))
    this.seats.push({ token: null, name: names[Math.floor(Math.random() * names.length)]!, shop: START_SHOPS[this.seats.length]!, isAI: true, level, personality, cuisine: this.freeCuisine() })
    return { ok: true }
  }
  lobbyEdit(seat: number, m: { cuisine?: Cuisine; hours?: number; small?: number; openAll?: boolean; addBot?: Partial<BotSetup>; removeSeat?: number; botLevel?: { seat: number; level: AiLevel } }): Reply {
    if (this.state) return { ok: false, msg: 'Ván đã bắt đầu.' }
    // ai cũng tự chọn được hướng ẩm thực của mình
    if (m.cuisine !== undefined) {
      if (!CUISINES.includes(m.cuisine)) return { ok: false, msg: 'Hướng ẩm thực không hợp lệ.' }
      this.seats[seat]!.cuisine = m.cuisine
      return { ok: true }
    }
    if (seat !== 0) return { ok: false, msg: 'Chỉ chủ phòng được chỉnh.' }
    if (m.hours !== undefined) this.hours = normalizeHours(m.hours)
    if (m.small !== undefined) this.setSmall(m.small)
    if (m.openAll !== undefined) this.openAll = !!m.openAll
    if (m.addBot) return this.addBot(m.addBot)
    if (m.removeSeat !== undefined) {
      if (!this.seats[m.removeSeat]?.isAI) return { ok: false, msg: 'Chỉ bớt được máy.' }
      this.dropSeat(m.removeSeat)
    }
    if (m.botLevel && this.seats[m.botLevel.seat]?.isAI && Object.hasOwn(CONFIG.ai.levels, m.botLevel.level)) this.seats[m.botLevel.seat]!.level = m.botLevel.level
    return { ok: true }
  }
  setSmall(n: unknown) {
    const v = Math.round(Number(n))
    this.small = Number.isFinite(v) ? Math.min(CONFIG.start.maxSmall, Math.max(0, v)) : CONFIG.start.defaultSmall
  }
  private dropSeat(i: number) {
    this.seats.splice(i, 1)
    for (const c of this.conns) if (c.seat > i) c.seat--
    // chủ phòng luôn là người thật: chủ cũ rời đi thì người vào sớm nhất lên thay, không để máy giữ phòng
    const h = this.seats.findIndex((s) => !s.isAI)
    if (h <= 0) return
    this.seats.unshift(...this.seats.splice(h, 1))
    for (const c of this.conns) c.seat = c.seat === h ? 0 : c.seat < h ? c.seat + 1 : c.seat
  }

  start(): Reply {
    if (this.state) return { ok: false, msg: 'Ván đã bắt đầu.' }
    if (this.seats.length < CONFIG.start.minPlayers) return { ok: false, msg: 'Cần ít nhất 2 người chơi. Hãy mời bạn hoặc thêm máy.' }
    this.state = createGame({ hours: this.hours, small: this.small, openAll: this.openAll, players: this.seats.map((s) => ({ name: s.name, isAI: s.isAI, aiLevel: s.level, personality: s.personality, shop: s.shop, cuisine: s.cuisine })) })
    this.save()
    for (const c of this.conns) c.dirty = true
    return { ok: true }
  }

  lobbyView(seat: number): LobbyView {
    const on = this.connected()
    return { code: this.code, hours: this.hours, small: this.small, openAll: this.openAll, seats: this.seats.map((s, i) => ({ id: i, name: s.name, shop: s.shop, isAI: s.isAI, level: s.level, personality: s.personality, cuisine: s.cuisine, connected: s.isAI || on.includes(i), you: i === seat, host: i === 0 })) }
  }
  pushLobby() {
    if (!this.state) for (const c of this.conns) c.socket.emit('lobby', this.lobbyView(c.seat))
  }

  // ---------- kết nối ----------

  connected(): number[] {
    return [...new Set([...this.conns].map((c) => c.seat))].sort()
  }
  attach(c: Conn, seat: number) {
    c.room = this
    c.seat = seat
    c.dirty = true
    c.focus = this.state?.branches.find((b) => b.owner === seat)?.id ?? null
    this.conns.add(c)
    const p = this.state?.players[seat]
    if (p) p.substitute = false
    this.pushLobby()
  }
  detach(c: Conn) {
    if (!this.conns.delete(c)) return
    c.room = null
    const still = [...this.conns].some((x) => x.seat === c.seat)
    if (!this.state) {
      // rời phòng chờ thì trả chỗ; hết người thì phòng tự hủy
      if (!still) this.dropSeat(c.seat)
      this.pushLobby()
    } else if (!still) {
      const p = this.state.players[c.seat]!
      p.substitute = !this.solo
      if (this.solo) this.paused = true
      if (this.vote) this.checkVote()
      if (this.state.status === 'timeUp') this.checkExtend()
      this.save()
    }
    if (!this.conns.size) this.idleSince = Date.now()
  }

  // ---------- bỏ phiếu ----------

  private voters() {
    return this.connected().filter((i) => !this.state?.players[i]?.bankrupt)
  }
  private applyVote(kind: VoteKind, value: number) {
    if (kind === 'speed') this.speed = value
    else if (kind === 'pause') this.paused = true
    else if (kind === 'resume') this.paused = false
  }
  propose(seat: number, kind: VoteKind, value: number): Reply {
    if (!this.state) return { ok: false, msg: 'Ván chưa bắt đầu.' }
    if (!['speed', 'pause', 'resume'].includes(kind)) return { ok: false, msg: 'Đề nghị không hợp lệ.' }
    if (kind === 'speed' && !CONFIG.time.speeds.includes(value)) return { ok: false, msg: 'Tốc độ không hợp lệ.' }
    if (!this.voters().includes(seat) && !this.solo) return { ok: false, msg: 'Bạn không thể đề nghị lúc này.' }
    if (this.vote) return { ok: false, msg: 'Đang có một đề nghị khác.' }
    this.vote = { kind, value, by: seat, yes: new Set([seat]), endsAt: Date.now() + VOTE_SECONDS * 1000 }
    this.checkVote()
    return { ok: true }
  }
  answer(seat: number, yes: boolean): Reply {
    if (!this.vote || !this.voters().includes(seat)) return { ok: false, msg: 'Không có đề nghị nào.' }
    if (!yes) this.vote = null
    else {
      this.vote.yes.add(seat)
      this.checkVote()
    }
    return { ok: true }
  }
  private checkVote() {
    const v = this.vote
    if (!v) return
    if (this.voters().every((i) => v.yes.has(i))) {
      this.applyVote(v.kind, v.value)
      this.vote = null
    }
  }
  /** Hết giờ: mọi người cùng chọn gia hạn thì chơi tiếp, một người từ chối thì kết thúc */
  extend(seat: number, yes: boolean): Reply {
    const s = this.state
    if (!s || s.status !== 'timeUp') return { ok: false, msg: 'Chưa hết giờ.' }
    if (!this.voters().includes(seat)) return { ok: false, msg: 'Bạn không tham gia bỏ phiếu.' }
    if (!yes) {
      finishGame(s)
      this.save()
    } else {
      this.extendYes.add(seat)
      this.checkExtend()
    }
    return { ok: true }
  }
  private checkExtend() {
    const v = this.voters()
    if (!this.state || !v.length || !v.every((i) => this.extendYes.has(i))) return
    extendGame(this.state)
    this.extendYes.clear()
    this.save()
  }

  act(c: Conn, a: Action) {
    if (!this.state) return { ok: false as const, msg: 'Ván chưa bắt đầu.' }
    const r = applyAction(this.state, c.seat, a)
    for (const x of this.conns) x.dirty = true
    return r
  }

  // ---------- vòng lặp ----------

  private running(): number {
    const s = this.state!
    if (this.paused || s.status !== 'playing') return 0
    if (this.speed === 1) return 1
    // người mất kết nối đang được máy chơi thay thì không cần chờ
    const me = (i: number | null) => i !== null && this.seats[i] !== undefined && !this.seats[i]!.isAI && !s.players[i]!.substitute
    const hot = s.auctions.some((a) => a.participants.some(me)) || s.takeovers.some((t) => me(t.defender)) || s.landRequests.some((r) => r.players.some(me)) || s.buyouts.some((b) => b.offers.some((o) => me(o.player)))
    return hot ? 1 : this.speed
  }

  step(realSeconds: number) {
    const s = this.state
    if (!s) return
    if (this.vote && Date.now() > this.vote.endsAt) this.vote = null
    if (!this.conns.size) return
    this.acc += Math.min(realSeconds, 0.5) * this.running()
    let guard = 0
    while (this.acc >= CONFIG.time.tick && s.status === 'playing' && guard++ < 40) {
      this.acc -= CONFIG.time.tick
      const phase = s.phase
      const newDay = tick(s)
      aiTick(s)
      if (newDay || (s.status as string) !== 'playing') this.save()
      if (phase !== s.phase || newDay) for (const c of this.conns) c.dirty = true
      if (this.running() < this.speed) this.acc = Math.min(this.acc, CONFIG.time.tick)
    }
  }

  info(): RoomInfo {
    const v = this.vote
    return {
      code: this.code, solo: this.solo, speed: this.speed, running: this.running(), paused: this.paused, extend: [...this.extendYes], connected: this.connected(),
      vote: v && { kind: v.kind, value: v.value, by: v.by, yes: [...v.yes], need: this.voters(), endsIn: Math.max(0, (v.endsAt - Date.now()) / 1000) },
    }
  }

  push(now: number) {
    const s = this.state
    if (!s || !this.conns.size) return
    const full = now - this.lastView >= 1000
    if (full) this.lastView = now
    const room = this.info()
    const lotOf = new Map(s.branches.map((b) => [b.id, b.lot]))
    for (const c of this.conns) {
      const p = s.players[c.seat]!
      if (full || c.dirty) {
        c.dirty = false
        c.socket.emit('view', viewFor(s, c.seat))
      }
      if (c.focus === null || !s.branches.some((b) => b.id === c.focus)) c.focus = s.branches.find((b) => b.owner === c.seat)?.id ?? s.branches[0]?.id ?? null
      const live: Live = {
        day: s.day, phase: s.phase, phaseTime: s.phaseTime, status: s.status, cash: p.cash, gems: p.gems, reputation: reputationOf(s, p), event: s.event, branch: c.focus === null ? null : branchView(s, c.focus), room,
        walkers: c.map ? s.walkers.slice(0, 80).filter((w) => lotOf.has(w.from) && lotOf.has(w.to)).map((w) => ({ id: w.id, type: w.type, look: w.look, from: lotOf.get(w.from)!, to: lotOf.get(w.to)!, t: Math.round(w.t * 10) / 10, dur: w.dur, quit: w.quit })) : [],
        ...this.hot(c.seat),
      }
      c.socket.emit('live', live)
    }
  }
  private hot(seat: number) {
    const s = this.state!
    if (!s.auctions.length && !s.takeovers.length && !s.landRequests.length && !s.buyouts.length) return { auctions: [], takeovers: [], landRequests: [], buyouts: [] }
    const v = viewFor(s, seat)
    return { auctions: v.auctions, takeovers: v.takeovers, landRequests: v.landRequests, buyouts: v.buyouts }
  }

  save() {
    if (!this.state) return
    this.store.save({ code: this.code, solo: this.solo, hours: this.hours, small: this.small, openAll: this.openAll, seats: this.seats, updated: Date.now(), state: this.state })
  }
}
