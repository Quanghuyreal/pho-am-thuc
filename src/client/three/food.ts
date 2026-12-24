/** Hình món ăn: ghép từ khuôn (tô, đĩa, nồi, xiên, bánh, ly...) + nguyên liệu + màu lấy từ dữ liệu món. */
import type { Dish } from '../../shared/data/dishes.ts'
import { Kit, seeded } from './kit.ts'
import { mix } from './props.ts'

type Shape = 'la' | 'lat' | 'vien' | 'soi' | 'hat' | 'que' | 'tom' | 'ca' | 'trung' | 'khoi' | 'dui' | 'sot' | 'qua' | 'kem' | 'hoa' | 'vong'
const PARTS: Record<string, [Shape, string]> = {
  com: ['hat', '#FFFDF4'], trung: ['trung', '#F5B82E'], rau: ['la', '#5E9E4E'], ca_muoi: ['qua', '#8E6BA8'], bo: ['lat', '#A4543A'], bun: ['soi', '#FFF8E8'], hanh: ['la', '#8BC05A'], heo: ['lat', '#D98A6A'],
  ot: ['que', '#D9432F'], tom: ['tom', '#F08A5D'], bot: ['vien', '#F4E3BE'], gia: ['soi', '#F6F1DC'], mi: ['soi', '#F2C65A'], dau: ['vien', '#8A5A3A'], nam: ['lat', '#C9A27A'], cua: ['khoi', '#E8694F'],
  cachua: ['qua', '#E0523C'], nep: ['hat', '#F7F0D6'], ga: ['dui', '#D99A4E'], gao: ['hat', '#FFF9EA'], duadu: ['que', '#F2A14A'], dualeo: ['lat', '#9CCB6B'], rongbien: ['lat', '#2F5D3A'], ca: ['ca', '#E9A08A'],
  bapcai: ['la', '#B9D98A'], sot: ['sot', '#B5472E'], bachtuoc: ['vong', '#C46A7E'], he: ['la', '#4C8C4A'], dauhu: ['khoi', '#FFF1CF'], khoai: ['que', '#F2D06B'], cari: ['sot', '#E3A12B'], carot: ['que', '#F08A2E'],
  catim: ['lat', '#6E4A86'], otchuong: ['que', '#E5532D'], thila: ['la', '#7FB069'], vit: ['dui', '#A8562C'], dua: ['khoi', '#F6D34E'], toi: ['vien', '#FBF3DC'], chanh: ['lat', '#C6DB4F'], luon: ['lat', '#7A4A2C'],
  sam: ['que', '#E0BF85'], bo_sua: ['khoi', '#FBE48A'], phomai: ['khoi', '#F7C948'], tomhum: ['tom', '#D9432F'], yen: ['sot', '#F6EBD2'], sen: ['hoa', '#F2A3BE'], baongu: ['lat', '#D8B98C'], gung: ['que', '#E8C772'],
  trungca: ['hat', '#E8562E'], cucai: ['lat', '#FDF6EE'], tieu: ['hat', '#4A3A32'], la: ['la', '#3F7D44'], cuu: ['lat', '#8E4632'], hatdieu: ['vien', '#E8CF9B'], muoi: ['hat', '#FFFFFF'], oliu: ['vien', '#55603A'],
  cuden: ['lat', '#8E2F56'], xucxich: ['que', '#B4452F'], so: ['vong', '#F0D9B8'], oc: ['vong', '#8A6A4A'], hau: ['sot', '#D9D3C4'], gan: ['lat', '#8A4B40'], namcuc: ['vien', '#3E302A'], ngo: ['hat', '#F6C534'],
  quabo: ['lat', '#A9CF5F'], chuoi: ['que', '#F7DC6F'], thom: ['khoi', '#F6CE3E'], luu: ['hat', '#C22F45'], me: ['hat', '#F3E6C2'], dauga: ['vien', '#E3BE79'], luami: ['hat', '#D9B36A'], matong: ['sot', '#E9A21F'],
  man: ['qua', '#7A2F55'], dadieu: ['lat', '#93402F'], dauden: ['vien', '#3B2A2E'], da: ['khoi', '#DDF1F7'], buoi: ['khoi', '#F9D7A8'], sua: ['sot', '#FFFDF6'], vai: ['vien', '#FFF6F2'], nhan: ['vien', '#F6E6C8'],
  mit: ['que', '#F4B93A'], bap: ['hat', '#F6D04A'], tra: ['la', '#6E8F3C'], tranchau: ['vien', '#33221E'], khoaimon: ['khoi', '#B79AC8'], matcha: ['sot', '#8FB552'], dao: ['qua', '#F6A77E'], cam: ['lat', '#F59A2E'],
  caphe: ['vien', '#5B3A28'], kem: ['kem', '#FFF3DA'], socola: ['khoi', '#5A3423'], dautay: ['qua', '#DE3B45'], hanhnhan: ['vien', '#D9A66A'], cherry: ['qua', '#B3202E'], bo_trai: ['lat', '#A9CF5F'], xoai: ['khoi', '#F9B233'], hatde: ['vien', '#8A5530'],
}
const FALLBACK: [Shape, string] = ['vien', '#D9A55E']
export const knownPart = (p: string) => p in PARTS
const HALF = Math.PI / 2

