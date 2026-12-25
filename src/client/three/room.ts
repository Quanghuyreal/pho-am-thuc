/** Cảnh trong quán: đọc đúng dữ liệu của luật (phòng, đồ đạc, khách, nhân viên) và chỉ để ngắm, không quyết định gì. */
import * as THREE from 'three'
import { CONFIG } from '../../shared/config.ts'
import { DISH } from '../../shared/data/dishes.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { footprint, groupOf, landingOf, layoutProblem, levelAt, roomSize, stairsOf } from '../../shared/rules/layout.ts'
import type { Customer, Placed, Zone } from '../../shared/types.ts'
import type { BranchView, PublicStaff } from '../../shared/view.ts'
import { PLAYER_STYLES, RARITY_STYLES, ZONE_COLORS } from '../theme.ts'
import { dirtyKit, dishKit } from './food.ts'
import { facadeStyle, gate, Rain, signStyle, signTexture, signTrim, umbrella, umbrellaColor, wetGround } from './decor.ts'
import { at, CLEAR, FLAT, free, GLOW, Kit, MAT, Pool } from './kit.ts'
import { sceneLayout, type P2, type RoomLayout, type SceneTable, type Seat } from './layout.ts'
import { Marks, bubbleMat, dropMarks, tagKey, tagMat, textMat, type Bubble } from './marks.ts'
import { Body, lookOf, type CharKind, type Face, type Pose } from './people.ts'
import * as P from './props.ts'
import { pick, project, Rig, type Point, type QUALITY, type View } from './stage.ts'

export interface ClockInfo { hour: number; open: boolean; speed: number }
export interface EditState { items: Placed[]; sel: number | null }

interface Actor {
  b: Body
  /** ô trong phòng, ngoài phòng thì y lớn hơn cỡ phòng */
  x: number
  y: number
  path: P2[]
  seat?: Seat
}
interface Group { members: Actor[]; bubble: Bubble | ''; data: Customer; leaving: boolean; seated: boolean; on: boolean; /** đang lên lầu: tới cầu thang thì khuất */ up?: boolean }
interface StaffActor extends Actor {
  data: PublicStaff
  from: P2
  taskKey: string
  prog: number
  home: P2
  index: number
  way: P2[] | null
  pickAt: number
  /** việc ở tầng khác: đi tới cầu thang rồi khuất */
  exit?: boolean
}
/** Nhịp đảo tay nhanh nhất, để nhân viên siêu hạng vẫn nhìn rõ động tác */
const MAX_BEAT = 17
const HALF = Math.PI / 2
/** Hướng quay theo góc của luật: 0 về y lớn, 1 về x nhỏ, 2 về y nhỏ, 3 về x lớn */
export const TURN = [0, -HALF, Math.PI, HALF] as const
/** Người ngồi quay mặt về bàn */
const SIT = [0, Math.PI, HALF, -HALF] as const
const M = new THREE.Matrix4()
const M2 = new THREE.Matrix4()
const MOTO = ['#d9432f', '#4e8fcb', '#f2a922', '#4c8c4a', '#8c77c4']

interface WallSide { g: THREE.Group; n: [number, number]; up: number }

export class RoomScene implements View {
  root = new THREE.Group()
  rig = new Rig()
  reach = 12
  lamps: [number, number, number, number][] = []
  reduceMotion = false
  showTags = true
  /** mưa bão: giọt mưa, đường ướt, khách cầm ô */
  rain = false
  private drops = new Rain(420)
  private wet: THREE.Object3D | null = null
  onPay: () => void = () => {}
  onStaffClick: (id: number) => void = () => {}
  onEditSelect: (id: number | null) => void = () => {}
  onEditMove: (id: number, x: number, y: number) => void = () => {}
  private view: BranchView | null = null
  private L: RoomLayout | null = null
  private n = 8
  /** tầng đang xem: 0 là tầng trệt */
  private level = 0
  private want = 0
  /** mặt phố nằm thấp hơn sàn chừng này khi xem tầng lầu */
  private drop = 0
  /** khách ở tầng khác, để biết khi nào họ về */
  private hidden = new Map<number, Customer>()
  private fresh = true
  private color = 0
  private staticKey = ''
  private itemKey = ''
  private shell = new THREE.Group()
  private walls: WallSide[] = []
  private sides: WallSide[] = []
  private board: THREE.Object3D | null = null
  private things = new Pool()
  private onWall: [Pool, Pool] = [new Pool(false), new Pool(false)]
  private folk = new Pool()
  private flat = new Pool(false)
  private marks = new Marks()
  private groups = new Map<number, Group>()
  private leavers: Group[] = []
  private staff = new Map<number, StaffActor>()
  private traffic: { x: number; y: number; v: number; c: number; b: Body }[] = []
  private walkers: { a: Actor; v: number }[] = []
  private trafficIn = 0
  private clock: ClockInfo = { hour: 9, open: true, speed: 1 }
  private t = 0
  private q: (typeof QUALITY)['vua'] | null = null
  private edit: EditState | null = null
  private dragging: { id: number; dx: number; dy: number } | null = null
  private flying: { x: number; y: number; z: number; t: number; d: number; s: number }[] = []
  private floats: { m: THREE.SpriteMaterial; x: number; y: number; z: number; t: number }[] = []
  private paper: { x: number; y: number; z: number; v: number; r: number; w: number; c: number }[] = []
  private smoke: { x: number; y: number; z: number; t: number; s: number }[] = []

  constructor() {
    this.root.add(this.shell, this.things.root, this.folk.root, this.flat.root, this.marks.root, this.drops.root)
    this.rig.max = 4.5
  }

  // ---------- nhận dữ liệu ----------

  setClock(c: ClockInfo) {
    this.clock = c
  }
  setInsets(i: Partial<Rig['insets']>) {
    Object.assign(this.rig.insets, i)
  }
  quality(q: (typeof QUALITY)['vua']) {
    this.q = q
  }
  /** Đổi tầng đang xem */
  setLevel(f: number) {
    if (f === this.want) return
    this.want = f
    if (this.view) this.apply(this.view)
  }
  setEdit(e: EditState | null) {
    const was = this.edit
    this.edit = e
    if (!e) this.dragging = null
    const sel = e?.items.find((i) => i.id === e.sel)
    // đồ treo tường chỉ nằm trên hai bức tường trong, xoay về phía nhìn thấy chúng
    if (sel && sel.id !== was?.sel && groupOf(sel.t) === 'tuong' && !(this.rig.front(0, -1) < 0.1 && this.rig.front(-1, 0) < 0.1)) this.rig.ta = Math.PI / 4 + Math.round((this.rig.a - Math.PI / 4) / (Math.PI * 2)) * Math.PI * 2
    if (this.view) this.apply(this.view)
  }
  /** Nhìn từ xa phóng vào, dùng khi vừa từ bản đồ bước vào quán */
  enter() {
    if (this.reduceMotion) return
    this.rig.z = 0.45
    this.rig.tz = 1
  }
  apply(v: BranchView, ownerColor = this.color) {
    const changed = this.view?.id !== v.id
    this.view = v
    this.color = ownerColor
    const f = Math.min(this.want, v.upper.length)
    const moved = changed || f !== this.level
    this.level = f
    const items = (this.edit?.items ?? v.items).filter((i) => levelAt(i) === f)
    const size = roomSize(v)
    const wallItems = items.filter((i) => i.on && groupOf(i.t) === 'tuong')
    const windows = [0, 1].map((w) => wallItems.filter((i) => i.y === w).map((i) => i.x).sort((a, b) => a - b).join('.')).join('/')
    const key = [v.id, f, v.upper.length, size, v.zone, v.floor, v.wall, v.name, v.kind, v.stars, v.recognized, v.welcome, v.sign, v.facade, ownerColor, this.edit ? 'e' : windows].join('|')
    if (key !== this.staticKey) {
      this.staticKey = key
      this.itemKey = ''
      this.n = size
      this.buildShell(v, this.edit ? null : wallItems)
      if (moved) this.clearPeople()
      if (changed) {
        this.things.prune('')
        this.folk.prune('mon:')
        dropMarks('n:', new Set(v.staff.map((s) => tagKey(s.rarity, s.star, s.level))))
        this.rig.to.set(0, 0.5, 0.6)
        this.rig.tz = 1
      }
    }
    const ik = `${f}${this.edit ? 'e' : ''}${items.map((i) => (i.on ? `${i.id}${i.t}${i.x},${i.y}${i.r}` : '')).join('|')}#${v.tables.length}`
    if (ik !== this.itemKey) {
      const first = this.itemKey === ''
      this.itemKey = ik
      this.L = sceneLayout({ ...v, items }, f)
      this.placeItems(v, items)
      if (!first || changed) this.clearPeople()
    }
    if (this.board) this.board.visible = !this.edit && !f
    if (this.edit) return
    this.syncCustomers(v)
    this.syncStaff(v)
    this.fresh = false
  }
  /** Bàn thứ i của quán, nếu nằm ở tầng đang xem */
  private tableAt(i: number): SceneTable | undefined {
    const id = this.view!.tables[i]?.item
    return id === undefined ? undefined : this.L!.tables.find((t) => t.item.id === id)
  }

