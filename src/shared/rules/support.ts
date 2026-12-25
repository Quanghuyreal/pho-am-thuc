import { CONFIG } from '../config.ts'
import { pct, xu } from '../format.ts'
import type { GameState, Player } from '../types.ts'
import { notify } from './events.ts'
import { totalAssets } from './finance.ts'
import { costMul, roundCost } from './pace.ts'
import { featureLock } from './unlock.ts'

const S = CONFIG.support
type Clock = Pick<GameState, 'totalDays' | 'paceDays' | 'day'>

/** Chỉ ván dài hơn chuẩn; tính theo độ dài chọn lúc đầu nên gia hạn ván ngắn không làm luật này xuất hiện giữa chừng */
export const supportOn = (s: Clock) => S.on && s.totalDays > 0 && s.paceDays > S.overDays
const step = (s: Clock) => Math.max(1, Math.round(s.paceDays * S.every))
const first = (s: Clock) => Math.round(s.paceDays * S.from) + 1
const isCheckDay = (s: Clock) => s.day >= first(s) && (s.day - first(s)) % step(s) === 0
/** Ngày xét lại kế tiếp, sau hôm nay */
export const nextCheck = (s: Clock) => (s.day < first(s) ? first(s) : s.day + step(s) - ((s.day - first(s)) % step(s)))

/** Mức lãi tối đa của người đang được giúp, chắc chắn tới trước ngày xét lại */
export interface LoanHelp { rate: number; until: number }
export const loanHelp = (state: GameState, player: number): LoanHelp | null => (state.support?.player === player ? { rate: S.loanRate, until: nextCheck(state) } : null)

/** Tổng nợ vay ưu đãi tối đa của người này, tính theo tài sản lúc xét */
export const aidLimit = (state: GameState, p: Player) => roundCost(Math.max(S.aidShare * totalAssets(state, p), S.aidShops * CONFIG.buildings.branch.cost * costMul(state)))
export const aidDebt = (p: Pick<Player, 'loans'>) => p.loans.reduce((s, l) => s + (l.aid ? l.principal : 0), 0)
/** Còn vay ưu đãi thêm được bao nhiêu; ngoài đợt thì bằng 0 */
export const aidLeft = (state: GameState, p: Player) => (state.support?.player === p.id ? Math.max(0, state.support.limit - aidDebt(p)) : 0)

/** Đối thủ chính đứng chót và tài sản so với trung bình những người còn lại */
export function lastPlace(state: GameState): { player: number; ratio: number } | null {
  const list = state.players.filter((p) => p.small === null && !p.bankrupt).map((p) => ({ player: p.id, assets: totalAssets(state, p) }))
  if (list.length < 2) return null
  list.sort((a, b) => a.assets - b.assets)
  const rest = list.slice(1)
  const avg = rest.reduce((a, x) => a + x.assets, 0) / rest.length
  // có người bằng tài sản thì chưa ai là chót hẳn
  if (avg <= 0 || list[0]!.assets === rest[0]!.assets) return null
  return { player: list[0]!.player, ratio: list[0]!.assets / avg }
}

function stop(state: GameState) {
  const p = state.players[state.support!.player]!
  state.support = null
  if (!p.bankrupt) notify(state, p.id, 'Quán xá của bạn đã vững hơn nhiều, đợt Bà con ủng hộ khép lại, khoản vay nếu có thì từ nay tính lãi như thường. Cảm ơn bà con nhé!', 'tot')
}

/** Gọi đầu mỗi ngày: tới hẹn thì xem ai cần giúp, ai đã tự đứng vững */
export function checkSupport(state: GameState) {
  if (!supportOn(state)) {
    state.support = null
    return
  }
  if (state.support && state.players[state.support.player]!.bankrupt) state.support = null
  if (!isCheckDay(state)) return
  const last = lastPlace(state)
  if (state.support && (!last || last.player !== state.support.player || last.ratio >= S.offFrom)) stop(state)
  // còn được giúp tiếp thì hạn mức tính lại; hạn mức giảm cũng không đòi lại phần đã vay
  if (state.support) state.support.limit = aidLimit(state, state.players[state.support.player]!)
  if (!state.support && last && last.ratio < S.onBelow) {
    const p = state.players[last.player]!
    state.support = { player: last.player, since: state.day, limit: aidLimit(state, p) }
    const lock = featureLock(state, p, 'moRong')
    notify(state, last.player, `Bà con ủng hộ! Cả phố rủ nhau ghé quán bạn: mọi quán thu hút khách hơn ${pct(S.demand)}, ngân hàng ${S.loanRate ? `chỉ tính lãi ${pct(S.loanRate)} mỗi tháng` : 'miễn lãi mọi khoản vay'} và cho vay ưu đãi tới ${xu(state.support.limit)}${lock ? ` khi Ngân hàng mở. ${lock}` : ', không cần thế chấp.'} Cố lên nhé!`, 'tot')
  }
}
