import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { DISH } from '../src/shared/data/dishes.ts'
import { keepsakeId, REGULARS } from '../src/shared/data/regulars.ts'
import { ITEM, SHOP } from '../src/shared/data/shop.ts'
import { SMALL_INVESTORS } from '../src/shared/data/small.ts'
import { applyAction, makeBranch } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { askPrice } from '../src/shared/rules/buyout.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { ranking, settleDay, smallBoard, totalAssets, wageBill } from '../src/shared/rules/finance.ts'
import { goalView } from '../src/shared/rules/goals.ts'
import { gainXp, gemsFor, rankNeed } from '../src/shared/rules/investor.ts'
import { branchesOf, isAdjacent, isSpecial, lotId, lotValue, neighbors, staffOf } from '../src/shared/rules/land.ts'
import { layoutProblem, roomSize } from '../src/shared/rules/layout.ts'
import { costMul } from '../src/shared/rules/pace.ts'
import { giveLot, lotsToWin } from '../src/shared/rules/ownership.ts'
import { FAVORITE, regularPaid } from '../src/shared/rules/regulars.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import { defendFee, whyNoTakeover } from '../src/shared/rules/takeover.ts'
import { FEATURES, noteLevel, unlocked, unlockLevel } from '../src/shared/rules/unlock.ts'
import type { GameState } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, own, seconds, toClosed, toDay, until } from './helpers.ts'

const make = (n: number, small: number, seed = 5, openAll = true, hours = 3) =>
  createGame({ hours, seed, small, openAll, players: Array.from({ length: n }, (_, i) => ({ name: `N${i + 1}`, isAI: false })) })
const dist = (s: GameState, a: number, b: number) => Math.abs(s.lots[a]!.x - s.lots[b]!.x) + Math.abs(s.lots[a]!.y - s.lots[b]!.y)
const homes = (s: GameState) => s.players.map((p) => s.branches.find((b) => b.owner === p.id)!.lot)

/** Đối thủ chính 0 đứng cạnh quán của nhà đầu tư nhỏ đầu tiên */
function nextToSmall(n = 2) {
  const s = make(n, 2)
  forceClosed(s)
  const q = s.players.find((p) => p.small)!
  const l = s.lots[branchesOf(s, q.id)[0]!.lot]!
  const near = neighbors(l.id).filter((x) => s.lots[x]!.owner === null)
  own(s, 0, near[0]!)
  if (n > 1) own(s, 1, near[1]!)
  for (const p of s.players) p.cash = 90000
  return { s, q, l }
}

describe('tạo ván với mọi số người', () => {
  for (let n = 2; n <= 6; n++)
    it(`${n} đối thủ chính`, () => {
      for (const small of [0, 3, 6, 8]) {
        const s = make(n, small, n * 10 + small)
        const want = Math.min(small, CONFIG.start.maxTotal - n)
        expect(s.mains).toBe(n)
        expect(s.players.filter((p) => p.small).length).toBe(want)
        expect(s.players.length).toBeLessThanOrEqual(12)
        expect(new Set(homes(s)).size).toBe(n + want)
        // nhà đầu tư nhỏ không chiếm các lô kề nhà đối thủ chính
        const h = homes(s)
        for (let i = 0; i < n; i++) for (let k = n; k < h.length; k++) expect(dist(s, h[i]!, h[k]!)).toBeGreaterThanOrEqual(CONFIG.small.startDistance - 1)
        // cùng vốn, cùng số nhân viên
        for (const p of s.players) expect([p.cash, p.staff.length]).toEqual([CONFIG.start.cash, 2])
      }
    })
  it('vị trí bắt đầu tương đương: cùng khu, cách láng giềng gần bằng nhau, đường vào trung tâm không lệch nhiều', () => {
    for (let n = 2; n <= 6; n++) {
      const s = make(n, 0)
      const h = homes(s)
      const near = h.map((a, i) => Math.min(...h.filter((_, k) => k !== i).map((b) => dist(s, a, b))))
      const mid = h.map((a) => Math.min(...s.lots.filter((l) => l.zone === 'trungTam').map((l) => dist(s, a, l.id))))
      expect(new Set(h.map((x) => s.lots[x]!.zone)).size).toBe(1)
      expect(Math.max(...near) - Math.min(...near), `${n} người`).toBeLessThanOrEqual(2)
      expect(Math.max(...mid) - Math.min(...mid), `${n} người`).toBeLessThanOrEqual(4)
      for (const x of h) expect(neighbors(x).filter((k) => !isSpecial(s.lots[k]!.zone)).length).toBeGreaterThanOrEqual(3)
    }
  })
  it('từ chối 7 đối thủ chính', () => expect(() => make(7, 0)).toThrow('1 đến 6'))
  it('nhân vật nhà đầu tư nhỏ không trùng nhau, có lời giới thiệu', () => {
    const s = make(4, 8)
    const ids = s.players.filter((p) => p.small).map((p) => p.small)
    expect(new Set(ids).size).toBe(8)
    for (const x of SMALL_INVESTORS) expect(x.intro.length).toBeGreaterThan(10)
  })
})

