import Phaser from 'phaser'
import { DISH_BY_ID } from '../../shared/config.ts'
import type { Customer } from '../../shared/types.ts'
import type { BranchView, PublicStaff } from '../../shared/view.ts'
import { B_CX, B_CY, B_H, B_W, lotSvg, motorbikeSvg, parkedBikeSvg, treeSvg } from '../art/buildings.ts'
import { CHAR_H, CHAR_W, charKey, charSvg, LOOKS, type CharKind, type Face, type Pose } from '../art/characters.ts'
import * as I from '../art/interior.ts'
import { setTex } from '../art/textures.ts'
import { COLORS, FONTS, hex, PLAYER_STYLES, STAR_BORDERS, ZONE_COLORS } from '../theme.ts'
import { roomLayout, type P2, type RoomLayout } from './layout.ts'

const U = I.U
const CHAR = 0.86
const sx = (x: number, y: number) => (x - y) * U
const sy = (x: number, y: number) => ((x + y) * U) / 2
const depth = (x: number, y: number, bias = 0) => (x + y) * 10 + bias

export interface ClockInfo {
  /** giờ trong ngày 0-24 */
  hour: number
  open: boolean
  /** 0 khi tạm dừng */
  speed: number
}

interface Actor {
  img: Phaser.GameObjects.Image
  shadowless?: boolean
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
}

export class RestaurantScene extends Phaser.Scene {
  private view: BranchView | null = null
  private layout: RoomLayout | null = null
  private staticKey = ''
  private statics: Phaser.GameObjects.GameObject[] = []
  private dyn: Phaser.GameObjects.GameObject[] = []
  private groups = new Map<number, Group>()
  private leavers: Group[] = []
  private staff = new Map<number, StaffActor>()
  private tableFx: { food: Phaser.GameObjects.Image; dirty: Phaser.GameObjects.Image }[] = []
  private stoveImgs: Phaser.GameObjects.Image[] = []
  private readyFood: Phaser.GameObjects.Image[] = []
  private traffic: { img: Phaser.GameObjects.Image; x: number; y: number; v: number }[] = []
  private glows: Phaser.GameObjects.Image[] = []
  private tint!: Phaser.GameObjects.Rectangle
  private clock: ClockInfo = { hour: 9, open: true, speed: 1 }
  private insets = { top: 56, right: 0, bottom: 68, left: 0 }
  private userZoom = 1
  private pan = { x: 0, y: 0 }
  private walkClock = 0
  private trafficIn = 0
  reduceMotion = false
  paused = false
  onStaffClick: (id: number) => void = () => {}
  onCoins: (x: number, y: number, amount: number) => void = () => {}
  private ownerColor = 0
  private live = false

  constructor() {
    super('restaurant')
  }

