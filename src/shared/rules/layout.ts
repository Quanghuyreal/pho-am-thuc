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

// ---------- các tầng ----------

/** Tầng của một món đồ hay một bàn: 0 là tầng trệt */
export const levelAt = (i: { f?: number }) => i.f ?? 0
export const setLevel = (i: { f?: number }, f: number) => {
  if (f) i.f = f
  else delete i.f
}
export const storeysOf = (b: Pick<Branch, 'upper'>) => 1 + b.upper.length
/** Kiểu xếp của một tầng; null = tự bày tay */
export const styleAt = (b: Pick<Branch, 'autoLayout' | 'upper'>, f: number) => (f ? b.upper[f - 1]! : b.autoLayout)
/** Quán từ hai tầng trở lên thì tầng nào cũng có cầu thang ở góc trong bên phải, chiếm hai ô */
export const stairsOf = (size: number): [number, number][] => [[size - 1, 0], [size - 1, 1]]
/** Ô khách bước vào của một tầng: cửa ở tầng trệt, chân cầu thang ở các tầng lầu. Tầng trệt có cầu thang thì ô này cũng phải thông. */
export const landingOf = (size: number): [number, number] => [size - 1, 2]

/** Kiểm tra cách bày của một tầng: trả về lý do nếu không dùng được. `stairs`: quán có từ hai tầng */
export function layoutProblem(items: Placed[], size: number, wallMax = 99, level = 0, stairs = level > 0): string | null {
  const on = items.filter((i) => i.on && levelAt(i) === level)
  const floor = on.filter((i) => groupOf(i.t) !== 'tuong')
  if (level) {
    if (floor.some((i) => isStove(i.t) || i.t in FIXED)) return 'Bếp, quầy và tủ lạnh chỉ đặt ở tầng trệt.'
  } else {
    if (!floor.some((i) => isStove(i.t))) return 'Quán phải có ít nhất một bếp.'
    if (!items.some((i) => i.on && isTable(i.t))) return 'Quán phải có ít nhất một bàn.'
    if (!floor.some((i) => i.t === 'quay')) return 'Quán phải có quầy thu ngân.'
    if (!floor.some((i) => i.t === 'tuLanh')) return 'Quán phải có tủ lạnh.'
  }
  const used = new Uint8Array(size * size)
  const block = new Uint8Array(size * size)
  if (stairs) for (const [x, y] of stairsOf(size)) used[y * size + x] = block[y * size + x] = 1
  for (const i of floor) {
    const [w, h] = footprint(i)
    if (!Number.isInteger(i.x) || !Number.isInteger(i.y) || i.x < 0 || i.y < 0 || i.x + w > size || i.y + h > size) return 'Có món đồ nằm ngoài phòng.'
    for (let dx = 0; dx < w; dx++)
      for (let dy = 0; dy < h; dy++) {
        const k = (i.y + dy) * size + i.x + dx
        if (used[k]) return stairs && i.x + dx === size - 1 && i.y + dy < 2 ? 'Có món đồ đè lên cầu thang.' : 'Có hai món đồ chồng lên nhau.'
        used[k] = 1
      }
    for (const [x, y] of solid(i)) block[y * size + x] = 1
  }
  const slots = new Set<string>()
  for (const i of on) {
    if (groupOf(i.t) !== 'tuong') continue
    const k = `${i.x},${i.y}`
    if (!Number.isInteger(i.x) || i.x < 0 || i.x >= size || (i.y !== 0 && i.y !== 1) || slots.has(k) || (stairs && i.x === size - 1 && i.y === 0)) return 'Đồ treo tường bị trùng chỗ hoặc nằm ngoài tường.'
    slots.add(k)
  }
  if (slots.size > wallMax) return 'Tường đã treo quá nhiều đồ.'
  const [ex, ey] = level ? landingOf(size) : doorOf(size)
  if (block[ey * size + ex]) return level ? 'Cầu thang đang bị chặn.' : 'Cửa ra vào đang bị chặn.'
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
  if (stairs) {
    const [lx, ly] = landingOf(size)
    if (!seen[ly * size + lx]) return 'Cầu thang đang bị chặn.'
  }
  const reach = (i: Placed) => solid(i).some(([x, y]) => (x > 0 && seen[y * size + x - 1]) || (x < size - 1 && seen[y * size + x + 1]) || (y > 0 && seen[(y - 1) * size + x]) || (y < size - 1 && seen[(y + 1) * size + x]))
  for (const i of floor) {
    if (groupOf(i.t) === 'san' || reach(i)) continue
    return isTable(i.t) ? 'Có bàn mà khách không đi tới được.' : isStove(i.t) ? 'Đầu bếp không đi tới được bếp.' : i.t === 'quay' ? 'Không có lối tới quầy.' : 'Không có lối tới tủ lạnh.'
  }
  return null
}