describe('nhà đầu tư nhỏ', () => {
  it('không tính vào xếp hạng và người thắng, có bảng riêng', () => {
    const s = make(2, 3)
    s.players[3]!.cash = 1e7
    expect(ranking(s).map((r) => r.player).sort()).toEqual([0, 1])
    expect(smallBoard(s)[0]!.player).toBe(3)
  })
  it('tối đa 3 quán, không thâu tóm, không vào đấu giá khu đặc biệt', () => {
    const { s, q } = nextToSmall()
    for (const [k, x] of s.lots.filter((l) => l.owner === null && !isSpecial(l.zone)).slice(0, 3).entries()) {
      own(s, q.id, x.id)
      const r = applyAction(s, q.id, { type: 'build', lot: x.id, building: 'snack', shop: 'che' })
      expect(r.ok, r.msg).toBe(k < 2)
      dropCache(s)
    }
    expect(whyNoTakeover(s, q, s.lots.find((l) => l.owner === 0)!)).toMatch('không đi thâu tóm')
    toDay(s, CONFIG.auction.everyDays + 1)
    for (const a of s.auctions.filter((x) => x.source === 'special')) for (const p of a.participants) expect(s.players[p]!.small).toBe(null)
  })
  it('không thâu tóm được quán của họ, phải hỏi mua', () => {
    const { s, l } = nextToSmall()
    l.start = false
    expect(whyNoTakeover(s, s.players[0]!, l)).toMatch('mua lại quán')
  })
  it('đang lãi đòi 130-180%, khó khăn khoảng 90%', () => {
    const { s, q, l } = nextToSmall()
    const v = lotValue(s, l)
    const report = (profit: number) => ({ profit }) as any
    q.reports = [report(1), report(1)]
    expect(askPrice(s, l) / v).toBeCloseTo(1.3, 1)
    q.reports = [report(9000), report(9000)]
    expect(askPrice(s, l) / v).toBeCloseTo(1.8, 1)
    q.reports = [report(-50), report(-50)]
    expect(askPrice(s, l) / v).toBeCloseTo(0.9, 1)
  })
})

