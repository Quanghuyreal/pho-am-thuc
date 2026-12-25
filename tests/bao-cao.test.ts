import { describe, expect, it, vi } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import type { Live } from '../src/shared/protocol.ts'
import { makeBranch } from '../src/shared/rules/actions.ts'
import { openAuction } from '../src/shared/rules/auction.ts'
import { totalAssets } from '../src/shared/rules/finance.ts'
import { GOALS } from '../src/shared/rules/goals.ts'
import { neighbors } from '../src/shared/rules/land.ts'
import { dropCache } from '../src/shared/rules/restaurant.ts'
import { createGame } from '../src/shared/rules/engine.ts'
import type { GameState } from '../src/shared/types.ts'
import { branchView, viewFor } from '../src/shared/view.ts'
import { forceClosed, game, own } from './helpers.ts'

/** Mỗi bài ứng với một mã lỗi trong báo cáo kiểm tra */
const g = globalThis as Record<string, unknown>
g.localStorage = { getItem: () => null, setItem: () => {} }
g.matchMedia = () => ({ matches: false })
g.location = { search: '', origin: 'http://localhost', hostname: 'localhost' }
const { S } = await import('../src/client/state.ts')
const { PANELS } = await import('../src/client/ui/panels.ts')
const { auctionBoard } = await import('../src/client/ui/overlays.ts')
const { goalPlace } = await import('../src/client/ui/goalnav.ts')
const { loanAt, loanNotch, loanNotches, bankState } = await import('../src/client/ui/bank.ts')
const { troubles } = await import('../src/client/ui/bits.ts')
const { homeScreen } = await import('../src/client/ui/home.ts')
const { nearLots } = await import('../src/client/ui/map.ts')

function show(s: GameState, focus?: number) {
  const v = viewFor(s, 0)
  S.view = v
  S.screen = 'game'
  S.branch = v.branches[0]!.id
  S.live = {
    day: s.day, phase: s.phase, phaseTime: s.phaseTime, status: s.status, cash: v.me.cash, gems: v.me.gems, reputation: v.me.reputation, event: s.event, branch: branchView(s, focus ?? v.branches[0]!.id), auctions: v.auctions, takeovers: v.takeovers, landRequests: v.landRequests, buyouts: v.buyouts, walkers: [],
    room: { code: 'ABCDEF', solo: true, speed: 1, running: 1, paused: false, vote: null, extend: [], connected: [0] },
  } as Live
  return v
}
/** Người chơi 0 có hai quán, tên quán cố ý chứa chữ dễ nhầm */
function twoShops(a = 'Bếp Nhà', b = 'Ghế Đỏ') {
  const s = game(2)
  const home = s.branches[0]!
  const lot = neighbors(home.lot).find((id) => s.lots[id]!.owner === null)!
  own(s, 0, lot)
  s.lots[lot]!.building = 'branch'
  const second = makeBranch(s, 0, lot, b, 'chauAu')
  home.name = a
  dropCache(s)
  return { s, home, second }
}

