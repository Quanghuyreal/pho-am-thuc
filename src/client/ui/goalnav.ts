import type { ShopGroup } from '../../shared/data/shop.ts'
import type { Role } from '../../shared/types.ts'
import type { ClientView } from '../../shared/view.ts'
import type { PanelId } from '../state.ts'

/** Chỗ mở ra khi bấm thẻ mục tiêu */
export interface GoalPlace {
  panel: PanelId
  store?: ShopGroup | 'sao'
  staff?: { tab: 'doi' | 'cho'; role: Role | 'all' }
  menu?: 'ban' | 'mon'
  /** quán cần chọn trước khi mở bảng; null = giữ quán đang chọn */
  branch: number | null
}
const HIRE: Record<string, Role> = { dauBep: 'chef', phucVu: 'waiter', donBan: 'cleaner', thuNgan: 'cashier', tiepThi: 'marketer' }

/** Chọn nơi mở theo loại mục tiêu, không dò câu chữ: câu chữ có tên quán, mà tên quán thì người chơi đặt gì cũng được */
export function goalPlace(v: ClientView): GoalPlace | null {
  const g = v.me.goalNow
  if (!g) return null
  const has = (id: number) => v.branches.some((b) => b.id === id)
  const arg = has(g.arg) ? g.arg : null
  const first = has(v.me.firstBranch) ? v.me.firstBranch : null
  const shop = (store: GoalPlace['store'], branch: number | null): GoalPlace => (v.me.locks.cuaHang ? { panel: 'quan', branch } : { panel: 'cuahang', store, branch })
  if (HIRE[g.kind]) return { panel: 'nhansu', staff: { tab: 'cho', role: HIRE[g.kind]! }, branch: arg }
  switch (g.kind) {
    case 'ban':
    case 'bep':
      return shop(g.kind, arg)
    case 'saoBep':
      return shop('sao', first)
    case 'phong':
      return { panel: 'quan', branch: arg }
    case 'cap':
    case 'congNhan':
      return { panel: 'quan', branch: first }
    case 'sao':
      return { panel: 'nhansu', staff: { tab: 'doi', role: 'all' }, branch: null }
    case 'mon':
      return { panel: 'thucdon', menu: 'mon', branch: null }
    case 'lo':
    case 'quan':
      return { panel: 'bando', branch: null }
    default:
      return { panel: 'quan', branch: null }
  }
}
