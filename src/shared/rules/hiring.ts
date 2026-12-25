import { CONFIG, ROLE_NAMES } from '../config.ts'
import { DISH, isSnack } from '../data/dishes.ts'
import { SHARED_FX, SKILL, type FxKey } from '../data/skills.ts'
import type { Branch, Candidate, GameState, LostReason, Player, Role, Staff } from '../types.ts'
import { GUESTS, menuMargin } from './estimate.ts'
import { notify } from './events.ts'
import { available, wageBill } from './finance.ts'
import { staffCap, staffOf } from './land.ts'
import { stoveSpeeds } from './layout.ts'
import { rnd } from './rng.ts'
import { fairWageOf, rankName, staffSpeed } from './staff.ts'

const H = CONFIG.hiring
type Job = Exclude<Role, 'manager' | 'marketer'>
const JOBS: Job[] = ['chef', 'waiter', 'cleaner', 'cashier']
/** Khách bỏ về vì lý do nào thì thêm người ở khâu nào mới giúp được */
const BLAME: Record<Job, LostReason[]> = { chef: ['bep'], waiter: ['goiMon', 'bung'], cleaner: ['don'], cashier: ['thuNgan'] }
const WHY: Record<Job, string> = { chef: 'chờ món lâu', waiter: 'chờ ghi món, bưng món', cleaner: 'bàn chưa kịp dọn', cashier: 'chờ tính tiền' }
const low = (r: Role) => ROLE_NAMES[r].toLowerCase()

/** Số người cần cho một quán theo lượng khách hôm qua và tay nghề hiện có */
export function staffNeed(state: GameState, b: GameState['branches'][number]): Record<Role, number> {
  const seats = b.tables.reduce((a, t) => a + t.seats, 0)
  const q = Math.max(8, Math.min(b.tables.length * 6, b.yesterdayGroups * 1.1))
  const mine = staffOf(state, b.id)
  const avg = (r: Role) => {
    const l = mine.filter((x) => x.role === r)
    return l.length ? l.reduce((a, x) => a + staffSpeed(x), 0) / l.length : 1.1
  }
  const n = (sec: number, r: Role) => Math.ceil((q * sec) / (avg(r) * 120 * 0.78) - 0.15)
  const stoves = b.items.filter((i) => i.on && i.t.startsWith('bep')).length
  const total = q > 34 && seats > 24
  return { chef: Math.max(1, Math.min(stoves, n(9, 'chef'))), waiter: Math.max(1, n(5.6, 'waiter')), cleaner: q > 9 ? Math.max(1, n(4.9, 'cleaner')) : 0, cashier: q > 17 ? Math.max(1, n(2.6, 'cashier')) : 0, manager: total ? 1 : 0, marketer: 0 }
}

// ---------- chấm ứng viên ----------
/** Một skill đáng thêm bao nhiêu phần tốc độ ở quán này; skill chung mà đồng nghiệp đã có thì không tính */
function skillWorth(id: string, b: Branch, mates: Set<string>): number {
  const fx = SKILL[id]?.fx ?? {}
  if (mates.has(id) && Object.keys(fx).some((k) => SHARED_FX.includes(k as FxKey))) return 0
  const share = (kind: string) => b.menu.filter((d) => DISH[d]?.cook === kind).length / Math.max(1, b.menu.length)
  const part: Partial<Record<FxKey, number>> = { cookNuoc: share('nuoc'), cookNuong: share('nuong'), cookBot: share('bot') }
  let v = 0
  for (const [k, x] of Object.entries(fx) as [FxKey, number][]) v += x * (H.worth[k] ?? 0) * (part[k] ?? 1)
  return v
}
type Person = Pick<Staff, 'role' | 'rarity' | 'star' | 'level' | 'skills'>
/** Năng suất thật ở quán này: tốc độ cộng phần skill hợp việc */
export const usefulness = (s: Person, b: Branch, mates = new Set<string>()) => staffSpeed(s) * (1 + s.skills.reduce((a, k) => a + skillWorth(k, b, mates), 0))
/** Lợi mỗi ngày khi khâu này có thêm `add` năng suất: giữ được khách đang bỏ về, và phục vụ nhanh hơn thì bàn quay vòng nhanh hơn */
export const gainOf = (n: Pick<Need, 'power' | 'gone' | 'guests' | 'over' | 'margin'>, add: number) => {
  const more = n.guests * Math.min(H.maxShare, add / Math.max(0.5, n.power))
  return (Math.min(n.gone, more) * H.save + (n.over ? more * H.overShare : 0)) * n.margin
}
/** Lời thật sau khi trả lương; chính sách lương thấp thì coi trọng giá rẻ hơn */
export const netOf = (n: Parameters<typeof gainOf>[0], use: number, wage: number, policy: Player['wagePolicy']) => gainOf(n, use) - wage * H.wageCare[policy]

