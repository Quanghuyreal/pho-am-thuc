import { CONFIG } from '../config.ts'
import type { GameState, Player, XpSource } from '../types.ts'
import { notify } from './events.ts'
import { paceRatio, type Timed } from './pace.ts'

const V = CONFIG.investor
export const XP_NAMES: Record<XpSource, string> = {
  khach: 'Khách đã phục vụ', haiLong: 'Khách hài lòng', moQuan: 'Quán đã mở', capQuan: 'Cấp nhà hàng', saoQuan: 'Sao Bếp Vàng', nhanVien: 'Nhân viên lên bậc', mon: 'Món học được', duAn: 'Dự án đầu tư có lãi', thanhTuu: 'Thành tựu',
}
export const noXp = (): Record<XpSource, number> => ({ khach: 0, haiLong: 0, moQuan: 0, capQuan: 0, saoQuan: 0, nhanVien: 0, mon: 0, duAn: 0, thanhTuu: 0 })
export const rankNeed = (rank: number) => Math.round(V.needBase * V.needGrow ** (rank - 1))
/** Ván dài thì việc gì cũng nhiều hơn, nên mỗi việc được ít điểm hơn */
export const xpPace = (s: Timed) => paceRatio(s) ** (paceRatio(s) > 1 ? V.paceExpLong : V.paceExp)
export const gemsFor = (rank: number) => (rank % V.bigEvery === 0 ? V.gemsBig : V.gems)
export const titleOf = (rank: number) => V.titles.filter(([r]) => rank >= r).pop()![1]
/** Khung tên theo mốc cấp: 0..6 */
export const frameTier = (rank: number) => V.titles.filter(([r]) => rank >= r).length - 1

/** Cộng điểm nhà đầu tư. Cấp chỉ đổi danh hiệu và tặng kim cương, không ảnh hưởng tới sức mạnh. */
export function gainXp(state: GameState, p: Player, from: XpSource, n = 1) {
  if (p.small !== null || p.rank >= V.maxRank || n <= 0) return
  const v = n * V.xp[from] * xpPace(state)
  p.xp += v
  p.xpFrom[from] += v
  while (p.rank < V.maxRank && p.xp >= rankNeed(p.rank)) {
    p.xp -= rankNeed(p.rank)
    p.rank++
    const g = gemsFor(p.rank)
    p.gems += g
    const title = V.titles.find(([r]) => r === p.rank)
    if (!p.isAI) notify(state, p.id, `Lên cấp nhà đầu tư ${p.rank}, nhận ${g} kim cương.${title ? ` Danh hiệu mới: ${title[1]}.` : ''}`, 'tot')
  }
  if (p.rank >= V.maxRank) p.xp = 0
}