/** Ba kiểu tự xếp, có được có mất */
export const LAYOUTS = ['Xếp dày', 'Cân bằng', 'Thoáng đẹp']
export const BALANCED = 1
/** Số bàn tối đa của phòng theo kiểu xếp; tự bày tay (null) thì được tới mức dày nhất, độ thoáng tính theo cách bày thật */
export const tableCap = (room: number, style: number | null) => Math.round(CONFIG.shop.rooms[room]!.tables * CONFIG.shop.space.ratio[style ?? 0]!)

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Phần ô trống trung bình trong vòng sát quanh mỗi bàn. Tường, cây và đồ trang trí không làm bàn bí. */
export function tableGap(items: Placed[], size: number): number {
  const used = new Uint8Array(size * size)
  const tables: Placed[] = []
  for (const i of items) {
    const g = groupOf(i.t)
    if (!i.on || g === 'tuong' || g === 'san') continue
    if (g === 'ban') tables.push(i)
    const [w, h] = footprint(i)
    for (let y = Math.max(0, i.y); y < Math.min(size, i.y + h); y++) for (let x = Math.max(0, i.x); x < Math.min(size, i.x + w); x++) used[y * size + x] = 1
  }
  let sum = 0
  for (const t of tables) {
    const [w, h] = footprint(t)
    let all = 0
    let free = 0
    for (let y = t.y - 1; y <= t.y + h; y++)
      for (let x = t.x - 1; x <= t.x + w; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size || (x >= t.x && x < t.x + w && y >= t.y && y < t.y + h)) continue
        all++
        if (!used[y * size + x]) free++
      }
    sum += all ? free / all : 1
  }
  return tables.length ? sum / tables.length : 1
}
/**
 * Độ thoáng 0..1 của cách bày thật (0,5 là vừa phải) và mức tác dụng -1..1.
 * Phòng mới có vài bàn thì trống chứ chưa phải thoáng đẹp, nên phần thưởng chỉ đủ khi đã bày đủ số bàn của kiểu Thoáng đẹp.
 */
export function openness(all: Placed[], room: number, level = 0): { open: number; mood: number } {
  const P = CONFIG.shop.space
  const size = CONFIG.shop.rooms[room]!.size
  const items = all.filter((i) => levelAt(i) === level)
  const n = items.reduce((a, i) => a + (i.on && isTable(i.t) ? 1 : 0), 0)
  const [tight, base, airy] = [tableCap(room, 0), tableCap(room, 1), tableCap(room, 2)]
  const byCount = n > base ? (0.5 * (tight - n)) / (tight - base) : 0.5 + (0.5 * (base - n)) / (base - airy)
  const [g0, g1, g2] = P.gap as [number, number, number]
  const gap = tableGap(items, size)
  const byGap = gap < g1 ? (0.5 * (gap - g0)) / (g1 - g0) : 0.5 + (0.5 * (gap - g1)) / (g2 - g1)
  const open = clamp01(Math.min(byCount, byGap))
  const e = open * 2 - 1
  return { open, mood: e > 0 ? e * clamp01((n / airy - 0.5) * 2) : e }
}