  private X = (x: number) => x - this.n / 2
  private get out() {
    return this.n / 2 + 2.3
  }

  // ---------- vỏ quán và phố ----------

  private buildShell(v: BranchView, hung: Placed[] | null) {
    for (const o of [...this.shell.children]) free(o)
    const n = this.n
    const h = n / 2
    const inner = this.shell
    const up = this.level > 0
    this.drop = up ? 2.5 : 0
    // vỉa hè, đường và đồ ngoài phố: xem tầng lầu thì nằm thấp hơn sàn
    const g = new THREE.Group()
    g.position.y = -this.drop
    inner.add(g)
    this.drops.root.position.y = -this.drop
    const W = 2.3
    const road = 4
    const zone = ZONE_COLORS[v.zone]
    const [a, b] = P.KIND_COLORS[v.kind]
    this.rig.span = { w: (n + W * 2) * 1.36, h: (n + W * 2) * 0.72 + 3.6 + this.drop * 0.6 }
    this.rig.reach = h + 2
    this.reach = n * 0.72 + 4
    this.lamps = [[-n * 0.2, 2.5, -n * 0.18, n * 1.05], [n * 0.2, 2.5, n * 0.16, n * 1.05]]

    const k = new Kit()
    const walk = P.mix(zone.ground, '#f2e8d6', 0.72)
    // bệ sa bàn: vỉa hè quanh quán, đường phía trước
    k.box(n + W * 2, 0.3, n + W * 2, P.C.curb, 0, -0.54, 0, { r: 0.1 }).box(n + W * 2 - 0.24, 0.06, n + W * 2 - 0.24, walk, 0, -0.29, 0, { r: 0 })
    k.box(n + W * 2, 0.26, road, P.C.road, 0, -0.6, h + W + road / 2 - 0.05, { r: 0.08 })
    for (let i = 0; i < Math.floor((n + W * 2) / 1.6); i++) k.box(0.8, 0.012, 0.1, P.C.cream, -h - W + 0.8 + i * 1.6, -0.342, h + W + road / 2, { r: 0 })
    for (let i = 1; i < n + W * 2; i++) {
      const t = -h - W + i
      if (Math.abs(t) < h) k.box(0.02, 0.004, W - 0.1, P.C.walk2, t, -0.231, h + W / 2, { r: 0 }).box(0.02, 0.004, W - 0.1, P.C.walk2, t, -0.231, -h - W / 2, { r: 0 })
      k.box(W - 0.1, 0.004, 0.02, P.C.walk2, h + W / 2, -0.231, t, { r: 0 }).box(W - 0.1, 0.004, 0.02, P.C.walk2, -h - W / 2, -0.231, t, { r: 0 })
    }
    if (up) {
      // tầng dưới: khối nhà lùi vào một chút dưới sàn, có dãy cửa sổ
      const [body] = (ITEM[v.wall]?.look ?? '#F6E3BC').split(',') as [string]
      k.box(n + 0.5, this.drop, n + 0.5, P.mix(body, '#ffffff', 0.12), 0, -0.24, 0, { r: 0 }).box(n + 0.62, 0.16, n + 0.62, P.mix(a, P.C.dark, 0.12), 0, this.drop - 0.42, 0, { r: 0 })
      for (let i = 0; i < Math.floor(n / 2); i++) {
        const x = -h + 1 + i * 2
        for (const q of [-1, 1]) k.box(1.1, 1.1, 0.06, '#8fb7bd', x, 0.55, q * (h + 0.25), { r: 0 }).box(0.06, 1.1, 1.1, '#8fb7bd', q * (h + 0.25), 0.55, x, { r: 0 })
      }
    }
    const street = k.mesh()
    street.castShadow = false
    g.add(street)
    k.parts = []
    // nền quán và gạch
    k.box(n + 0.7, 0.23, n + 0.7, P.C.slab, 0, -0.25, 0, { r: 0.08 })
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P.floorTile(k, v.floor, this.X(i + 0.5), this.X(j + 0.5), i, j)
    // gờ tường thấp để vẫn thấy ranh giới phòng khi tường ẩn đi, chừa ô cửa
    const cap = P.mix(a, P.C.dark, 0.12)
    k.box(n + 0.2, 0.1, 0.12, cap, 0, 0, -h - 0.07, { r: 0 }).box(0.12, 0.1, n + 0.2, cap, -h - 0.07, 0, 0, { r: 0 }).box(0.12, 0.1, n + 0.2, cap, h + 0.07, 0, 0, { r: 0 }).box(up ? n + 0.2 : n - 1.05, 0.1, 0.12, cap, up ? 0 : -0.53, 0, h + 0.07, { r: 0 })
    if (v.upper.length) P.stairs(k, h - 0.5, -h + 1, this.level < v.upper.length, cap)
    if (!up) k.box(1.1, 0.12, 0.6, P.C.wood, h - 0.5, -0.24, h + 0.5).box(0.86, 0.025, 0.5, '#c25a3c', h - 0.5, 0.004, h - 0.3, { r: 0 }).box(0.7, 0.03, 0.34, '#e08a5a', h - 0.5, 0.004, h - 0.3, { r: 0 })
    const base = k.mesh()
    base.castShadow = false
    inner.add(base)

    this.walls = []
    const wall = (face: 0 | 1 | 2 | 3, normal: [number, number]) => {
      const w = new THREE.Group()
      const body = new Kit()
      const glow = new Kit()
      const H = P.WALL_H
      const door = -(h - 0.5)
      if (face === 2 && !up) {
        P.wallFace(body, v.wall, -h - 0.2, door - 0.44, 0, H)
        P.wallFace(body, v.wall, door + 0.44, h + 0.2, 0, H)
        P.wallFace(body, v.wall, door - 0.44, door + 0.44, 2.05, H - 2.05)
        for (const s of [-1, 1]) body.box(0.1, 2.1, 0.34, P.C.woodD, door + s * 0.45, 0, -0.1, { r: 0.02 })
        body.box(1.06, 0.12, 0.36, P.C.woodD, door, 2.03, -0.1)
        for (let i = 0; i < 7; i++) for (let j = 0; j < 3 + (i % 2); j++) body.sph(0.026, [a, P.C.yellow, b][(i + j) % 3]!, door - 0.36 + i * 0.12, 1.96 - j * 0.1, -0.1, { seg: 5, seg2: 4 })
      } else P.wallFace(body, v.wall, -h - 0.2, h + 0.2, 0, H)
      body.box(n + 0.5, 0.13, 0.36, cap, 0, H, -0.1)
      // cửa sổ: tường trong tránh chỗ treo đồ, tường ngoài tránh cửa ra vào
      const taken = face < 2 && hung ? new Set(hung.filter((i) => i.y === face).flatMap((i) => [i.x - 1, i.x, i.x + 1])) : new Set<number>()
      const cellX = (c: number) => (face === 0 ? this.X(c + 0.5) : -this.X(c + 0.5))
      let last = -9
      if (face >= 2 || hung)
        for (let c = 1; c < n - 1; c++) {
          if (taken.has(c) || c - last < 3 || (face === 2 && !up && c > n - 3)) continue
          last = c
          P.windowKit(body, cellX(c), a)
          glow.box(1.08, 0.84, 0.25, '#bfe0dc', cellX(c), 1.26, -0.1, { r: 0 })
        }
      const cols = [P.C.red, P.C.yellow, '#f08a3c', P.C.pink]
      for (let i = 0; i < Math.floor(n / 2); i++) {
        const x = -h + 1 + i * 2
        body.box(0.03, 0.03, 0.5, P.C.woodD, x, H - 0.04, 0.2, { r: 0 })
        body.cyl(0.005, 0.005, 0.16, P.C.dark, x, H - 0.2, 0.42, { seg: 4 }).cyl(0.05, 0.05, 0.03, P.C.dark, x, H - 0.21, 0.42, { seg: 7 }).cyl(0.012, 0.02, 0.14, P.C.yellow, x, H - 0.6, 0.42, { seg: 5 })
        glow.sph(0.15, cols[(i + face) % 4]!, x, H - 0.33, 0.42, { s: [1, 0.86, 1], seg: 10, seg2: 7 })
      }
      // hoa giấy rủ trên nóc hai bức tường bên
      if (face % 2)
        for (let i = 0; i < n * 3; i++) {
          const d = (i * 0.37) % 1
          body.sph(0.1 + d * 0.06, i % 3 === 0 ? P.C.leafD : i % 3 === 1 ? P.C.pink : '#f09ab4', -h + ((i * 0.618) % 1) * n * 0.55, H + 0.12 - d * d * 0.5 + (i % 4) * 0.05, 0.08 + (i % 3) * 0.05, { seg: 6, seg2: 4 })
        }
      w.add(body.mesh(), glow.mesh(GLOW, false))
      if (face === 0 || face === 2) {
        const len = Math.min(n * 0.62, 6.4)
        const tall = len * (224 / 1024)
        const st = signStyle(v.sign)
        w.add(new Kit().box(len + 0.14, tall + 0.14, 0.1, v.recognized ? '#e0a92e' : P.C.woodD, 0, H + 0.1, -0.02).mesh())
        if (st) {
          const [tb, tg] = [new Kit(), new Kit()]
          signTrim(tb, tg, st, len, tall)
          for (const [k2, mat] of [[tb, undefined], [tg, GLOW]] as const)
            if (k2.parts.length) {
              const t = k2.mesh(mat, false)
              t.position.y = H + 0.1
              w.add(t)
            }
        }
        const m = new THREE.Mesh(new THREE.PlaneGeometry(len, tall), new THREE.MeshLambertMaterial({ map: signTexture(v.name, a, v.recognized ? '#f7c65b' : b, PLAYER_STYLES[this.color]?.color ?? '#2F6FD0', st) }))
        m.material.emissive.set('#ffffff')
        m.material.emissiveMap = m.material.map
        m.material.emissiveIntensity = 0.22
        m.position.set(0, H + 0.17 + tall / 2, 0.036)
        w.add(m)
      }
      w.position.set(normal[0] * h, 0, normal[1] * h)
      w.rotation.y = [0, HALF, Math.PI, -HALF][face]!
      if (face < 2) w.add(this.onWall[face as 0 | 1].root)
      inner.add(w)
      this.walls.push({ g: w, n: normal, up: 1 })
    }
    wall(0, [0, -1])
    wall(1, [-1, 0])
    wall(2, [0, 1])
    wall(3, [1, 0])

    // bảng chào cạnh cửa, đọc được cả hai mặt
    const board = new THREE.Group()
    const tex = P.boardTexture(v.welcome, v.stars, v.recognized, v.reputation)
    const kb = new Kit()
    for (const s of [-1, 1]) kb.box(1.36, 1.0, 0.05, v.stars ? '#e0a92e' : P.C.woodD, 0, 0.12, s * 0.09, { rx: -s * 0.1 }).box(0.07, 1.12, 0.06, P.C.woodD, -0.62, 0, s * 0.12, { rx: -s * 0.1, r: 0 }).box(0.07, 1.12, 0.06, P.C.woodD, 0.62, 0, s * 0.12, { rx: -s * 0.1, r: 0 })
    board.add(kb.mesh())
    const mat = new THREE.MeshLambertMaterial({ map: tex })
    for (const s of [0, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.84), mat)
      m.rotation.set(-0.1, 0, 0)
      const f = new THREE.Group()
      f.rotation.y = s * Math.PI
      m.position.set(0, 0.62, 0.12)
      f.add(m)
      board.add(f)
    }
    board.position.set(h + 1.15, -0.23, h + 0.9)
    board.rotation.y = 0.35
    board.scale.setScalar(1.15)
    g.add(board)
    this.board = board
    const face = facadeStyle(v.facade)
    if (face) {
      const m = gate(face).mesh()
      m.position.set(h - 0.45, -0.23, h + 0.62)
      g.add(m)
    }
    const [rw, y] = [n + W * 2 - 0.3, -0.222]
    this.wet = wetGround(
      [{ x: 0, z: h + W / 2 + 0.14, w: rw, d: W - 0.45, y }, { x: 0, z: -h - W / 2 - 0.14, w: rw, d: W - 0.45, y }, { x: h + W / 2 + 0.14, z: 0, w: W - 0.45, d: n + 0.7, y }, { x: -h - W / 2 - 0.14, z: 0, w: W - 0.45, d: n + 0.7, y }, { x: 0, z: h + W + road / 2 - 0.05, w: n + W * 2 - 0.1, d: road - 0.1, y: -0.325 }],
      Array.from({ length: 5 }, (_, i) => ({ x: -h + (i + 0.4) * (n / 5), z: h + W + 0.7 + ((i * 7) % 5) * 0.55, r: 0.32 + (i % 3) * 0.14, y: -0.318 })).concat([{ x: -h * 0.4, z: h + 1.3, r: 0.3, y: y + 0.006 }, { x: h * 0.35, z: h + 1.75, r: 0.24, y: y + 0.006 }]),
    )
    g.add(this.wet)
    this.buildStreet(v.zone, a, g)
  }

  /** Đồ ngoài phố theo từng khu; vật cao xếp theo cạnh để ẩn khi đứng chắn trước quán */
  private buildStreet(zone: Zone, accent: string, g: THREE.Group) {
    const h = this.n / 2
    this.sides = []
    const kits = ([[0, -1], [-1, 0], [0, 1], [1, 0]] as [number, number][]).map((n) => ({ n, body: new Kit(), glow: new Kit() }))
    const low = new Kit()
    const [back, left, , right] = kits as [(typeof kits)[0], (typeof kits)[0], (typeof kits)[0], (typeof kits)[0]]
    const put = (to: Kit, k: Kit, x: number, z: number, ry = 0, y = -0.24) => {
      for (const p of k.parts) to.parts.push(p.applyMatrix4(at(x, y, z, ry, 1, M)))
      k.parts = []
    }
    const o = h + 1.35
    const trees: [(typeof kits)[0], number, number][] = [[back, -h * 0.55, -o], [back, h * 0.7, -o], [left, -o, h * 0.55], [right, o, -h * 0.5]]
    trees.forEach(([s, x, z], i) => {
      put(low, new Kit().box(0.9, 0.08, 0.9, P.C.curb, 0, 0, 0).box(0.74, 0.03, 0.74, '#a9c48d', 0, 0.06, 0, { r: 0 }), x, z)
      put(s.body, P.tree(i), x, z, i)
    })
    // cột điện và dây ở hai cạnh sau
    const e = h + 2
    put(back.body, P.pole(), 0, -e)
    put(back.body, P.pole(), h + 1.4, -e)
    put(left.body, P.pole(), -e, -e, Math.PI / 4)
    put(left.body, P.pole(), -e, h * 0.4, HALF)
    for (const [y, d] of [[3.52, -0.3], [3.52, 0.3], [3.86, 0]] as const) {
      P.wire(back.body, [-e, y, -e + d], [0, y, -e + d], 0.45)
      P.wire(back.body, [0, y, -e + d], [h + 1.4, y, -e + d], 0.45)
      P.wire(left.body, [-e + d, y, -e], [-e + d, y, h * 0.4], 0.5)
    }
    put(right.body, P.streetLamp(), h + 1.9, h + 1.2, Math.PI)
    put(right.glow, P.streetLampGlow(), h + 1.9, h + 1.2, Math.PI)
    for (let i = 0; i < 3 + Math.floor(this.n / 6); i++) put(low, zone === 'sinhVien' && i % 2 ? P.bicycle(MOTO[(i + 1) % 5]!) : P.motorbike(MOTO[i % 5]!), -h - 0.4 + i * 0.75, h + 0.75, 0.3)
    put(low, P.cart(), -h - 1.1, -h * 0.3, HALF)
    const hanger = new Body('hangRong', 3)
    this.walkers = [{ a: { b: hanger, x: -1.95, y: this.n / 2 - h * 0.3, path: [] }, v: 0 }]
    hanger.face = HALF
    if (zone === 'ngoaiO') {
      put(low, P.rice(1.7, Math.max(3, this.n * 0.5)), h + 1.3, h * 0.35)
      put(low, new Kit().cyl(0.5, 0.65, 0.7, '#e3c067', 0, 0, 0, { seg: 10 }).cyl(0.05, 0.52, 0.5, '#d9b252', 0, 0.68, 0, { seg: 10 }), -h - 1.3, h * 0.05 + 1.6)
    } else if (zone === 'nhaGiau' || zone === 'hanhChinh') {
      put(low, P.hedge(Math.max(2.5, this.n * 0.45)), h + 1.9, 0, HALF)
      put(low, P.hedge(Math.max(2.5, this.n * 0.4)), h * 0.05, -h - 1.9 + 0.8)
      if (zone === 'nhaGiau') for (const z of [-0.3, 0.3]) put(low, new Kit().cyl(0.2, 0.15, 0.35, '#e9e2d2', 0, 0, 0, { seg: 10 }).ico(0.3, P.C.leafD, 0, 0.6, 0).ico(0.2, P.C.leaf, 0, 0.98, 0), h + 0.75, z * this.n)
      else put(right.body, new Kit().cyl(0.03, 0.04, 3.4, '#d5dbdc', 0, 0, 0, { seg: 7 }).box(0.9, 0.56, 0.03, P.C.red, 0.47, 2.75, 0, { r: 0 }).cyl(0.13, 0.13, 0.035, '#ffd23c', 0.47, 3.01, 0, { rx: HALF, seg: 5 }), h + 1.7, -h - 0.6)
    } else {
      const c = zone === 'sinhVien' ? '#5fa5cf' : '#e2604a'
      put(low, new Kit().box(0.7, 0.05, 0.7, c, 0, 0.45, 0).box(0.07, 0.45, 0.07, c, -0.28, 0, -0.28, { r: 0 }).box(0.07, 0.45, 0.07, c, 0.28, 0, -0.28, { r: 0 }).box(0.07, 0.45, 0.07, c, -0.28, 0, 0.28, { r: 0 }).box(0.07, 0.45, 0.07, c, 0.28, 0, 0.28, { r: 0 }), h + 1.2, h * 0.1)
      for (const [x, z] of [[-0.7, 0], [0.65, 0.2], [0.1, 0.75]] as const) put(low, P.chair('gheNhua'), h + 1.2 + x, h * 0.1 + z)
      if (zone === 'trungTam') {
        put(right.glow, new Kit().box(0.12, 1.5, 0.5, '#e8508a', 0, 1.6, 0).box(0.14, 0.3, 0.3, '#fff0a0', 0, 2.6, 0).box(0.14, 0.3, 0.3, '#8fe0f0', 0, 2.05, 0), h + 1.9, -h * 0.75)
        put(right.body, new Kit().cyl(0.05, 0.07, 1.7, P.C.steelD, 0, 0, 0, { seg: 7 }).box(0.08, 1.64, 0.6, P.C.dark, 0, 1.53, 0, { r: 0 }), h + 1.9, -h * 0.75)
      }
    }
    for (const [x, z] of [[h - 1.35, h + 0.45], [h + 0.5, h * 0.55]] as const) put(low, new Kit().cyl(0.17, 0.12, 0.28, P.C.pot, 0, 0, 0, { seg: 10 }).ico(0.24, P.C.leaf, 0, 0.45, 0).sph(0.05, accent, 0.12, 0.6, 0.12, { seg: 6, seg2: 4 }).sph(0.05, P.C.yellow, -0.12, 0.55, 0.1, { seg: 6, seg2: 4 }), x, z)
    const m = low.mesh()
    g.add(m)
    for (const s of kits) {
      const t = new THREE.Group()
      if (s.body.parts.length) t.add(s.body.mesh())
      if (s.glow.parts.length) t.add(s.glow.mesh(GLOW, false))
      g.add(t)
      this.sides.push({ g: t, n: s.n, up: 1 })
    }
    this.traffic = []
  }

  // ---------- đồ đạc ----------

  private placeItems(v: BranchView, items: Placed[]) {
    const all = [this.things, ...this.onWall]
    for (const p of all) p.begin()
    for (const i of items) {
      if (!i.on) continue
      const key = i.t === 'quay' ? `do:quay:${v.kind}` : `do:${i.t}`
      const model = P.itemModel(i.t, v.kind)
      const lift = this.edit?.sel === i.id ? 0.12 : 0
      let pool = this.things
      if (groupOf(i.t) === 'tuong') {
        pool = this.onWall[i.y === 0 ? 0 : 1]
        at(i.y === 0 ? this.X(i.x + 0.5) : -this.X(i.x + 0.5), 0, 0.012 + lift, 0, 1, M)
      } else {
        const [w, d] = footprint(i)
        at(this.X(i.x + w / 2), lift, this.X(i.y + d / 2), TURN[i.r], 1, M)
      }
      pool.put(key, model.body, M)
      if (model.glow && groupOf(i.t) !== 'bep') pool.put(`${key}:g`, model.glow, M, GLOW)
    }
    for (const t of this.L!.tables)
      for (const s of t.seats) {
        const lift = this.edit?.sel === t.item.id ? 0.12 : 0
        this.things.put(`do:${s.chair}`, () => P.chair(s.chair), at(this.X(s.x), lift, this.X(s.y), SIT[s.dir], 1, M))
      }
    for (const p of all) p.end()
  }

  // ---------- khách ----------

  private clearPeople() {
    this.groups.clear()
    this.leavers = []
    this.staff.clear()
    this.hidden.clear()
    this.fresh = true
  }
  private actor(kind: CharKind, look: number, x: number, y: number, uniform = ''): Actor {
    return { b: new Body(kind, look, uniform), x, y, path: [] }
  }
  private syncCustomers(v: BranchView) {
    const L = this.L!
    const n = this.n
    const seen = new Set<number>()
    const f = this.level
    const away = new Map<number, Customer>()
    let q = 0
    for (const c of v.customers) {
      seen.add(c.id)
      let g = this.groups.get(c.id)
      const at = c.state === 'queue' || c.table < 0 ? 0 : levelAt(v.tables[c.table] ?? {})
      // khách xếp hàng đứng ngoài cửa; khách ngồi tầng khác thì không vẽ
      if (at !== f || (f && c.state === 'queue')) {
        away.set(c.id, c)
        if (g && !g.up) this.climb(g)
        continue
      }
      if (!g) {
        const left = c.id % 2 === 0
        const members = Array.from({ length: c.size }, (_, m) => {
          const a = this.actor(c.type === 'giaDinh' && m >= 2 ? 'treEm' : c.type, c.look + m * 3, left ? -1.9 - m * 0.1 : n + 1.9 + m * 0.1, n + 1.35 + (m % 2) * 0.45)
          a.b.size = 0
          return a
        })
        g = { members, bubble: '', data: c, leaving: false, seated: false, on: false }
        this.groups.set(c.id, g)
        if (c.state !== 'queue') {
          // mới mở cảnh: khách đã ngồi sẵn ở bàn; khách vừa lên lầu thì đi từ cầu thang
          g.seated = true
          if (f) for (const a of members) Object.assign(a, { x: L.door.x, y: L.door.y })
          this.seat(g, c, this.fresh || !f)
        }
      }
      if (c.state === 'queue') {
        const k = q++
        const base = { x: Math.max(-1.6, L.door.x - 0.1 - k * 0.8), y: n + 0.75 }
        g.members.forEach((a, m) => {
          const t = { x: base.x - m * 0.3, y: base.y + (m % 2) * 0.45 }
          const last = a.path[a.path.length - 1] ?? a
          if (Math.hypot(last.x - t.x, last.y - t.y) > 0.05) a.path = [t]
        })
      } else if (!g.seated) {
        g.seated = true
        this.seat(g, c, false)
      }
      const low = c.patience / c.maxPatience
      const face: Face = c.state === 'eat' ? 'vui' : low < 0.22 ? 'gian' : low < 0.5 ? 'met' : 'thuong'
      for (const a of g.members) a.b.mood = face
      g.bubble = c.state === 'eat' ? (c.reg !== undefined ? 'quen' : '') : c.state === 'pay' ? 'tien' : low < 0.22 ? 'gian' : low < 0.45 ? 'cho' : c.reg !== undefined && c.state !== 'queue' ? 'quen' : ''
      g.data = c
    }
    for (const [id, g] of this.groups) {
      if (seen.has(id)) continue
      this.groups.delete(id)
      this.leave(g, g.data.state === 'pay' || g.data.state === 'eat')
    }
    for (const [id, c] of this.hidden) {
      if (seen.has(id)) continue
      const paid = c.state === 'pay' || c.state === 'eat'
      if (f || c.state === 'queue' || !L.stairs) {
        if (paid) this.onPay()
        continue
      }
      // khách ở tầng trên ăn xong đi xuống rồi ra cửa
      const from = L.stairs
      const members = Array.from({ length: c.size }, (_, m) => this.actor(c.type === 'giaDinh' && m >= 2 ? 'treEm' : c.type, c.look + m * 3, from.x, from.y))
      this.leave({ members, bubble: '', data: c, leaving: false, seated: true, on: false }, paid)
    }
    this.hidden = away
  }
  /** Khách vừa vào cửa được xếp bàn trên lầu: đi tới cầu thang rồi khuất */
  private climb(g: Group) {
    const L = this.L!
    g.up = true
    g.seated = true
    g.bubble = ''
    const [x, y] = landingOf(this.n)
    const foot = { x: x + 0.5, y: y + 0.5 }
    for (const a of g.members) a.path = [...(a.y >= this.n ? [{ x: L.door.x, y: this.n + 0.35 }] : []), L.door, ...L.route(L.door, foot), ...(L.stairs ? [L.stairs] : [])]
  }
  private seat(g: Group, c: Customer, instant: boolean) {
    const L = this.L!
    const t = this.tableAt(c.table)
    if (!t) return
    g.members.forEach((a, m) => {
      const s = t.seats[m % t.seats.length]!
      a.seat = s
      if (instant) {
        Object.assign(a, { x: s.x, y: s.y, path: [] })
        a.b.size = 1
        a.b.face = SIT[s.dir]
      } else a.path = [...(this.level ? [] : [{ x: L.door.x, y: this.n + 0.35 }]), L.door, ...L.route(L.door, s)]
    })
  }
  private leave(g: Group, paid: boolean) {
    const L = this.L!
    const n = this.n
    g.leaving = true
    const up = this.level > 0
    const still = g.data.trip && g.data.trip.hunger > 0 && g.data.trip.stops < CONFIG.trip.maxStops
    g.bubble = paid ? (g.data.patience / g.data.maxPatience > 0.4 ? 'yeu' : 'vui') : still ? 'doi' : 'gian'
    const out = g.data.id % 3 === 0 ? -1.95 : n + 1.95
    g.members.forEach((a, m) => {
      a.b.mood = paid ? 'vui' : 'gian'
      a.seat = undefined
      if (up) {
        a.path = [...L.route(a, L.door), ...(L.stairs ? [L.stairs] : [])]
        return
      }
      const y = n + 1.4 + (m % 2) * 0.45
      a.path = [...(a.y < n ? [...L.route(a.y < 2 && L.stairs ? { x: a.x, y: 2.5 } : a, L.door), { x: L.door.x, y: n + 0.35 }] : []), { x: L.door.x + (out < 0 ? -0.4 : 0.4), y }, { x: out, y }]
    })
    if (paid) this.onPay()
    if (paid && up) this.pay(g.members[0]!.x, g.members[0]!.y, g.data.price * g.data.size)
    else if (paid) this.pay(L.counter.x + (L.counter.r & 1 ? 0.5 : 1), L.counter.y + (L.counter.r & 1 ? 1 : 0.5), g.data.price * g.data.size)
    this.leavers.push(g)
  }

  // ---------- hiệu ứng ----------

  private pay(x: number, y: number, amount: number) {
    if (this.reduceMotion || this.clock.speed > 4) return
    for (let i = 0; i < Math.min(5, 2 + Math.floor(amount / 40)); i++) this.flying.push({ x: this.X(x) + (Math.random() - 0.5) * 0.7, y: 0.95, z: this.X(y) + (Math.random() - 0.5) * 0.7, t: -i * 0.07, d: Math.random() * 6, s: 0.8 + Math.random() * 0.4 })
    if (this.floats.length < 5) this.floats.push({ m: textMat(`+${amount.toLocaleString('vi-VN')}`), x: this.X(x), y: 1.5, z: this.X(y), t: 0 })
  }
  confetti() {
    if (this.reduceMotion) return
    for (let i = 0; i < 90; i++) this.paper.push({ x: (Math.random() - 0.5) * this.n * 1.2, y: 4 + Math.random() * 3.5, z: (Math.random() - 0.5) * this.n * 1.2, v: 1.4 + Math.random() * 1.2, r: Math.random() * 6, w: 2 + Math.random() * 5, c: i % 5 })
  }
  private effects(real: number) {
    const f = this.folk
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const c = this.flying[i]!
      c.t += real
      if (c.t < 0) continue
      if (c.t > 1) {
        this.flying.splice(i, 1)
        continue
      }
      f.put('xu', P.coin, M.compose(V.set(c.x, c.y + c.t * 1.9 - c.t * c.t * 0.5, c.z), Q.setFromEuler(E.set(HALF, 0, c.d + c.t * 9)), S.setScalar(c.s * Math.min(1, (1 - c.t) * 4))))
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const c = this.floats[i]!
      c.t += real / 1.3
      if (c.t >= 1) {
        c.m.map?.dispose()
        c.m.dispose()
        this.floats.splice(i, 1)
        continue
      }
      c.m.opacity = Math.min(1, (1 - c.t) * 3)
      this.marks.put(c.m, c.x, c.y + c.t * 1.1, c.z, 1.5, 0.45)
    }
    for (let i = this.paper.length - 1; i >= 0; i--) {
      const c = this.paper[i]!
      c.y -= c.v * real
      if (c.y < 0) {
        this.paper.splice(i, 1)
        continue
      }
      f.put(`giay:${c.c}`, () => new Kit().box(0.12, 0.015, 0.18, [P.C.red, P.C.yellow, P.C.leaf, P.C.blue, P.C.pink][c.c]!, 0, 0, 0, { r: 0 }), M.compose(V.set(c.x + Math.sin(c.y * 2 + c.r) * 0.3, c.y, c.z), Q.setFromEuler(E.set(c.r + c.y * c.w, c.r, c.y * 2)), S.setScalar(1)))
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const c = this.smoke[i]!
      c.t += real / 1.5
      if (c.t >= 1) {
        this.smoke.splice(i, 1)
        continue
      }
      this.flat.put('khoi', () => new Kit().ico(0.16, '#ffffff', 0, 0, 0), at(c.x + Math.sin(c.t * 5 + c.s) * 0.08, c.y + c.t * 0.9, c.z, c.s, Math.sin(c.t * Math.PI) * (0.6 + c.t * 0.7), M), CLEAR)
    }
  }

  // ---------- nhân viên ----------

  private syncStaff(v: BranchView) {
    const L = this.L!
    const n = this.n
    const seen = new Set<number>()
    const count: Record<string, number> = {}
    // nhiều người chung một chỗ thì đứng so le, dồn về phía còn trống
    const near = (p: P2, k: number) => ({ x: p.x + (k % 2) * (p.x + 0.45 < n - 0.3 ? 0.45 : -0.45), y: p.y + Math.floor((k + 1) / 2) * (p.y + 0.4 < n - 0.3 ? 0.3 : -0.3) })
    for (const s of v.staff) {
      seen.add(s.id)
      const index = count[s.role] ?? 0
      count[s.role] = index + 1
      const T = Math.max(1, L.tables.length)
      const f = this.level
      const floats = s.role === 'waiter' || s.role === 'cleaner'
      // phục vụ và dọn bàn chia nhau các tầng, lên xuống theo việc
      const where = s.task ? (s.task.kind === 'cook' || s.task.kind === 'pay' ? 0 : levelAt(v.tables[s.task.table] ?? {})) : floats ? index % (1 + v.upper.length) : 0
      if (where !== f) {
        const a = this.staff.get(s.id)
        if (a && !a.exit) {
          a.exit = true
          a.data = { ...s, task: null }
          a.taskKey = ''
          a.way = null
          const [x, y] = landingOf(n)
          a.path = L.stairs ? [...L.route(a, { x: x + 0.5, y: y + 0.5 }), L.stairs] : []
        }
        continue
      }
      const F = Math.max(1, L.stoves.length)
      const home =
        s.role === 'chef' ? near(L.stoves[index % F]?.spot ?? L.door, Math.floor(index / F))
        : s.role === 'cashier' || s.role === 'manager' || s.role === 'marketer' ? near(L.counterSpot, index + (s.role === 'cashier' ? 0 : 1))
        : s.role === 'waiter' ? near(L.tables[index % T]?.spot ?? L.door, 0)
        : near(L.tables[L.tables.length - 1 - (index % T)]?.spot ?? L.door, 1)
      let a = this.staff.get(s.id)
      if (!a) {
        const from = L.stairs && !this.fresh ? { x: landingOf(n)[0] + 0.5, y: landingOf(n)[1] + 0.5 } : home
        a = Object.assign(this.actor(s.role, s.look, from.x, from.y, v.uniform), { data: s, from, taskKey: '', prog: 0, home, index, way: null, pickAt: 1 })
        this.staff.set(s.id, a)
      }
      if (a.exit) {
        a.exit = false
        a.path = []
      }
      a.b.look = lookOf(s.role, s.look, v.uniform)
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
      a.b.mood = s.mood < 30 ? 'gian' : s.mood < 48 ? 'met' : s.mood > 72 ? 'vui' : 'thuong'
    }
    for (const id of this.staff.keys()) if (!seen.has(id)) this.staff.delete(id)
  }

  // ---------- mỗi khung hình ----------

  frame(real: number) {
    this.rig.still = this.reduceMotion
    for (const [list, low] of [[this.walls, 0.03], [this.sides, 0.05]] as const)
      for (const w of list) {
        // tường và vật cao nằm giữa camera và phòng thì thụt xuống
        const want = this.rig.front(...w.n) < 0.12 ? 1 : 0
        w.up += (want - w.up) * (this.reduceMotion ? 1 : Math.min(1, real * 10))
        w.g.visible = w.up > low
        w.g.scale.y = Math.max(0.01, w.up)
      }
    const v = this.view
    const f = this.folk
    f.begin()
    this.flat.begin()
    this.marks.begin()
    if (v && this.L) {
      const dt = real * this.clock.speed
      this.t += Math.min(real, 0.1)
      if (this.edit) this.drawEdit()
      else {
        for (const [id, g] of this.groups) if (!this.moveGroup(g, dt, real) && g.up) this.groups.delete(id)
        for (let i = this.leavers.length - 1; i >= 0; i--) if (!this.moveGroup(this.leavers[i]!, dt * 1.1, real)) this.leavers.splice(i, 1)
        for (const [id, s] of this.staff) if (!this.moveStaff(s, dt, real)) this.staff.delete(id)
        this.drawFood(v)
      }
      this.street(dt, real)
      this.drops.frame(this.rain && !this.edit, this.reduceMotion, Math.min(real, 0.1), 0, 1, this.n / 2 + 3.4, this.n / 2 + 0.3, -0.23, 1, this.q?.crowd ? Math.min(1, 0.4 + this.q.crowd * 0.6) : 1)
      if (this.wet) this.wet.visible = this.rain
      this.effects(real)
    }
    f.end()
    this.flat.end()
    this.marks.end()
  }

  /** Đi theo đường gấp khúc; trả về true nếu còn đang đi */
  private walk(a: Actor, d: number, real: number) {
    let to: P2 | undefined
    while (d > 0 && (to = a.path[0])) {
      const [dx, dy] = [to.x - a.x, to.y - a.y]
      const len = Math.hypot(dx, dy)
      if (len > 0.01) a.b.turn(Math.atan2(dx, dy), real)
      if (len <= d) {
        a.x = to.x
        a.y = to.y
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
  private draw(a: Actor, pose: Pose, real: number, beat = 7) {
    a.b.x = this.X(a.x)
    a.b.z = this.X(a.y)
    a.b.y = a.y > this.n || a.x < 0 || a.x > this.n ? -0.23 - this.drop : this.onStairs(a)
    a.b.draw(this.folk, pose, real, this.t, beat, this.reduceMotion)
  }
  /** Bước lên bậc thang thì cao dần */
  private onStairs(a: Actor) {
    return this.L?.stairs && this.level < (this.view?.upper.length ?? 0) && a.x > this.n - 1 && a.y < 2 ? (2 - a.y) * 0.9 : 0
  }
  /** Khách đứng ngoài trời mưa thì giơ ô */
  private shelter(a: Actor, id: number) {
    if (!this.rain || a.y < this.n + 0.1 || a.b.size < 0.3) return
    const c = umbrellaColor(id)
    this.folk.put(`o:${c}`, umbrella(c), at(a.b.x, a.b.y, a.b.z, a.b.face, a.b.size * a.b.look.scale, M))
  }
  private moveGroup(g: Group, dt: number, real: number) {
    let moving = false
    for (const a of g.members) {
      const w = this.walk(a, dt * 3.2, real)
      moving ||= w
      // hiện dần ở mép sa bàn, khuất dần khi rời đi
      const edge = Math.min(a.x + 2.1, this.n + 2.1 - a.x)
      a.b.size = a.y > this.n ? Math.min(1, Math.max(0.05, edge / 0.5)) : 1
      if (!w && a.seat) a.b.turn(SIT[a.seat.dir], real)
      this.draw(a, w ? 'di' : g.seated && !g.leaving ? (g.data.state === 'eat' ? 'an' : 'ngoi') : 'dung', real)
      this.shelter(a, g.data.id)
    }
    const a = g.members[0]!
    if (g.bubble) this.marks.put(bubbleMat(g.bubble), this.X(a.x), a.b.y + (a.seat && !moving ? 1.5 : 1.42) + (this.reduceMotion ? 0 : Math.sin(this.t * 4 + g.data.id) * 0.03), this.X(a.y), 0.55, 0.55)
    return moving
  }
  /** Trả về false khi người này đã lên hoặc xuống tầng khác */
  private moveStaff(s: StaffActor, dt: number, real: number): boolean {
    const L = this.L!
    if (s.exit && !s.path.length) return false
    const task = s.data.task
    let pose: Pose = 'dung'
    let bar = -1
    // người giỏi làm nhanh thấy rõ, nhưng nhịp tay có trần
    const beat = Math.min(MAX_BEAT, 5.5 * 1.2 ** s.data.rarity * (1 + 0.04 * (s.data.star - 1)) * (1 + 0.06 * (s.data.level - 1)))
    const lookAt = (x: number, y: number) => s.b.turn(Math.atan2(x - s.x, y - s.y), real)
    const F = Math.max(1, L.stoves.length)
    const stove = L.stoves[s.index % F]
    let cooking = false
    if (task) {
      s.prog = Math.min(task.dur, s.prog + dt)
      const p = task.dur > 0 ? s.prog / task.dur : 1
      bar = p
      const table = this.tableAt(task.table)
      if (task.kind === 'cook') {
        cooking = true
        s.path = []
        s.x += (s.home.x - s.x) * Math.min(1, real * 8)
        s.y += (s.home.y - s.y) * Math.min(1, real * 8)
        pose = 'nau'
      } else if (task.kind === 'pay' && s.data.role === 'cashier') {
        pose = 'bam'
        lookAt(L.counter.x + (L.counter.r & 1 ? 0.5 : 1), L.counter.y + (L.counter.r & 1 ? 1 : 0.5))
      } else {
        const goal = task.kind === 'pay' ? L.counterSpot : (table?.spot ?? s.home)
        if (!s.way) {
          const get = task.kind !== 'serve' ? null : this.level ? L.door : (L.stoves[task.target % F]?.spot ?? L.counterSpot)
          s.way = get ? [s.from, ...L.route(s.from, get), ...L.route(get, goal)] : [s.from, ...L.route(s.from, goal)]
          s.pickAt = get ? length([s.from, ...L.route(s.from, get)]) / Math.max(0.01, length(s.way)) : 1
        }
        const k = Math.min(1, p / (task.kind === 'clean' ? 0.45 : task.kind === 'serve' ? 0.92 : 0.7))
        const moving = this.along(s, k, real)
        const carry = task.kind === 'serve' && k >= s.pickAt
        pose = moving ? (carry ? 'bung' : 'di') : task.kind === 'clean' ? 'lau' : carry ? 'bung' : 'dung'
        if (!moving && table) lookAt(...middle(table.item))
        if (carry) {
          const c = this.view!.customers.find((x) => x.table === task.table)
          const d = c && DISH[c.dish]
          if (d) {
            Object.assign(s.b, { x: this.X(s.x), z: this.X(s.y) })
            this.folk.put(`mon:${d.id}`, () => dishKit(d), s.b.hand(M2))
          }
        }
      }
    } else {
      if (!s.exit && !s.path.length && Math.hypot(s.x - s.home.x, s.y - s.home.y) > 0.05) s.path = L.route(s, s.home)
      if (this.walk(s, dt * 2.1, real)) pose = 'di'
    }
    if (s.data.role === 'chef' && stove && pose !== 'di') {
      const [cx, cy] = middle(stove.item)
      lookAt(cx, cy)
      if (cooking) {
        const m = at(this.X(cx), 0, this.X(cy), TURN[stove.item.r], 1, M)
        this.folk.put(`do:${stove.item.t}:g`, P.itemModel(stove.item.t).glow!, m, GLOW)
        if (!this.reduceMotion && this.smoke.length < 26 && Math.random() < real * 2.4) this.smoke.push({ x: this.X(cx) + (Math.random() - 0.5) * 0.4, y: 1.25, z: this.X(cy) + (Math.random() - 0.5) * 0.3, t: 0, s: Math.random() * 6 })
      }
    }
    this.draw(s, pose, real, beat)
    const [x, z] = [this.X(s.x), this.X(s.y)]
    if (this.showTags) {
      const r = s.data.rarity
      const [bg] = RARITY_STYLES[r]!
      const pulse = this.reduceMotion ? 1 : 1 + Math.sin(this.t * 3 + s.data.id) * 0.04 * Math.min(3, r)
      this.flat.put(`vong:${r}`, () => ringKit(bg, r), at(x, 0.012, z, this.reduceMotion ? 0 : this.t * 0.5, pulse, M), FLAT)
      const w = Math.min(1.8, Math.max(0.95, this.rig.unit * 74))
      this.marks.put(tagMat(r, s.data.star, s.data.level), x, 1.56, z, w, w / 4)
    }
    if (bar >= 0) {
      Q.copy(this.rig.cam.quaternion)
      const y = this.showTags ? 1.47 : 1.52
      this.flat.put('thanh:0', () => new Kit().box(0.62, 0.11, 0.01, P.C.dark, 0, -0.055, 0, { r: 0 }), M.compose(V.set(x, y, z), Q, S.setScalar(1)), FLAT)
      this.flat.put('thanh:1', () => new Kit().box(1, 0.06, 0.02, P.C.yellow, 0.5, -0.03, 0.01, { r: 0 }), M.compose(V.set(-0.28, 0, 0).applyQuaternion(Q).add(S.set(x, y, z)), Q, S.set(Math.max(0.02, 0.56 * bar), 1, 1)), FLAT)
    }
    return true
  }
  private along(s: StaffActor, k: number, real: number) {
    const way = s.way!
    const total = length(way)
    let d = total * k
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1]!, way[i]!]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (d <= len || i === way.length - 1) {
        const f = len ? Math.min(1, d / len) : 1
        s.x = a.x + (b.x - a.x) * f
        s.y = a.y + (b.y - a.y) * f
        if (len > 0.01 && k < 1) s.b.turn(Math.atan2(b.x - a.x, b.y - a.y), real)
        break
      }
      d -= len
    }
    return k < 1 && total > 0.05
  }
  private drawFood(v: BranchView) {
    const L = this.L!
    v.tables.forEach((t, i) => {
      const T = this.tableAt(i)
      if (!T) return
      if (t.dirty) {
        const p = T.plates[Math.floor(T.plates.length / 2)]!
        this.folk.put('ban:do', dirtyKit, at(this.X(p.x) + 0.05, P.TABLE_TOP, this.X(p.y) + 0.05, i, 1, M))
      }
      const c = t.customer === null ? undefined : v.customers.find((k) => k.id === t.customer)
      const d = c?.state === 'eat' ? DISH[c.dish] : undefined
      if (!d) return
      for (let m = 0; m < Math.min(c!.size, T.seats.length); m++) {
        const s = T.seats[m]!
        const a = SIT[s.dir]
        this.folk.put(`mon:${d.id}`, () => dishKit(d), at(this.X(s.x) + Math.sin(a) * 0.66, P.TABLE_TOP, this.X(s.y) + Math.cos(a) * 0.66, a, 0.95, M))
      }
    })
    const q = L.counterItem
    if (!q) return
    const [cx, cy] = middle(q)
    let k = 0
    for (const c of v.customers) {
      if (c.food !== 'ready' || k > 2) continue
      const d = DISH[c.dish]
      if (!d) continue
      M2.makeTranslation(-0.5 + k * 0.38, 0.81, 0.12)
      this.folk.put(`mon:${d.id}`, () => dishKit(d), at(this.X(cx), 0, this.X(cy), TURN[q.r], 1, M).multiply(M2))
      k++
    }
  }
  /** Xe máy qua lại và người đi bộ ngoài phố */
  private street(dt: number, real: number) {
    const n = this.n
    const crowd = this.q?.crowd ?? 1
    const step = Math.min(dt, real * 2)
    this.trafficIn -= step
    if (this.trafficIn <= 0 && this.traffic.length < 7 * crowd && this.clock.speed > 0) {
      this.trafficIn = ((0.9 + Math.random() * 2) / (this.clock.open ? 1 : 0.35)) / crowd
      const right = Math.random() < 0.5
      const b = new Body('khachVoi', Math.floor(Math.random() * 12) * 3)
      this.traffic.push({ x: right ? -2.2 : n + 2.2, y: n + 2.3 + (right ? 2.95 : 1.05) + Math.random() * 0.4, v: (right ? 1 : -1) * (3 + Math.random() * 1.8), c: Math.floor(Math.random() * 5), b })
    }
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i]!
      t.x += t.v * step
      const edge = Math.min(t.x + 2.3, n + 2.3 - t.x)
      if (edge < 0) {
        this.traffic.splice(i, 1)
        continue
      }
      const s = Math.min(1, 0.15 + edge / 0.7)
      const f = t.v > 0 ? HALF : -HALF
      this.folk.put(`xe:${t.c}`, () => P.motorbike(MOTO[t.c]!), at(this.X(t.x), -0.34 - this.drop, this.X(t.y), f, s * 1.12, M))
      Object.assign(t.b, { x: this.X(t.x) - Math.sin(f) * 0.12, y: -0.34 - this.drop + 0.2 * s, z: this.X(t.y), face: f, size: s })
      t.b.draw(this.folk, 'ngoi', 1, this.t, 0, true)
    }
    for (const w of this.walkers) this.draw(w.a, 'dung', real)
    if (this.rain && this.walkers[0]) this.shelter({ ...this.walkers[0].a, y: n + 1 }, 1)
  }

  // ---------- sắp xếp ----------

  private cell(p: Point, y = 0) {
    const w = pick(this.rig, p, y ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -y) : undefined)
    return w && { x: w.x + this.n / 2, y: w.z + this.n / 2 }
  }
  private wallCell(p: Point): { x: number; y: 0 | 1; h: number } | null {
    const h = this.n / 2
    for (const y of [0, 1] as const) {
      if (this.walls[y]!.up < 0.5) continue
      const w = pick(this.rig, p, new THREE.Plane(y ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), h))
      if (!w) continue
      const x = (y ? w.z : w.x) + h
      if (x >= 0 && x < this.n && w.y > 0.7 && w.y < P.WALL_H + 0.4) return { x: Math.floor(x), y, h: w.y }
    }
    return null
  }
  grab(p: Point) {
    if (!this.edit) return false
    const on = this.edit.items.filter((i) => i.on && levelAt(i) === this.level)
    const w = this.wallCell(p)
    let it: Placed | undefined
    // vật cao che ô phía sau: dò từ trên xuống
    for (const y of [0.9, 0.55, 0.2, 0]) {
      const q = this.cell(p, y)
      it = q ? on.find((i) => groupOf(i.t) !== 'tuong' && inside(i, q.x, q.y) && (y < 0.6 || i.t !== 'quay')) : undefined
      if (it) break
    }
    if (w) it = on.find((i) => groupOf(i.t) === 'tuong' && i.x === w.x && i.y === w.y) ?? it
    this.onEditSelect(it?.id ?? null)
    if (!it) return false
    const hung = groupOf(it.t) === 'tuong'
    const g = this.cell(p)
    this.dragging = { id: it.id, dx: hung || !g ? 0 : g.x - it.x, dy: hung || !g ? 0 : g.y - it.y }
    return true
  }
  drag(p: Point) {
    const d = this.dragging
    const it = this.edit?.items.find((i) => i.id === d?.id)
    if (!it || !d) return
    let [x, y] = [it.x, it.y]
    if (groupOf(it.t) === 'tuong') {
      const w = this.wallCell(p)
      if (!w) return
      ;[x, y] = [w.x, w.y]
    } else {
      const c = this.cell(p)
      if (!c) return
      const [w, h] = footprint(it)
      const lim = (v: number, m: number) => Math.max(0, Math.min(m, v))
      x = lim(Math.round(c.x - d.dx), this.n - w)
      y = lim(Math.round(c.y - d.dy), this.n - h)
    }
    if (x !== it.x || y !== it.y) this.onEditMove(it.id, x, y)
  }
  release() {
    this.dragging = null
  }
  /** Lưới ô, ô trống tô xanh nhạt, ô có đồ tô đỏ nhạt, món đang chọn tô đậm theo đặt được hay không */
  private drawEdit() {
    const n = this.n
    const f = this.level
    const stairs = !!this.view?.upper.length
    const e = { sel: this.edit!.sel, items: this.edit!.items.filter((i) => levelAt(i) === f) }
    this.flat.put(`luoi:${n}`, () => gridKit(n), at(0, 0.02, 0, 0, 1, M), FLAT)
    const sel = e.items.find((i) => i.id === e.sel && i.on)
    if (!sel) return
    const bad = !!layoutProblem(this.edit!.items, n, 99, f, stairs)
    const color = bad ? P.C.red : '#3f9a4a'
    if (groupOf(sel.t) === 'tuong') {
      const a = sel.x - n / 2 + 0.5
      const m = sel.y ? at(-n / 2 + 0.05, 1.0, a, HALF, 1, M) : at(a, 1.0, -n / 2 + 0.05, 0, 1, M)
      this.flat.put(`o:tuong:${bad}`, () => new Kit().box(0.98, 1.3, 0.01, color, 0, 0, 0, { r: 0 }), m, FLAT)
      return
    }
    const used = new Set<number>(stairs ? stairsOf(n).map(([x, y]) => y * n + x) : [])
    for (const i of e.items) {
      if (!i.on || i === sel || groupOf(i.t) === 'tuong') continue
      const [w, h] = footprint(i)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) used.add((i.y + y) * n + i.x + x)
    }
    const tile = (c: string, s: number) => () => new Kit().add(new THREE.PlaneGeometry(s, s).rotateX(-HALF), c)
    for (let k = 0; k < n * n; k++) this.flat.put(used.has(k) ? 'o:ban' : 'o:trong', used.has(k) ? tile('#e58a78', 0.5) : tile('#8fc98a', 0.5), at(this.X((k % n) + 0.5), 0.03, this.X(Math.floor(k / n) + 0.5), 0, 1, M), FLAT)
    const [w, h] = footprint(sel)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.flat.put(`o:chon:${bad}`, tile(color, 0.96), at(this.X(sel.x + x + 0.5), 0.045, this.X(sel.y + y + 0.5), 0, 1, M), FLAT)
  }

  tap(p: Point) {
    if (this.edit) return
    let best = -1
    let bd = 46
    for (const s of this.staff.values()) {
      const q = project(this.rig, this.X(s.x), 0.8, this.X(s.y))
      const d = Math.hypot(q.x - p.x, (q.y - p.y) * 0.7)
      if (d < bd) [bd, best] = [d, s.data.id]
    }
    if (best >= 0) this.onStaffClick(best)
  }
}

