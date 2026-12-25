import { beforeAll, describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { DISH } from '../src/shared/data/dishes.ts'
import { SHOP_GROUPS } from '../src/shared/data/shop.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import type { Live } from '../src/shared/protocol.ts'
import type { GameState } from '../src/shared/types.ts'
import { branchView, viewFor } from '../src/shared/view.ts'

/** Vẽ mọi bảng từ ván thật ở nhiều giai đoạn, bắt lỗi chữ "undefined", "NaN" hay bảng bị hỏng */
const g = globalThis as Record<string, unknown>
g.localStorage = { getItem: () => null, setItem: () => {} }
g.matchMedia = () => ({ matches: false })
g.location = { search: '', origin: 'http://localhost', hostname: 'localhost' }

const { S } = await import('../src/client/state.ts')
const { PANELS } = await import('../src/client/ui/panels.ts')
const { auctionBoard, eventBar, modals, navBar, topBar } = await import('../src/client/ui/overlays.ts')
const { pageCount } = await import('../src/client/ui/pages.ts')
const { skillModal, smashModal } = await import('../src/client/ui/staff.ts')
const { arrangeBar } = await import('../src/client/ui/arrange.ts')
const { homeScreen } = await import('../src/client/ui/home.ts')
const { coach, TUTORIAL } = await import('../src/client/ui/tutorial.ts')

const good = (html: string, where: string) => {
  expect(html, where).not.toMatch(/undefined|NaN|\[object|null</)
  // mọi ô nhập đều có tên hoặc mã (LOI-18)
  for (const x of html.match(/<(input|select|textarea)\b[^>]*>/g) ?? []) expect(x, where).toMatch(/ (name|id)="[^"]+"/)
  expect(html.split('<div').length, `${where}: thẻ div không khớp`).toBe(html.split('</div>').length)
}
const states: GameState[] = []
beforeAll(() => {
  const s = createGame({ hours: 3, seed: 5, players: (['chamChut', 'sanNguoi', 'gomDat', 'thauTom'] as const).map((personality, i) => ({ name: `Máy ${i}`, isAI: true, aiLevel: 'kho' as const, personality })) })
  states.push(structuredClone(s))
  for (const day of [6, 10, 34]) {
    while (s.day < day || s.phase !== (day === 10 ? 'closed' : 'open') || s.phaseTime < 20) {
      tick(s)
      aiTick(s)
    }
    states.push(structuredClone(s))
  }
}, 120000)

function show(s: GameState, you: number, focus: number | null) {
  const v = viewFor(s, you)
  S.view = v
  S.screen = 'game'
  S.branch = v.branches[0]?.id ?? null
  S.live = {
    day: s.day, phase: s.phase, phaseTime: s.phaseTime, status: s.status, cash: v.me.cash, gems: v.me.gems, reputation: v.me.reputation, event: s.event, branch: focus === null ? null : branchView(s, focus), auctions: v.auctions, takeovers: v.takeovers, landRequests: v.landRequests, buyouts: v.buyouts, walkers: [],
    room: { code: 'ABCDEF', solo: true, speed: 1, running: 1, paused: false, vote: null, extend: [], connected: [0] },
  } as Live
  return v
}

describe('giao diện vẽ từ dữ liệu thật', () => {
  it('mọi bảng, mọi thẻ con ở đầu, giữa và cuối ván', () => {
    for (const s of states)
      for (const you of [0, 2]) {
        const v = show(s, you, s.branches.find((b) => b.owner === you)!.id)
        const at = `ngày ${s.day} người ${you}`
        good(topBar(v) + navBar(v) + eventBar(v), at)
        for (const listMode of [true, false]) {
          S.listMode = listMode
          S.picked = v.branches.map((b) => b.id)
          good(PANELS.quan(v), `${at} quán`)
        }
        for (const t of ['doi', 'cho', 'moi'] as const) {
          S.staffTab = t
          for (const list of [v.me.staff, v.market, v.poachable]) {
            S.staffOpen = list[0]?.id ?? null
            good(PANELS.nhansu(v), `${at} nhân sự ${t}`)
          }
        }
        for (const b of v.branches) {
          S.branch = b.id
          S.live!.branch = branchView(s, b.id)
          for (const t of ['ban', 'mon'] as const) {
            S.menuTab = t
            good(PANELS.thucdon(v), `${at} thực đơn ${t}`)
          }
          for (const k of [...Object.keys(SHOP_GROUPS), 'sao']) {
            S.store = k as typeof S.store
            good(PANELS.cuahang(v), `${at} cửa hàng ${k}`)
          }
        }
        good(PANELS.baocao(v), `${at} báo cáo`)
        for (const mode of ['vay', 'gop', 'doi'] as const)
          for (const lots of [[], v.lots.filter((l) => l.owner === you).map((l) => l.id)]) {
            S.bank = { mode, aid: Infinity, amount: 500, lots, merge: v.me.loans.map((l) => l.id), loan: v.me.loans[0]?.id ?? null }
            good(PANELS.nganhang(v), `${at} ngân hàng ${mode}`)
          }
        for (const t of ['cap', 'khach', 'thanhtuu'] as const) {
          S.profileTab = t
          good(PANELS.hoso(v), `${at} hồ sơ ${t}`)
        }
        for (const l of v.lots) {
          S.lot = l.id
          S.kind = l.id % 2 ? 'chauAu' : 'kem'
          good(PANELS.bando(v), `${at} lô ${l.id}`)
        }
      }
  })
  it('bộ lọc món: tìm theo tên không dấu, theo nước, theo quy mô', () => {
    const s = states[0]!
    const v = show(s, 0, s.branches[0]!.id)
    S.menuTab = 'mon'
    S.dishQuery = 'pho bo'
    expect(PANELS.thucdon(v)).toContain('Phở bò')
    S.dishQuery = ''
    S.dishCountry = 'Nhật Bản'
    expect(PANELS.thucdon(v)).not.toContain('<div class="b">Phở bò</div>')
    S.dishCountry = 'all'
    S.dishScale = 'sangTrong'
    expect(PANELS.thucdon(v)).toContain('Tìm thấy 25 món')
    S.dishScale = 'all'
  })
  it('ghé thăm quán người khác không lộ tài chính', () => {
    const s = states[3]!
    const other = s.branches.find((b) => b.owner !== 0)!
    const v = show(s, 0, other.id)
    const html = PANELS.quan(v)
    good(html, 'ghé thăm')
    expect(html).toContain('Ghé thăm quán')
    expect(html).not.toMatch(/ xu|Tiền món|Lương/)
  })
  it('đấu giá nhiều lô cùng lúc, có nhắc điều kiện xây trước khi trả giá', () => {
    const s = states[1]!
    const v = show(s, 0, null)
    const lots = v.lots.filter((l) => l.zone === 'nhaGiau').slice(0, 3)
    S.live!.auctions = lots.map((l, i) => ({ id: 900 + i, lot: l.id, source: 'special', startPrice: 100, price: 100 + i, leader: i ? 0 : null, participants: [0, 1, 2, 3], myMax: null, minNext: 120, endsIn: 12, log: [] }))
    S.auctionMin = false
    const html = auctionBoard(v)
    good(html, 'đấu giá')
    expect(html.split('pickauction').length - 1).toBe(3)
    expect(html).toContain('Chưa xây được ngay')
    S.auctionMin = true
    expect(auctionBoard(v)).toBe('')
    expect(eventBar(v)).toContain('Mở sàn đấu giá')
  })
  it('đập thẻ hiện tỉ lệ, tỉ lệ lần sau và giá; đang đập thì không lộ kết quả', () => {
    const s = structuredClone(states[1]!)
    const p = s.players[0]!
    Object.assign(p.staff[0]!, { rarity: 3, star: 5, fails: 1 })
    let v = show(s, 0, null)
    S.smash = { id: p.staff[0]!.id, phase: 'san', result: null, budget: 0, from: null }
    const html = smashModal(v)
    good(html, 'đập thẻ')
    for (const t of ['31%', '37%', 'Giá một lần', 'Đập liên tiếp']) expect(html).toContain(t)
    Object.assign(p.staff[0]!, { rarity: 4, star: 1, fails: 0 })
    v = show(s, 0, null)
    S.smash = { id: p.staff[0]!.id, phase: 'dap', result: { tries: 1, success: true, spent: 1, rarity: 4 }, budget: 0, from: { rarity: 3, star: 5 } }
    expect(smashModal(v)).toContain('card r3')
    S.smash.phase = 'ok'
    expect(smashModal(v)).toContain('Lên bậc SS!')
    S.skillFor = p.staff[0]!.id
    good(skillModal(v), 'skill')
    S.smash = null
    S.skillFor = null
  })
  it('màn hình chính, hướng dẫn, hộp thoại, thanh sắp xếp', () => {
    for (const t of ['may', 'ban', 'tiep'] as const) {
      S.homeTab = t
      good(homeScreen(), t)
    }
    const s = states[0]!
    const v = show(s, 0, s.branches[0]!.id)
    S.panel = null
    for (S.tut = 0; S.tut < TUTORIAL.length; S.tut++) good(coach(v), `hướng dẫn ${S.tut}`)
    S.tut = -1
    for (const m of ['caidat', 'huongdan', 'thoat'] as const) {
      S.modal = m
      good(modals(v), m)
    }
    S.modal = null
    S.edit = { branch: v.branches[0]!.id, size: 8, items: s.branches[0]!.items.map((i) => ({ ...i })), sel: s.branches[0]!.items[0]!.id, floor: 0, dirty: false, style: null }
    good(arrangeBar(v), 'sắp xếp')
    S.edit = null
  })

  it('giá món có thanh kéo ngang trong đúng khoảng luật cho phép', () => {
    const s = states[2]!
    const v = show(s, 0, s.branches.find((b) => b.owner === 0)!.id)
    S.menuTab = 'ban'
    const html = PANELS.thucdon(v)
    const id = v.branches[0]!.menu[0]!
    const d = DISH[id]!
    expect(html).toContain(`<input type="range" name="gia-${id}" min="${Math.ceil(d.price * CONFIG.policy.minPrice)}" max="${Math.floor(d.price * CONFIG.policy.maxPrice)}"`)
    S.priceEdit[id] = d.price + 2
    expect(PANELS.thucdon(v)).toContain(`${d.price + 2} xu</b>`)
    delete S.priceEdit[id]
  })
  it('bảng nhiều cột: tính đúng số trang phải lật', () => {
    // hai cột 470 cách nhau 16: rộng 956; mỗi cột thừa thêm 486
    expect(pageCount(956, 956, 16)).toBe(1)
    expect(pageCount(956 + 486, 956, 16)).toBe(2)
    expect(pageCount(956 + 486 * 2, 956, 16)).toBe(2)
    expect(pageCount(956 + 486 * 3, 956, 16)).toBe(3)
  })
})