/** Độ thoáng của cả quán: trung bình các tầng theo số bàn */
export function wholeSpace(b: Pick<Branch, 'items' | 'room' | 'upper'>): { open: number; mood: number } {
  if (!b.upper.length) return openness(b.items, b.room)
  let [n, open, mood] = [0, 0, 0]
  for (let f = 0; f < storeysOf(b); f++) {
    const k = tablesAt(b.items, f)
    if (!k) continue
    const o = openness(b.items, b.room, f)
    n += k
    open += o.open * k
    mood += o.mood * k
  }
  return n ? { open: open / n, mood: mood / n } : openness(b.items, b.room)
}
/** Số món đang bày ở một tầng theo loại */
export const countAt = (items: Placed[], g: string, f: number) => items.reduce((a, i) => a + (i.on && levelAt(i) === f && groupOf(i.t) === g ? 1 : 0), 0)
export const tablesAt = (items: Placed[], f: number) => countAt(items, 'ban', f)

/** Các ô bày được cây và đồ sàn, chỗ đẹp trước: hai bên cửa, hai bên quầy, góc phòng, dọc tường, rồi mới tới lối giữa các dãy */
function decorSpots(size: number): [number, number][] {
  const e = size - 1
  const out: [number, number][] = [[e, e - 1], [e - 2, e], [e, e - 5], [e, e - 2], [0, e], [e, 1], [0, 1], [e, 0]]
  for (let k = e - 7; k > 1; k -= 2) out.push([e, k])
  for (let k = e - 2; k > 1; k -= 2) out.push([0, k])
  for (let k = 2; k < e - 2; k += 2) out.push([k, e])
  for (let y = e; y > 1; y--) for (let x = 0; x < e - 1; x++) out.push([x, y])
  for (let y = e; y >= 0; y--) out.push([e, y])
  return out
}

interface Row {
  tables: Placed[]
  width: number
}
const lenOf = (t: Placed) => ITEM[t.t]!.seats! / 2
/** Chia bàn vào từng dãy: bàn lớn vào dãy trong cùng, bàn cùng cỡ đứng cạnh nhau */
function fillRows(tables: Placed[], bands: number, width: number, gap: number, per: number): Row[] | null {
  const rows: Row[] = Array.from({ length: bands }, () => ({ tables: [], width: 0 }))
  const left = [...tables]
  for (const row of rows) {
    // bàn to nhất còn vừa thì vào trước, nên chỗ thừa cuối dãy được bàn nhỏ lấp
    for (let k = 0; k < left.length && row.tables.length < per; ) {
      const w = lenOf(left[k]!) + (row.tables.length ? gap : 0)
      if (row.width + w > width) {
        k++
        continue
      }
      row.width += w
      row.tables.push(left.splice(k, 1)[0]!)
    }
  }
  return left.length ? null : rows
}

/**
 * Tự sắp xếp. Bếp và tủ lạnh thành một cụm sát tường trong, sau một lối đi ngang; quầy sát tường phải gần cửa, trước mặt là lối chính từ cửa tới bếp;
 * bàn xếp thẳng hàng ở phần còn lại, càng ít bàn thì khoảng cách càng rộng. Tầng lầu chỉ có bàn và đồ trang trí nên bàn xếp được từ tường trong ra.
 * Chỉ xê dịch đồ của tầng `level`, đồ tầng khác giữ nguyên.
 */
