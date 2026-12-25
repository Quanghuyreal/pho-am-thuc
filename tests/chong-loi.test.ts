import { describe, expect, it } from 'vitest'
import { applyAction } from '../src/shared/rules/actions.ts'
import { openAuction } from '../src/shared/rules/auction.ts'
import { askPrice } from '../src/shared/rules/buyout.ts'
import { createGame, tick } from '../src/shared/rules/engine.ts'
import { available } from '../src/shared/rules/finance.ts'
import { branchesOf, neighbors } from '../src/shared/rules/land.ts'
import type { GameState } from '../src/shared/types.ts'
import { forceClosed, own, seconds } from './helpers.ts'

const make = (small = 0) => createGame({ hours: 3, seed: 11, small, openAll: true, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: false }] })
const act = (s: GameState, a: unknown) => applyAction(s, 0, a as never)
const freeNear = (s: GameState, lot: number) => neighbors(lot).find((id) => s.lots[id]!.owner === null)!

describe('lệnh lạ và tình huống hiếm không làm hỏng ván', () => {
  it('mã trùng tên thuộc tính có sẵn của JavaScript đều bị từ chối, ván giữ nguyên', () => {
    const s = make()
    forceClosed(s)
    const b = s.branches[0]!
    const lot = freeNear(s, b.lot)
    own(s, 0, lot)
    s.players[0]!.cash = 50000
    const before = JSON.stringify(s)
    for (const k of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty'])
      for (const a of [
        { type: 'buyItem', branch: b.id, item: k }, { type: 'sellItem', branch: b.id, id: k }, { type: 'upgradeItems', branch: b.id, ids: [k] }, { type: 'upgradeItems', branch: b.id, ids: k }, { type: 'build', lot, building: k }, { type: 'buyDish', dish: k },
        { type: 'setMenu', branch: b.id, dish: k, on: true }, { type: 'setPrice', dish: k, price: 10 }, { type: 'learnSkill', staff: s.players[0]!.staff[0]!.id, skill: k },
        { type: 'buyStyle', item: k }, { type: 'setStyle', branch: b.id, item: k }, { type: 'setWagePolicy', policy: k }, { type: 'wear', slot: 'frame', item: k },
      ]) expect(act(s, a), JSON.stringify(a)).toMatchObject({ ok: false })
    expect(JSON.stringify(s)).toBe(before)
  })
  it('nhà đầu tư nhỏ bán quán cuối cùng khi ngân hàng đang bán đất của họ: phiên vẫn xong, người thắng nhận đất', () => {
    for (const bid of [true, false]) {
      const s = make(2)
      forceClosed(s)
      const q = s.players.find((p) => p.small !== null)!
      const shop = s.lots[branchesOf(s, q.id)[0]!.lot]!
      const extra = freeNear(s, shop.id)
      own(s, q.id, extra)
      own(s, 0, freeNear(s, shop.id))
      s.players[0]!.cash = s.players[1]!.cash = 50000
      q.overdue = { amount: 50, by: s.day }
      const a = openAuction(s, extra, 'bank', [0, 1])
      if (bid) expect(applyAction(s, 1, { type: 'bid', auction: a.id, amount: a.price }).ok).toBe(true)
      expect(act(s, { type: 'buyout', lot: shop.id, price: askPrice(s, shop) }).ok).toBe(true)
      seconds(s, 30)
      expect(q.bankrupt).toBe(true)
      expect(shop.owner).toBe(0)
      expect(s.lots[extra]!.owner).toBe(bid ? 1 : null)
      expect(s.auctions).toHaveLength(0)
    }
  })
  it('không đem tiền đang giữ cho đấu giá đi trả lãi, nên thắng phiên không bị âm tiền', () => {
    const s = make()
    forceClosed(s)
    const p = s.players[0]!
    p.cash = 1000
    p.overdue = { amount: 600, by: s.day + 2 }
    const lot = s.lots.find((l) => l.owner === null && l.zone === 'khuPho')!
    const a = openAuction(s, lot.id, 'special', [0, 1], 900)
    expect(act(s, { type: 'bid', auction: a.id, amount: 900 }).ok).toBe(true)
    expect(act(s, { type: 'payInterest' }).ok).toBe(true)
    expect(p.overdue?.amount).toBe(500)
    expect(available(s, p)).toBe(0)
    expect(act(s, { type: 'payInterest' }).ok).toBe(false)
    seconds(s, 25)
    expect(lot.owner).toBe(0)
    expect(p.cash).toBeGreaterThanOrEqual(0)
  })
  it('đổi đồ đạc khi bếp đang nấu thì không trừ tiền nguyên liệu lần hai', () => {
    const s = make()
    const b = s.branches[0]!
    const chef = s.players[0]!.staff.find((x) => x.role === 'chef')!
    for (let i = 0; i < 200 && chef.task?.kind !== 'cook'; i++) tick(s)
    expect(chef.task?.kind).toBe('cook')
    const spent = b.stats.ingredients
    s.players[0]!.cash = 5000
    expect(act(s, { type: 'buyItem', branch: b.id, item: 'banGo' }).ok).toBe(true)
    tick(s)
    expect(chef.task?.kind).toBe('cook')
    expect(b.stats.ingredients).toBe(spent)
  })
  it('lưu bày trí giữ đủ bốn hướng xoay, giá món không xuống dưới một nửa', () => {
    const s = make()
    const b = s.branches[0]!
    for (const r of [0, 1, 2, 3]) {
      const items = b.items.map((x) => (x.t === 'bepDon' ? { ...x, r } : { ...x }))
      expect(act(s, { type: 'saveLayout', branch: b.id, items }).ok).toBe(true)
      expect(b.items.find((x) => x.t === 'bepDon')!.r).toBe(r)
    }
    expect(act(s, { type: 'setPrice', dish: 'ca-muoi', price: 4 }).ok).toBe(false)
    expect(act(s, { type: 'setPrice', dish: 'ca-muoi', price: 5 }).ok).toBe(true)
  })
})
