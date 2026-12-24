import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/shared/config.ts'
import { applyAction } from '../src/shared/rules/actions.ts'
import { aiTick } from '../src/shared/rules/ai.ts'
import { createGame, extendGame, finishGame, tick } from '../src/shared/rules/engine.ts'
import { ranking, totalAssets } from '../src/shared/rules/finance.ts'
import { giveLot, lotsToWin } from '../src/shared/rules/ownership.ts'
import { costMul, daysToHours, hoursToDays, isFinalStage, landGrowth, normalizeHours, secondsLeft, xpMul } from '../src/shared/rules/pace.ts'
import { deserialize, serialize } from '../src/shared/rules/save.ts'
import type { GameState } from '../src/shared/types.ts'
import { viewFor } from '../src/shared/view.ts'
import { forceClosed, game, grow, seconds, toClosed, toDay, until } from './helpers.ts'

describe('chọn giờ chơi', () => {
  it('1 giờ = 20 ngày; các mốc có sẵn đúng số ngày', () => {
    expect(CONFIG.time.hourPresets.map(hoursToDays)).toEqual([20, 40, 60, 100, 200])
    expect(((CONFIG.time.openSeconds + CONFIG.time.closedSeconds) * hoursToDays(1)) / 3600).toBe(1)
    expect(daysToHours(60)).toBe(3)
    expect(CONFIG.time.defaultHours).toBe(3)
  })
  it('tùy chỉnh chỉ từ 1 đến 20 giờ, giá trị lạ về mặc định', () => {
    expect([0.2, 1, 7, 20, 99, -3].map(normalizeHours)).toEqual([1, 1, 7, 20, 20, 1])
    expect(normalizeHours('abc')).toBe(3)
    expect(game(1, 7).totalDays).toBe(140)
    expect(game(1, 0).totalDays).toBe(0)
  })
  it('nhịp độ co giãn: ván ngắn lên cấp nhanh và rẻ hơn', () => {
    const a = game(1, 1)
    const b = game(1, 10)
    expect(xpMul(a)).toBeGreaterThan(xpMul(b))
    expect(costMul(a)).toBeLessThan(costMul(b))
    a.day = b.day = 10
    expect(landGrowth(a)).toBeGreaterThan(landGrowth(b))
  })
  it('thời gian còn lại và giai đoạn cuối 10%', () => {
    const s = game(1, 3)
    expect(secondsLeft(s)).toBe(3 * 3600)
    seconds(s, 60)
    expect(secondsLeft(s)).toBe(3 * 3600 - 60)
    s.day = 54
    expect(isFinalStage(s)).toBe(false)
    expect(viewFor(s, 0).ranking).toBe(null)
    s.day = 55
    expect(isFinalStage(s)).toBe(true)
    expect(viewFor(s, 0).ranking).not.toBe(null)
    expect(secondsLeft(game(1, 0))).toBe(null)
  })
})

const atEnd = (s: GameState) => {
  s.day = s.totalDays
  forceClosed(s, 59.5)
  until(s, () => s.status !== 'playing')
}

describe('thắng thua và gia hạn', () => {
  it('hết giờ: người nhiều tài sản nhất thắng', () => {
    const s = game(3, 1)
    s.players[1]!.cash += 7000
    atEnd(s)
    expect(s.status).toBe('timeUp')
    finishGame(s)
    expect(s).toMatchObject({ status: 'ended', winner: 1, endReason: 'time' })
  })
  it('tài sản = tiền + đất + công trình + danh tiếng - nợ', () => {
    const s = game(1)
    const r = ranking(s)[0]!
    expect(r.assets).toBe(r.cash + r.land + r.buildings + r.reputation - r.debt)
    expect(r.reputation).toBe(2.5 * CONFIG.win.reputationBonus)
  })
  it('gia hạn thêm 1 giờ = 20 ngày, kết quả mốc cũ vẫn giữ, nhịp độ không đổi', () => {
    const s = game(2, 1)
    atEnd(s)
    const first = s.milestones[0]!
    expect(first.day).toBe(20)
    expect(extendGame(s)).toBe(true)
    expect(s).toMatchObject({ status: 'playing', totalDays: 40, day: 21, paceDays: 20 })
    expect(s.milestones[0]).toEqual(first)
    atEnd(s)
    expect(s.milestones.map((m) => m.day)).toEqual([20, 40])
    finishGame(s)
    expect(extendGame(s)).toBe(false)
  })
  it('chiếm 50% số lô thì thắng ngay, trừ chế độ Vô tận', () => {
    for (const hours of [3, 0]) {
      const s = game(2, hours)
      expect(lotsToWin(s)).toBe(128)
      for (const l of s.lots) if (l.owner === null && s.lots.filter((x) => x.owner === 0).length < 127) l.owner = 0
      giveLot(s, s.lots.find((l) => l.owner === null)!, 0)
      if (hours) expect(s).toMatchObject({ status: 'ended', winner: 0, endReason: 'land' })
      else expect(s.status).toBe('playing')
    }
  })
  it('Vô tận không kết thúc theo ngày', () => {
    const s = game(2, 0)
    s.day = 5000
    forceClosed(s, 59.5)
    toDay(s, 5001)
    expect(s.status).toBe('playing')
  })
})

