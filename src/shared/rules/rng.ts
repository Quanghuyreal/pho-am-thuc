/** Bộ sinh số ngẫu nhiên có hạt giống, trạng thái nằm trong ván nên lưu và tải lại vẫn khớp. */
export interface HasRng {
  rng: number
}
export function rnd(s: HasRng): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const rndInt = (s: HasRng, a: number, b: number) => a + Math.floor(rnd(s) * (b - a + 1))
export const rndPick = <T>(s: HasRng, list: readonly T[]): T => list[Math.floor(rnd(s) * list.length)]!
export function rndWeighted(s: HasRng, weights: readonly number[]): number {
  let total = 0
  for (const w of weights) total += w
  let r = rnd(s) * total
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!
    if (r < 0) return i
  }
  return weights.length - 1
}