export function arrange(all: Placed[], size: number, style: number = BALANCED, level = 0, stairs = level > 0): Placed[] {
  const full = all.map((i) => ({ ...i }))
  const out = full.filter((i) => levelAt(i) === level)
  const room = CONFIG.shop.rooms.findIndex((r) => r.size === size)
  const cap = tableCap(Math.max(0, room), style)
  let sx = 1
  const tables: Placed[] = []
  const decor: Placed[] = []
  const wall: Placed[] = []
  const put = (i: Placed, x: number, y: number, r: Rotation = 0) => Object.assign(i, { x, y, r })
  const stoves = out.filter((i) => i.on && isStove(i.t)).sort((a, b) => ITEM[b.t]!.speed! - ITEM[a.t]!.speed! || a.id - b.id)
  for (const i of out) {
    if (!i.on) continue
    const g = groupOf(i.t)
    if (i.t === 'tuLanh') put(i, 0, 0)
    else if (i.t === 'quay') put(i, size - 1, size - 5, 1)
    else if (g === 'ban') tables.push(i)
    else if (g === 'san') decor.push(i)
    else if (g === 'tuong') wall.push(i)
  }
  for (const i of stoves) put(i, sx++, 0)
  // quá số bàn của kiểu này thì cất bớt, giữ bàn tốt và bàn lớn
  tables.sort((a, b) => ITEM[b.t]!.tier! - ITEM[a.t]!.tier! || lenOf(b) - lenOf(a) || a.id - b.id)
  for (const t of tables.splice(cap)) t.on = false
  tables.sort((a, b) => lenOf(b) - lenOf(a) || ITEM[b.t]!.tier! - ITEM[a.t]!.tier! || a.id - b.id)
  placeTables(out, tables, size, sx <= size - (stairs ? 3 : 2), level, stairs)
  hangEvenly(wall, size, stairs)
  if (decor.length) {
    // món giống nhau đứng thành đôi ở những chỗ đối xứng
    decor.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : a.id - b.id))
    const spots = decorSpots(size)
    for (const d of decor) d.on = false
    let from = 0
    for (const d of decor) {
      for (let k = from; k < spots.length; k++) {
        const [x, y] = spots[k]!
        d.on = true
        put(d, x, y)
        if (!layoutProblem(full, size, 99, level, stairs)) {
          from = k + 1
          break
        }
        d.on = false
      }
    }
  }
  return full
}
/** Thử mọi cách chia dãy, lấy cách thoáng nhất mà vẫn đủ chỗ cho tất cả bàn */
function placeTables(all: Placed[], tables: Placed[], size: number, corner: boolean, level: number, stairs: boolean) {
  if (!tables.length) return
  // tầng trệt chừa hai hàng trong cho bếp và lối đi ngang
  const top = level ? 0 : 2
  const height = size - top
  const maxBands = Math.floor(height / 3)
  const most = Math.min(maxBands, tables.length)
  let best: { score: number; at: [number, number][] } | null = null
  const quay = all.find((i) => i.on && i.t === 'quay')
  // chừa cột sát tường phải cho quầy và cây, cột kế bên làm lối chính; chật quá thì dời quầy vào góc cạnh bếp để lấn thêm một cột
  for (const width of level ? [size - 1] : corner && quay ? [size - 2, size - 1] : [size - 2]) {
    if (!level && width === size - 1) Object.assign(quay!, { x: size - (stairs ? 3 : 2), y: 0, r: 0 })
    for (let bands = 1; bands <= most; bands++)
      for (let gap = 2; gap >= 0; gap--) {
        const per = Math.ceil(tables.length / bands)
        const rows = fillRows(tables, bands, width, gap, per) ?? fillRows(tables, bands, width, gap, per + 1) ?? fillRows(tables, bands, width, gap, per + 2)
        if (!rows) continue
        const spare = height - bands * 3
        // hàng ô thừa chia đều làm lối đi giữa các dãy, lẻ thì các dãy phía cửa được trước
        const aisle = (b: number) => Math.min(2, Math.floor((spare + b) / Math.max(1, bands - 1)))
        let y = top
        rows.forEach((row, b) => {
          let x = 0
          for (const t of row.tables) {
            put3(t, x, y)
            x += lenOf(t) + gap
          }
          y += 3 + aisle(b)
        })
        const even = Math.max(...rows.map((r) => r.tables.length)) - Math.min(...rows.map((r) => r.tables.length))
        const score = tableGap(all, size) - even * 0.02
        if ((!best || score > best.score + 1e-9) && !layoutProblem(all.filter((i) => groupOf(i.t) !== 'san'), size, 99, level, stairs)) best = { score, at: tables.map((t) => [t.x, t.y]) }
      }
    if (best) break
  }
  if (best) {
    const { at } = best
    return tables.forEach((t, k) => put3(t, at[k]![0], at[k]![1]))
  }
  // không cách nào đủ chỗ: xếp sát hết mức, bàn dư cất kho
  const used = Array.from({ length: maxBands }, () => 0)
  for (const t of tables) {
    const b = used.findIndex((u) => u + lenOf(t) <= (level || (corner && quay) ? size - 1 : size - 2))
    if (b < 0) t.on = false
    else {
      put3(t, used[b]!, top + b * 3)
      used[b]! += lenOf(t)
    }
  }
}
const put3 = (t: Placed, x: number, y: number) => void Object.assign(t, { x, y, r: 0 })
/** Đồ treo tường chia đều hai bức, cách đều nhau */
function hangEvenly(list: Placed[], size: number, stairs: boolean) {
  for (const y of [0, 1]) {
    const on = list.filter((_, k) => k % 2 === y)
    // cầu thang che góc phải của tường trong
    const wide = stairs && !y ? size - 1 : size
    on.forEach((i, k) => Object.assign(i, { x: Math.floor(((k + 0.5) * wide) / on.length), y, r: 0 }))
  }
}