/** Một phần nguyên liệu nằm quanh (x, y, z), rộng chừng 0,1 */
function put(k: Kit, [kind, c]: [Shape, string], x: number, y: number, z: number, s: number, r: () => number) {
  const a = r() * 6.28
  const at = (d: number, t: number): [number, number] => [x + Math.cos(a + t) * d * s, z + Math.sin(a + t) * d * s]
  const lite = mix(c, '#ffffff', 0.2)
  switch (kind) {
    case 'la':
      for (let i = 0; i < 3; i++) {
        const [u, v] = at(0.026, i * 2.1)
        k.sph(0.036 * s, i ? c : lite, u, y + 0.016 * s, v, { s: [0.6, 0.35, 1.3], ry: -a - i * 2.1, rx: 0.5, seg: 6, seg2: 4 })
      }
      return
    case 'lat':
      for (const t of [0, Math.PI]) {
        const [u, v] = at(0.026, t)
        k.cyl(0.038 * s, 0.038 * s, 0.013 * s, t ? lite : c, u, y + (t ? 0.008 * s : 0), v, { seg: 9, rx: 0.22, ry: a })
      }
      return
    case 'vien':
      for (let i = 0; i < 3; i++) {
        const [u, v] = at(0.03, i * 2.1)
        k.sph(0.027 * s, i ? c : lite, u, y + 0.02 * s, v, { seg: 7, seg2: 5 })
      }
      return
    case 'soi':
      for (let i = 0; i < 3; i++) k.tor((0.024 + i * 0.015) * s, 0.0085 * s, i % 2 ? lite : c, x + (r() - 0.5) * 0.03 * s, y + 0.01 + i * 0.004, z + (r() - 0.5) * 0.03 * s, { rx: HALF + (r() - 0.5) * 0.3, seg: 10 })
      return
    case 'hat':
      for (let i = 0; i < 8; i++) {
        const [u, v] = at(0.055 * Math.sqrt(r()), i * 2.4)
        k.sph(0.0125 * s, i % 3 ? c : lite, u, y + 0.007, v, { s: [1.3, 0.9, 0.9], seg: 5, seg2: 3 })
      }
      return
    case 'que':
      for (let i = -1; i < 2; i++) k.box(0.1 * s, 0.018 * s, 0.018 * s, i ? c : lite, x, y + (i + 1) * 0.006, z + i * 0.018 * s, { r: 0.007 * s, ry: a + i * 0.4 })
      return
    case 'tom':
      k.tor(0.032 * s, 0.017 * s, c, x, y + 0.016 * s, z, { rx: HALF, rz: a, arc: 4.2, seg: 9 }).sph(0.02 * s, lite, x + Math.cos(a) * 0.032 * s, y + 0.016 * s, z + Math.sin(a) * 0.032 * s, { seg: 6, seg2: 4 })
      return
    case 'ca':
      k.sph(0.05 * s, c, x, y + 0.02 * s, z, { s: [1.5, 0.5, 0.7], ry: -a, seg: 9, seg2: 6 }).box(0.045 * s, 0.012 * s, 0.05 * s, mix(c, '#000000', 0.15), x - Math.cos(a) * 0.08 * s, y + 0.014 * s, z - Math.sin(a) * 0.08 * s, { r: 0, ry: -a + 0.78 }).sph(0.007 * s, '#2d1c15', x + Math.cos(a) * 0.05 * s, y + 0.042 * s, z + Math.sin(a) * 0.05 * s, { seg: 4, seg2: 3 })
      return
    case 'trung':
      k.cyl(0.052 * s, 0.054 * s, 0.012 * s, '#fffdf6', x, y, z, { seg: 11 }).sph(0.024 * s, c, x, y + 0.013 * s, z, { s: [1, 0.7, 1], seg: 8, seg2: 5 })
      return
    case 'khoi':
      for (let i = 0; i < 3; i++) {
        const [u, v] = at(i < 2 ? 0.026 : 0, i * Math.PI)
        k.box(0.038 * s, 0.034 * s, 0.038 * s, i < 2 ? c : lite, u, y + (i < 2 ? 0 : 0.032 * s), v, { r: 0.006 * s, ry: a + i })
      }
      return
    case 'dui':
      k.sph(0.04 * s, c, x, y + 0.028 * s, z, { s: [1.35, 0.85, 0.95], ry: -a, seg: 8, seg2: 6 }).cyl(0.009 * s, 0.009 * s, 0.06 * s, '#fff6e5', x + Math.cos(a) * 0.065 * s, y, z + Math.sin(a) * 0.065 * s, { rz: -HALF, ry: -a, seg: 5 }).sph(0.015 * s, '#fff6e5', x + Math.cos(a) * 0.095 * s, y + 0.03 * s, z + Math.sin(a) * 0.095 * s, { seg: 5, seg2: 4 })
      return
    case 'sot':
      k.sph(0.06 * s, c, x, y + 0.002, z, { s: [1.15, 0.18, 0.85], ry: a, seg: 9, seg2: 4 })
      return
    case 'qua':
      k.sph(0.036 * s, c, x, y + 0.03 * s, z, { seg: 8, seg2: 6 }).box(0.006, 0.02 * s, 0.006, '#4c8c4a', x, y + 0.062 * s, z, { r: 0, rz: 0.3 })
      return
    case 'kem':
      k.sph(0.052 * s, c, x, y + 0.036 * s, z, { seg: 10, seg2: 7 }).tor(0.045 * s, 0.011 * s, mix(c, '#000000', 0.08), x, y + 0.016 * s, z, { rx: HALF, seg: 11 })
      return
    case 'hoa':
      for (let i = 0; i < 5; i++) {
        const [u, v] = at(0.026, i * 1.257)
        k.sph(0.022 * s, i % 2 ? c : lite, u, y + 0.014 * s, v, { s: [1, 0.6, 1], seg: 6, seg2: 4 })
      }
      k.sph(0.014 * s, '#f2a922', x, y + 0.022 * s, z, { seg: 5, seg2: 4 })
      return
    case 'vong':
      for (const t of [0, Math.PI]) {
        const [u, v] = at(0.03, t)
        k.tor(0.024 * s, 0.012 * s, t ? lite : c, u, y + 0.014 * s, v, { rx: HALF + 0.3, seg: 9 })
      }
      return
  }
}
const soupOf = (d: Dish) => (d.parts.some((p) => ['cari', 'ot', 'sot', 'cachua', 'me'].includes(p)) ? '#d9763a' : d.parts.some((p) => ['cuden', 'luu'].includes(p)) ? '#a83a5a' : d.parts.some((p) => ['sua', 'dua', 'kem'].includes(p)) ? '#f6e8cc' : '#e3b062')
const LIQUID: Record<string, string> = { caphe: '#6A432C', matcha: '#9DBE63', tra: '#C98A3E', khoaimon: '#C3A6D4', socola: '#6B3F2A', dautay: '#EE8C94', cam: '#F7A93E', dao: '#F6B78C', xoai: '#F8BE4A', chanh: '#DDE88A', sua: '#FBF1DD', cachua: '#D9432F', dua: '#FBF6E6', vai: '#F9DDE0', luu: '#B92F48', bo_trai: '#BFD98A', quabo: '#BFD98A' }

