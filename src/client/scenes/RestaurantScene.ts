import Phaser from 'phaser'
import { DISH } from '../../shared/data/dishes.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { footprint, groupOf, layoutProblem, roomSize } from '../../shared/rules/layout.ts'
import { RARITY } from '../../shared/config.ts'
import type { Customer, Placed } from '../../shared/types.ts'
import type { BranchView, PublicStaff } from '../../shared/view.ts'
import { B_CX, B_CY, B_H, B_W, lotSvg, motorbikeSvg, parkedBikeSvg, treeSvg } from '../art/buildings.ts'
import { CHAR_H, charKey, charSvg, LOOKS, type CharKind, type Face, type Pose } from '../art/characters.ts'
import { dishSvg } from '../art/dishes.ts'
import * as I from '../art/interior.ts'
import { setTex } from '../art/textures.ts'
import { COLORS, FONTS, hex, PLAYER_STYLES, RARITY_STYLES, ZONE_COLORS } from '../theme.ts'
import { sceneLayout, type P2, type RoomLayout } from './layout.ts'

const U = I.U
const CHAR = 0.8
const sx = (x: number, y: number) => (x - y) * U
const sy = (x: number, y: number) => ((x + y) * U) / 2
const depth = (x: number, y: number, bias = 0) => (x + y) * 10 + bias
/** Tay chân nhanh tối đa chừng này nhịp mỗi giây, để nhân viên bậc cao không bị giật hình */
const MAX_BEAT = 7

export interface ClockInfo {
  /** giờ trong ngày 0-24 */
  hour: number
  open: boolean
  /** 0 khi tạm dừng */
  speed: number
}
/** Bản nháp khi đang sắp xếp quán */
export interface EditState {
  items: Placed[]
  sel: number | null
}

interface Actor {
  img: Phaser.GameObjects.Image
  seat?: P2 & { dir: number }
  x: number
  y: number
  path: P2[]
  kind: CharKind
  look: number
  face: Face
  flip: boolean
}
interface Group {
  members: Actor[]
  bubble: Phaser.GameObjects.Image | null
  bubbleKind: string
  data: Customer
  leaving: boolean
  seated: boolean
}
interface StaffActor extends Actor {
  id: number
  data: PublicStaff
  from: P2
  taskKey: string
  prog: number
  bar: Phaser.GameObjects.Graphics
  tag: Phaser.GameObjects.Text
  home: P2
  index: number
  way?: P2[] | null
  pickAt?: number
}

export class RestaurantScene extends Phaser.Scene {
  private view: BranchView | null = null
  private layout: RoomLayout | null = null
  private staticKey = ''
  private itemKey = ''
  private statics: Phaser.GameObjects.GameObject[] = []
  private things: Phaser.GameObjects.GameObject[] = []
  private groups = new Map<number, Group>()
  private leavers: Group[] = []
  private staff = new Map<number, StaffActor>()
  private tableFx: { food: Phaser.GameObjects.Image[]; dirty: Phaser.GameObjects.Image }[] = []
  private stoveImgs: { img: Phaser.GameObjects.Image; item: Placed }[] = []
  private readyFood: Phaser.GameObjects.Image[] = []
  private traffic: { img: Phaser.GameObjects.Image; x: number; y: number; v: number }[] = []
  private glows: Phaser.GameObjects.Image[] = []
  private roomGlow: Phaser.GameObjects.Image | null = null
  private tint!: Phaser.GameObjects.Rectangle
  private grid!: Phaser.GameObjects.Graphics
  private clock: ClockInfo = { hour: 9, open: true, speed: 1 }
  private insets = { top: 56, right: 0, bottom: 68, left: 0 }
  private userZoom = 1
  private pan = { x: 0, y: 0 }
  private walkClock = 0
  private trafficIn = 0
  private edit: EditState | null = null
  private drag: { id: number; dx: number; dy: number } | null = null
  reduceMotion = false
  onStaffClick: (id: number) => void = () => {}
  onEditSelect: (id: number | null) => void = () => {}
  onEditMove: (id: number, x: number, y: number) => void = () => {}
  private ownerColor = 0
  private boardParts: Phaser.GameObjects.GameObject[] = []
  private live = false

  constructor() {
    super('restaurant')
  }

