import { CONFIG } from '../config.ts'
import { ITEM } from '../data/shop.ts'
import type { Branch, Placed, Rotation, Table } from '../types.ts'

/** Hai món đồ quán nào cũng có, không mua bán được */
export const FIXED = { tuLanh: 'Tủ lạnh', quay: 'Quầy thu ngân' } as const
export const groupOf = (t: string) => (t in FIXED ? 'coDinh' : ITEM[t]?.group)
export const roomSize = (b: Pick<Branch, 'room'>) => CONFIG.shop.rooms[b.room]!.size
export const isTable = (t: string) => groupOf(t) === 'ban'
export const isStove = (t: string) => groupOf(t) === 'bep'

/**
 * Khung chiếm chỗ. Bàn: hàng giữa là mặt bàn, hai hàng bên là ghế; xoay thì đổi chiều.
 * Mặt trước: r = 0 quay về phía y lớn, 1 về phía x nhỏ, 2 về phía y nhỏ, 3 về phía x lớn.
 */
export function footprint(i: Pick<Placed, 't' | 'r'>): [number, number] {
  const it = ITEM[i.t]
  const [w, h] = it?.group === 'ban' ? [it.seats! / 2, 3] : i.t === 'quay' ? [2, 1] : [1, 1]
  return i.r & 1 ? [h, w] : [w, h]
}
/** Các ô không đi qua được (ghế thì lách qua được) */
function solid(i: Placed): [number, number][] {
  const [w, h] = footprint(i)
  const out: [number, number][] = []
  const table = isTable(i.t)
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) if (!table || (i.r & 1 ? dx === 1 : dy === 1)) out.push([i.x + dx, i.y + dy])
  return out
}
/** Ô ngay trong cửa. Cửa nằm trên bức tường phía y lớn, ở góc x lớn. */
export const doorOf = (size: number): [number, number] => [size - 1, size - 1]

/** Kiểm tra cách bày: trả về lý do nếu không dùng được */
export function layoutProblem(items: Placed[], size: number, wallMax = 99): string | null {
  const on = items.filter((i) => i.on)
  const floor = on.filter((i) => groupOf(i.t) !== 'tuong')
  if (!floor.some((i) => isStove(i.t))) return 'Quán phải có ít nhất một bếp.'
  if (!floor.some((i) => isTable(i.t))) return 'Quán phải có ít nhất một bàn.'
  if (!floor.some((i) => i.t === 'quay')) return 'Quán phải có quầy thu ngân.'
  if (!floor.some((i) => i.t === 'tuLanh')) return 'Quán phải có tủ lạnh.'
  const used = new Uint8Array(size * size)
  const block = new Uint8Array(size * size)
  for (const i of floor) {
    const [w, h] = footprint(i)
    if (!Number.isInteger(i.x) || !Number.isInteger(i.y) || i.x < 0 || i.y < 0 || i.x + w > size || i.y + h > size) return 'Có món đồ nằm ngoài phòng.'
    for (let dx = 0; dx < w; dx++)
      for (let dy = 0; dy < h; dy++) {
        const k = (i.y + dy) * size + i.x + dx
        if (used[k]) return 'Có hai món đồ chồng lên nhau.'
        used[k] = 1
      }
    for (const [x, y] of solid(i)) block[y * size + x] = 1
  }
  const slots = new Set<string>()
  for (const i of on) {
    if (groupOf(i.t) !== 'tuong') continue
    const k = `${i.x},${i.y}`
    if (!Number.isInteger(i.x) || i.x < 0 || i.x >= size || (i.y !== 0 && i.y !== 1) || slots.has(k)) return 'Đồ treo tường bị trùng chỗ hoặc nằm ngoài tường.'
    slots.add(k)
  }
  if (slots.size > wallMax) return 'Tường đã treo quá nhiều đồ.'
  const [ex, ey] = doorOf(size)
  if (block[ey * size + ex]) return 'Cửa ra vào đang bị chặn.'
  const seen = new Uint8Array(size * size)
  const stack = [ey * size + ex]
  seen[stack[0]!] = 1
  while (stack.length) {
    const k = stack.pop()!
    const x = k % size
    const y = (k - x) / size
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue
      const n = ny * size + nx
      if (seen[n] || block[n]) continue
      seen[n] = 1
      stack.push(n)
    }
  }
  const reach = (i: Placed) => solid(i).some(([x, y]) => (x > 0 && seen[y * size + x - 1]) || (x < size - 1 && seen[y * size + x + 1]) || (y > 0 && seen[(y - 1) * size + x]) || (y < size - 1 && seen[(y + 1) * size + x]))
  for (const i of floor) {
    if (groupOf(i.t) === 'san' || reach(i)) continue
    return isTable(i.t) ? 'Có bàn mà khách không đi tới được.' : isStove(i.t) ? 'Đầu bếp không đi tới được bếp.' : i.t === 'quay' ? 'Không có lối tới quầy.' : 'Không có lối tới tủ lạnh.'
  }
  return null
}