describe('mua lại quán', () => {
  it('phải kề đất, đủ giá; xong thì giữ cấp, đồ đạc và nhân viên; mỗi 5 ngày một quán', () => {
    const { s, q, l } = nextToSmall(1)
    const b = branchesOf(s, q.id)[0]!
    b.level = 7
    const items = b.items.length
    const team = staffOf(s, b.id).map((x) => x.id)
    const far = s.lots.find((x) => x.owner !== null && x.owner !== 0 && x.owner !== q.id)!
    expect(isAdjacent(s, 0, far.id)).toBe(false)
    expect(applyAction(s, 0, { type: 'buyout', lot: far.id, price: 50000 }).msg).toMatch('kề')
    const ask = askPrice(s, l)
    expect(applyAction(s, 0, { type: 'buyout', lot: l.id, price: Math.round(ask * 0.5) }).ok).toBe(false)
    const cash = s.players[0]!.cash
    const sold = q.cash
    expect(applyAction(s, 0, { type: 'buyout', lot: l.id, price: ask }).ok).toBe(true)
    seconds(s, CONFIG.small.window + 1)
    expect(l.owner).toBe(0)
    expect(cash - s.players[0]!.cash).toBeGreaterThanOrEqual(ask)
    expect(q.cash).toBeGreaterThanOrEqual(sold + ask)
    expect([b.owner, b.level, b.items.length]).toEqual([0, 7, items])
    expect(staffOf(s, b.id).map((x) => x.id)).toEqual(team)
    expect(s.players[0]!.staff.length).toBe(4)
    // bán hết quán thì rời ván
    expect(q.bankrupt).toBe(true)
    expect(s.status).toBe('playing')
    const q2 = s.players.find((p) => p.small && !p.bankrupt)!
    const l2 = s.lots[branchesOf(s, q2.id)[0]!.lot]!
    own(s, 0, neighbors(l2.id).find((x) => s.lots[x]!.owner === null)!)
    expect(applyAction(s, 0, { type: 'buyout', lot: l2.id, price: 80000 }).msg).toMatch('ngày nữa')
  })
  it('hai người cùng muốn mua thì đấu giá giữa hai người đó', () => {
    const { s, l } = nextToSmall(2)
    const ask = askPrice(s, l)
    expect(applyAction(s, 0, { type: 'buyout', lot: l.id, price: ask }).ok).toBe(true)
    expect(applyAction(s, 1, { type: 'buyout', lot: l.id, price: ask + 100 }).ok).toBe(true)
    seconds(s, CONFIG.small.window + 0.5)
    const a = s.auctions.find((x) => x.lot === l.id)!
    expect(a).toMatchObject({ source: 'buyout', participants: [1, 0], leader: 1, price: ask + 100 })
    expect(applyAction(s, 0, { type: 'bid', auction: a.id, amount: a.price + 2000 }).ok).toBe(true)
    until(s, () => !s.auctions.includes(a))
    expect(l.owner).toBe(0)
    expect(s.players[0]!.lastBuyout).toBe(s.day)
  })
  it('chỗ trống của người đã rời đi có người mới sau 10 ngày, trừ giai đoạn cuối', () => {
    const { s, q, l } = nextToSmall(1)
    applyAction(s, 0, { type: 'buyout', lot: l.id, price: askPrice(s, l) })
    seconds(s, CONFIG.small.window + 1)
    const left = q.left
    toDay(s, left + CONFIG.small.respawnDays - 1)
    expect(s.players[q.id]!.bankrupt).toBe(true)
    toDay(s, left + CONFIG.small.respawnDays + 1)
    expect(s.players[q.id]!.bankrupt).toBe(false)
    expect(s.players[q.id]!.small).not.toBe(q.small)
  })
})

