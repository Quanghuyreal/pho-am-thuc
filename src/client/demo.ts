import { CONFIG } from '../shared/config.ts'
import { CUISINE_DISHES } from '../shared/data/dishes.ts'
import { arrange, seating } from '../shared/rules/layout.ts'
import type { Customer, Placed, Role, Table } from '../shared/types.ts'
import type { BranchView, PublicStaff } from '../shared/view.ts'

/** Quán mẫu đứng yên làm nền cho màn hình chính */
export function demoBranch(): BranchView {
  const room = 2
  const ids = ['tuLanh', 'quay', 'bepDon', 'bepDon', 'bepDon', 'banGo', 'banGo', 'banGo', 'banGo', 'banGo', 'banGo']
  const items = arrange(ids.map((t, i): Placed => ({ id: i + 1, t, x: 0, y: 0, r: 0, on: true })), CONFIG.shop.rooms[room]!.size, 1)
  const chairs = { gheGo: 40 }
  const menu = CUISINE_DISHES.chauA.slice(0, 8).map((d) => d.id)
  const seats = seating({ items, chairs }).tables
  const types = ['binhDan', 'sanhAn', 'khachVoi'] as const
  const tables: Table[] = seats.map((s, i) => ({ item: s.item, seats: s.seats, customer: i % 4 === 3 ? null : i + 1, dirty: false, claimed: false }))
  const customers: Customer[] = tables.flatMap((t, i) => (t.customer === null ? [] : [{ id: i + 1, type: types[i % 3]!, size: Math.min(t.seats, 1 + (i % 2)), look: i * 3 + 1, state: 'eat' as const, patience: 40, maxPatience: 45, table: i, dish: menu[i % menu.length]!, price: 30, food: 'none' as const, quality: 1, costMul: 1, t: 0, claimed: false, trip: { hunger: 50, budget: 60, income: 50, stops: 0, seen: [] } }]))
  const S = (id: number, role: Role, rarity: number): PublicStaff => ({ id, name: '', role, rarity, star: 3, level: 4, skills: [], look: id, mood: 85, task: role === 'chef' ? { kind: 'cook', target: id, table: 0, t: 0, dur: 9999 } : null, branchId: -1 })
  return { id: -1, owner: 0, lot: 2, name: 'Phố Ẩm Thực', zone: 'khuPho', kind: 'chauA', level: 9, reputation: 4, recognized: true, stars: 3, room, items, chairs, floor: 'sanXiMang', wall: 'tuongVoi', uniform: '', sign: '', facade: '', welcome: 'Kính chào quý khách!', menu, tables, customers, staff: [S(1, 'chef', 2), S(2, 'chef', 1), S(3, 'waiter', 1), S(4, 'cashier', 0), S(5, 'manager', 3)] }
}