export const LAYOUTS = ['Gọn gàng', 'Thoáng rộng', 'Bàn dọc']

/** Tự sắp xếp: bếp dựa tường trong, bàn thành từng dãy, cột sát cửa làm lối đi */
export function arrange(items: Placed[], size: number, style = 0): Placed[] {
  const out = items.map((i) => ({ ...i }))
  let sx = 1
  let wall = 0
  const tables: Placed[] = []
  const decor: Placed[] = []
  const put = (i: Placed, x: number, y: number, r: Rotation = 0) => Object.assign(i, { x, y, r })
  for (const i of out) {
    if (!i.on) continue
    const g = groupOf(i.t)
    if (i.t === 'tuLanh') put(i, 0, 0)
    else if (i.t === 'quay') put(i, size - 1, size - 4, 1)
    else if (g === 'bep') put(i, sx++, 0)
    else if (g === 'ban') tables.push(i)
    else if (g === 'san') decor.push(i)
    else if (g === 'tuong') {
      // treo so le hai bức tường
      const k = Math.floor(wall / 2)
      put(i, Math.min(size - 1, 1 + k * 2 < size ? 1 + k * 2 : (k * 2) % size), wall % 2)
      wall++
    }
  }
  const usable = size - 1
  const bands = style === 2 ? Math.floor(usable / 3) : Math.floor((size - 2) / 3)
  const length = style === 2 ? size - 2 : usable
  const rows: Placed[][] = Array.from({ length: bands }, () => [])
  const used = rows.map(() => 0)
  const perBand = Math.ceil(tables.length / bands)
  for (const t of [...tables].sort((a, b) => ITEM[b.t]!.seats! - ITEM[a.t]!.seats!)) {
    const w = ITEM[t.t]!.seats! / 2
    let best = -1
    for (let b = 0; b < bands; b++) {
      if (used[b]! + w > length || (style === 1 && rows[b]!.length >= perBand)) continue
      if (best < 0 || (style === 1 && used[b]! < used[best]!)) best = b
      if (style !== 1) break
    }
    if (best < 0) {
      t.on = false
      continue
    }
    rows[best]!.push(t)
    used[best]! += w
  }
  rows.forEach((row, b) => {
    // dãn đều các bàn trong dãy cho thoáng
    const gap = row.length ? Math.floor((length - used[b]!) / row.length) : 0
    let at = 0
    for (const t of row) {
      if (style === 2) put(t, b * 3, 2 + at, 1)
      else put(t, at, 2 + b * 3)
      at += ITEM[t.t]!.seats! / 2 + gap
    }
  })
  // cây cảnh vào những ô trống mà vẫn còn lối đi
  if (decor.length) {
    const spots: [number, number][] = []
    for (let y = size - 1; y >= 2; y--) for (let x = 0; x < size; x++) if ((x + y) % 2 === 0) spots.push([x, y])
    for (const d of decor) d.on = false
    for (const d of decor) {
      for (const [x, y] of spots) {
        d.on = true
        put(d, x, y)
        if (!layoutProblem(out, size)) break
        d.on = false
      }
    }
  }
  return out
}