/** Chỗ đặt nguyên liệu: [x, z] và độ cao mặt, cỡ */
interface Mold { spots: [number, number][]; y: number; s: number }
const ring = (n: number, r: number, t = 0.5): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos(t + (i * 2 * Math.PI) / n) * r, Math.sin(t + (i * 2 * Math.PI) / n) * r])

function mold(k: Kit, d: Dish): Mold {
  const rim = d.scale === 'sangTrong' ? '#e0a92e' : d.scale === 'trungLuu' ? '#4e8fcb' : d.scale === 'phu' ? '#e87a9a' : '#d9432f'
  const W = '#fbfbf6'
  const plate = (R = 0.2) => k.cyl(R, R * 0.62, 0.028, W, 0, 0, 0, { seg: 20 }).tor(R * 0.97, 0.009, rim, 0, 0.028, 0, { rx: HALF, seg: 22 }).cyl(R * 0.74, R * 0.74, 0.004, '#f0e9da', 0, 0.027, 0, { seg: 18 })
  const rice = d.parts[0] === 'com'
  switch (d.mold) {
    case 'to':
      k.cyl(0.19, 0.095, 0.12, W, 0, 0.012, 0, { seg: 20 }).cyl(0.09, 0.1, 0.02, W, 0, 0, 0, { seg: 12 }).tor(0.19, 0.012, rim, 0, 0.132, 0, { rx: HALF, seg: 22 }).tor(0.155, 0.006, rim, 0, 0.082, 0, { rx: HALF, seg: 20 }).cyl(0.176, 0.176, 0.008, rice ? '#f8f1dd' : soupOf(d), 0, 0.126, 0, { seg: 20 })
      return { spots: ring(4, 0.09), y: 0.134, s: 1.1 }
    case 'chao':
      k.cyl(0.21, 0.14, 0.07, '#4b4244', 0, 0, 0, { seg: 18 }).tor(0.21, 0.012, '#2f2a2b', 0, 0.07, 0, { rx: HALF, seg: 20 }).cyl(0.18, 0.18, 0.006, '#7a5a48', 0, 0.062, 0, { seg: 18 }).box(0.2, 0.026, 0.04, '#8a5530', 0.29, 0.055, 0, { r: 0.012, rz: 0.12 })
      return { spots: ring(4, 0.095), y: 0.068, s: 1.2 }
    case 'noi':
    case 'lau': {
      const c = d.mold === 'lau' ? '#c9cdd0' : '#b5673f'
      if (d.mold === 'lau') k.cyl(0.13, 0.17, 0.08, '#8a5530', 0, 0, 0, { seg: 12 }).tor(0.13, 0.016, '#ff9a3c', 0, 0.06, 0, { rx: HALF, seg: 12 })
      const y = d.mold === 'lau' ? 0.08 : 0
      k.cyl(0.19, 0.17, 0.13, c, 0, y, 0, { seg: 18 }).tor(0.19, 0.013, mix(c, '#ffffff', 0.35), 0, y + 0.13, 0, { rx: HALF, seg: 20 }).cyl(0.176, 0.176, 0.008, soupOf(d), 0, y + 0.124, 0, { seg: 18 })
      for (const s of [-1, 1]) k.box(0.05, 0.024, 0.08, mix(c, '#000000', 0.25), s * 0.21, y + 0.08, 0, { r: 0.01 })
      if (d.mold === 'lau') k.cyl(0.03, 0.045, 0.1, c, 0, y + 0.12, 0, { seg: 9 })
      return { spots: ring(4, 0.1), y: y + 0.132, s: 1.05 }
    }
    case 'la':
      k.sph(0.24, '#5e9e4e', 0, 0.008, 0, { s: [1.1, 0.05, 0.75], seg: 14, seg2: 6 }).box(0.48, 0.006, 0.012, '#9ccb6b', 0, 0.018, 0, { r: 0 })
      for (let i = -3; i < 4; i++) k.box(0.006, 0.005, 0.26 - Math.abs(i) * 0.04, '#7fb85c', i * 0.06, 0.018, 0, { r: 0, ry: 0.3 })
      return { spots: [[-0.12, 0.02], [0.12, -0.02], [0, 0.07], [0, -0.07]], y: 0.022, s: 1.25 }
    case 'xien':
      plate(0.21)
      for (let i = 0; i < 3; i++) k.cyl(0.006, 0.006, 0.42, '#d9b36a', 0.02, -0.16 + 0.015, -0.085 + i * 0.085, { rz: HALF, seg: 5, s: [1, 1, 1] })
      return { spots: [[-0.1, -0.085], [0.02, -0.085], [0.12, -0.085], [-0.1, 0], [0.02, 0], [0.12, 0], [-0.1, 0.085], [0.02, 0.085], [0.12, 0.085]], y: 0.036, s: 0.85 }
    case 'cuon':
      plate(0.21)
      for (let i = 0; i < 3; i++) k.cyl(0.036, 0.036, 0.23, '#f8ecce', -0.085 + i * 0.085, -0.045 + 0.0, 0, { rx: HALF, seg: 10 }).cyl(0.029, 0.029, 0.235, '#a9cf7c', -0.085 + i * 0.085, -0.045, 0, { rx: HALF, seg: 8 })
      return { spots: [[-0.085, 0.02], [0, -0.03], [0.085, 0.02]], y: 0.1, s: 0.6 }
    case 'banhmi':
      k.box(0.46, 0.03, 0.22, '#c79558', 0, 0, 0, { r: 0.012 }).sph(0.1, '#d08a42', 0, 0.055, 0, { s: [2, 0.42, 0.95], seg: 14, seg2: 7 }).sph(0.1, '#e5a95a', 0, 0.125, -0.02, { s: [2, 0.5, 0.92], seg: 14, seg2: 7, rx: -0.25 })
      for (let i = -1; i < 2; i++) k.box(0.05, 0.008, 0.075, '#fbe3b4', i * 0.095, 0.17 - Math.abs(i) * 0.012, -0.03, { r: 0, ry: 0.5, rx: -0.2 })
      return { spots: [[-0.12, 0.066], [-0.03, 0.072], [0.055, 0.072], [0.135, 0.066]], y: 0.078, s: 0.85 }
    case 'pizza':
      k.cyl(0.235, 0.235, 0.022, '#d9994e', 0, 0, 0, { seg: 22 }).tor(0.222, 0.02, '#e0a458', 0, 0.022, 0, { rx: HALF, seg: 22 }).cyl(0.205, 0.205, 0.008, '#c93a2a', 0, 0.018, 0, { seg: 20 }).cyl(0.192, 0.192, 0.008, '#f6ce6a', 0, 0.022, 0, { seg: 16 })
      for (let i = 0; i < 3; i++) k.box(0.4, 0.004, 0.006, '#c98540', 0, 0.03, 0, { r: 0, ry: (i * Math.PI) / 3 })
      return { spots: ring(6, 0.115), y: 0.032, s: 0.85 }
    case 'banh':
      plate(0.2)
      k.cyl(0.125, 0.135, 0.085, '#e6b566', 0, 0.028, 0, { seg: 18 }).cyl(0.118, 0.126, 0.014, '#fbe3b4', 0, 0.112, 0, { seg: 18 })
      return { spots: ring(3, 0.06), y: 0.126, s: 0.95 }
    case 'khay':
      k.box(0.46, 0.035, 0.32, '#8a5530', 0, 0, 0, { r: 0.014 }).box(0.41, 0.006, 0.27, '#f2ddb0', 0, 0.034, 0, { r: 0 })
      for (const s of [-1, 1]) k.box(0.46, 0.05, 0.02, '#7a4526', 0, 0, s * 0.155, { r: 0.008 })
      k.cyl(0.04, 0.03, 0.028, W, 0.15, 0.04, 0.07, { seg: 9 }).cyl(0.034, 0.034, 0.004, '#5a3521', 0.15, 0.066, 0.07, { seg: 9 })
      return { spots: [[-0.14, -0.05], [-0.01, -0.06], [0.13, -0.06], [-0.13, 0.07], [0.01, 0.06]], y: 0.041, s: 1.05 }
    case 'vi':
      k.cyl(0.215, 0.2, 0.06, '#4b4244', 0, 0, 0, { seg: 18 }).cyl(0.195, 0.195, 0.01, '#ff8a3c', 0, 0.053, 0, { seg: 16 })
      for (let i = -3; i < 4; i++) k.box(2 * Math.sqrt(0.2 ** 2 - (i * 0.055) ** 2), 0.01, 0.014, '#a7a0a1', 0, 0.064, i * 0.055, { r: 0 })
      return { spots: ring(4, 0.1), y: 0.074, s: 1.25 }
    case 'thoto':
      k.cyl(0.2, 0.15, 0.13, '#c96f3f', 0, 0, 0, { seg: 18 }).tor(0.2, 0.018, '#a9562f', 0, 0.13, 0, { rx: HALF, seg: 20 }).tor(0.183, 0.008, '#ebba8a', 0, 0.075, 0, { rx: HALF, seg: 18 }).cyl(0.18, 0.18, 0.008, '#e3a12b', 0, 0.122, 0, { seg: 18 })
      for (const s of [-1, 1]) k.box(0.05, 0.03, 0.07, '#a9562f', s * 0.215, 0.09, 0, { r: 0.012 })
      return { spots: ring(4, 0.09), y: 0.13, s: 1.05 }
    case 'tagine':
      k.cyl(0.21, 0.17, 0.055, '#a9562f', 0, 0, 0, { seg: 18 }).cyl(0.18, 0.18, 0.008, '#e3a12b', 0, 0.05, 0, { seg: 16 }).cyl(0.02, 0.12, 0.2, '#c96f3f', -0.06, 0.07, -0.07, { seg: 14, rz: 0.35 }).sph(0.028, '#ebba8a', -0.13, 0.27, -0.07, { seg: 7, seg2: 5 })
      return { spots: [[0.09, 0.06], [-0.04, 0.12], [0.13, -0.05]], y: 0.058, s: 1.1 }
    case 'ly': {
      const c = LIQUID[d.parts.find((p) => p in LIQUID) ?? ''] ?? '#D9A25E'
      k.cyl(0.092, 0.068, 0.24, c, 0, 0.012, 0, { seg: 14 }).cyl(0.07, 0.072, 0.014, '#ffffff', 0, 0, 0, { seg: 14 }).tor(0.094, 0.008, '#ffffff', 0, 0.255, 0, { rx: HALF, seg: 16 }).cyl(0.082, 0.076, 0.07, mix(c, '#3b2418', 0.22), 0, 0.013, 0, { seg: 14, s: [1.015, 1, 1.015] })
      k.cyl(0.011, 0.011, 0.24, '#d9432f', 0.03, 0.18, -0.02, { seg: 6, rz: -0.22 })
      return { spots: [[-0.03, 0.02], [0.035, 0.035], [0, -0.04]], y: 0.252, s: 0.8 }
    }
    case 'tach': {
      const c = LIQUID[d.parts.find((p) => p in LIQUID) ?? ''] ?? '#D9A25E'
      k.cyl(0.17, 0.12, 0.02, W, 0, 0, 0, { seg: 18 }).tor(0.166, 0.007, rim, 0, 0.02, 0, { rx: HALF, seg: 18 }).cyl(0.105, 0.07, 0.12, W, 0, 0.02, 0, { seg: 16 }).tor(0.045, 0.013, W, 0.115, 0.085, 0, { seg: 10 }).cyl(0.096, 0.096, 0.006, c, 0, 0.135, 0, { seg: 16 })
      k.tor(0.045, 0.008, mix(c, '#ffffff', 0.55), 0, 0.142, 0, { rx: HALF, seg: 12 }).sph(0.018, mix(c, '#ffffff', 0.65), 0, 0.142, 0, { s: [1, 0.3, 1], seg: 7, seg2: 4 }).box(0.13, 0.008, 0.018, '#c9d0cd', -0.02, 0.026, 0.13, { r: 0 })
      return { spots: [[0.02, -0.03]], y: 0.143, s: 0.55 }
    }
    case 'oc':
      k.cyl(0.085, 0.012, 0.2, '#e3a95a', 0, 0.05, 0, { seg: 14 }).tor(0.083, 0.012, '#c98540', 0, 0.245, 0, { rx: HALF, seg: 14 }).cyl(0.08, 0.1, 0.06, '#c9d0cd', 0, 0, 0, { seg: 14 })
      return { spots: [[-0.04, 0.01], [0.04, 0.01], [0, -0.01]], y: 0.25, s: 1 }
    default:
      plate()
      return { spots: ring(4, 0.085), y: 0.033, s: 1.25 }
  }
}