describe('bảo vệ người bị vây', () => {
  const raid = () => {
    const s = game(3, 3, 1)
    forceClosed(s)
    for (const p of s.players) p.cash = 90000
    const mid = s.lots.find((l) => l.owner === null && !isSpecial(l.zone) && neighbors(l.id).every((x) => s.lots[x]!.owner === null && !isSpecial(s.lots[x]!.zone)) && neighbors(l.id).length === 4)!
    const [a, b, c] = neighbors(mid.id)
    own(s, 1, mid.id)
    own(s, 1, c!)
    own(s, 0, a!)
    own(s, 2, b!)
    return { s, mid }
  }
  it('mỗi chủ đất nhận tối đa một đề nghị mỗi 3 ngày, tính chung mọi đối thủ', () => {
    const { s, mid } = raid()
    expect(applyAction(s, 0, { type: 'takeover', lot: mid.id }).ok).toBe(true)
    applyAction(s, 1, { type: 'defend', takeover: s.takeovers[0]!.id, keep: true })
    s.lots[mid.id]!.protectedUntil = 0
    expect(applyAction(s, 2, { type: 'takeover', lot: mid.id }).msg).toMatch('vừa nhận một đề nghị khác')
    s.day += CONFIG.takeover.targetDays
    expect(applyAction(s, 2, { type: 'takeover', lot: mid.id }).ok).toBe(true)
  })
  it('vừa trả phí giữ đất trong 10 ngày thì lần sau chỉ trả một nửa', () => {
    const { s } = raid()
    const t = { price: 1000, defender: 1 }
    expect(defendFee(s, t)).toBe(300)
    s.players[1]!.lastDefend = s.day
    expect(defendFee(s, t)).toBe(150)
    s.day += CONFIG.takeover.defendRepeatDays + 1
    expect(defendFee(s, t)).toBe(300)
  })
  it('ngưỡng thắng bằng đất theo số đối thủ chính', () => {
    const need = (n: number) => lotsToWin(make(n, 6)) / 256
    expect([need(2), need(4)]).toEqual([0.5, 0.5])
    expect(need(5)).toBeCloseTo(0.4, 1)
    expect(need(6)).toBeCloseTo(0.35, 1)
    const s = make(6, 0)
    const free = s.lots.filter((l) => l.owner === null)
    for (const l of free.slice(0, lotsToWin(s) - 2)) own(s, 0, l.id)
    giveLot(s, free[lotsToWin(s) - 2]!, 0)
    seconds(s, 1)
    expect(s).toMatchObject({ status: 'ended', winner: 0 })
  })
})

describe('cấp nhà đầu tư và kim cương', () => {
  it('đủ điểm thì lên cấp, tặng 2 kim cương, cấp chia hết cho 5 tặng 5; dừng ở cấp 30', () => {
    const s = game(1)
    const p = s.players[0]!
    let want = 0
    for (let r = 2; r <= 30; r++) want += gemsFor(r)
    expect([gemsFor(4), gemsFor(5)]).toEqual([2, 5])
    gainXp(s, p, 'thanhTuu', rankNeed(1) + 0.01)
    expect(p.rank).toBe(2)
    expect(p.gems).toBe(2)
    gainXp(s, p, 'thanhTuu', 1e7)
    expect(p.rank).toBe(30)
    expect(p.gems).toBe(want)
    gainXp(s, p, 'thanhTuu', 1e7)
    expect(p.gems).toBe(want)
  })
  it('có thêm ít nhất 25 món làm đẹp giá 2-30, mua và dùng được', () => {
    const list = SHOP.filter((x) => ['dongPhuc', 'bienHieu', 'matTien', 'hieuUng', 'khungTen'].includes(x.group))
    expect(list.length).toBeGreaterThanOrEqual(25)
    for (const x of list) expect(x.gem! >= 2 && x.gem! <= 30, x.id).toBe(true)
    const s = game(1)
    const p = s.players[0]!
    p.gems = 999
    const b = s.branches[0]!
    b.level = 20
    for (const x of list) {
      const before = [p.cash, Math.round(totalAssets(s, p)), Math.round(lotValue(s, s.lots[b.lot]!))]
      expect(applyAction(s, 0, { type: 'buyStyle', item: x.id }).ok, x.id).toBe(true)
      const r = x.group === 'hieuUng' ? applyAction(s, 0, { type: 'wear', slot: 'cardFx', item: x.id }) : x.group === 'khungTen' ? applyAction(s, 0, { type: 'wear', slot: 'frame', item: x.id }) : applyAction(s, 0, { type: 'setStyle', branch: b.id, item: x.id })
      expect(r.ok, x.id).toBe(true)
      expect([p.cash, Math.round(totalAssets(s, p)), Math.round(lotValue(s, s.lots[b.lot]!))]).toEqual(before)
    }
  })
  it('không đường nào đổi kim cương ra xu', () => {
    const s = game(1)
    const p = s.players[0]!
    p.gems = 9999
    const b = s.branches[0]!
    b.level = 20
    b.room = 4
    const before = () => [p.cash, Math.round(totalAssets(s, p)), Math.round(lotValue(s, s.lots[b.lot]!)), Math.round(viewFor(s, 0).me.bank.unsecuredLeft)]
    const start = before()
    for (const x of SHOP.filter((i) => i.gem && (i.group === 'san' || i.group === 'tuong'))) {
      expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: x.id }).ok, x.id).toBe(true)
      expect(before(), x.id).toEqual(start)
      const it = b.items.find((i) => i.t === x.id)!
      applyAction(s, 0, { type: 'sellItem', branch: b.id, id: it.id })
      expect(before(), x.id).toEqual(start)
    }
  })
})

