import Phaser from 'phaser'
import type { ClientView, LotView } from '../../shared/view.ts'
import { num } from '../../shared/format.ts'
import { B_CX, B_CY, B_H, B_W, buildingSvg, flagSvg, lotSvg } from '../art/buildings.ts'
import { Iso, svgDoc } from '../art/svg.ts'
import { setTex } from '../art/textures.ts'
import { COLORS, FONTS, hex, PLAYER_STYLES, ZONE_COLORS } from '../theme.ts'

const HW = 64
const HH = 32
const cx = (x: number, y: number) => (x - y) * HW
const cy = (x: number, y: number) => (x + y) * HH + HH

interface Cell {
  key: string
  img: Phaser.GameObjects.Image
  flag: Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
}

export class MapScene extends Phaser.Scene {
  private view: ClientView | null = null
  private cells: Cell[] = []
  private ground!: Phaser.GameObjects.Graphics
  private marks!: Phaser.GameObjects.Graphics
  private outline!: Phaser.GameObjects.Graphics
  private roomy = true
  private tint!: Phaser.GameObjects.Rectangle
  private selected: number | null = null
  private userZoom = 1
  private pan = { x: 0, y: 0 }
  private insets = { top: 56, right: 0, bottom: 68, left: 0 }
  private hour = 9
  private t = 0
  private live = false
  private groundKey = ''
  reduceMotion = false
  onSelect: (lot: number) => void = () => {}

  constructor() {
    super('map')
  }

