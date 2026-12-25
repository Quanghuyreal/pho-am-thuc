import { ITEM } from '../../shared/data/shop.ts'
import { chairOf } from './props.ts'
import { doorOf, footprint, groupOf, landingOf, levelAt, roomSize, seating, stairsOf } from '../../shared/rules/layout.ts'
import type { Placed, Rotation } from '../../shared/types.ts'

export interface P2 {
  x: number
  y: number
}
/** hướng lưng ghế: 0 phía sau, 1 phía trước, 2 bên trái, 3 bên phải */
export interface Seat extends P2 {
  dir: 0 | 1 | 2 | 3
  chair: string
}
export interface SceneTable {
  item: Placed
  /** các điểm đặt món trên mặt bàn */
  plates: P2[]
  seats: Seat[]
  spot: P2
}
export interface RoomLayout {
  size: number
  tables: SceneTable[]
  stoves: { item: Placed; spot: P2 }[]
  counterItem: Placed | undefined
  counter: P2 & { r: Rotation }
  counterSpot: P2
  /** cửa ra vào ở tầng trệt, chân cầu thang ở tầng lầu */
  door: P2
  /** chỗ người ta bước vào cầu thang rồi khuất đi; null = quán một tầng */
  stairs: P2 | null
  /** đường đi tránh đồ đạc, ưu tiên lối trống hơn là lách qua ghế */
  route: (from: P2, to: P2) => P2[]
}

/** Ghế quanh bàn: mỗi cạnh dài một hàng */
export function seatsOf(i: Placed, n: number): Omit<Seat, 'chair'>[] {
  const len = ITEM[i.t]!.seats! / 2
  const all = Array.from({ length: len * 2 }, (_, k) => {
    // ngồi xen kẽ hai bên để bàn ít ghế vẫn cân đối
    const side = k % 2
    const at = Math.floor(k / 2) + 0.5
    return i.r & 1 ? { x: i.x + (side ? 2.4 : 0.6), y: i.y + at, dir: (side ? 3 : 2) as 2 | 3 } : { x: i.x + at, y: i.y + (side ? 2.4 : 0.6), dir: (side ? 1 : 0) as 0 | 1 }
  })
  return all.slice(0, n)
}

/** Mọi thứ của một tầng */
export function sceneLayout(b: { items: Placed[]; room: number; upper: unknown[] }, level = 0): RoomLayout {
  const size = roomSize(b)
  const cost = new Float32Array(size * size).fill(1)
  const on = b.items.filter((i) => i.on && levelAt(i) === level)
  const cells = (i: Placed) => {
    const [w, h] = footprint(i)
    const out: [number, number, boolean][] = []
    const table = groupOf(i.t) === 'ban'
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) out.push([i.x + dx, i.y + dy, !table || (i.r & 1 ? dx === 1 : dy === 1)])
    return out.filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size)
  }
  for (const i of on) if (groupOf(i.t) !== 'tuong') for (const [x, y, solid] of cells(i)) cost[y * size + x] = solid ? Infinity : 4
  if (b.upper.length) for (const [x, y] of stairsOf(size)) cost[y * size + x] = Infinity
  const [dx, dy] = level ? landingOf(size) : doorOf(size)
  const door = { x: dx + 0.5, y: dy + 0.5 }

  // khoảng cách từ cửa tới mọi ô: dùng để chọn chỗ đứng cạnh từng món đồ
  const spread = (sx: number, sy: number) => {
    const dist = new Float32Array(size * size).fill(Infinity)
    const prev = new Int16Array(size * size).fill(-1)
    const open = [sy * size + sx]
    dist[open[0]!] = 0
    while (open.length) {
      let m = 0
      for (let k = 1; k < open.length; k++) if (dist[open[k]!]! < dist[open[m]!]!) m = k
      const c = open.splice(m, 1)[0]!
      const x = c % size
      const y = (c - x) / size
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue
        const n = ny * size + nx
        const d = dist[c]! + cost[n]!
        if (d < dist[n]!) {
          if (dist[n] === Infinity) open.push(n)
          dist[n] = d
          prev[n] = c
        }
      }
    }
    return { dist, prev }
  }
  const home = spread(dx, dy).dist
  const spotOf = (i: Placed): P2 => {
    let best: P2 = door
    let bd = Infinity
    for (const [x, y, solid] of cells(i)) {
      if (!solid) continue
      for (const [nx, ny] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue
        const d = home[ny * size + nx]! + (cost[ny * size + nx]! > 1 ? 40 : 0)
        if (d < bd) {
          bd = d
          best = { x: nx + 0.5, y: ny + 0.5 }
        }
      }
    }
    return best
  }
  const memo = new Map<string, P2[]>()
  const cell = (v: number) => Math.max(0, Math.min(size - 1, Math.floor(v)))
  const route = (from: P2, to: P2): P2[] => {
    const [ax, ay, bx, by] = [cell(from.x), cell(from.y), cell(to.x), cell(to.y)]
    const key = `${ax},${ay},${bx},${by}`
    let mid = memo.get(key)
    if (!mid) {
      const { prev, dist } = spread(ax, ay)
      mid = []
      if (dist[by * size + bx]! < Infinity) for (let c = by * size + bx; c >= 0 && c !== ay * size + ax; c = prev[c]!) mid.unshift({ x: (c % size) + 0.5, y: Math.floor(c / size) + 0.5 })
      if (memo.size > 600) memo.clear()
      memo.set(key, mid)
    }
    return [...mid.slice(0, -1), to]
  }

  const tables = seating({ items: on }).tables.map((t): SceneTable => {
    const item = on.find((i) => i.id === t.item)!
    const len = ITEM[item.t]!.seats! / 2
    const plates = Array.from({ length: len }, (_, k) => (item.r & 1 ? { x: item.x + 1.5, y: item.y + k + 0.5 } : { x: item.x + k + 0.5, y: item.y + 1.5 }))
    return { item, plates, seats: seatsOf(item, t.seats).map((s) => ({ ...s, chair: chairOf(item.t) })), spot: spotOf(item) }
  })
  const quay = on.find((i) => i.t === 'quay')
  return {
    size, tables, door, route, stairs: b.upper.length ? { x: size - 0.5, y: 1.5 } : null,
    stoves: on.filter((i) => groupOf(i.t) === 'bep').sort((x, y) => (ITEM[y.t]!.speed ?? 1) - (ITEM[x.t]!.speed ?? 1)).map((item) => ({ item, spot: spotOf(item) })),
    counter: quay ? { x: quay.x, y: quay.y, r: quay.r } : { x: size - 1, y: size - 4, r: 1 },
    counterItem: quay,
    counterSpot: quay ? spotOf(quay) : door,
  }
}