describe('mở tính năng dần', () => {
  it('chưa đủ cấp thì bị chặn với lý do rõ, đủ cấp thì mở; ván 3 giờ theo mốc 2-3-4-5-5-6-8', () => {
    const s = make(2, 0, 5, false)
    expect(FEATURES.map((f) => unlockLevel(s, f))).toEqual([2, 3, 4, 5, 5, 6, 8])
    forceClosed(s)
    s.players[0]!.cash = 90000
    const b = s.branches[0]!
    expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'banVuong' }).msg).toMatch('cấp 2')
    expect(applyAction(s, 0, { type: 'buyLot', lot: neighbors(b.lot)[0]! }).msg).toMatch('cấp 3')
    expect(applyAction(s, 0, { type: 'borrow', amount: 500, lots: [] }).msg).toMatch('cấp 5')
    b.level = 8
    noteLevel(s, s.players[0]!, b)
    expect(FEATURES.every((f) => unlocked(s, s.players[0]!, f))).toBe(true)
    expect(applyAction(s, 0, { type: 'buyItem', branch: b.id, item: 'banVuong' }).ok).toBe(true)
    // đối thủ chưa mở thì chưa bị thâu tóm
    const l = s.lots.find((x) => x.owner === null)!
    own(s, 1, l.id)
    expect(whyNoTakeover(s, s.players[0]!, l)).toMatch('chưa mở')
  })
  it('mở hết từ đầu', () => {
    const s = make(2, 0)
    expect(FEATURES.every((f) => unlocked(s, s.players[1]!, f))).toBe(true)
    expect(Object.keys(viewFor(s, 0).me.locks)).toEqual([])
  })
  it('ván 1 giờ: máy mở hết trong khoảng một phần tư đầu', () => {
    const s = createGame({ hours: 1, seed: 3, players: [0, 1].map((i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho' })) })
    while (s.day <= 7) {
      tick(s)
      aiTick(s)
    }
    expect(s.players.some((p) => FEATURES.every((f) => unlocked(s, p, f)))).toBe(true)
  })
})

describe('nương tay lúc đầu', () => {
  it('khách đầu tiên trả tiền trong 20 giây', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = make(2, 6, seed, false)
      seconds(s, 20)
      expect(s.players[0]!.served, `seed ${seed}`).toBeGreaterThan(0)
    }
  })
  it('chưa trả lương tới hết ngày 3 hoặc cấp 3, báo trước một ngày', () => {
    const s = make(1, 0, 5, false)
    const p = s.players[0]!
    const b = s.branches[0]!
    expect(p.wageStart).toBe(4)
    expect(settleDay(s, p).stats.wages).toBe(0)
    b.level = 3
    noteLevel(s, p, b)
    expect(p.wageStart).toBe(s.day + 1)
    expect(s.notices.some((n) => n.player === 0 && /trả lương/.test(n.text))).toBe(true)
    s.day++
    expect(settleDay(s, p).stats.wages).toBe(wageBill(p))
  })
  it('hết ngày 3 thì trả lương dù chưa đạt cấp', () => {
    const s = make(1, 0, 5, false)
    const b = s.branches[0]!
    until(s, () => {
      b.level = 1
      b.xp = 0
      return s.day === 3 && s.phase === 'closed'
    })
    expect(s.notices.some((n) => /trả lương/.test(n.text))).toBe(true)
    toDay(s, 4)
    toClosed(s)
    expect(s.players[0]!.reports.at(-1)!.stats.wages).toBeGreaterThan(0)
    expect(s.players[0]!.reports.slice(0, 3).every((r) => r.stats.wages === 0)).toBe(true)
  })
})