  create() {
    this.tint = this.add.rectangle(0, 0, 10, 10, 0xffffff, 1).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(9000)
    this.grid = this.add.graphics().setDepth(-900)
    this.input.addPointer(1)
    let pinch = 0
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.grab(p))
    this.input.on('pointerup', () => (this.drag = null))
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const [a, b] = [this.input.pointer1, this.input.pointer2]
      if (a.isDown && b.isDown) {
        const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y)
        if (pinch) this.setUserZoom((this.userZoom * d) / pinch)
        pinch = d
        return
      }
      pinch = 0
      if (!p.isDown) return
      if (this.drag) return this.dragTo(p)
      const z = this.cameras.main.zoom
      const far = 60 * (this.layout?.size ?? 8)
      this.pan.x = Phaser.Math.Clamp(this.pan.x - (p.x - p.prevPosition.x) / z, -far, far)
      this.pan.y = Phaser.Math.Clamp(this.pan.y - (p.y - p.prevPosition.y) / z, -far * 0.6, far * 0.6)
      this.fit()
    })
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setUserZoom(this.userZoom * (dy > 0 ? 0.9 : 1.1)))
    this.scale.on('resize', () => this.fit())
    this.live = true
    if (this.view) this.apply(this.view)
  }

  // ---------- sắp xếp đồ đạc ----------

  setEdit(e: EditState | null) {
    this.edit = e
    if (!e) this.drag = null
    if (this.view && this.live) this.apply(this.view)
  }
  private cellAt(p: Phaser.Input.Pointer) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y)
    return { wx: w.x, wy: w.y, x: (w.x / U + (2 * w.y) / U) / 2, y: ((2 * w.y) / U - w.x / U) / 2 }
  }
  private wallSpot(i: Placed) {
    return i.y ? { x: sx(0, i.x + 0.5), y: sy(0, i.x + 0.5) - 68 } : { x: sx(i.x + 0.5, 0), y: sy(i.x + 0.5, 0) - 68 }
  }
  private grab(p: Phaser.Input.Pointer) {
    if (!this.edit) return
    const c = this.cellAt(p)
    const on = this.edit.items.filter((i) => i.on)
    const wall = on.find((i) => {
      if (groupOf(i.t) !== 'tuong') return false
      const s = this.wallSpot(i)
      return Math.abs(s.x - c.wx) < U * 0.6 && Math.abs(s.y - c.wy) < 34
    })
    // món cao che ô phía sau, nên cũng thử ô ngay dưới con trỏ một chút
    const hit = (y: number) => on.find((i) => {
      if (groupOf(i.t) === 'tuong') return false
      const [w, h] = footprint(i)
      const [cx, cy] = [(c.wx / U + (2 * y) / U) / 2, ((2 * y) / U - c.wx / U) / 2]
      return cx >= i.x && cy >= i.y && cx < i.x + w && cy < i.y + h
    })
    const it = wall ?? hit(c.wy + 12) ?? hit(c.wy)
    this.onEditSelect(it?.id ?? null)
    this.drag = it ? { id: it.id, dx: groupOf(it.t) === 'tuong' ? 0 : c.x - it.x, dy: groupOf(it.t) === 'tuong' ? 0 : c.y - it.y } : null
  }
  private dragTo(p: Phaser.Input.Pointer) {
    const it = this.edit?.items.find((i) => i.id === this.drag!.id)
    if (!it) return
    const c = this.cellAt(p)
    const n = this.layout!.size
    const lim = (v: number, m: number) => Math.max(0, Math.min(m, v))
    let [x, y] = [it.x, it.y]
    if (groupOf(it.t) === 'tuong') {
      y = c.wx < 0 ? 1 : 0
      x = lim(Math.floor(Math.abs(c.wx) / U), n - 1)
    } else {
      const [w, h] = footprint(it)
      x = lim(Math.round(c.x - this.drag!.dx), n - w)
      y = lim(Math.round(c.y - this.drag!.dy), n - h)
    }
    if (x !== it.x || y !== it.y) this.onEditMove(it.id, x, y)
  }
  private drawGrid() {
    const g = this.grid.clear()
    const e = this.edit
    // bảng chào che mất góc phòng nên tạm giấu khi sắp xếp
    for (const o of this.boardParts) (o as Phaser.GameObjects.Image).setVisible(!e)
    if (!e || !this.layout) return
    const n = this.layout.size
    g.lineStyle(1.5, hex(COLORS.ink), 0.32)
    for (let k = 0; k <= n; k++) {
      g.lineBetween(sx(k, 0), sy(k, 0), sx(k, n), sy(k, n))
      g.lineBetween(sx(0, k), sy(0, k), sx(n, k), sy(n, k))
    }
    const it = e.items.find((i) => i.id === e.sel && i.on)
    if (!it) return
    const bad = !!layoutProblem(e.items, n)
    g.fillStyle(hex(bad ? COLORS.tomato : COLORS.leaf), 0.5).lineStyle(4, hex(bad ? COLORS.tomatoDeep : COLORS.leafDeep), 1)
    let pts: [number, number][]
    if (groupOf(it.t) === 'tuong') {
      const at = (u: number, z: number): [number, number] => (it.y ? [sx(0, u), sy(0, u) - z] : [sx(u, 0), sy(u, 0) - z])
      pts = [at(it.x, 40), at(it.x + 1, 40), at(it.x + 1, 98), at(it.x, 98)]
    } else {
      const [w, h] = footprint(it)
      pts = [[it.x, it.y], [it.x + w, it.y], [it.x + w, it.y + h], [it.x, it.y + h]].map(([x, y]) => [sx(x!, y!), sy(x!, y!)])
    }
    g.beginPath().moveTo(...pts[0]!)
    for (const q of pts.slice(1)) g.lineTo(...q)
    g.closePath().fillPath().strokePath()
  }

  private setUserZoom(z: number) {
    this.userZoom = Phaser.Math.Clamp(z, 0.6, 3)
    this.fit()
  }

  setInsets(i: Partial<typeof this.insets>) {
    Object.assign(this.insets, i)
    this.fit()
  }

  private fit() {
    if (!this.layout || !this.cameras?.main) return
    const cam = this.cameras.main
    const n = this.layout.size
    const dpr = this.registry.get('dpr') ?? 1
    const ins = this.insets
    const aw = this.scale.width - (ins.left + ins.right) * dpr
    const ah = this.scale.height - (ins.top + ins.bottom) * dpr
    const left = sx(0, n) - 50
    const right = sx(n, 0) + 50
    const top = -178
    const bottom = sy(n, n) + 75
    const z = Math.min(aw / (right - left), ah / (bottom - top)) * this.userZoom
    cam.setZoom(z)
    const cx = (left + right) / 2 + this.pan.x + ((ins.right - ins.left) * dpr) / 2 / z
    const cy = (top + bottom) / 2 + this.pan.y + ((ins.bottom - ins.top) * dpr) / 2 / z
    cam.centerOn(cx, cy)
    this.tint.setPosition(cx, cy).setSize(this.scale.width / z + 40, this.scale.height / z + 40)
  }

  setClock(c: ClockInfo) {
    this.clock = c
  }

  /** Nhận trạng thái mới của quán đang xem */
  apply(v: BranchView, ownerColor = this.ownerColor) {
    const changed = this.view?.id !== v.id
    this.view = v
    this.ownerColor = ownerColor
    if (!this.live) return
    const items = this.edit?.items ?? v.items
    const size = roomSize(v)
    const key = `${v.id}|${size}|${v.zone}|${v.floor}|${v.wall}|${v.name}|${v.kind}|${v.stars}|${v.recognized}|${v.welcome}|${ownerColor}`
    if (key !== this.staticKey) {
      this.staticKey = key
      this.itemKey = ''
      this.layout = sceneLayout({ ...v, items })
      this.rebuild(v)
      if (changed) {
        this.pan = { x: 0, y: 0 }
        this.userZoom = 1
      }
      this.fit()
    }
    const ik = `${this.edit ? 'e' : ''}${items.map((i) => (i.on ? `${i.id}${i.t}${i.x},${i.y}${i.r}` : '')).join('|')}#${JSON.stringify(v.chairs)}#${v.tables.length}`
    if (ik !== this.itemKey) {
      this.itemKey = ik
      this.layout = sceneLayout({ ...v, items })
      this.clearPeople()
      this.rebuildItems(items)
    }
    this.drawGrid()
    if (this.edit) return
    this.syncCustomers(v)
    this.syncStaff(v)
    this.syncTables(v)
  }

  // ---------- dựng cảnh ----------

  private put(key: string, gen: () => string, x: number, y: number, ox: number, oy: number, d: number, scale = 1, res = 2, to = this.statics) {
    const img = this.add.image(x, y, 'blank').setOrigin(ox, oy).setDepth(d)
    setTex(img, key, gen, scale, res)
    to.push(img)
    return img
  }
  private clearPeople() {
    for (const g of [...this.groups.values(), ...this.leavers]) this.dropGroup(g)
    this.groups.clear()
    this.leavers = []
    for (const s of this.staff.values()) this.dropStaff(s)
    this.staff.clear()
  }

  private rebuild(v: BranchView) {
    for (const o of [...this.statics, ...this.things]) o.destroy()
    this.statics = []
    this.things = []
    this.glows = []
    this.clearPeople()
    for (const t of this.traffic) t.img.destroy()
    this.traffic = []

    const n = this.layout!.size
    this.cameras.main.setBackgroundColor(ZONE_COLORS[v.zone].ground)
    const st = I.streetSvg(n, n, v.zone, 14)
    this.put(`street:${v.zone}:${n}`, () => st.svg, 0, 0, st.ox / st.w, st.oy / st.h, -3000, 1, 1)

    // dãy nhà phía sau
    const step = 3.9
    let k = v.lot * 3
    const house = (x: number, y: number) => {
      const variant = k++ % 12
      this.put(`far:${v.zone}:${variant}`, () => lotSvg(v.zone, variant).replace(/stroke-width="([\d.]+)"/g, (_m, w) => `stroke-width="${Number(w) * 0.5}"`), sx(x, y), sy(x, y), B_CX / B_W, B_CY / B_H, depth(x, y) - 2000, 2.35, 3)
    }
    for (let x = -2; x < n + 11; x += step) house(x, -2.8)
    for (let y = 1.6; y < n - 0.8; y += step) house(-2.8, y)
    // lớp sương sáng để dãy nhà lùi ra sau, quán nổi bật hơn
    this.statics.push(this.add.rectangle(0, 0, 9000, 9000, hex(COLORS.cream), 0.3).setDepth(-1500))
    for (const [x, y, t] of [[n + 1.8, 1, 0], [n + 3.8, 3.4, 2], [n + 2, 5.8, 1], [n + 4.6, n - 1.2, 0]] as const) this.put(`tree:${t}`, () => treeSvg(t), sx(x, y), sy(x, y), 0.5, 82 / 90, depth(x, y), 1.7)
    const bikes = ['#D9432F', '#4E8FCB', '#F2A922', '#4C8C4A']
    for (let i = 0; i < 4 + v.room; i++) {
      const x = -1.3 - i * 1.1
      this.put(`pbike:${i % 4}`, () => parkedBikeSvg(bikes[i % 4]!), sx(x, n + 0.8), sy(x, n + 0.8), 0.5, 56 / 64, depth(x, n + 0.8), 1.15)
    }
    this.put('cart', I.vendorCartSvg, sx(n + 3.4, n + 1.2), sy(n + 3.4, n + 1.2), 0.5, 0.88, depth(n + 3.4, n + 1.2), 0.85)
    this.put('c:hangRong:3:stand:vui', () => charSvg({ kind: 'hangRong', look: 3, face: 'vui' }), sx(n + 3.4, n + 0.9), sy(n + 3.4, n + 0.9), 0.5, 0.95, depth(n + 3.4, n + 0.9), CHAR)

    // cột điện và dây điện bên kia đường
    const wires = this.add.graphics().setDepth(depth(0, n + 8) + 400)
    this.statics.push(wires)
    wires.lineStyle(2, hex(COLORS.ink), 0.75)
    let prev: P2 | null = null
    for (let x = -12; x <= n + 12; x += 8) {
      const px = sx(x, n + 7.5)
      const py = sy(x, n + 7.5)
      this.put('pole', I.poleSvg, px, py, 0.5, 242 / 250, depth(x, n + 7.5), 1)
      if (prev)
        for (const [dx, dy, sag] of [[-23, -224, 26], [-11, -224, 32], [11, -224, 24], [23, -224, 36], [-18, -200, 40], [18, -200, 30]] as const) {
          new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(prev.x + dx, prev.y + dy), new Phaser.Math.Vector2((prev.x + px) / 2 + dx, (prev.y + py) / 2 + dy + sag), new Phaser.Math.Vector2(px + dx, py + dy)).draw(wires, 20)
        }
      prev = { x: px, y: py }
    }

    const [rw, rh] = I.roomBox(n)
    const room = { size: n, floor: v.floor, wall: v.wall, kind: v.kind }
    this.put(`room:${n}:${v.floor}:${v.wall}:${v.kind}`, () => I.roomSvg(room), 0, 0, I.roomOx(n) / rw, I.ROOM_OY / rh, -1000, 1, 2)
    this.sign(v, n)
    const before = this.statics.length
    this.board(v, n)
    this.boardParts = this.statics.slice(before)
    const glow = (x: number, y: number, s: number) => {
      const g = this.add.image(x, y, 'blank').setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setAlpha(0)
      setTex(g, 'glow', I.glowSvg, s, 1)
      this.statics.push(g)
      return g
    }
    this.roomGlow = glow(0, sy(n / 2, n / 2), n * 0.75)
    this.glows = [2, n / 2, n - 1.5].flatMap((t) => [glow(sx(t, 0.4), sy(t, 0.4) - I.WALL_H + 30, 1.5), glow(sx(0.4, t), sy(0.4, t) - I.WALL_H + 30, 1.5)])
  }

  private rebuildItems(items: Placed[]) {
    for (const o of this.things) o.destroy()
    this.things = []
    this.stoveImgs = []
    this.tableFx = []
    this.readyFood = []
    const L = this.layout!
    const put = (key: string, gen: () => string, x: number, y: number, ox: number, oy: number, d: number, s = 1) => this.put(key, gen, x, y, ox, oy, d, s, 2, this.things)
    for (const i of items) {
      if (!i.on) continue
      const g = groupOf(i.t)
      const f = I.itemFrame(i.t, i.r)
      if (g === 'tuong') {
        const [x, y] = i.y ? [0, i.x] : [i.x, 0]
        put(`it:${i.t}:w${i.y}`, () => I.itemSvg(i.t, 0, false, i.y), sx(x, y), sy(x, y), f.ox / f.w, f.oy / f.h, -500 + i.x)
        continue
      }
      const [w, h] = footprint(i)
      const img = put(`it:${i.t}:${i.r}`, () => I.itemSvg(i.t, i.r), sx(i.x, i.y), sy(i.x, i.y), f.ox / f.w, f.oy / f.h, depth(i.x + w / 2, i.y + h / 2))
      if (g === 'bep') this.stoveImgs.push({ img, item: i })
      if (this.edit && i.id === this.edit.sel) img.setAlpha(0.85)
    }
    for (const t of L.tables) {
      for (const s of t.seats) put(`chair:${s.chair}:${s.dir}`, () => I.chairSvg(s.chair, s.dir), sx(s.x - 0.5, s.y - 0.5), sy(s.x - 0.5, s.y - 0.5), I.CHAIR_FRAME.ox / I.CHAIR_FRAME.w, I.CHAIR_FRAME.oy / I.CHAIR_FRAME.h, this.seatDepth(s) + (s.dir % 2 ? 1 : -1))
      const c = depth(t.plates.reduce((a, p) => a + p.x, 0) / t.plates.length, t.plates.reduce((a, p) => a + p.y, 0) / t.plates.length)
      const food = t.plates.map((p) => put('blank', () => '', sx(p.x, p.y), sy(p.x, p.y) - 34, 0.5, 0.5, c + 1).setVisible(false))
      const m = t.plates[Math.floor(t.plates.length / 2)]!
      const dirty = put('dirty', I.dirtySvg, sx(m.x, m.y), sy(m.x, m.y) - 31, 0.5, 0.5, c + 1).setVisible(false)
      this.tableFx.push({ food, dirty })
    }
    const q = L.counter
    for (let i = 0; i < 3; i++) {
      const [x, y] = q.r ? [q.x + 0.5, q.y + 0.9 + i * 0.4] : [q.x + 1 + i * 0.35, q.y + 0.5]
      this.readyFood.push(put('blank', () => '', sx(x, y), sy(x, y) - 42, 0.5, 0.5, depth(q.x + (q.r ? 0.5 : 1), q.y + (q.r ? 1 : 0.5), 1 + i * 0.1)).setVisible(false))
    }
  }
  /** ghế phía trước bàn luôn vẽ sau mặt bàn, ghế phía sau luôn vẽ trước */
  private seatDepth(s: P2 & { dir: number }) {
    return depth(s.x, s.y, s.dir % 2 ? 6 : -6)
  }

  /** Biển hiệu vẽ tay, chữ nghiêng theo mặt tường */
  private sign(v: BranchView, n: number) {
    const key = `sign:${v.id}:${v.name}:${v.kind}:${this.ownerColor}`
    const len = Math.min(n * 0.72, 8) * U
    const h = 46
    if (!this.textures.exists(key)) {
      const r = 2
      const c = document.createElement('canvas')
      c.width = (len + 20) * r
      c.height = (h + len / 2 + 24) * r
      const g = c.getContext('2d')!
      g.scale(r, r)
      g.translate(8, 10)
      g.transform(1, 0.5, 0, 1, 0, 0)
      g.lineJoin = 'round'
      g.fillStyle = COLORS.ink
      g.fillRect(4, 5, len, h)
      g.fillStyle = I.KIND_COLORS[v.kind][0]
      g.strokeStyle = COLORS.ink
      g.lineWidth = 3
      g.fillRect(0, 0, len, h)
      g.strokeRect(0, 0, len, h)
      g.strokeStyle = v.recognized ? '#F2C14E' : COLORS.cream
      g.lineWidth = 2
      g.strokeRect(5, 5, len - 10, h - 10)
      g.fillStyle = PLAYER_STYLES[this.ownerColor]?.color ?? '#2F6FD0'
      g.beginPath()
      g.arc(24, h / 2, 12, 0, 7)
      g.fill()
      g.strokeStyle = '#fff'
      g.stroke()
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      let size = 27
      const setFont = () => (g.font = `700 ${size}px ${FONTS.title}`)
      setFont()
      while (g.measureText(v.name).width > len - 62 && size > 11) {
        size--
        setFont()
      }
      g.fillStyle = COLORS.ink
      g.fillText(v.name, len / 2 + 14, h / 2 + 4)
      g.fillStyle = '#FFF6E5'
      g.fillText(v.name, len / 2 + 12.5, h / 2 + 2)
      this.textures.addCanvas(key, c)
    }
    this.statics.push(this.add.image(sx(0.6, 0) - 8, sy(0.6, 0) - I.WALL_H - h - 12, key).setOrigin(0, 0).setScale(0.5).setDepth(-999))
  }

  /** Bảng chào khách cạnh cửa: lời chào, danh hiệu và bảng Sao Bếp Vàng */
  private board(v: BranchView, n: number) {
    const key = `board:${v.id}:${v.welcome}:${v.stars}:${v.recognized}`
    const [w, h] = [168, 118]
    if (!this.textures.exists(key)) {
      const c = document.createElement('canvas')
      c.width = w * 3
      c.height = h * 3
      const g = c.getContext('2d')!
      g.scale(3, 3)
      g.lineWidth = 2.4
      g.lineJoin = 'round'
      g.strokeStyle = COLORS.ink
      g.fillStyle = '#8A5530'
      for (const x of [26, w - 34]) {
        g.fillRect(x, 80, 8, 36)
        g.strokeRect(x, 80, 8, 36)
      }
      g.beginPath()
      g.roundRect(3, 3, w - 6, 88, 9)
      g.fill()
      g.stroke()
      g.fillStyle = '#4A332A'
      g.beginPath()
      g.roundRect(10, 10, w - 20, 74, 5)
      g.fill()
      g.fillStyle = COLORS.cream
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `700 14px ${FONTS.title}`
      const lines: string[] = ['']
      for (const word of v.welcome.split(' ')) {
        const t = `${lines[lines.length - 1]} ${word}`.trim()
        if (g.measureText(t).width > w - 32 && lines[0]) lines.push(word)
        else lines[lines.length - 1] = t
      }
      lines.slice(0, 2).forEach((t, i) => g.fillText(t, w / 2, (lines.length > 1 ? 22 : 29) + i * 16, w - 26))
      if (v.stars || v.recognized) {
        g.fillStyle = '#FFE08A'
        g.font = `600 10px ${FONTS.body}`
        g.fillText(v.stars ? `${v.stars} Sao Bếp Vàng` : 'Đã được công nhận', w / 2, 52)
        for (let i = 0; i < 10; i++) medal(g, 23 + i * 13.6, 69, 6, i < v.stars)
      } else {
        g.fillStyle = '#E2C9A0'
        g.font = `500 10px ${FONTS.body}`
        g.fillText(`Danh tiếng ${v.reputation.toFixed(1).replace('.', ',')} trên 5`, w / 2, 64)
      }
      this.textures.addCanvas(key, c)
    }
    const [x, y] = [n - 3.4, n + 0.75]
    this.statics.push(this.add.image(sx(x, y), sy(x, y), key).setOrigin(0.5, 0.98).setScale(1 / 3).setDepth(depth(x, y)))
  }

  // ---------- nhân vật ----------

  private actor(kind: CharKind, look: number, x: number, y: number, scale = CHAR): Actor {
    const img = this.add.image(0, 0, 'blank').setOrigin(0.5, 108 / CHAR_H)
    img.setData('cs', scale)
    return { img, x, y, path: [], kind, look: look % LOOKS, face: 'thuong', flip: false }
  }
  private draw(a: Actor, pose: Pose, bob = 0) {
    const spec = { kind: a.kind, look: a.look, pose, face: a.face }
    setTex(a.img, charKey(spec), () => charSvg(spec), a.img.getData('cs'))
    const sit = pose === 'sit' || pose === 'eat'
    a.img.setPosition(sx(a.x, a.y), sy(a.x, a.y) - (sit ? 5 : 0) - bob).setFlipX(a.flip).setDepth(sit && a.seat ? this.seatDepth(a.seat) : depth(a.x, a.y, 0.5))
  }
  /** Đi theo đường gấp khúc; trả về true nếu còn đang đi */
  private walk(a: Actor, d: number) {
    while (d > 0 && a.path.length) {
      const t = a.path[0]!
      const dx = t.x - a.x
      const dy = t.y - a.y
      const len = Math.hypot(dx, dy)
      if (Math.abs(dx - dy) > 0.01) a.flip = dx - dy < 0
      if (len <= d) {
        a.x = t.x
        a.y = t.y
        d -= len
        a.path.shift()
      } else {
        a.x += (dx / len) * d
        a.y += (dy / len) * d
        d = 0
      }
    }
    return a.path.length > 0
  }

  private syncCustomers(v: BranchView) {
    const L = this.layout!
    const n = L.size
    const seen = new Set<number>()
    let q = 0
    for (const c of v.customers) {
      seen.add(c.id)
      let g = this.groups.get(c.id)
      if (!g) {
        const fromLeft = c.id % 2 === 0
        const members: Actor[] = []
        for (let m = 0; m < c.size; m++) {
          const child = c.type === 'giaDinh' && m >= 2
          members.push(this.actor(child ? 'treEm' : c.type, c.look + m * 3, fromLeft ? -9 - m * 0.6 : n + 9 + m * 0.6, n + 1.5 + (m % 2) * 0.4))
        }
        g = { members, bubble: null, bubbleKind: '', data: c, leaving: false, seated: false }
        this.groups.set(c.id, g)
        if (c.state !== 'queue') {
          // mới mở cảnh: đặt khách ngồi sẵn vào bàn
          g.seated = true
          this.seat(g, c, true)
        }
      }
      if (c.state === 'queue') {
        const base = { x: L.door.x - 0.2 - q * 0.8, y: n + 0.8 }
        q++
        g.members.forEach((a, m) => {
          const t = { x: base.x - m * 0.3, y: base.y + (m % 2) * 0.5 }
          const last = a.path[a.path.length - 1] ?? a
          if (Math.hypot(last.x - t.x, last.y - t.y) > 0.05) a.path = [t]
        })
      } else if (!g.seated) {
        g.seated = true
        this.seat(g, c, false)
      }
      const low = c.patience / c.maxPatience
      const face: Face = c.state === 'eat' ? 'vui' : low < 0.22 ? 'gian' : low < 0.5 ? 'met' : 'thuong'
      for (const a of g.members) a.face = face
      this.setBubble(g, c.state === 'eat' ? '' : c.state === 'pay' ? 'tien' : low < 0.22 ? 'gian' : low < 0.45 ? 'cho' : '')
      g.data = c
    }
    for (const [id, g] of this.groups) {
      if (seen.has(id)) continue
      this.groups.delete(id)
      this.leave(g, g.data.state === 'pay' || g.data.state === 'eat')
    }
  }

  private seat(g: Group, c: Customer, instant: boolean) {
    const L = this.layout!
    const t = L.tables[c.table]
    if (!t) return
    g.members.forEach((a, m) => {
      const s = t.seats[m % t.seats.length]!
      a.seat = s
      if (instant) {
        a.x = s.x
        a.y = s.y
        a.path = []
      } else a.path = [{ x: L.door.x, y: L.size + 0.3 }, L.door, ...L.route(L.door, s)]
    })
  }

  private leave(g: Group, paid: boolean) {
    const L = this.layout!
    const n = L.size
    g.leaving = true
    this.setBubble(g, paid ? (g.data.patience / g.data.maxPatience > 0.4 ? 'yeu' : 'vui') : 'gian')
    const out = g.data.id % 3 === 0 ? -10 : n + 10
    g.members.forEach((a, m) => {
      a.face = paid ? 'vui' : 'gian'
      a.seat = undefined
      const p: P2[] = a.y < n ? [...L.route(a, L.door), { x: L.door.x, y: n + 0.3 }] : []
      p.push({ x: L.door.x + (out < 0 ? -0.4 : 0.4), y: n + 1.6 + (m % 2) * 0.4 }, { x: out, y: n + 1.6 + (m % 2) * 0.4 })
      a.path = p
    })
    if (paid) {
      const c = L.counter
      this.coins(sx(c.x + 0.6, c.y + 0.6), sy(c.x + 0.6, c.y + 0.6) - 50, g.data.price * g.data.size)
    }
    this.leavers.push(g)
  }

  private setBubble(g: Group, kind: string) {
    if (g.bubbleKind === kind) return
    g.bubbleKind = kind
    if (!kind) {
      g.bubble?.setVisible(false)
      return
    }
    if (!g.bubble) g.bubble = this.add.image(0, 0, 'blank').setOrigin(0.5, 1)
    g.bubble.setVisible(true)
    setTex(g.bubble, `bubble:${kind}`, () => I.bubbleSvg(kind as 'vui'), 0.95)
  }

  private dropGroup(g: Group) {
    for (const a of g.members) a.img.destroy()
    g.bubble?.destroy()
  }
  private dropStaff(s: StaffActor) {
    s.img.destroy()
    s.bar.destroy()
    s.tag.destroy()
  }

  /** Xu bay lên thanh tiền */
  private coins(x: number, y: number, amount: number) {
    const cam = this.cameras.main
    if (this.reduceMotion) return
    const n = Math.min(6, 2 + Math.floor(amount / 40))
    const tx = cam.worldView.x + 90 / cam.zoom
    const ty = cam.worldView.y + 20 / cam.zoom
    for (let i = 0; i < n; i++) {
      const img = this.add.image(x, y, 'blank').setDepth(9500)
      setTex(img, 'coin', I.coinSvg, 0.9)
      const cx = x + (Math.random() - 0.5) * 120
      const cy = y - 60 - Math.random() * 70
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 850,
        delay: i * 65,
        ease: 'Sine.easeIn',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 1
          img.setPosition((1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * tx, (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * ty)
        },
        onComplete: () => img.destroy(),
      })
    }
    const label = this.add.text(x, y - 16, `+${amount.toLocaleString('vi-VN')}`, { fontFamily: FONTS.title, fontSize: '26px', fontStyle: '700', color: '#2F6B2F', stroke: '#FFF6E5', strokeThickness: 6 }).setOrigin(0.5).setDepth(9501)
    this.tweens.add({ targets: label, y: y - 66, alpha: 0, duration: 1300, onComplete: () => label.destroy() })
  }

  confetti() {
    if (this.reduceMotion) return
    const cam = this.cameras.main
    const cs = [COLORS.tomato, COLORS.turmeric, COLORS.leaf, '#4E8FCB', '#E3508F']
    for (let i = 0; i < 70; i++) {
      const x = cam.worldView.x + Math.random() * cam.worldView.width
      const r = this.add.rectangle(x, cam.worldView.y - 20, 9, 14, hex(cs[i % 5]!)).setDepth(9600)
      this.tweens.add({ targets: r, y: cam.worldView.bottom + 30, x: x + (Math.random() - 0.5) * 260, angle: Math.random() * 900 - 450, duration: 1600 + Math.random() * 1500, delay: Math.random() * 400, onComplete: () => r.destroy() })
    }
  }

  private syncStaff(v: BranchView) {
    const L = this.layout!
    const n = L.size
    const seen = new Set<number>()
    const count: Record<string, number> = {}
    const near = (p: P2, k: number) => ({ x: Math.min(n - 0.4, p.x + (k % 2) * 0.35), y: Math.min(n - 0.3, p.y + Math.floor(k / 2) * 0.3) })
    for (const s of v.staff) {
      seen.add(s.id)
      const index = count[s.role] ?? 0
      count[s.role] = index + 1
      const stove = L.stoves[index % Math.max(1, L.stoves.length)]
      const home =
        s.role === 'chef' ? near(stove?.spot ?? L.door, Math.floor(index / Math.max(1, L.stoves.length)))
        : s.role === 'cashier' || s.role === 'manager' ? near(L.counterSpot, index + (s.role === 'manager' ? 1 : 0))
        : s.role === 'waiter' ? near(L.tables[index % Math.max(1, L.tables.length)]?.spot ?? L.door, 0)
        : near(L.tables[L.tables.length - 1 - (index % Math.max(1, L.tables.length))]?.spot ?? L.door, 1)
      let a = this.staff.get(s.id)
      if (!a) {
        const base = this.actor(s.role, s.look, home.x, home.y)
        a = Object.assign(base, {
          id: s.id, data: s, from: home, taskKey: '', prog: 0, home, index,
          bar: this.add.graphics(),
          tag: this.add.text(0, 0, '', { fontFamily: FONTS.title, fontSize: '26px', fontStyle: '700', padding: { x: 9, y: 1 } }).setOrigin(0.5, 1).setScale(0.5),
        })
        a.img.setInteractive({ useHandCursor: true }).on('pointerup', (p: Phaser.Input.Pointer) => p.getDistance() < 10 && this.onStaffClick(s.id))
        this.staff.set(s.id, a)
      }
      a.home = home
      a.index = index
      const key = s.task ? `${s.task.kind}:${s.task.target}` : ''
      if (key !== a.taskKey) {
        a.taskKey = key
        a.from = { x: a.x, y: a.y }
        a.prog = s.task ? s.task.t : 0
        a.path = []
        a.way = null
      } else if (s.task && Math.abs(s.task.t - a.prog) > 0.6) a.prog = s.task.t
      a.data = s
      a.face = s.mood < 30 ? 'gian' : s.mood < 48 ? 'met' : s.mood > 72 ? 'vui' : 'thuong'
      const [bg, fg] = RARITY_STYLES[s.rarity]!
      const tag = `${RARITY[s.rarity]} ${s.star}★ c${s.level}`
      if (a.tag.text !== tag) a.tag.setText(tag).setColor(fg).setBackgroundColor(bg)
    }
    for (const [id, s] of this.staff)
      if (!seen.has(id)) {
        this.dropStaff(s)
        this.staff.delete(id)
      }
  }

  private syncTables(v: BranchView) {
    v.tables.forEach((t, i) => {
      const fx = this.tableFx[i]
      if (!fx) return
      fx.dirty.setVisible(t.dirty)
      const c = t.customer === null ? undefined : v.customers.find((k) => k.id === t.customer)
      const eating = c?.state === 'eat'
      fx.food.forEach((f, k) => {
        const show = !!eating && k < Math.ceil(c!.size / 2)
        f.setVisible(show)
        if (show) this.foodTex(f, c!.dish, 0.62)
      })
    })
    const ready = v.customers.filter((c) => c.food === 'ready')
    this.readyFood.forEach((f, i) => {
      const c = ready[i]
      f.setVisible(!!c)
      if (c) this.foodTex(f, c.dish, 0.5)
    })
    const on = new Set([...this.staff.values()].filter((s) => s.data.role === 'chef' && s.data.task).map((s) => this.layout!.stoves[s.index % Math.max(1, this.layout!.stoves.length)]?.item.id))
    for (const { img, item } of this.stoveImgs) {
      const lit = on.has(item.id)
      setTex(img, `it:${item.t}:${item.r}${lit ? ':on' : ''}`, () => I.itemSvg(item.t, item.r, lit))
    }
  }
  private foodTex(img: Phaser.GameObjects.Image, dish: string, s: number) {
    const d = DISH[dish]
    if (d) setTex(img, `dish:${dish}`, () => dishSvg(d), s)
  }

  // ---------- chuyển động ----------

  private lastFrame = 0
  update() {
    // tự đo thời gian thật để máy yếu, ít khung hình vẫn đuổi kịp ván chơi
    const now = performance.now()
    const real = Math.min(now - this.lastFrame, 1200) / 1000
    this.lastFrame = now
    if (!this.layout || !this.view) return
    const dt = real * this.clock.speed
    this.walkClock += dt
    const step = Math.floor(this.walkClock * 6) % 2 === 0
    const v = 3.4

    for (const g of this.groups.values()) this.moveGroup(g, dt * v, step)
    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const g = this.leavers[i]!
      if (!this.moveGroup(g, dt * v * 1.1, step)) {
        this.dropGroup(g)
        this.leavers.splice(i, 1)
      }
    }
    for (const s of this.staff.values()) this.moveStaff(s, dt, step)
    this.moveTraffic(dt, real)
    this.light()
  }

  private moveGroup(g: Group, d: number, step: boolean) {
    let moving = false
    g.members.forEach((a, m) => {
      const w = this.walk(a, d)
      moving ||= w
      if (w) this.draw(a, (m % 2 === 0) === step ? 'walk1' : 'walk2')
      else if (g.seated && !g.leaving) {
        a.flip = m === 1 || m === 2
        this.draw(a, g.data.state === 'eat' && step && !this.reduceMotion ? 'eat' : 'sit')
      } else this.draw(a, 'stand')
    })
    if (g.bubble?.visible) {
      const a = g.members[0]!
      const wob = this.reduceMotion ? 0 : Math.sin(this.walkClock * 5) * 2
      g.bubble.setPosition(a.img.x + 14, a.img.y - 82 + wob).setDepth(8000 + a.img.depth)
    }
    return moving
  }

  private moveStaff(s: StaffActor, dt: number, step: boolean) {
    const L = this.layout!
    const task = s.data.task
    let pose: Pose = 'stand'
    let barP = -1
    if (task) {
      s.prog = Math.min(task.dur, s.prog + dt)
      const p = task.dur > 0 ? s.prog / task.dur : 1
      barP = p
      const table = L.tables[task.table]
      if (task.kind === 'cook') {
        if (Math.hypot(s.x - s.home.x, s.y - s.home.y) > 0.05) {
          s.x = s.home.x
          s.y = s.home.y
        }
        s.flip = false
        // người nấu nhanh thì tay đảo nhanh hơn, nhưng có giới hạn để không giật hình
        const beat = Math.min(MAX_BEAT, 3 * 1.2 ** s.data.rarity * (1 + 0.04 * (s.data.star - 1)) * (1 + 0.08 * (s.data.level - 1)))
        pose = Math.floor(this.walkClock * beat) % 2 ? 'cook1' : 'cook2'
      } else if (task.kind === 'pay' && s.data.role === 'cashier') pose = step ? 'clean1' : 'stand'
      else {
        const goal = task.kind === 'pay' ? L.counterSpot : (table?.spot ?? s.home)
        if (!s.way) {
          const pick = task.kind === 'serve' ? (L.stoves[task.target % Math.max(1, L.stoves.length)]?.spot ?? L.counterSpot) : null
          s.way = pick ? [s.from, ...L.route(s.from, pick), ...L.route(pick, goal)] : [s.from, ...L.route(s.from, goal)]
          s.pickAt = pick ? pathLen([s.from, ...L.route(s.from, pick)]) / Math.max(0.01, pathLen(s.way)) : 1
        }
        const k = Math.min(1, p / (task.kind === 'clean' ? 0.45 : task.kind === 'serve' ? 0.92 : 0.7))
        const moving = this.along(s, s.way, k)
        const carrying = task.kind === 'serve' && k >= (s.pickAt ?? 1)
        pose = moving ? (carrying ? (step ? 'carry1' : 'carry2') : step ? 'walk1' : 'walk2') : task.kind === 'clean' ? (step ? 'clean1' : 'clean2') : carrying ? 'carry1' : 'stand'
      }
    } else {
      // rảnh tay thì thong thả về chỗ
      if (!s.path.length && Math.hypot(s.x - s.home.x, s.y - s.home.y) > 0.05) s.path = L.route(s, s.home)
      if (this.walk(s, dt * 2.1)) pose = step ? 'walk1' : 'walk2'
    }
    const bob = pose === 'stand' && !this.reduceMotion ? Math.sin(this.walkClock * 2.4 + s.id) * 0.8 : 0
    this.draw(s, pose, bob)
    s.tag.setPosition(s.img.x, s.img.y - 86).setDepth(s.img.depth + 0.2)
    s.bar.clear()
    if (barP >= 0) {
      s.bar.setDepth(s.img.depth + 0.2)
      s.bar.fillStyle(hex(COLORS.ink), 1).fillRoundedRect(s.img.x - 19, s.img.y - 85, 38, 8, 4)
      s.bar.fillStyle(hex(COLORS.turmeric), 1).fillRoundedRect(s.img.x - 17, s.img.y - 83, Math.max(4, 34 * barP), 4, 2)
    }
  }

  private along(s: StaffActor, route: P2[], k: number) {
    let total = 0
    for (let i = 1; i < route.length; i++) total += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.y - route[i - 1]!.y)
    let d = total * k
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1]!
      const b = route[i]!
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (d <= len || i === route.length - 1) {
        const f = len ? Math.min(1, d / len) : 1
        s.x = a.x + (b.x - a.x) * f
        s.y = a.y + (b.y - a.y) * f
        const dir = b.x - b.y - (a.x - a.y)
        if (Math.abs(dir) > 0.01) s.flip = dir < 0
        break
      }
      d -= len
    }
    return k < 1 && total > 0.05
  }

  private moveTraffic(dt: number, real: number) {
    const n = this.layout!.size
    const busy = this.clock.open ? 1 : 0.35
    this.trafficIn -= Math.min(dt, real * 2)
    if (this.trafficIn <= 0 && this.traffic.length < 9 && this.clock.speed > 0) {
      this.trafficIn = (0.7 + Math.random() * 1.8) / busy
      const right = Math.random() < 0.5
      const c = Math.floor(Math.random() * 5)
      const y = n + (right ? 6 : 3.5) + Math.random() * 0.5
      const img = this.add.image(0, 0, 'blank').setOrigin(0.5, 0.88)
      setTex(img, `bike:${c}`, () => motorbikeSvg(['#D9432F', '#4E8FCB', '#4C8C4A', '#F2A922', '#8C77C4'][c]!), 1.45)
      img.setFlipX(!right)
      this.traffic.push({ img, x: right ? -14 : n + 14, y, v: (right ? 1 : -1) * (3.6 + Math.random() * 2.3) })
    }
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i]!
      t.x += t.v * Math.min(dt, real * 2)
      t.img.setPosition(sx(t.x, t.y), sy(t.x, t.y) + 7).setDepth(depth(t.x, t.y))
      if (t.x < -15 || t.x > n + 15) {
        t.img.destroy()
        this.traffic.splice(i, 1)
      }
    }
  }

  /** Ánh sáng theo giờ: sáng vàng nhẹ, trưa trong, chiều cam, tối xanh tím và lên đèn lồng */
  private light() {
    const keys: [number, number, number][] = [
      [0, 0x8a8fcb, 1],
      [4.5, 0x9296cf, 1],
      [6, 0xffe2b0, 0.35],
      [8, 0xfff0d0, 0],
      [11, 0xffffff, 0],
      [15, 0xfff4da, 0],
      [17, 0xffd0a0, 0.3],
      [18.5, 0xd9aebc, 0.8],
      [20, 0xaaa3d6, 1],
      [24, 0x8a8fcb, 1],
    ]
    const h = this.clock.hour
    let i = 1
    while (i < keys.length - 1 && keys[i]![0] < h) i++
    const [h0, c0, g0] = keys[i - 1]!
    const [h1, c1, g1] = keys[i]!
    const f = Phaser.Math.Clamp((h - h0) / (h1 - h0), 0, 1)
    const mix = (s: number) => Math.round(((c0 >> s) & 255) * (1 - f) + ((c1 >> s) & 255) * f)
    this.tint.setFillStyle((mix(16) << 16) | (mix(8) << 8) | mix(0), 1)
    const g = g0 + (g1 - g0) * f
    for (const o of this.glows) o.setAlpha(g * 0.62)
    this.roomGlow?.setAlpha(g * 0.34)
  }
}

const pathLen = (p: P2[]) => p.reduce((a, q, i) => (i ? a + Math.hypot(q.x - p[i - 1]!.x, q.y - p[i - 1]!.y) : 0), 0)

/** Huy hiệu Sao Bếp Vàng: đồng tiền vàng có mũ đầu bếp, khác hẳn sao nhân viên và danh tiếng */
function medal(g: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean) {
  g.lineWidth = 1
  g.strokeStyle = on ? '#FFF0C9' : '#8A6A50'
  g.fillStyle = on ? '#E0A100' : '#5E4336'
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fill()
  g.stroke()
  if (!on) return
  g.fillStyle = '#FFFFFF'
  g.beginPath()
  g.arc(x - 2, y - 1, 1.8, 0, 7)
  g.arc(x + 2, y - 1, 1.8, 0, 7)
  g.arc(x, y - 2, 2, 0, 7)
  g.rect(x - 2.4, y - 0.6, 4.8, 3.4)
  g.fill()
}