/**
 * Tìm chỗ cho một món mới mà không xê dịch đồ khác; trả về false nếu hết chỗ.
 * Trong các chỗ đặt được, chọn chỗ hợp nhất: bàn thẳng hàng với bàn cùng cỡ và không sát nhau, bếp cạnh bếp, cây ở góc và dọc tường, đồ treo cách đều.
 */
export function placeFree(b: Pick<Branch, 'items' | 'room' | 'upper'>, item: Placed): boolean {
  const size = roomSize(b)
  const level = levelAt(item)
  const stairs = b.upper.length > 0
  const here = b.items.filter((i) => levelAt(i) === level)
  item.on = true
  const best = { score: -Infinity, x: 0, y: 0, r: 0 as Rotation }
  const see = (score: number, x: number, y: number, r: Rotation) => {
    if (score > best.score + 1e-9) Object.assign(best, { score, x, y, r })
  }
  const g = groupOf(item.t)
  const others = here.filter((i) => i !== item && i.on)
  if (g === 'tuong') {
    const hung = others.filter((i) => groupOf(i.t) === 'tuong')
    for (const y of [0, 1]) {
      const xs = hung.filter((i) => i.y === y).map((i) => i.x)
      for (let x = 0; x < size; x++) if (!xs.includes(x) && !(stairs && !y && x === size - 1)) see(Math.min(...[size / 2, ...xs.map((q) => Math.abs(q - x)), (x + 0.5) * 2, (size - x - 0.5) * 2]) - xs.length * 0.1, x, y, 0)
    }
  } else {
    const same = others.filter((i) => groupOf(i.t) === g)
    const spots = g === 'san' ? decorSpots(size) : []
    for (const r of g === 'san' ? ([0] as const) : ([0, 1] as const))
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          Object.assign(item, { x, y, r })
          if (layoutProblem(b.items, size, 99, level, stairs)) continue
          let score = -(r ? 0.3 : 0)
          if (g === 'san') score = -spots.findIndex(([a, c]) => a === x && c === y)
          else if (g === 'ban') score += tableGap(here, size) * 6 + (same.some((i) => i.y === y && i.r === r) ? 1 : 0) + (same.some((i) => i.x === x && i.r === r) ? 0.6 : 0) - (x >= size - 2 ? 1.5 : 0) - (y < 2 && !level ? 1.5 : 0)
          else score += (y === 0 || x === 0 ? 2 : 0) - Math.min(...[8, ...same.map((i) => Math.abs(i.x - x) + Math.abs(i.y - y))]) * 0.4
          see(score, x, y, r)
        }
  }
  item.on = best.score > -Infinity
  Object.assign(item, { x: best.x, y: best.y, r: best.r })
  return item.on
}