describe('phá sản', () => {
  const poor = (s: GameState, id: number) => {
    const p = s.players[id]!
    p.cash = -5000
    for (const b of s.branches) if (b.owner === id) grow(s, b, { reputation: 0 })
  }
  it('số dư âm đủ 5 ngày liên tiếp mới phá sản', () => {
    const s = game(3)
    for (let d = 1; d <= 5; d++) {
      poor(s, 0)
      expect(s.players[0]!.bankrupt).toBe(false)
      toClosed(s)
      expect(s.players[0]!.negativeDays).toBe(d)
      if (d < 5) toDay(s, d + 1)
    }
    expect(s.players[0]!.bankrupt).toBe(true)
    expect(s.players[0]!.staff.length).toBe(0)
  })
  it('có một ngày dương thì đếm lại từ đầu, vay ngân hàng cứu được', () => {
    const s = game(3)
    s.players[0]!.cash = -500
    toClosed(s)
    expect(s.players[0]!.negativeDays).toBe(1)
    s.players[0]!.cash = Math.max(-100, s.players[0]!.cash)
    expect(applyAction(s, 0, { type: 'borrow', amount: 100, lots: [] }).ok).toBe(true)
    toDay(s, 2)
    toClosed(s)
    expect(s.players[0]!.negativeDays).toBe(0)
  })
  it('đất được đem đấu giá cho những người còn lại', () => {
    const s = game(3)
    s.players[0]!.negativeDays = 4
    poor(s, 0)
    const lot = s.lots.find((l) => l.owner === 0)!
    toClosed(s)
    seconds(s, 1)
    const a = s.auctions.find((x) => x.lot === lot.id)!
    expect(a.source).toBe('bankrupt')
    expect(a.participants).toEqual([1, 2])
    expect(applyAction(s, 2, { type: 'bid', auction: a.id, amount: a.price }).ok).toBe(true)
    seconds(s, 21)
    expect(lot.owner).toBe(2)
    expect(s.branches.filter((b) => b.owner === 2).length).toBe(2)
    expect(applyAction(s, 0, { type: 'borrow', amount: 100, lots: [] }).ok).toBe(false)
  })
  it('còn một người thì người đó thắng; Vô tận thì người thật phá sản mới thua', () => {
    const s = game(2)
    s.players[0]!.negativeDays = 4
    poor(s, 0)
    toClosed(s)
    expect(s).toMatchObject({ status: 'ended', winner: 1, endReason: 'lastStanding' })
    const e = createGame({ hours: 0, seed: 1, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: true }] })
    e.players[1]!.negativeDays = 4
    poor(e, 1)
    toClosed(e)
    expect(e.status).toBe('playing')
    toDay(e, 2)
    e.players[0]!.negativeDays = 4
    poor(e, 0)
    toClosed(e)
    expect(e).toMatchObject({ status: 'ended', endReason: 'bankrupt' })
  })
})

describe('lưu và tải ván', () => {
  it('tải lại rồi chơi tiếp cho kết quả y hệt', () => {
    const mk = () => createGame({ hours: 1, seed: 77, players: (['gomDat', 'chamChut', 'thauTom'] as const).map((p, i) => ({ name: `M${i}`, isAI: true, aiLevel: 'kho' as const, personality: p })) })
    const run = (s: GameState, day: number) => {
      while (s.status === 'playing' && s.day < day) {
        tick(s)
        aiTick(s)
      }
    }
    const a = mk()
    run(a, 5)
    const b = deserialize(serialize(a))
    expect(b).toEqual(JSON.parse(JSON.stringify(a)))
    run(a, 9)
    run(b, 9)
    expect(serialize(b)).toBe(serialize(a))
  })
  it('báo lỗi khi tệp hỏng hoặc khác phiên bản', () => {
    expect(() => deserialize('{')).toThrow('hỏng')
    expect(() => deserialize('{}')).toThrow('hỏng')
    expect(() => deserialize(serialize({ ...game(1), version: 99 }))).toThrow('bản game mới hơn')
    expect(() => deserialize(serialize({ ...game(1), version: 2 }))).toThrow('quá cũ')
  })
})

describe('công bằng', () => {
  it('không lộ thông tin ẩn của đối thủ', () => {
    const s = game(2)
    s.players[1]!.cash = 123457
    const v = viewFor(s, 0)
    expect(JSON.stringify(v)).not.toContain('123457')
    expect(v.poachable.length).toBe(0)
    expect(v.me.staff.length).toBe(2)
  })
  it('máy bắt đầu giống hệt người và ba mức khó không được cộng tiền', () => {
    const s = createGame({ hours: 1, seed: 3, players: [{ name: 'A', isAI: false }, { name: 'B', isAI: true, aiLevel: 'kho' }] })
    expect(s.players[1]!.cash).toBe(s.players[0]!.cash)
    expect(totalAssets(s, s.players[1]!)).toBe(totalAssets(s, s.players[0]!))
  })
  it('sự kiện được báo trước đúng 1 ngày', () => {
    const s = game(1)
    toDay(s, s.nextEvent.startDay - 1)
    const e = viewFor(s, 0).forecast
    expect(e).not.toBe(null)
    const type = e!.type
    toDay(s, s.day + 1)
    expect(s.event?.type).toBe(type)
  })
})