/** Tìm chỗ cho một món mới mà không xê dịch đồ khác; trả về false nếu hết chỗ */
export function placeFree(b: Pick<Branch, 'items' | 'room'>, item: Placed): boolean {
  const size = roomSize(b)
  item.on = true
  if (groupOf(item.t) === 'tuong') {
    for (let x = 0; x < size; x++)
      for (const y of [0, 1])
        if (!b.items.some((i) => i !== item && i.on && groupOf(i.t) === 'tuong' && i.x === x && i.y === y)) {
          Object.assign(item, { x, y, r: 0 })
          return true
        }
  } else
    for (const r of [0, 1] as const)
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          Object.assign(item, { x, y, r })
          if (!layoutProblem(b.items, size)) return true
        }
  item.on = false
  return false
}

/** Lấy đồ từ kho ra khi đang sắp xếp dở: ưu tiên chỗ hợp lệ, chưa có thì chỉ cần không đè lên đồ khác */
export function placeLoose(b: Pick<Branch, 'items' | 'room'>, item: Placed): boolean {
  if (placeFree(b, item)) return true
  if (groupOf(item.t) === 'tuong') return false
  const size = roomSize(b)
  const used = new Uint8Array(size * size)
  used[size * size - 1] = 1
  for (const i of b.items) {
    if (i === item || !i.on || groupOf(i.t) === 'tuong') continue
    const [w, h] = footprint(i)
    for (let y = i.y; y < Math.min(size, i.y + h); y++) for (let x = i.x; x < Math.min(size, i.x + w); x++) used[y * size + x] = 1
  }
  for (const r of [0, 1] as const) {
    const [w, h] = footprint({ t: item.t, r })
    for (let y = 0; y + h <= size; y++)
      for (let x = 0; x + w <= size; x++) {
        let free = true
        for (let k = 0; k < w * h && free; k++) free = !used[(y + Math.floor(k / w)) * size + x + (k % w)]
        if (!free) continue
        Object.assign(item, { x, y, r, on: true })
        return true
      }
  }
  return false
}

/** Ghế tự xếp vào bàn theo thứ tự, ghế êm nhất trước. Trả về số ghế từng bàn và độ êm trung bình. */
export function seating(b: Pick<Branch, 'items' | 'chairs'>): { tables: { item: number; seats: number }[]; comfort: number } {
  const stock = Object.entries(b.chairs).filter(([, n]) => n > 0).sort((x, y) => (ITEM[y[0]]?.comfort ?? 0) - (ITEM[x[0]]?.comfort ?? 0))
  let left = stock.reduce((s, [, n]) => s + n, 0)
  let sat = 0
  const tables: { item: number; seats: number }[] = []
  for (const i of b.items) {
    if (!i.on || !isTable(i.t)) continue
    const seats = Math.min(ITEM[i.t]!.seats!, left)
    if (seats <= 0) continue
    left -= seats
    sat += seats
    tables.push({ item: i.id, seats })
  }
  let comfort = 0
  let need = sat
  for (const [k, n] of stock) {
    const u = Math.min(need, n)
    comfort += u * (ITEM[k]?.comfort ?? 0)
    need -= u
  }
  return { tables, comfort: sat ? comfort / sat : 0 }
}

/** Cập nhật bàn đang dùng sau khi mua, bán, cất đồ; bàn còn nguyên thì giữ khách */
export function refitTables(b: Branch) {
  const old = new Map(b.tables.map((t, i) => [t.item, { t, i }]))
  const moved = new Map<number, number>()
  b.tables = seating(b).tables.map((s, i): Table => {
    const o = old.get(s.item)
    if (!o) return { item: s.item, seats: s.seats, customer: null, dirty: false, claimed: false }
    moved.set(o.i, i)
    return { ...o.t, seats: s.seats }
  })
  b.customers = b.customers.filter((c) => {
    if (c.table < 0) return true
    const n = moved.get(c.table)
    if (n === undefined) return false
    c.table = n
    return true
  })
  return moved
}
export const stoveSpeeds = (b: Pick<Branch, 'items'>) => b.items.filter((i) => i.on && isStove(i.t)).map((i) => ITEM[i.t]!.speed!).sort((x, y) => y - x)