// ---------- nhìn lại mấy ngày gần nhất ----------
export interface Need {
  role: Job
  /** thiếu hẳn nghề này: tuyển ngay, không cân nhắc lời lỗ */
  must: boolean
  /** năng suất đang có, khách bỏ về vì khâu này, khách phục vụ được mỗi ngày, số bàn còn tiếp thêm được bao nhiêu khách, có quá tải không, lời mỗi khách */
  power: number
  gone: number
  guests: number
  room: number
  over: boolean
  margin: number
  why: string
}
/** Khâu nào đang nghẽn thật, theo khách bỏ về và mức bận của từng nghề */
export function findNeeds(state: GameState, b: Branch, days: number): { needs: Need[]; flow: Record<Job, Need>; note: string } {
  const staff = staffOf(state, b.id)
  const seen = b.recent.slice(-days)
  const base = staffNeed(state, b)
  const stoves = stoveSpeeds(b).length
  const margin = Math.max(1, menuMargin(b.menu, state.lots[b.lot]!) * b.priceMul)
  const n = Math.max(1, seen.length)
  const lost = (k: LostReason) => seen.reduce((a, d) => a + d.lost[k], 0) / n
  const guests = (seen.reduce((a, d) => a + d.groups, 0) / n) * GUESTS
  const room = Math.max(0, b.tables.length * H.turns * GUESTS - guests)
  const needs: Need[] = []
  const flow = {} as Record<Job, Need>
  const loadOf = (role: Job) => {
    const mine = staff.filter((s) => s.role === role)
    return mine.length ? mine.reduce((a, s) => a + s.load, 0) / mine.length : 1
  }
  // gỡ được khâu đang nghẽn thì khách đông lên, nên xem trước khâu nào sẽ quá tải theo
  const rush = seen.length && guests > 0 && JOBS.some((r) => loadOf(r) > H.busy) ? 1 + room / guests : 1
  let kitchen = ''
  let busiest = 0
  for (const role of JOBS) {
    const mine = staff.filter((s) => s.role === role)
    const load = loadOf(role)
    if (mine.length) busiest = Math.max(busiest, load)
    const over = load * rush > H.busy
    let gone = BLAME[role].reduce((a, k) => a + lost(k), 0)
    // bếp chậm thì khách ngồi chờ mà giữ bàn, người ngoài cửa hết bàn cũng một phần do bếp
    if (role === 'chef' && load > H.busy) gone += lost('ban') * 0.5
    const n: Need = (flow[role] = { role, must: false, power: mine.reduce((a, s) => a + staffSpeed(s), 0), gone, guests, room, over, margin, why: '' })
    if (!mine.length) {
      if (base[role] > 0) needs.push({ ...n, must: true, why: `quán chưa có ${low(role)}` })
      continue
    }
    // quán mới, chưa có ngày nào để xem: theo số người cần tối thiểu
    if (!seen.length) {
      if (mine.length < base[role]) needs.push({ ...n, must: true, why: `quán mới cần ${base[role]} ${low(role)}` })
      continue
    }
    if (!(over || (load > H.fair && gone > (guests + gone) * H.lostShare))) continue
    if (role === 'chef' && mine.length >= stoves) {
      kitchen = `Đầu bếp bận ${Math.round(load * 100)}% nhưng quán chỉ có ${stoves} bếp, mua thêm bếp thì thuê thêm người mới có ích.`
      continue
    }
    // thêm người mà ai cũng ngồi chơi thì thôi
    if ((load * rush * mine.length) / (mine.length + 1) < H.idle) continue
    const busy = `${low(role)} bận ${Math.round(load * 100)}%`
    needs.push({ ...n, why: gone >= 1 ? `mỗi ngày ${Math.round(gone)} khách bỏ về vì ${WHY[role]}, ${busy}` : load > H.busy ? `${busy} cả ngày` : `${busy}, quán đông thêm thì làm không kịp` })
  }
  // khâu nghẽn nhất trước
  const typical = (n: Need) => (n.must ? 1e6 - JOBS.indexOf(n.role) : gainOf(n, n.power * 0.5))
  needs.sort((x, y) => typical(y) - typical(x))
  const noSeat = lost('ban')
  const seat = !needs.length && !kitchen && noSeat > (guests + noSeat) * 0.08 && busiest < H.busy ? `Mỗi ngày ${Math.round(noSeat)} khách bỏ về vì hết bàn. Tuyển thêm người không giúp được, cần thêm bàn${isSnack(b.kind) ? '' : ' hoặc mở rộng quán'}.` : ''
  return { needs, flow, note: kitchen || seat }
}