describe('thẻ mục tiêu mở đúng chỗ (LOI-01, LOI-02)', () => {
  const WANT: Record<string, object> = {
    khach: { panel: 'quan' }, phong: { panel: 'quan' }, cap: { panel: 'quan' },
    ban: { panel: 'cuahang', store: 'ban' }, bep: { panel: 'cuahang', store: 'bep' }, congNhan: { panel: 'quan' }, tiepThi: { panel: 'nhansu', staff: { tab: 'cho', role: 'marketer' } }, saoBep: { panel: 'cuahang', store: 'sao' },
    dauBep: { panel: 'nhansu', staff: { tab: 'cho', role: 'chef' } }, phucVu: { panel: 'nhansu', staff: { tab: 'cho', role: 'waiter' } }, donBan: { panel: 'nhansu', staff: { tab: 'cho', role: 'cleaner' } }, thuNgan: { panel: 'nhansu', staff: { tab: 'cho', role: 'cashier' } },
    sao: { panel: 'nhansu', staff: { tab: 'doi', role: 'all' } }, mon: { panel: 'thucdon', menu: 'mon' }, lo: { panel: 'bando' }, quan: { panel: 'bando' },
  }
  it('đủ mọi loại mục tiêu, tên quán có chữ Bếp hay Ghế cũng không đổi đích', () => {
    expect(Object.keys(WANT).sort()).toEqual(Object.keys(GOALS).sort())
    for (const names of [['Bếp Nhà', 'Ghế Đỏ'], ['Ghế Đỏ', 'Bếp Nhà'], ['Phục Vụ Món Mới', 'Dọn Bàn']] as const) {
      const { s, home, second } = twoShops(...names)
      for (const kind of Object.keys(GOALS))
        for (const b of [home, second]) {
          s.players[0]!.goal = { kind, arg: b.id, from: 0, target: 9, reward: 10, day: 1 }
          const to = goalPlace(show(s))
          expect(to, `${kind} ở ${b.name}`).toMatchObject(WANT[kind]!)
          if (['ban', 'bep', 'phong', 'dauBep', 'phucVu', 'donBan', 'thuNgan'].includes(kind)) expect(to!.branch).toBe(b.id)
          if (['cap', 'congNhan', 'saoBep'].includes(kind)) expect(to!.branch).toBe(home.id)
        }
    }
  })
  it('cửa hàng còn khóa thì mở bảng Nhà hàng', () => {
    const s = createGame({ hours: 3, seed: 3, openAll: false, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: false }] })
    for (const kind of ['ban', 'bep', 'congNhan', 'saoBep']) {
      s.players[0]!.goal = { kind, arg: s.branches[0]!.id, from: 0, target: 9, reward: 10, day: 1 }
      expect(goalPlace(show(s))!.panel).toBe('quan')
    }
  })
})