  create() {
    this.cameras.main.setBackgroundColor('#BFD9A0')
    this.ground = this.add.graphics().setDepth(-10)
    this.marks = this.add.graphics().setDepth(-5)
    this.outline = this.add.graphics().setDepth(9400)
    this.tint = this.add.rectangle(0, 0, 10, 10, 0xffffff).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(9000)
    let pinch = 0
    let moved = 0
    this.input.on('pointerdown', () => (moved = 0))
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const [a, b] = [this.input.pointer1, this.input.pointer2]
      if (a.isDown && b.isDown) {
        const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y)
        if (pinch) this.zoomTo((this.userZoom * d) / pinch)
        pinch = d
        moved = 99
        return
      }
      pinch = 0
      if (!p.isDown) return
      const z = this.cameras.main.zoom
      moved += Math.abs(p.x - p.prevPosition.x) + Math.abs(p.y - p.prevPosition.y)
      if (moved < 8) return
      this.pan.x = Phaser.Math.Clamp(this.pan.x - (p.x - p.prevPosition.x) / z, -620, 620)
      this.pan.y = Phaser.Math.Clamp(this.pan.y - (p.y - p.prevPosition.y) / z, -380, 380)
      this.fit()
    })
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (moved >= 8 * (this.registry.get('dpr') ?? 1)) return
      const w = this.cameras.main.getWorldPoint(p.x, p.y)
      const fx = w.x / HW
      const fy = w.y / HH
      const x = Math.floor((fx + fy) / 2)
      const y = Math.floor((fy - fx) / 2)
      if (x >= 0 && y >= 0 && x < 10 && y < 10) this.onSelect(y * 10 + x)
    })
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.zoomTo(this.userZoom * (dy > 0 ? 0.9 : 1.1)))
    this.scale.on('resize', () => this.fit())
    for (let i = 0; i < 100; i++) {
      const x = i % 10
      const y = Math.floor(i / 10)
      const d = (x + y) * 10
      this.cells.push({
        key: '',
        img: this.add.image(cx(x, y), cy(x, y), 'blank').setOrigin(B_CX / B_W, B_CY / B_H).setDepth(d),
        flag: this.add.image(cx(x, y) - 40, cy(x, y) + 6, 'blank').setOrigin(0.5, 0.94).setDepth(d + 1).setVisible(false),
        label: this.add.text(cx(x, y), cy(x, y) + 8, '', { fontFamily: FONTS.body, fontSize: '30px', fontStyle: '700', color: COLORS.ink, backgroundColor: COLORS.cream, padding: { x: 10, y: 4 } }).setOrigin(0.5).setScale(0.5).setDepth(9500).setVisible(false),
      })
    }
    this.live = true
    this.fit()
    if (this.view) this.apply(this.view)
  }

  private zoomTo(z: number) {
    this.userZoom = Phaser.Math.Clamp(z, 0.8, 3.2)
    this.fit()
  }
  setInsets(i: Partial<typeof this.insets>) {
    Object.assign(this.insets, i)
    this.fit()
  }
  setHour(h: number) {
    this.hour = h
  }
  private fit() {
    if (!this.live) return
    const cam = this.cameras.main
    const dpr = this.registry.get('dpr') ?? 1
    const ins = this.insets
    const aw = this.scale.width - (ins.left + ins.right) * dpr
    const ah = this.scale.height - (ins.top + ins.bottom) * dpr
    const z = Math.min(aw / 1330, ah / 790) * this.userZoom
    cam.setZoom(z)
    const x = this.pan.x + ((ins.right - ins.left) * dpr) / 2 / z
    const y = 285 + this.pan.y + ((ins.bottom - ins.top) * dpr) / 2 / z
    cam.centerOn(x, y)
    // nhãn giá luôn đúng 14px trên màn hình; màn hình nhỏ thì chỉ hiện nhãn của lô đang chọn
    this.roomy = (HW * z) / dpr > 34
    for (const c of this.cells) c.label.setScale((14 * dpr) / (30 * z))
    this.drawMarks()
    this.tint.setPosition(x, y).setSize(this.scale.width / z + 40, this.scale.height / z + 40)
  }

  select(lot: number | null) {
    this.selected = lot
    if (lot !== null && this.live && this.userZoom > 1.3) {
      this.pan = { x: cx(lot % 10, Math.floor(lot / 10)), y: cy(lot % 10, Math.floor(lot / 10)) - 285 }
      this.fit()
    }
    this.drawMarks()
  }

  apply(v: ClientView) {
    this.view = v
    if (!this.live) return
    this.drawGround(v)
    for (const l of v.lots) {
      const c = this.cells[l.id]!
      const color = l.owner === null ? -1 : v.players[l.owner]!.color
      const key = `${l.building ?? (l.owner === null ? 'nha' : 'trong')}:${l.tier}:${color}`
      if (key !== c.key) {
        c.key = key
        if (l.building) setTex(c.img, `b:${l.building}:${l.tier}`, () => buildingSvg(l.building!, l.tier), 0.94)
        else if (l.owner === null) {
          const variant = (l.id * 7 + (l.id >> 3)) % 12
          setTex(c.img, `lot:${l.zone}:${variant}`, () => lotSvg(l.zone, variant), { ngoaiO: 0.72, khuPho: 0.62, trungTam: 0.64 }[l.zone])
        } else setTex(c.img, 'b:dattrong', emptyLot, 0.94)
        c.flag.setVisible(color >= 0)
        if (color >= 0) setTex(c.flag, `flag:${color}`, () => flagSvg(PLAYER_STYLES[color]!.color, PLAYER_STYLES[color]!.icon), 0.82)
      }
    }
    this.drawMarks()
  }

  private diamond(g: Phaser.GameObjects.Graphics, l: Pick<LotView, 'x' | 'y'>, inset: number) {
    const X = cx(l.x, l.y)
    const Y = cy(l.x, l.y)
    const k = 1 - inset
    g.beginPath().moveTo(X, Y - HH * k).lineTo(X + HW * k, Y).lineTo(X, Y + HH * k).lineTo(X - HW * k, Y).closePath()
  }

  private drawGround(v: ClientView) {
    const key = v.lots.map((l) => l.owner ?? '-').join('')
    if (key === this.groundKey) return
    this.groundKey = key
    const g = this.ground.clear()
    // nền phố viền nâu
    const big = (o: number, c: string, dy = 0) =>
      g.fillStyle(hex(c)).beginPath().moveTo(0, -o * HH + dy).lineTo((10 + o) * HW, 10 * HH + dy).lineTo(0, (20 + o) * HH + dy).lineTo(-(10 + o) * HW, 10 * HH + dy).closePath().fillPath()
    big(0.5, '#6B4A36', 16)
    big(0.5, '#C9AE8B')
    big(0.28, '#8F8790')
    for (const l of v.lots) {
      const z = ZONE_COLORS[l.zone]
      const st = l.owner === null ? null : PLAYER_STYLES[v.players[l.owner]!.color]!
      g.fillStyle(hex(st ? st.soft : z.ground))
      this.diamond(g, l, 0.09)
      g.fillPath()
      g.lineStyle(st ? 5 : 1.5, hex(st ? st.color : z.groundDark))
      this.diamond(g, l, st ? 0.13 : 0.09)
      g.strokePath()
    }
  }

  private drawMarks() {
    const v = this.view
    if (!v || !this.live) return
    const g = this.marks.clear()
    const top = this.outline.clear()
    const mine = (id: number | undefined) => id !== undefined && v.lots[id]!.owner === v.you
    for (const l of v.lots) {
      const c = this.cells[l.id]!
      const near = [l.x > 0 && l.id - 1, l.x < 9 && l.id + 1, l.y > 0 && l.id - 10, l.y < 9 && l.id + 10].some((n) => n !== false && mine(n))
      const buy = near && l.owner === null
      const hot = v.auctions.some((a) => a.lot === l.id) || v.landRequests.some((r) => r.lot === l.id) || v.takeovers.some((t) => t.lot === l.id)
      if (buy) {
        g.fillStyle(hex(COLORS.leaf), 0.35)
        this.diamond(g, l, 0.12)
        g.fillPath()
        top.lineStyle(4, hex('#2F7D32'), 1)
        this.diamond(top, l, 0.12)
        top.strokePath()
      }
      if (hot) {
        g.lineStyle(7, hex(COLORS.tomato), 1)
        this.diamond(g, l, 0.12)
        g.strokePath()
      }
      const show = l.id === this.selected || (buy && this.roomy)
      c.label.setVisible(show)
      if (show) c.label.setText(num(l.owner === null ? l.price : l.value))
      // nhà dân mờ bớt để đất đã có chủ nổi lên; nhà đứng chắn trước quán thì mờ hẳn
      const behind = [[1, 1], [1, 0], [0, 1], [2, 2]].some(([a, b]) => l.x >= a! && l.y >= b! && v.lots[l.id - a! - b! * 10]!.owner !== null)
      c.img.setAlpha(l.owner !== null || l.id === this.selected ? 1 : behind ? 0.5 : 0.86)
    }
    if (this.selected !== null) {
      const l = v.lots[this.selected]!
      g.fillStyle(hex(COLORS.turmeric), 0.55)
      this.diamond(g, l, 0.05)
      g.fillPath()
      g.lineStyle(6, hex(COLORS.ink), 1)
      this.diamond(g, l, 0.05)
      g.strokePath()
    }
  }

  update(_t: number, ms: number) {
    this.t += ms / 1000
    const h = this.hour
    const night = h < 5 || h >= 19 ? 1 : h < 7 ? (7 - h) / 2 : h > 16 ? (h - 16) / 3 : 0
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(h > 16 && h < 19 ? 0xf6c1a0 : 0xbdb8e6), 100, night * 100)
    this.tint.setFillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1)
    const bob = this.reduceMotion ? 0 : Math.abs(Math.sin(this.t * 3)) * 5
    this.cells.forEach((k, i) => (k.img.y = cy(i % 10, Math.floor(i / 10)) - (i === this.selected ? bob : 0)))
  }
}

/** Lô trống đã có chủ: hàng rào và cọc mốc */
function emptyLot() {
  const i = new Iso(B_CX, B_CY - 32, 64)
  let s = ''
  for (let k = 0; k < 6; k++) {
    const t = 0.14 + k * 0.144
    s += i.box(t - 0.02, 0.84, t + 0.02, 0.87, 0, 11, '#C98B52', undefined, 1.3) + i.box(0.84, t - 0.02, 0.87, t + 0.02, 0, 11, '#C98B52', undefined, 1.3)
  }
  const [x, y] = i.p(0.45, 0.45)
  s += `<path d="M${x} ${y}v-24" stroke="${COLORS.ink}" stroke-width="3"/><rect x="${x - 17}" y="${y - 38}" width="34" height="19" rx="3" fill="${COLORS.cream}" stroke="${COLORS.ink}" stroke-width="2"/><path d="M${x - 10} ${y - 31}h20M${x - 10} ${y - 26}h13" stroke="${COLORS.tomato}" stroke-width="2.4"/>`
  return svgDoc(B_W, B_H, s)
}
