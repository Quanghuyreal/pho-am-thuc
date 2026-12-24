/** 12500 -> "12.500" */
export const num = (v: number) => {
  const r = Math.round(v)
  return (r < 0 ? '-' : '') + String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
export const xu = (v: number) => `${num(v)} xu`
/** Lãi luôn có dấu +, lỗ luôn có dấu - */
export const signed = (v: number) => (Math.round(v) > 0 ? '+' : '') + num(v)
export const dec = (v: number, d = 1) => v.toFixed(d).replace('.', ',')
export const pct = (v: number) => `${Math.round(v * 100)}%`
export const mmss = (s: number) => {
  const t = Math.max(0, Math.ceil(s))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const p = (x: number) => String(x).padStart(2, '0')
  return h ? `${h}:${p(m)}:${p(t % 60)}` : `${m}:${p(t % 60)}`
}