describe('khóa, chọn quán và số tiền', () => {
  it('LOI-03: nút Ngân hàng trong Báo cáo khóa giống thanh dưới', () => {
    const s = createGame({ hours: 3, seed: 3, openAll: false, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: false }] })
    const html = PANELS.baocao(show(s))
    expect(html).toContain('data-do="locked" data-f="moRong"')
    expect(html).not.toContain('data-k="nganhang"')
    expect(PANELS.baocao(show(game(2)))).toContain('data-k="nganhang"')
  })
  it('LOI-04: Mời về có chỗ chọn quán và ghi rõ quán đích', () => {
    const { s, home, second } = twoShops()
    Object.assign(s.players[1]!.staff[0]!, { mood: 5 })
    const v = show(s)
    S.staffTab = 'moi'
    expect(v.poachable.length).toBeGreaterThan(0)
    for (const b of [home, second]) {
      S.branch = b.id
      const html = PANELS.nhansu(v)
      expect(html).toContain(`data-do="branch" data-id="${second.id}"`)
      expect(html).toContain(`Người mời về sẽ làm ở <b>${b.name}</b>`)
      expect(html).toContain(`Mời về ${b.name}`)
    }
  })
  it('không còn quán nào: nút mời khóa kèm lời nhắc, vẫn rút lại được lời mời cũ', () => {
    const s = game(2)
    Object.assign(s.players[1]!.staff[0]!, { mood: 5 })
    const v = show(s)
    v.market[0]!.myOffer = v.market[0]!.ask
    v.branches = []
    S.staffTab = 'cho'
    const market = PANELS.nhansu(v)
    const hire = market.match(/<button[^>]*data-do="hire"[^>]*>/g)!
    expect(hire.length).toBeGreaterThan(0)
    for (const x of hire) expect(x).toMatch(/ disabled /)
    expect(market.match(/<button[^>]*>Rút lại</)![0]).not.toContain('disabled')
    S.staffTab = 'moi'
    const poach = PANELS.nhansu(v)
    expect(poach.match(/<button[^>]*data-do="poach"[^>]*>/)![0]).toMatch(/ disabled /)
    for (const html of [market, poach]) {
      expect(html).toContain('Bạn chưa có quán nào.')
      expect(html).not.toContain('Người mời về sẽ làm ở')
    }
    // các bảng khác cũng mở được
    for (const k of Object.keys(PANELS) as (keyof typeof PANELS)[]) expect(PANELS[k](v), k).not.toMatch(/undefined|NaN/)
    S.staffTab = 'cho'
    s.players[0]!.cash = 5000
    expect(PANELS.nhansu(show(s)).match(/<button[^>]*data-do="hire"[^>]*>/)![0]).not.toContain('disabled')
  })
  it('LOI-05: thanh kéo tiền vay tới đúng hạn mức, nhãn và nút khớp con trượt', () => {
    for (const limit of [CONFIG.bank.minLoan, 51, 60, 68, 100, 2000, 2001, 2013, 48765]) {
      const n = loanNotches(limit)
      expect(loanAt(limit, 0)).toBe(CONFIG.bank.minLoan)
      expect(loanAt(limit, n)).toBe(limit)
      for (let i = 0; i <= n; i++) {
        expect(loanNotch(limit, loanAt(limit, i))).toBe(i)
        if (i) expect(loanAt(limit, i)).toBeGreaterThan(loanAt(limit, i - 1))
      }
    }
    const s = game(2)
    const v = show(s)
    v.me.bank.unsecuredLeft = 68
    for (const amount of [500, 68, 63, 50, 0]) {
      Object.assign(S.bank, { mode: 'vay', lots: [], amount })
      const b = bankState(v)
      const html = PANELS.nganhang(v)
      const slide = html.match(/<input type="range"[^>]*>/)![0]
      expect(slide).toContain(`value="${loanNotch(68, b.amount)}"`)
      expect(slide).toContain(`aria-valuetext="${b.amount} xu"`)
      expect(html).toContain(`>Vay ${b.amount} xu<`)
    }
  })
  it('LOI-06: nút Đặt khóa khi thiếu tiền, người đã đặt mức vẫn xóa được', () => {
    const s = game(2)
    forceClosed(s)
    s.players[0]!.cash = 100
    const a = openAuction(s, s.lots.find((l) => l.owner === null && l.zone === 'khuPho')!.id, 'special', [0, 1], 300)
    S.auctionMin = false
    const set = () => auctionBoard(show(s)).match(/<button data-do="setmax"[^>]*>/)![0]
    expect(set()).toContain('disabled')
    a.maxBids[0] = 400
    expect(set()).not.toContain('disabled')
    delete a.maxBids[0]
    s.players[0]!.cash = 5000
    expect(set()).not.toContain('disabled')
  })
  it('LOI-14: bảng tài sản cộng lại đúng bằng tổng tài sản, có cọc thâu tóm và lãi chưa trả', () => {
    const { s } = twoShops()
    const p = s.players[0]!
    forceClosed(s)
    p.cash = 1234.4
    p.loans = [{ id: 900, principal: 300, rate: 0.08, lots: [], day: 1, warned: 0 }]
    p.accrued = 7.6
    p.overdue = { amount: 21, by: 5 }
    s.takeovers.push({ id: 901, lot: s.branches[1]!.lot, attacker: 0, defender: 1, price: 777, endsIn: 20 } as never)
    const v = show(s)
    const x = v.me.sheet
    expect(x).toMatchObject({ escrow: 777, debt: 300, interest: 29, cash: 1234 })
    expect(x.cash + x.escrow + x.property + x.reputation - x.debt - x.interest).toBe(totalAssets(s, p))
    const land = v.lots.filter((l) => l.owner === 0).reduce((n, l) => n + l.value, 0)
    expect(Math.abs(x.property - land)).toBeLessThanOrEqual(3)
    const html = PANELS.baocao(v)
    for (const t of ['lúc này', 'Tiền đang đặt cọc thâu tóm', 'Lãi vay chưa trả']) expect(html).toContain(t)
  })
})

