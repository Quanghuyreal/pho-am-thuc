import type { Table } from '../../shared/types.ts'

export interface P2 {
  x: number
  y: number
}
export interface RoomLayout {
  key: string
  W: number
  D: number
  tables: (P2 & { large: boolean; seats: P2[]; spot: P2 })[]
  stoves: P2[]
  chefSpots: P2[]
  counterLen: number
  pickup: P2[]
  cashier: P2
  cashierSpot: P2
  payQueue: P2
  door: P2
  managerSpot: P2
  idle: P2[]
}

const GAP = 1.95

/** Xếp bàn thành lưới, chừa lối đi để đường đi của nhân viên luôn chạy trên lối đi. */
export function roomLayout(tables: Pick<Table, 'large'>[], stations: number): RoomLayout {
  const n = tables.length
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : 5
  const W = Math.max(cols * GAP + 1.7, stations * 1.12 + 1.1)
  const rows = Math.ceil(n / cols)
  const y0 = 3.95
  const D = y0 + (rows - 1) * GAP + 1.55
  const x0 = 1.05
  const colGap = cols > 1 ? Math.min((W - 1.7 - x0 * 1.2) / (cols - 1), 2.5) : 0
  const step = Math.max(GAP, colGap)
  const ts = tables.map((t, i) => {
    const x = x0 + (i % cols) * step
    const y = y0 + Math.floor(i / cols) * GAP
    const d = t.large ? 0.74 : 0.62
    const seats = t.large ? [{ x: x - d, y }, { x, y: y - d }, { x: x + d, y }, { x, y: y + d }] : [{ x: x - d, y }, { x: x + d, y }]
    return { x, y, large: t.large, seats, spot: { x: x + step / 2, y: y + GAP / 2 } }
  })
  const stoves: P2[] = []
  for (let i = 0; i < stations; i++) stoves.push({ x: 0.15 + i * 1.12, y: 0.05 })
  const counterLen = Math.min(W - 1.3, Math.max(2.4, stations * 1.12))
  const aisles = Array.from({ length: cols }, (_, c) => x0 + c * step + step / 2)
  const doorX = Math.min(W - 0.9, aisles[aisles.length - 1]!)
  return {
    key: `${tables.map((t) => (t.large ? 'L' : 's')).join('')}:${stations}`,
    W,
    D,
    tables: ts,
    stoves,
    chefSpots: stoves.map((s) => ({ x: s.x + 0.62, y: 1.28 })),
    counterLen,
    pickup: aisles.map((x) => ({ x, y: y0 - GAP / 2 })),
    cashier: { x: W - 0.85, y: D - 3.1 },
    cashierSpot: { x: W - 0.95, y: D - 2.75 },
    payQueue: { x: W - 0.55, y: D - 1.4 },
    door: { x: doorX, y: D },
    managerSpot: { x: W - 0.7, y: 3.05 },
    idle: [{ x: W - 0.75, y: 2.5 }, { x: W - 1.5, y: 2.75 }, { x: 0.35, y: D - 0.4 }, { x: 0.35, y: 2.9 }],
  }
}