const V = new THREE.Vector3()
const S = new THREE.Vector3()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const length = (p: P2[]) => p.reduce((a, q, i) => (i ? a + Math.hypot(q.x - p[i - 1]!.x, q.y - p[i - 1]!.y) : 0), 0)
const middle = (i: Placed): [number, number] => {
  const [w, h] = footprint(i)
  return [i.x + w / 2, i.y + h / 2]
}
const inside = (i: Placed, x: number, y: number) => {
  const [w, h] = footprint(i)
  return x >= i.x && y >= i.y && x < i.x + w && y < i.y + h
}
/** Vòng sáng dưới chân: bậc càng cao càng nhiều tia */
function ringKit(color: string, rarity: number) {
  const k = new Kit()
  k.add(new THREE.RingGeometry(0.27, 0.36, 24).rotateX(-HALF), color)
  const n = Math.max(0, rarity - 1) * 2
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    k.add(new THREE.CircleGeometry(0.05, 3).rotateX(-HALF), P.mix(color, '#ffe08a', 0.5), Math.cos(a) * 0.43, 0.002, Math.sin(a) * 0.43, { ry: -a })
  }
  return k
}
function gridKit(n: number) {
  const k = new Kit()
  for (let i = 0; i <= n; i++) k.box(0.03, 0.002, n, '#7a5a44', i - n / 2, 0, 0, { r: 0 }).box(n, 0.002, 0.03, '#7a5a44', 0, 0, i - n / 2, { r: 0 })
  return k
}
