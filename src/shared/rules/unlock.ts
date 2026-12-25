import { CONFIG } from '../config.ts'
import type { Branch, Feature, GameState, Player } from '../types.ts'
import { notify } from './events.ts'
import { paceRatio, type Timed } from './pace.ts'

/** Các phần của game mở dần theo cấp nhà hàng đầu tiên. Người và máy theo cùng một mốc. */
export const FEATURES = Object.keys(CONFIG.unlock) as Feature[]
export const FEATURE_INFO: Record<Feature, { name: string; desc: string }> = {
  cuaHang: { name: 'Cửa hàng và sắp xếp', desc: 'Mua bàn ghế, bếp, đồ trang trí rồi tự tay bày biện quán.' },
  banDo: { name: 'Bản đồ và mua đất', desc: 'Mua lô kề bên, xây bếp phụ, sân vườn, bãi xe hoặc quầy mang đi.' },
  nangSao: { name: 'Nâng sao và đập thẻ', desc: 'Đưa nhân viên lên bậc cao hơn: nhanh hơn, nấu ngon hơn, thêm ô skill.' },
  moRong: { name: 'Mở thêm quán và ngân hàng', desc: 'Xây nhà hàng thứ hai, quán món phụ, và vay vốn khi cần.' },
  tiepThi: { name: 'Nhân viên tiếp thị', desc: 'Tuyển người tiếp thị cho cả chuỗi: mời nhà phê bình, quảng bá, chăm danh tiếng.' },
  khuDacBiet: { name: 'Khu đặc biệt và mua lại quán', desc: 'Đấu giá đất trung tâm, khu hành chính, khu nhà giàu; đề nghị mua lại quán của nhà đầu tư nhỏ.' },
  thauTom: { name: 'Thâu tóm', desc: 'Trả gấp đôi giá trị để lấy lô của đối thủ cũng đã mở phần này. Họ cũng làm vậy được với bạn.' },
}
/** Cấp cần có, co giãn theo độ dài ván: ván ngắn thì mốc thấp hơn để không mất nửa ván mới mở hết */
export function unlockLevel(s: Timed & Pick<GameState, 'openAll'>, f: Feature): number {
  if (s.openAll) return 0
  const r = Math.min(1, paceRatio(s))
  return Math.max(2, Math.round(1 + (CONFIG.unlock[f] - 1) * r ** CONFIG.unlockPace))
}
export const unlocked = (s: Timed & Pick<GameState, 'openAll'>, p: Pick<Player, 'best'>, f: Feature) => p.best >= unlockLevel(s, f)
/** Lý do chưa dùng được phần này, null nếu đã mở */
export const featureLock = (s: Timed & Pick<GameState, 'openAll'>, p: Pick<Player, 'best'>, f: Feature): string | null =>
  unlocked(s, p, f) ? null : `${FEATURE_INFO[f].name} mở khi nhà hàng đầu tiên đạt cấp ${unlockLevel(s, f)}.`

/** Gọi khi một quán lên cấp: nhà hàng đầu tiên lên cấp thì mở thêm tính năng và bắt đầu trả lương */
export function noteLevel(state: GameState, p: Player, b: Pick<Branch, 'id' | 'level'>) {
  if (b.id !== p.firstBranch || b.level <= p.best) return
  const old = p.best
  p.best = b.level
  if (!p.isAI) for (const f of FEATURES) {
    const at = unlockLevel(state, f)
    if (at > old && at <= p.best) notify(state, p.id, `Đã mở: ${FEATURE_INFO[f].name}. ${FEATURE_INFO[f].desc}`, 'tot')
  }
  if (p.best >= CONFIG.start.wageFreeLevel && p.wageStart > state.day + 1) {
    p.wageStart = state.day + 1
    warnWages(state, p)
  }
}
export function warnWages(state: GameState, p: Player) {
  if (!p.isAI) notify(state, p.id, `Từ ngày ${p.wageStart} bạn bắt đầu trả lương nhân viên mỗi tối. Hôm nay vẫn được miễn.`)
}
/** Hôm nay có phải trả lương không */
export const paysWages = (state: Pick<GameState, 'day'>, p: Pick<Player, 'wageStart'>) => state.day >= p.wageStart