describe('mục tiêu tiếp theo', () => {
  it('luôn có một mục tiêu; xong thì thưởng đúng số xu đã ghi, mỗi ngày không quá giới hạn', () => {
    const s = make(1, 0)
    const p = s.players[0]!
    seconds(s, 1)
    const g = goalView(s, p)!
    expect(g).toMatchObject({ kind: 'khach', go: 'quan', need: 5 })
    forceClosed(s, 1)
    const cash = p.cash
    p.served += 5
    seconds(s, 1)
    expect(p.cash - cash).toBe(g.reward)
    expect(p.goalsDone).toBe(1)
    expect(goalView(s, p)).not.toBe(null)
    for (let i = 0; i < 20; i++) {
      p.goal = { kind: 'khach', arg: 0, from: 0, target: 0, reward: 1, day: s.day }
      seconds(s, 1)
    }
    expect(p.goalsToday).toBe(CONFIG.goal.perDay)
  })
  it('bếp quá tải thì gợi ý thuê đầu bếp hoặc mua bếp', () => {
    const s = make(1, 0)
    const p = s.players[0]!
    p.served = 50
    const b = s.branches[0]!
    b.stats.lost.bep = 9
    p.goal = null
    seconds(s, 1)
    expect(['dauBep', 'bep']).toContain(p.goal!.kind)
  })
})

describe('khách quen', () => {
  it('24 người, món ưa thích có thật và đúng hướng quán, chuyện kể ba đoạn', () => {
    expect(REGULARS.length).toBe(24)
    expect(new Set(REGULARS.map((r) => r.name)).size).toBe(24)
    REGULARS.forEach((r, i) => {
      expect(FAVORITE[i], r.name).toBeTruthy()
      expect(DISH[FAVORITE[i]!]!.cuisine).toBe(r.kind)
      expect(r.story.length).toBe(3)
    })
  })
  it('phục vụ tốt nhiều lần thì kể chuyện rồi tặng món kỷ niệm; khách không vui thì không tính', () => {
    const s = make(1, 0)
    const p = s.players[0]!
    const r = REGULARS[0]!
    regularPaid(s, p, 0, 0.2, 100)
    expect(p.regulars[r.id]).toBe(undefined)
    let tip = 0
    for (let i = 0; i < 9; i++) tip = regularPaid(s, p, 0, 0.9, 100)
    expect(tip).toBe(8)
    const gift = s.branches[0]!.items.find((i) => i.t === keepsakeId(r.id))!
    expect(gift).toBeTruthy()
    expect(ITEM[gift.t]!.gift).toBe(true)
    expect(applyAction(s, 0, { type: 'sellItem', branch: s.branches[0]!.id, id: gift.id }).ok).toBe(false)
    expect(s.notices.filter((n) => n.text.startsWith(r.name)).length).toBe(3)
  })
})

