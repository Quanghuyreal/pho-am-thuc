import type { Customer, Role, Table } from '../shared/types.ts'
import type { BranchView, PublicStaff } from '../shared/view.ts'

/** Quán mẫu đứng yên làm nền cho màn hình chính */
export function demoBranch(): BranchView {
  const tables: Table[] = Array.from({ length: 9 }, (_, i) => ({ large: i > 5, customer: i % 4 === 3 ? null : i + 1, dirty: false, claimed: false }))
  const types = ['binhDan', 'sanhAn', 'khachVoi'] as const
  const customers: Customer[] = tables.flatMap((t, i) =>
    t.customer === null ? [] : [{ id: i + 1, type: t.large ? ('giaDinh' as const) : types[i % 3]!, size: t.large ? 4 : 1 + (i % 2), look: i * 3 + 1, state: 'eat' as const, patience: 40, maxPatience: 45, table: i, dish: ['pho', 'banhmi', 'goicuon', 'cafe'][i % 4]!, price: 30, food: 'none' as const, quality: 1, costMul: 1, t: 0, claimed: false }],
  )
  const S = (id: number, role: Role, star: number): PublicStaff => ({ id, name: '', role, star, level: 4, skill: null, look: id, mood: 85, task: role === 'chef' ? { kind: 'cook', target: id, table: 0, t: 0, dur: 9999 } : null, branchId: -1 })
  return { id: -1, owner: 0, lot: 2, name: 'Phố Ẩm Thực', zone: 'khuPho', tier: 3, equip: { kitchen: 3, tables: 3, decor: 4 }, stations: 4, tables, customers, staff: [S(1, 'chef', 4), S(2, 'chef', 3), S(3, 'waiter', 3), S(4, 'cashier', 2), S(5, 'manager', 5)] }
}
