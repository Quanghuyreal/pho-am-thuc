import { CONFIG } from '../config.ts'
import { ITEM } from '../data/shop.ts'
import type { Branch } from '../types.ts'

const B = CONFIG.shop.beauty
/** Mỗi loại đồ đang bày bao nhiêu món */
export function itemCounts(items: Branch['items']): Record<string, number> {
  const out: Record<string, number> = {}
  for (const i of items) if (i.on && ITEM[i.t]?.beauty) out[i.t] = (out[i.t] ?? 0) + 1
  return out
}
export interface Beauty {
  points: number
  /** đủ chừng này điểm là hết mức cho cỡ phòng này */
  cap: number
  /** 0..1 */
  share: number
}
/** Độ đẹp của quán: đồ trang trí, kiểu sàn, kiểu tường và cấp bàn ghế */
export function beautyOf(b: Pick<Branch, 'room' | 'floor' | 'wall'> & { upper: unknown[] }, counts: Record<string, number>): Beauty {
  let points = (ITEM[b.floor]?.beauty ?? 0) + (ITEM[b.wall]?.beauty ?? 0)
  let sets = 0
  for (const id in counts) {
    const { group, beauty = 0 } = ITEM[id]!
    const n = counts[id]!
    // cùng một món trang trí thì món sau đẹp thêm ít dần; bàn ghế thì bộ nào cũng tính như nhau
    if (group === 'ban') sets += beauty * n
    else points += (beauty * (1 - B.again ** n)) / (1 - B.again)
  }
  const cap = B.cap[b.room]! * (1 + CONFIG.shop.storey.beauty * b.upper.length)
  points += Math.min(sets, cap * B.setShare)
  return { points, cap, share: Math.min(1, points / cap) }
}