/** Một phần ăn, gốc ở giữa đáy, rộng chừng 0,45 */
export function dishKit(d: Dish): Kit {
  const k = new Kit()
  const m = mold(k, d)
  const r = seeded([...d.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7))
  const drink = d.mold === 'ly' || d.mold === 'tach'
  const parts = drink ? d.parts.slice(1) : d.parts
  if (!parts.length) return k
  m.spots.forEach(([x, z], i) => {
    const part = parts[i % parts.length]!
    if (drink && i >= parts.length) return
    // viên kem trên ốc quế xếp chồng lên nhau
    const y = d.mold === 'oc' && i === 2 ? m.y + 0.06 : m.y
    put(k, PARTS[part] ?? FALLBACK, x, y, z, m.s * (0.94 + r() * 0.14), r)
  })
  return k
}
/** Chồng chén đĩa bẩn */
export const dirtyKit = () => {
  const k = new Kit()
  k.cyl(0.17, 0.11, 0.024, '#efe9dc', 0, 0, 0, { seg: 14 }).cyl(0.12, 0.06, 0.07, '#dfeef2', -0.03, 0.024, 0.02, { seg: 12 }).cyl(0.1, 0.1, 0.006, '#c9a06a', -0.03, 0.09, 0.02, { seg: 10 }).cyl(0.045, 0.035, 0.1, '#cfe3e6', 0.13, 0, -0.1, { seg: 8 })
  k.box(0.2, 0.01, 0.012, '#a9703f', 0.02, 0.1, 0.02, { r: 0, ry: 0.5, rz: 0.1 }).box(0.09, 0.004, 0.07, '#ffffff', 0.12, 0.004, 0.13, { r: 0, ry: 0.6 })
  return k
}
