import { CONFIG, ZONE_NAMES } from '../config.ts'
import { DISH, type Scale } from '../data/dishes.ts'
import type { Branch, CustomerType, GameState, Lot, Project, ProjectType, Zone } from '../types.ts'
import { notify } from './events.ts'
import { gainXp } from './investor.ts'
import { rnd, rndInt, rndPick } from './rng.ts'

const N = CONFIG.land.size
const C = CONFIG.city
const P = CONFIG.projects
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Phố chia theo khối 4x2 lô; hai đại lộ cắt nhau giữa bản đồ */
export const isCorner = (x: number) => x % 4 === 0 || x % 4 === 3
export const onAvenue = (x: number, y: number) => x === N / 2 - 1 || x === N / 2 || y === N / 2 - 1 || y === N / 2

/** Số ngẫu nhiên cố định trong -1..1 theo mã ván */
export function noise(seed: number, a: number, b: number, k: number) {
  let h = (seed ^ (a * 374761393) ^ (b * 668265263) ^ (k * 2147483647)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return (((h ^ (h >>> 14)) >>> 0) / 2 ** 31) - 1
}
/** Mật độ và thu nhập gốc của một lô. Bốn góc bản đồ giống hệt nhau nên không ai được chỗ ngồi tốt hơn. */
export function baseMetrics(seed: number, x: number, y: number, zone: Zone): { density: number; income: number } {
  const Z = CONFIG.zones[zone]
  const fx = Math.min(x, N - 1 - x)
  const fy = Math.min(y, N - 1 - y)
  const street = 1 + (isCorner(x) ? C.cornerDensity : 0) + (onAvenue(x, y) ? C.avenueDensity : 0)
  return { density: Z.demand * street * (1 + C.densitySpread * noise(seed, fx, fy, 1)), income: clamp(Z.income + C.incomeSpread * noise(seed, fx, fy, 2), 5, 100) }
}

/** Dự án tác động mạnh nhất ở giữa, nhạt dần ra ngoài */
export const projectWeight = (p: Pick<Project, 'lot'>, x: number, y: number) => Math.max(0, 1 - (Math.abs((p.lot % N) - x) + Math.abs(Math.floor(p.lot / N) - y)) / (P.radius + 1))

const priceTarget = (l: Pick<Lot, 'zone' | 'density' | 'income'>) => (l.density / CONFIG.zones[l.zone].demand) ** C.priceDensityExp * (l.income / CONFIG.zones[l.zone].income) ** C.priceIncomeExp
/** Giá đất sẽ còn đi thêm bao nhiêu phần trăm khi đuổi kịp mật độ và thu nhập */
export const priceTrend = (l: Pick<Lot, 'zone' | 'density' | 'income' | 'priceMul'>) => priceTarget(l) / l.priceMul - 1

/** Tính lại mật độ và thu nhập theo các dự án; giá đất chỉ nhích dần theo */
export function updateCity(state: GameState, settle = false) {
  const list = state.projects.filter((p) => p.status === 'dangLam' || p.status === 'xong')
  for (const l of state.lots) {
    const m = baseMetrics(state.seed, l.x, l.y, l.zone)
    let mul = 1
    let add = 0
    for (const p of list) {
      const w = projectWeight(p, l.x, l.y)
      if (!w) continue
      const [d, i] = P.defs[p.type][p.status === 'xong' ? 'after' : 'during']
      mul *= 1 + d * w
      add += i * w
    }
    l.density = Math.round(m.density * clamp(mul, P.densityRange[0]!, P.densityRange[1]!) * 100) / 100
    l.income = Math.round(clamp(m.income + add, 5, 100))
    const t = priceTarget(l)
    l.priceMul = settle ? t : l.priceMul + (t - l.priceMul) * C.priceLag
  }
}

const where = (l: Lot) => `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
/** Gọi lúc sang ngày mới. Kết quả chỉ được bốc thăm đúng ngày khởi công, trước đó không ai biết. */
export function rollProjects(state: GameState) {
  const done: Project[] = []
  for (const p of state.projects) {
    const D = P.defs[p.type]
    const at = where(state.lots[p.lot]!)
    if (p.status === 'tin' && state.day >= p.startDay) {
      const ok = rnd(state) * 100 < p.chance
      p.status = ok ? 'dangLam' : 'huy'
      p.doneDay = state.day + D.days
      notify(state, null, ok ? `${D.name} ở ${at} khởi công, ${D.days} ngày nữa xong.` : `Dự án ${D.name.toLowerCase()} ở ${at} bị hủy.`, ok ? 'tot' : 'xau')
    } else if (p.status === 'dangLam' && state.day >= p.doneDay) {
      p.status = 'xong'
      done.push(p)
      notify(state, null, `${D.name} ở ${at} đã xong. ${D.desc}`, 'tot')
    }
  }
  state.projects = state.projects.filter((p) => p.status !== 'huy' || state.day - p.startDay < 2)
  if (state.day >= state.nextProject) {
    const last = state.projects[state.projects.length - 1]
    const type = rndPick(state, (Object.keys(P.defs) as ProjectType[]).filter((t) => t !== last?.type))
    // tránh chồng lên dự án còn đang chờ hoặc đang làm
    const busy = state.projects.filter((p) => p.status === 'tin' || p.status === 'dangLam')
    const pool = state.lots.filter((l) => P.defs[type].zones.includes(l.zone) && !busy.some((p) => projectWeight(p, l.x, l.y) > 0))
    const l = rndPick(state, pool)
    const p: Project = { id: state.nextId++, type, lot: l.id, announced: state.day, startDay: state.day + rndInt(state, P.noticeDays[0]!, P.noticeDays[1]!), doneDay: 0, chance: rndInt(state, P.chance[0]! / 5, P.chance[1]! / 5) * 5, status: 'tin' }
    p.doneDay = p.startDay + P.defs[type].days
    state.projects.push(p)
    state.nextProject = state.day + rndInt(state, P.gapDays[0]!, P.gapDays[1]!)
    notify(state, null, `Tin quy hoạch: ${P.defs[type].name.toLowerCase()} ở ${where(l)}, dự kiến ngày ${p.startDay}, khả năng thành ${p.chance}%.`)
  }
  updateCity(state)
  // ai giữ đất quanh dự án vừa xong mà giá đang lên thì khoản đầu tư đó có lãi
  for (const pr of done)
    for (const p of state.players)
      if (!p.bankrupt && state.lots.some((l) => l.owner === p.id && projectWeight(pr, l.x, l.y) > 0.2 && priceTrend(l) > 0.01)) gainXp(state, p, 'duAn')
}

// ---------- khẩu vị theo thu nhập ----------

const TYPES = Object.keys(CONFIG.customers.types) as CustomerType[]
/** Khách ở nơi thu nhập này thích món quy mô kia tới đâu */
export const taste = (scale: Scale, income: number) => (income / 50) ** C.taste[scale]
/** Mức giá khách ở đây thấy vừa phải, so với giá gợi ý của món */
export const fairPrice = (income: number) => (income / 50) ** C.fairPriceExp
/** Tỉ lệ từng loại khách của một lô; giàu hơn mặt bằng khu thì thêm khách sành ăn */
export function mixOf(l: Pick<Lot, 'zone' | 'income'>): number[] {
  const Z = CONFIG.zones[l.zone]
  const r = l.income / Z.income
  const m = Z.mix.map((x, i) => x * (TYPES[i] === 'sanhAn' ? r ** 1.5 : TYPES[i] === 'binhDan' ? 1 / r : 1))
  const sum = m.reduce((a, x) => a + x, 0)
  return m.map((x) => x / sum)
}
/** Thực đơn này hợp với loại khách và mức thu nhập đến đâu: 1 = bình thường */
export function menuFit(menu: string[], type: CustomerType, income: number): number {
  const like = CONFIG.customers.types[type].scale
  let a = 0
  let b = 0
  for (const id of menu) {
    const d = DISH[id]!
    // món càng hợp ý càng quyết định; thêm vài món lạ vào thực đơn không làm khách bỏ đi
    const x = like[d.scale] * taste(d.scale, income)
    a += d.appeal * x * x
    b += d.appeal * x
  }
  return b ? clamp(a / b / Math.max(like.binhDan, like.trungLuu, 1), C.fitRange[0]!, C.fitRange[1]!) : 0
}
/** Bình dân, trung lưu hay sang trọng: tính theo giá trung bình thực đơn */
export function tierOf(b: Pick<Branch, 'menu'>): 0 | 1 | 2 {
  const avg = b.menu.reduce((s, d) => s + DISH[d]!.price, 0) / Math.max(1, b.menu.length)
  return avg < 24 ? 0 : avg < 40 ? 1 : 2
}
/** Quy mô món nên bán ở mức thu nhập này */
export const goodScale = (income: number): Scale => (income < 45 ? 'binhDan' : income < 78 ? 'trungLuu' : 'sangTrong')
export const takeawayIncome = (l: Pick<Lot, 'density' | 'income'>) => C.takeaway.base + C.takeaway.perDensity * l.density * Math.sqrt(l.income / 60)

/** Giờ đông khách nhất của khu, tính theo đồng hồ trên phố */
export function peakHour(zone: Zone): [number, number] {
  const c = CONFIG.demand.curves[CONFIG.zones[zone].curve]
  const T = CONFIG.time
  const step = (T.closeHour - T.openHour) / (c.length - 1)
  const i = c.indexOf(Math.max(...c))
  const at = Math.round(T.openHour + i * step)
  return [at - 1, at + 1]
}