  create() {
    this.tint = this.add.rectangle(0, 0, 10, 10, 0xffffff, 1).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(9000)
    this.input.addPointer(1)
    let pinch = 0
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
      const z = this.cameras.main.zoom
      this.pan.x = Phaser.Math.Clamp(this.pan.x - (p.x - p.prevPosition.x) / z, -500, 500)
      this.pan.y = Phaser.Math.Clamp(this.pan.y - (p.y - p.prevPosition.y) / z, -340, 340)
      this.fit()
    })
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setUserZoom(this.userZoom * (dy > 0 ? 0.9 : 1.1)))
    this.scale.on('resize', () => this.fit())
    this.live = true
    if (this.view) this.apply(this.view)
  }

  private setUserZoom(z: number) {
    this.userZoom = Phaser.Math.Clamp(z, 0.6, 2.4)
    this.fit()
  }

  setInsets(i: Partial<typeof this.insets>) {
    Object.assign(this.insets, i)
    this.fit()
  }

  private fit() {
    if (!this.layout || !this.cameras?.main) return
    const cam = this.cameras.main
    const { W, D } = this.layout
    const dpr = this.registry.get('dpr') ?? 1
    const ins = this.insets
    const aw = this.scale.width - (ins.left + ins.right) * dpr
    const ah = this.scale.height - (ins.top + ins.bottom) * dpr
    const left = sx(0, D) - 80
    const right = sx(W, 0) + 80
    const top = -170
    const bottom = sy(W, D) + 95
    const z = Math.min(aw / (right - left), ah / (bottom - top)) * this.userZoom
    cam.setZoom(z)
    const cx = (left + right) / 2 + this.pan.x + ((ins.right - ins.left) * dpr) / 2 / z
    const cy = (top + bottom) / 2 + this.pan.y + ((ins.bottom - ins.top) * dpr) / 2 / z
    cam.centerOn(cx, cy)
    const vw = this.scale.width / z
    const vh = this.scale.height / z
    this.tint.setPosition(cx, cy).setSize(vw + 40, vh + 40)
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
    const layout = roomLayout(v.tables, v.stations)
    const key = `${v.id}|${layout.key}|${v.tier}|${v.equip.kitchen}|${v.equip.tables}|${v.equip.decor}|${v.zone}|${v.name}|${ownerColor}`
    if (key !== this.staticKey) {
      this.staticKey = key
      this.layout = layout
      this.rebuild(v)
      if (changed) {
        this.pan = { x: 0, y: 0 }
        this.userZoom = 1
      }
      this.fit()
    }
    this.syncCustomers(v)
    this.syncStaff(v)
    this.syncTables(v)
  }

  // ---------- dựng cảnh ----------

  private put(key: string, gen: () => string, x: number, y: number, ox: number, oy: number, d: number, scale = 1, res = 2) {
    const img = this.add.image(x, y, 'blank').setOrigin(ox, oy).setDepth(d)
    setTex(img, key, gen, scale, res)
    this.statics.push(img)
    return img
  }

  private rebuild(v: BranchView) {
    for (const o of this.statics) o.destroy()
    this.statics = []
    this.stoveImgs = []
    this.glows = []
    this.tableFx = []
    this.readyFood = []
    for (const g of [...this.groups.values(), ...this.leavers]) this.dropGroup(g)
    this.groups.clear()
    this.leavers = []
    for (const s of this.staff.values()) this.dropStaff(s)
    this.staff.clear()
    for (const t of this.traffic) t.img.destroy()
    this.traffic = []

    const L = this.layout!
    const { W, D } = L
    const room = { tier: v.tier, W, D, decor: v.equip.decor, zone: v.zone }
    const zoneI = ZONE_COLORS[v.zone]
    this.cameras.main.setBackgroundColor(zoneI.ground)

    // đường phố
    const LEN = 11
    const st = I.streetSvg(W, D, v.zone, LEN)
    this.put(`street:${v.zone}:${W.toFixed(2)}:${D}`, () => st.svg, 0, 0, st.ox / st.w, st.oy / st.h, -3000, 1, 1)

    // dãy nhà phía sau
    const hs = 2.35
    const step = 3
    let k = v.lot * 3
    const house = (x: number, y: number) => {
      const variant = k++ % 12
      this.put(`far:${v.zone}:${variant}`, () => lotSvg(v.zone, variant).replace(/stroke-width="([\d.]+)"/g, (_m, w) => `stroke-width="${Number(w) * 0.5}"`), sx(x, y), sy(x, y), B_CX / B_W, B_CY / B_H, depth(x, y) - 2000, hs, 3)
    }
    for (let x = -1.6; x < W + 9; x += step) house(x, -2.1)
    for (let y = 1.2; y < D - 0.6; y += step) house(-2.1, y)
    // lớp sương sáng để dãy nhà lùi ra sau, quán nổi bật hơn
    this.statics.push(this.add.rectangle(0, 0, 6000, 6000, hex(COLORS.cream), 0.3).setDepth(-1500))
    // cây và xe đậu bên phải quán
    for (const [x, y, t] of [[W + 1.4, 0.8, 0], [W + 2.9, 2.6, 2], [W + 1.5, 4.4, 1], [W + 3.6, D - 0.9, 0]] as const) this.put(`tree:${t}`, () => treeSvg(t), sx(x, y), sy(x, y), 0.5, 82 / 90, depth(x, y), 1.7)
    const bikes = ['#D9432F', '#4E8FCB', '#F2A922', '#4C8C4A']
    for (let i = 0; i < 3 + v.tier; i++) {
      const x = -1 - i * 0.85
      this.put(`pbike:${i % 4}`, () => parkedBikeSvg(bikes[i % 4]!), sx(x, D + 0.6), sy(x, D + 0.6), 0.5, 56 / 64, depth(x, D + 0.6), 1.15)
    }
    // gánh hàng rong đứng góc phố
    this.put('cart', I.vendorCartSvg, sx(W + 2.6, D + 0.9), sy(W + 2.6, D + 0.9), 0.5, 0.88, depth(W + 2.6, D + 0.9), 0.85)
    this.put('c:hangRong:3:stand:vui', () => charSvg({ kind: 'hangRong', look: 3, face: 'vui' }), sx(W + 2.6, D + 0.7), sy(W + 2.6, D + 0.7), 0.5, 0.95, depth(W + 2.6, D + 0.7), CHAR)

    // cột điện và dây điện bên kia đường
    const wires = this.add.graphics().setDepth(depth(0, D + 6) + 400)
    this.statics.push(wires)
    wires.lineStyle(2, hex(COLORS.ink), 0.75)
    let prev: P2 | null = null
    for (let x = -9; x <= W + 9; x += 6) {
      const px = sx(x, D + 5.75)
      const py = sy(x, D + 5.75)
      this.put('pole', I.poleSvg, px, py, 0.5, 242 / 250, depth(x, D + 5.75), 1)
      if (prev)
        for (const [dx, dy, sag] of [[-23, -224, 26], [-11, -224, 32], [11, -224, 24], [23, -224, 36], [-18, -200, 40], [18, -200, 30]] as const) {
          new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(prev.x + dx, prev.y + dy), new Phaser.Math.Vector2((prev.x + px) / 2 + dx, (prev.y + py) / 2 + dy + sag), new Phaser.Math.Vector2(px + dx, py + dy)).draw(wires, 20)
        }
      prev = { x: px, y: py }
    }

    // căn phòng
    const [rw, rh] = I.roomSize(room)
    this.put(`room:${v.tier}:${W.toFixed(2)}:${D}:${v.equip.decor}`, () => I.roomSvg(room), 0, 0, I.roomOx(room) / rw, I.ROOM_OY / rh, -1000, 1, 2)
    this.sign(v, W)

    L.stoves.forEach((s, i) => {
      const img = this.add.image(sx(s.x, s.y), sy(s.x, s.y), 'blank').setOrigin(I.STOVE_ORIGIN.x, I.STOVE_ORIGIN.y).setDepth(depth(s.x + 0.5, s.y + 0.4))
      setTex(img, `stove:${v.equip.kitchen}:0`, () => I.stoveSvg(v.equip.kitchen, false), 1.05)
      this.statics.push(img)
      this.stoveImgs[i] = img
    })
    const c = I.counterSvg(L.counterLen, v.tier)
    const cw = L.counterLen * U + 60
    const ch = 40 + ((L.counterLen + 0.42) * U) / 2 + 14
    // quầy dài nên cắt lớp theo mép trước
    this.put(`counter:${v.tier}:${L.counterLen.toFixed(2)}`, () => c.svg, sx(0.12, 1.95), sy(0.12, 1.95), c.ax / cw, c.ay / ch, depth(1.4, 1.95))
    for (let i = 0; i < 5; i++) {
      const x = 0.55 + i * 0.5
      if (x > L.counterLen) break
      const f = this.add.image(sx(x, 2.12), sy(x, 2.12) - 33, 'blank').setDepth(depth(1.4, 1.97)).setVisible(false)
      this.statics.push(f)
      this.readyFood.push(f)
    }
    this.put(`cashier:${v.tier}`, () => I.cashierSvg(v.tier), sx(L.cashier.x, L.cashier.y), sy(L.cashier.x, L.cashier.y), I.CASHIER_ORIGIN.x, I.CASHIER_ORIGIN.y, depth(L.cashier.x + 0.4, L.cashier.y + 0.6))

    // cây cảnh theo cấp trang trí
    const spots: P2[] = [{ x: 0.35, y: D - 0.35 }, { x: W - 0.4, y: 0.5 }, { x: W - 0.35, y: 2.2 }, { x: 0.35, y: 2.9 }, { x: W / 2, y: D - 0.2 }]
    for (let i = 0; i < Math.min(v.equip.decor + 1, spots.length); i++) {
      const p = spots[i]!
      this.put(`plant:${i + (v.equip.decor > 2 ? 1 : 0)}`, () => I.plantSvg(i + (v.equip.decor > 2 ? 1 : 0)), sx(p.x, p.y), sy(p.x, p.y), 0.5, 0.91, depth(p.x, p.y), 0.95)
    }
    // cặp đèn lồng cổng
    L.tables.forEach((t, i) => {
      for (const s of t.seats) this.put(`stool:${v.equip.tables}`, () => I.stoolSvg(v.equip.tables), sx(s.x, s.y), sy(s.x, s.y), 0.5, 0.8, depth(s.x, s.y, -1))
      this.put(`table:${t.large}:${v.equip.tables}`, () => I.tableSvg(t.large, v.equip.tables), sx(t.x, t.y), sy(t.x, t.y), I.TABLE_ANCHOR.x, I.TABLE_ANCHOR.y, depth(t.x, t.y))
      const th = v.equip.tables <= 1 ? 30 : 35
      const food = this.add.image(sx(t.x, t.y), sy(t.x, t.y) - th, 'blank').setDepth(depth(t.x, t.y, 1)).setVisible(false)
      const dirty = this.add.image(sx(t.x, t.y), sy(t.x, t.y) - th + 4, 'blank').setDepth(depth(t.x, t.y, 1)).setVisible(false)
      setTex(dirty, 'dirty', I.dirtySvg, 1)
      this.statics.push(food, dirty)
      this.tableFx[i] = { food, dirty }
    })

    // quầng sáng đèn lồng buổi tối
    const wh = v.tier === 1 ? 62 : 118
    const glow = (x: number, y: number, s: number) => {
      const g = this.add.image(x, y, 'blank').setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setAlpha(0)
      setTex(g, 'glow', I.glowSvg, s, 1)
      this.statics.push(g)
      this.glows.push(g)
    }
    const nl = v.equip.decor + 1
    for (let i = 0; i < nl; i++) {
      const y = 0.8 + ((D - 1.2) * i) / Math.max(1, nl - 1)
      glow(sx(0.42, y), sy(0.42, y) - wh + 26, 1.3)
      const x = 0.8 + ((W - 1.3) * i) / Math.max(1, nl - 1)
      glow(sx(x, 0.42), sy(x, 0.42) - wh + 26, 1.3)
    }
    glow(sx(W / 2, D / 2), sy(W / 2, D / 2), 5)
    glow(sx(W / 2, 0) , sy(W / 2, 0) - wh - 24, 2.4)
  }

  /** Biển hiệu vẽ tay, chữ nghiêng theo mặt tường */
  private sign(v: BranchView, W: number) {
    const key = `sign:${v.id}:${v.name}:${v.tier}:${this.ownerColor}`
    const len = Math.min(W * 0.78, 5.4) * U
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
      const bg = ['#4C8C4A', '#C93A2A', '#7A3E1E', '#7A1F1A'][v.tier - 1]!
      g.lineJoin = 'round'
      g.fillStyle = COLORS.ink
      g.fillRect(4, 5, len, h)
      g.fillStyle = bg
      g.strokeStyle = COLORS.ink
      g.lineWidth = 3
      g.fillRect(0, 0, len, h)
      g.strokeRect(0, 0, len, h)
      g.strokeStyle = v.tier === 4 ? '#F2C14E' : COLORS.cream
      g.lineWidth = 2
      g.strokeRect(5, 5, len - 10, h - 10)
      g.fillStyle = PLAYER_STYLES[this.ownerColor]?.color ?? '#2F6FD0'
      g.beginPath()
      g.arc(24, h / 2, 12, 0, 7)
      g.fill()
      g.strokeStyle = '#fff'
      g.stroke()
      g.fillStyle = '#fff'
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
      g.fillStyle = v.tier === 4 ? '#FFD870' : '#FFF6E5'
      g.fillText(v.name, len / 2 + 12.5, h / 2 + 2)
      this.textures.addCanvas(key, c)
    }
    const wh = v.tier === 1 ? 62 : 118
    const img = this.add.image(sx(0.5, 0) - 8, sy(0.5, 0) - wh - h - 12, key).setOrigin(0, 0).setScale(0.5).setDepth(-999)
    this.statics.push(img)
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
    a.img.setPosition(sx(a.x, a.y), sy(a.x, a.y) - (sit ? 9 : 0) - bob).setFlipX(a.flip).setDepth(depth(a.x, a.y, sit ? 0 : 0.5))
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
          const a = this.actor(child ? 'treEm' : c.type, c.look + m * 3, fromLeft ? -7 - m * 0.45 : L.W + 7 + m * 0.45, L.D + 1.1 + (m % 2) * 0.3)
          members.push(a)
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
        const base = { x: L.door.x - 0.2 - q * 0.62, y: L.D + 0.55 }
        q++
        g.members.forEach((a, m) => {
          const t = { x: base.x - m * 0.24, y: base.y + (m % 2) * 0.42 }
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
      const paid = g.data.state === 'pay' || g.data.state === 'eat'
      this.leave(g, paid)
    }
  }

  private seat(g: Group, c: Customer, instant: boolean) {
    const L = this.layout!
    const t = L.tables[c.table]
    if (!t) return
    const lastRow = L.tables[L.tables.length - 1]!.spot.y
    g.members.forEach((a, m) => {
      const s = t.seats[m % t.seats.length]!
      if (instant) {
        a.x = s.x
        a.y = s.y
        a.path = []
      } else {
        a.path = [{ x: L.door.x, y: L.D + 0.2 }, { x: L.door.x, y: lastRow }, { x: t.spot.x, y: lastRow }, { x: t.spot.x, y: t.spot.y }, s]
      }
    })
  }

  private leave(g: Group, paid: boolean) {
    const L = this.layout!
    g.leaving = true
    this.setBubble(g, paid ? (g.data.patience / g.data.maxPatience > 0.4 ? 'yeu' : 'vui') : 'gian')
    const out = g.data.id % 3 === 0 ? -8 : L.W + 8
    const lastRow = L.tables[L.tables.length - 1]!.spot.y
    const t = L.tables[g.data.table]
    g.members.forEach((a, m) => {
      a.face = paid ? 'vui' : 'gian'
      const p: P2[] = []
      if (t && a.y < L.D) p.push(t.spot, { x: t.spot.x, y: lastRow }, { x: L.door.x, y: lastRow }, { x: L.door.x, y: L.D + 0.2 })
      p.push({ x: L.door.x + (out < 0 ? -0.3 : 0.3), y: L.D + 1.2 + (m % 2) * 0.3 }, { x: out, y: L.D + 1.2 + (m % 2) * 0.3 })
      a.path = p
    })
    if (paid) {
      const c = L.cashier
      this.coins(sx(c.x + 0.3, c.y + 0.5), sy(c.x + 0.3, c.y + 0.5) - 50, g.data.price * g.data.size)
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
    this.onCoins((x - cam.worldView.x) * cam.zoom, (y - cam.worldView.y) * cam.zoom, amount)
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
    const seen = new Set<number>()
    const count: Record<string, number> = {}
    for (const s of v.staff) {
      seen.add(s.id)
      const index = count[s.role] ?? 0
      count[s.role] = index + 1
      const home =
        s.role === 'chef' ? L.chefSpots[index % L.chefSpots.length]!
        : s.role === 'cashier' ? { x: L.cashierSpot.x - 0.1, y: L.cashierSpot.y + index * 0.6 }
        : s.role === 'manager' ? L.managerSpot
        : s.role === 'waiter' ? { x: L.pickup[index % L.pickup.length]!.x - 0.25 - Math.floor(index / L.pickup.length) * 0.4, y: L.pickup[0]!.y }
        : { x: L.tables[0]!.spot.x + index * 0.5, y: L.tables[L.tables.length - 1]!.spot.y }
      let a = this.staff.get(s.id)
      if (!a) {
        const base = this.actor(s.role, s.look, home.x, home.y)
        a = Object.assign(base, {
          id: s.id, data: s, from: home, taskKey: '', prog: 0, home, index,
          bar: this.add.graphics(),
          tag: this.add.text(0, 0, '', { fontFamily: FONTS.title, fontSize: '26px', fontStyle: '700', color: COLORS.ink, stroke: '#FFF6E5', strokeThickness: 8 }).setOrigin(0.5, 1).setScale(0.5),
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
      } else if (s.task && Math.abs(s.task.t - a.prog) > 0.6) a.prog = s.task.t
      a.data = s
      a.face = s.mood < 30 ? 'gian' : s.mood < 48 ? 'met' : s.mood > 72 ? 'vui' : 'thuong'
      a.tag.setText(`${'★'.repeat(s.star)} ${s.level}`).setColor(s.star === 5 ? '#8A5A00' : STAR_BORDERS[s.star - 1]!)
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
      fx.food.setVisible(!!eating)
      if (eating && c) this.foodTex(fx.food, c.dish, 1.1)
    })
    const ready = v.customers.filter((c) => c.food === 'ready')
    this.readyFood.forEach((f, i) => {
      const c = ready[i]
      f.setVisible(!!c)
      if (c) this.foodTex(f, c.dish, 0.9)
    })
    const cooking = v.staff.filter((s) => s.role === 'chef' && s.task).length
    const chefs = [...this.staff.values()].filter((s) => s.data.role === 'chef')
    const on = new Set(chefs.filter((s) => s.data.task).map((s) => s.index % this.layout!.stoves.length))
    this.stoveImgs.forEach((img, i) => {
      const lit = on.has(i) || (cooking > i && on.size === 0)
      setTex(img, `stove:${v.equip.kitchen}:${lit ? 1 : 0}`, () => I.stoveSvg(v.equip.kitchen, lit), 1.05)
    })
  }
  private foodTex(img: Phaser.GameObjects.Image, dish: string, s: number) {
    const kind = DISH_BY_ID[dish]?.kind ?? 'nuoc'
    setTex(img, `food:${kind}`, () => I.foodSvg(kind), s)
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
    const v = 2.7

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
      g.bubble.setPosition(a.img.x + 14, a.img.y - 88 + wob).setDepth(8000 + a.img.depth)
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
        s.x = s.home.x
        s.y = s.home.y
        s.flip = false
        // người nấu nhanh thì tay đảo nhanh hơn
        const beat = 3 * (1 + 0.15 * (s.data.star - 1)) * (1 + 0.08 * (s.data.level - 1))
        pose = Math.floor(this.walkClock * beat) % 2 ? 'cook1' : 'cook2'
      } else if (task.kind === 'pay' && s.data.role === 'cashier') pose = step ? 'clean1' : 'stand'
      else {
        const goal = task.kind === 'pay' ? { x: L.cashierSpot.x - 0.1, y: L.cashierSpot.y } : (table?.spot ?? s.home)
        const via = task.kind === 'serve' ? L.pickup.reduce((b, c) => (Math.abs(c.x - goal.x) < Math.abs(b.x - goal.x) ? c : b)) : null
        const route: P2[] = via ? [s.from, { x: via.x, y: s.from.y }, via, { x: goal.x, y: via.y }, goal] : [s.from, { x: goal.x, y: s.from.y }, goal]
        const moveShare = task.kind === 'clean' ? 0.45 : task.kind === 'serve' ? 0.92 : 0.7
        const k = Math.min(1, p / moveShare)
        const moving = this.along(s, route, k)
        const carrying = task.kind === 'serve' && s.y <= (via?.y ?? 0) + 0.02 && k > 0.3 ? true : task.kind === 'serve' && k > 0.45
        pose = moving ? (carrying ? (step ? 'carry1' : 'carry2') : step ? 'walk1' : 'walk2') : task.kind === 'clean' ? (step ? 'clean1' : 'clean2') : carrying ? 'carry1' : 'stand'
      }
    } else {
      // rảnh tay thì thong thả về chỗ
      if (!s.path.length && Math.hypot(s.x - s.home.x, s.y - s.home.y) > 0.05) s.path = [{ x: s.home.x, y: s.y }, s.home]
      if (this.walk(s, dt * 1.6)) pose = step ? 'walk1' : 'walk2'
    }
    const bob = pose === 'stand' && !this.reduceMotion ? Math.sin(this.walkClock * 2.4 + s.id) * 0.8 : 0
    this.draw(s, pose, bob)
    s.tag.setPosition(s.img.x, s.img.y - 92).setDepth(s.img.depth + 0.2)
    s.bar.clear()
    if (barP >= 0) {
      s.bar.setDepth(s.img.depth + 0.2)
      s.bar.fillStyle(hex(COLORS.ink), 1).fillRoundedRect(s.img.x - 19, s.img.y - 91, 38, 8, 4)
      s.bar.fillStyle(hex(COLORS.turmeric), 1).fillRoundedRect(s.img.x - 17, s.img.y - 89, Math.max(4, 34 * barP), 4, 2)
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
    const L = this.layout!
    const busy = this.clock.open ? 1 : 0.35
    this.trafficIn -= Math.min(dt, real * 2)
    if (this.trafficIn <= 0 && this.traffic.length < 9 && this.clock.speed > 0) {
      this.trafficIn = (0.7 + Math.random() * 1.8) / busy
      const right = Math.random() < 0.5
      const c = Math.floor(Math.random() * 5)
      const y = L.D + (right ? 4.6 : 2.7) + Math.random() * 0.4
      const img = this.add.image(0, 0, 'blank').setOrigin(0.5, 0.88)
      setTex(img, `bike:${c}`, () => motorbikeSvg(['#D9432F', '#4E8FCB', '#4C8C4A', '#F2A922', '#8C77C4'][c]!), 1.45)
      img.setFlipX(!right)
      this.traffic.push({ img, x: right ? -11 : L.W + 11, y, v: (right ? 1 : -1) * (2.8 + Math.random() * 1.8) })
    }
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i]!
      t.x += t.v * Math.min(dt, real * 2)
      t.img.setPosition(sx(t.x, t.y), sy(t.x, t.y) + 7).setDepth(depth(t.x, t.y))
      if (t.x < -12 || t.x > L.W + 12) {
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
    this.glows.forEach((o, k) => o.setAlpha(g * (k === this.glows.length - 2 ? 0.34 : 0.62)))
  }
}