// ---------- quản lý được giao việc ----------
/** Ghi một dòng vào sổ của quản lý; cùng một chuyện thì vài ngày mới nhắc lại */
function log(state: GameState, b: Branch, key: string, text: string) {
  const old = b.managerLog.find((x) => x.key === key)
  if (old && key !== 'moi' && state.day - old.day < H.repeatDays) return
  b.managerLog = [{ day: state.day, key, text }, ...b.managerLog.filter((x) => x.key !== key || key === 'moi')].slice(0, H.log)
}
/** Người đã được bỏ tiền nâng cấp hoặc cho đi học thì không bao giờ gợi ý thay */
const invested = (s: Staff) => s.invested > 0 || s.trainedDay > 0

/** Quản lý tìm khâu nghẽn, chọn người đáng tiền nhất, giữ quỹ lương và chỉnh lương theo chính sách; không bao giờ tự cho ai nghỉ */
export function delegatedWork(state: GameState) {
  for (const b of state.branches) {
    b.managerTip = null
    if (!b.delegated) continue
    const p = state.players[b.owner]!
    const staff = staffOf(state, b.id)
    const boss = staff.filter((s) => s.role === 'manager').sort((x, y) => y.rarity - x.rarity || y.level - x.level)[0]
    if (!boss) {
      b.delegated = false
      notify(state, p.id, `${b.name} không còn quản lý, bạn phải tự lo tuyển người.`, 'xau')
      continue
    }
    const mul = CONFIG.policy.wage[p.wagePolicy]
    for (const s of staff) s.wage = Math.round(fairWageOf(s) * mul)
    const wageOf = (c: Candidate) => Math.max(c.ask, Math.round(fairWageOf(c) * mul))
    // quản lý bậc cao chấm người ít sai hơn
    const noise = H.noise[boss.rarity]!
    const guess = () => Math.exp((rnd(state) * 2 - 1) * noise)
    const mates = new Set(staff.flatMap((s) => s.skills))
    const { needs, flow, note } = findNeeds(state, b, H.lookback)
    if (note) log(state, b, 'ngoai', note)
    let pending = state.offers.filter((o) => o.playerId === p.id && o.branchId === b.id).length
    const mine = (c: Candidate) => state.offers.some((o) => o.candidateId === c.id && o.playerId === p.id)
    const rate = (n: Need) => (c: Candidate) => {
      const use = usefulness(c, b, mates)
      const wage = wageOf(c)
      // thiếu hẳn nghề thì cần người làm được việc với giá phải chăng
      return { c, wage, v: n.must ? (use * guess()) / (wage / CONFIG.staff.baseWage[c.role]) ** (H.wageCare[p.wagePolicy] * 0.5) : netOf(n, use * guess(), wage, p.wagePolicy) }
    }
    let sent = 0
    for (const n of needs) {
      if (sent >= H.perDay) break
      if (staff.length + pending >= staffCap(b)) {
        log(state, b, 'cho', `Cần thêm ${low(n.role)} (${n.why}) nhưng quán đã đủ ${staffCap(b)} người.`)
        break
      }
      const all = state.market.filter((x) => x.role === n.role && !mine(x)).map(rate(n)).sort((x, y) => y.v - x.v)
      if (!all.length) {
        log(state, b, 'cho', `Cần thêm ${low(n.role)} (${n.why}) nhưng hôm nay chợ không có ai.`)
        continue
      }
      // khâu nghẽn đem lại nhiều hơn tiền lương thì mới đáng tuyển
      const fit = all.filter((x) => n.must || (x.v > 0 && n.room * n.margin * H.save > x.wage))
      if (!fit.length) {
        log(state, b, 'thoi', `Không tuyển thêm ${low(n.role)} dù ${n.why}: ${n.room * n.margin * H.save < all[0]!.wage ? 'bàn đã gần hết sức chứa' : 'khách giữ lại được không bù nổi tiền lương'}.`)
        continue
      }
      const offered = state.offers.filter((o) => o.playerId === p.id).reduce((a, o) => a + o.wage, 0)
      const fund = (wage: number) => (wageBill(p) + offered + wage) * (n.must ? 1 : H.fundDays)
      const pick = fit.find((x) => available(state, p) >= fund(x.wage))
      if (!pick) {
        log(state, b, 'quy', `Cần thêm ${low(n.role)} (${n.why}) nhưng phải để dành đủ ${H.fundDays} ngày lương nên chưa tuyển.`)
        break
      }
      const { c, wage } = pick
      const good = c.skills.filter((k) => skillWorth(k, b, mates) > 0.02).map((k) => SKILL[k]!.name.toLowerCase())
      pending++
      sent++
      state.offers.push({ candidateId: c.id, playerId: p.id, branchId: b.id, wage, at: state.clock })
      state.offerEnds[c.id] ??= CONFIG.staff.hireWindow
      for (const k of c.skills) mates.add(k)
      log(state, b, 'moi', `Mời ${c.name} (${low(c.role)} ${rankName(c)}, lương ${wage}) vì ${n.why}${good.length ? `; hợp quán nhờ ${good.join(', ')}` : ''}.`)
    }
    if (sent) continue
    // không thiếu người thì xem có ai ở chợ hơn hẳn người đang làm không; chỉ gợi ý, chủ quán quyết
    let best: { s: Staff; c: Candidate; wage: number; gain: number } | null = null
    for (const s of staff) {
      if (s.role === 'manager' || invested(s)) continue
      const others = new Set(staff.filter((x) => x !== s).flatMap((x) => x.skills))
      const now = usefulness(s, b, others)
      const n = flow[s.role as Job]
      for (const c of state.market) {
        if (c.role !== s.role || mine(c)) continue
        const use = usefulness(c, b, others) * guess()
        const wage = wageOf(c)
        const gain = (n.over || n.gone > 1 ? gainOf(n, Math.max(0, use - now)) : 0) - (wage - s.wage)
        if (use > now * H.replaceUse && gain > wage * H.replaceGain && gain > (best?.gain ?? 0) && available(state, p) >= wageBill(p) * H.fundDays) best = { s, c, wage, gain }
      }
    }
    if (best) {
      const up = Math.round((usefulness(best.c, b) / usefulness(best.s, b) - 1) * 100)
      b.managerTip = { day: state.day, staff: best.s.id, candidate: best.c.id, wage: best.wage, text: `${best.c.name} (${low(best.c.role)} ${rankName(best.c)}, lương ${best.wage}) làm được việc hơn ${best.s.name} (${rankName(best.s)}, lương ${best.s.wage}) khoảng ${up}%.` }
    }
  }
}