describe('lưu và tải ván với luật mới', () => {
  it('chạy tiếp giống hệt bản gốc', () => {
    const s = createGame({ hours: 3, seed: 8, small: 6, players: [0, 1, 2].map((i) => ({ name: `M${i}`, isAI: true })) })
    const run = (x: GameState, d: number) => {
      while (x.day < d) {
        tick(x)
        aiTick(x)
      }
    }
    run(s, 4)
    const copy = deserialize(serialize(s))
    run(s, 6)
    run(copy, 6)
    expect(serialize(copy)).toBe(serialize(s))
  })
  it('ván bản 3 được chuyển sang bản mới và chơi tiếp', () => {
    const s: any = JSON.parse(serialize(game(4)))
    s.version = 3
    for (const k of ['buyouts', 'openAll', 'mains', 'smalls']) delete s[k]
    for (const p of s.players) for (const k of ['small', 'joined', 'left', 'best', 'wageStart', 'lastBuyout', 'lastTargeted', 'lastDefend', 'rank', 'xp', 'xpFrom', 'cardFx', 'frame', 'goal', 'goalsDone', 'goalLog', 'regulars', 'metToday', 'goalsToday']) delete p[k]
    for (const b of s.branches) for (const k of ['uniform', 'sign', 'facade']) delete b[k]
    const t = deserialize(JSON.stringify(s))
    expect(t).toMatchObject({ mains: 4, smalls: 0, openAll: true })
    toDay(t, 3)
    expect(t.players[0]!.reports.length).toBe(2)
    expect(viewFor(t, 0).me.goalNow).not.toBe(null)
  })
  it('ván bản 4: bàn ghế rời thành bộ cùng số chỗ, phần dư trả lại xu, không mất đồ', () => {
    const s: any = JSON.parse(serialize(game(2)))
    s.version = 4
    const b = s.branches[0]
    const p = s.players[0]
    const mul = costMul(s)
    // bàn dài kèm sáu ghế nệm, bàn vuông ghế gỗ, bàn đá thiếu ghế đang cất kho, thừa hai ghế gỗ
    const kitchen = b.items.filter((i: any) => i.t !== 'banGo')
    b.items = [...kitchen, ...['banDai', 'banVuong', 'banDa'].map((t, k) => ({ id: 900 + k, t, x: 0, y: 0, r: 0, on: k < 2 })), { id: 950, t: 'chauCau', x: 0, y: 0, r: 0, on: false }]
    b.room = 3
    b.autoLayout = 2
    b.chairs = { gheNem: 6, gheGo: 6 }
    s.branches[1].chairs = { gheGo: 4 }
    const cash = p.cash
    const t = deserialize(JSON.stringify(s))
    const n = t.branches[0]!
    expect(t.version).toBe(8)
    expect('chairs' in n).toBe(false)
    expect(n.items.map((i) => i.id).sort()).toEqual(b.items.map((i: any) => i.id).sort())
    const at = (id: number) => ITEM[n.items.find((i) => i.id === id)!.t]!
    expect([900, 901, 902].map((id) => at(id).seats)).toEqual([6, 4, 6])
    const old = [190 + 6 * 110, 100 + 4 * 14, 420 + 2 * 14]
    ;[900, 901, 902].forEach((id, k) => expect(at(id).xu!, String(id)).toBeLessThanOrEqual(old[k]!))
    expect(at(900).tier).toBeGreaterThan(1)
    // giá trị trước và sau bằng nhau
    const after = [900, 901, 902].reduce((a, id) => a + at(id).xu!, 0)
    expect(Math.abs(t.players[0]!.cash - cash - (old.reduce((a, x) => a + x, 0) - after) * mul)).toBeLessThanOrEqual(5)
    expect(layoutProblem(n.items, roomSize(n))).toBe(null)
    // quán chỉ có bàn ghế gỗ thì y nguyên
    expect(t.branches[1]!.items.map((i) => i.t)).toEqual(s.branches[1].items.map((i: any) => i.t))
    expect(t.players[1]!.cash).toBe(s.players[1].cash)
    toDay(t, 3)
    expect(t.players[0]!.reports.length).toBe(2)
  })
})
void makeBranch

describe('sửa sau khi chơi thử như người mới', () => {
  it('học món khi thực đơn đầy thì món mới thay một món cơ bản, không gỡ món đã mua', () => {
    const s = game(2, 3, 5)
    const b = s.branches.find((x) => x.owner === 0)!
    const size = b.menu.length
    s.players[0]!.cash = 5000
    const list = Object.values(DISH).filter((d) => d.cuisine === b.kind && d.scale === 'binhDan').slice(0, size + 1)
    for (const d of list) expect(applyAction(s, 0, { type: 'buyDish', dish: d.id }).ok).toBe(true)
    expect(b.menu.length).toBe(size)
    expect(b.menu).toEqual(list.slice(0, size).map((d) => d.id))
  })
  it('chợ việc mấy ngày đầu đủ người dọn bàn cho mọi chủ quán', () => {
    const s = game(4, 3, 9)
    expect(s.market.filter((c) => c.role === 'cleaner').length).toBeGreaterThanOrEqual(s.players.length)
  })
})