/** Lấy đồ từ kho ra khi đang sắp xếp dở: ưu tiên chỗ hợp lệ, chưa có thì chỉ cần không đè lên đồ khác */
export function placeLoose(b: Pick<Branch, 'items' | 'room' | 'upper'>, item: Placed): boolean {
  if (placeFree(b, item)) return true
  if (groupOf(item.t) === 'tuong') return false
  const size = roomSize(b)
  const used = new Uint8Array(size * size)
  if (levelAt(item)) used[2 * size + size - 1] = 1
  else used[size * size - 1] = 1
  if (b.upper.length) for (const [x, y] of stairsOf(size)) used[y * size + x] = 1
  for (const i of b.items) {
    if (i === item || !i.on || levelAt(i) !== levelAt(item) || groupOf(i.t) === 'tuong') continue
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

/** Số đồ trang trí sàn hay treo tường tối đa của một tầng */
export const decorMax = (room: number, g: string) => (g === 'san' ? CONFIG.shop.floorDecorMax : CONFIG.shop.wallDecorMax)[room]!
/** Số món loại này còn đặt được ở một tầng, chưa kể có chỗ trống thật hay không */
export function spareAt(b: Pick<Branch, 'items' | 'room' | 'upper' | 'autoLayout'>, g: string, f: number): number {
  if (g !== 'ban' && g !== 'san' && g !== 'tuong') return f ? 0 : 1
  return (g === 'ban' ? tableCap(b.room, styleAt(b, f)) : decorMax(b.room, g)) - countAt(b.items, g, f)
}
/**
 * Bày một món vừa có (đã nằm trong b.items) vào tầng hợp nhất: bàn lấp từ tầng thấp, đồ trang trí thì tầng nào ít hơn được trước.
 * Tầng để máy xếp thì xếp lại cả tầng; không tầng nào đủ chỗ thì món đó nằm trong kho.
 */
export function putNew(b: Pick<Branch, 'items' | 'room' | 'upper' | 'autoLayout'>, id: number): boolean {
  const g = groupOf(b.items.find((i) => i.id === id)!.t)!
  const floors = Array.from({ length: storeysOf(b) }, (_, f) => f).filter((f) => spareAt(b, g, f) > 0)
  if (g !== 'ban') floors.sort((x, y) => countAt(b.items, g, x) - countAt(b.items, g, y) || x - y)
  const was = b.items
  for (const f of floors) {
    b.items = was.map((i) => ({ ...i }))
    const item = b.items.find((i) => i.id === id)!
    item.on = true
    setLevel(item, f)
    const style = styleAt(b, f)
    if (style === null) placeFree(b, item)
    else b.items = arrange(b.items, roomSize(b), style, f, b.upper.length > 0)
    if (b.items.reduce((a, i) => a + (i.on ? 1 : 0), 0) > was.reduce((a, i) => a + (i.on && i.id !== id ? 1 : 0), 0)) return true
  }
  b.items = was
  was.find((i) => i.id === id)!.on = false
  return false
}

/** Các bàn đang bày và độ êm trung bình theo số chỗ */
export function seating(b: Pick<Branch, 'items'>): { tables: { item: number; seats: number; f?: number }[]; comfort: number } {
  const tables: { item: number; seats: number; f?: number }[] = []
  let sat = 0
  let comfort = 0
  for (const i of b.items) {
    if (!i.on || !isTable(i.t)) continue
    const { seats, comfort: c } = ITEM[i.t]!
    tables.push({ item: i.id, seats: seats!, ...(i.f && { f: i.f }) })
    sat += seats!
    comfort += seats! * c!
  }
  return { tables, comfort: sat ? comfort / sat : 0 }
}

/** Cập nhật bàn đang dùng sau khi mua, bán, cất đồ; bàn còn nguyên thì giữ khách */
export function refitTables(b: Branch) {
  const old = new Map(b.tables.map((t, i) => [t.item, { t, i }]))
  const moved = new Map<number, number>()
  b.tables = seating(b).tables.map((s, i): Table => {
    const o = old.get(s.item)
    if (!o) return { ...s, customer: null, dirty: false, claimed: false }
    moved.set(o.i, i)
    return { ...s, customer: o.t.customer, dirty: o.t.dirty, claimed: o.t.claimed }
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