describe('chữ và nhãn', () => {
  it('LOI-11: khách bỏ về tính theo khách ở mọi nơi', () => {
    const s = game(2)
    const b = s.branches[0]!
    Object.assign(b.stats, { served: 30, groups: 10 })
    b.stats.lost.ban = 8
    let v = show(s)
    expect(PANELS.quan(v)).toContain('8 khách</span>')
    // 8 trên 30 khách là chưa tới 30%, dù 8 so với 10 nhóm thì trông rất nhiều
    expect(troubles(v, v.branches[0]!).join()).not.toMatch('bỏ về')
    b.stats.lost.ban = 12
    v = show(s)
    expect(troubles(v, v.branches[0]!)).toContain('12 khách bỏ về')
  })
  it('LOI-12: bảng sao đọc một lần, đúng số sao', () => {
    const s = game(2)
    const other = s.branches.find((b) => b.owner === 1)!
    other.stars = 2
    const html = PANELS.quan(show(s, other.id))
    expect(html).toContain('role="img" aria-label="2/10 Sao Bếp Vàng"')
    expect(html.match(/<i aria-hidden="true"/g)).toHaveLength(10)
  })
  it('LOI-15: bản lưu không mở được thì không ghi Vô tận', () => {
    S.screen = 'home' as typeof S.screen
    S.homeTab = 'tiep'
    const save = { code: 'OLD222', solo: true, day: 0, totalDays: 0, status: 'playing', names: ['An'], updated: 0 }
    S.saves = [{ ...save, problem: 'Bản lưu đời cũ.' }] as unknown as typeof S.saves
    expect(homeScreen()).not.toContain('Vô tận')
    S.saves = [{ ...save, day: 7 }] as unknown as typeof S.saves
    expect(homeScreen()).toContain('ngày 7 (Vô tận)')
    S.saves = []
  })
  it('LOI-10: số lỗ ngày cuối không chạm dòng ghi ngày', () => {
    const s = game(2)
    const p = s.players[0]!
    const v = show(s)
    for (const tail of [-16, -900]) {
      v.me.reports = [40, 60, tail].map((profit, i) => ({ day: i + 2, profit, stats: { ...s.branches[0]!.stats, tripIn: {}, tripOut: {} }, bottlenecks: [] })) as unknown as typeof p.reports
      const svg = PANELS.baocao(v).match(/<svg viewBox="0 0 300 (\d+)"[^>]*lãi lỗ[\s\S]*?<\/svg>/)!
      const label = Number(svg[0].match(/y="([\d.]+)" text-anchor="middle"[^>]*>−?-?[\d.]+</)![1])
      const axis = Number(svg[0].match(/y="([\d.]+)" font-size="14"[^>]*>Ngày/)![1])
      expect(axis - label).toBeGreaterThanOrEqual(15)
    }
  })
  it('LOI-09: bản đồ liệt kê lô trống kề đất mình, bấm là chọn lô đó', () => {
    const v = show(game(2))
    const list = nearLots(v)
    expect(list.length).toBeGreaterThan(0)
    const html = PANELS.bando(v)
    expect(html).toContain(`Lô trống kề đất của bạn (${list.length})`)
    for (const l of list) {
      expect(l.owner).toBe(null)
      expect(html).toContain(`data-do="gotolot" data-id="${l.id}"`)
    }
  })
})

it('LOI-16: gỡ mặt đường ướt thì trả lưới, không hủy chất liệu dùng chung', async () => {
  const { wetGround } = await import('../src/client/three/decor.ts')
  const { free } = await import('../src/client/three/kit.ts')
  const make = () => wetGround([{ x: 0, z: 0, w: 4, d: 4, y: 0 }], [{ x: 0, z: 0, r: 0.3, y: 0.01 }])
  const wet = make()
  const geo = vi.fn()
  const mat = vi.fn()
  wet.traverse((o) => {
    const m = o as unknown as { geometry?: { addEventListener: (k: string, f: () => void) => void }; material?: { addEventListener: (k: string, f: () => void) => void } }
    m.geometry?.addEventListener('dispose', geo)
    m.material?.addEventListener('dispose', mat)
  })
  free(wet)
  expect(geo).toHaveBeenCalledTimes(2)
  expect(mat).not.toHaveBeenCalled()
})

it('LOI-13: ghế mất kết nối đang được máy chơi thay không kéo phòng về x1', async () => {
  const { Room } = await import('../src/server/room.ts')
  const r = new Room({ save: () => {} } as never, 'ABCDEF', false, 3)
  r.addHuman('a'.repeat(16), 'An', 'Bún An')
  r.addHuman('b'.repeat(16), 'Bình', 'Cơm Bình')
  expect(r.start().ok).toBe(true)
  const s = r.state!
  r.speed = 4
  const running = () => r.info().running
  expect(running()).toBe(4)
  forceClosed(s)
  openAuction(s, s.lots.find((l) => l.owner === null)!.id, 'special', [1], 100)
  expect(running()).toBe(1)
  s.players[1]!.substitute = true
  expect(running()).toBe(4)
  s.auctions[0]!.participants.push(0)
  expect(running()).toBe(1)
})
