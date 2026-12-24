import { circle, INK, path, rect, svgDoc } from '../art/svg.ts'

const i = (b: string, s = 24) => svgDoc(s, s, b, '0 0 32 32')
export const ICON = {
  xu: i(circle(16, 16, 12, '#F2A922') + rect(12.5, 12.5, 7, 7, 1, '#FFF0C9', INK, 1.6)),
  sao: i(path('M16 3l4 8.5l9 1l-6.6 6.2l1.8 9.1L16 23.200l-8.2 4.600l1.8 -9.100L3 12.500l9 -1z', '#F2A922')),
  ngay: i(rect(4, 7, 24, 21, 4, '#fff') + path('M4 14h24', 'none', INK, 2) + rect(4, 7, 24, 7, 3, '#D9432F') + path('M10 4v6M22 4v6', 'none', INK, 2.6)),
  gio: i(circle(16, 16, 12, '#fff') + path('M16 9v7l5 3', 'none', INK, 2.6)),
  quan: i(path('M5 14v13h22V14z', '#fff') + path('M3 14L6 5h20l3 9q-3 4 -6.5 0q-3 4 -6.5 0q-3 4 -6.5 0q-3 4 -6.5 0z', '#D9432F') + rect(12, 19, 8, 8, 1, '#F2A922'), 26),
  bando: i(path('M3 8l8 -4l10 4l8 -4v20l-8 4l-10 -4l-8 4z', '#D9EBCF') + path('M11 4v20M21 8v20', 'none', INK, 2) + path('M16 20q-5 -5 -5 -8.500a5 5 0 0 1 10 0q0 3.5 -5 8.500z', '#D9432F') + circle(16, 11.5, 1.8, '#fff', null), 26),
  nhansu: i(path('M4 28q0 -10 12 -10t12 10z', '#4C8C4A') + circle(16, 12, 8, '#F2C196') + path('M7 10q0 -8 9 -8t9 8q-9 -4 -18 0z', '#F2A922'), 26),
  thucdon: i(rect(6, 3, 20, 26, 3, '#FFFBF1') + path('M10 10h12M10 15h12M10 20h8', 'none', '#D9432F', 2.4), 26),
  baocao: i(rect(4, 4, 24, 24, 4, '#FFFBF1') + rect(8, 17, 4, 7, 1, '#4C8C4A', INK, 1.4) + rect(14, 12, 4, 12, 1, '#F2A922', INK, 1.4) + rect(20, 8, 4, 16, 1, '#4C8C4A', INK, 1.4), 26),
  caidat: i(path('M13 3h6l1 4l4 2l4 -1l3 5l-3 3l0 2l3 3l-3 5l-4 -1l-4 2l-1 4h-6l-1 -4l-4 -2l-4 1l-3 -5l3 -3l0 -2l-3 -3l3 -5l4 1l4 -2z', '#C98B52', INK, 2) + circle(16, 17, 5, '#FFF6E5')),
  dong: i(path('M8 8L24 24M24 8L8 24', 'none', INK, 4)),
  dung: i(rect(8, 6, 6, 20, 2, INK, null) + rect(18, 6, 6, 20, 2, INK, null), 20),
  chay: i(path('M9 5L26 16L9 27z', INK), 20),
  bua: svgDoc(64, 64, path('M50 52L30 28', 'none', INK, 9) + path('M50 52L30 28', 'none', '#C98B52', 5) + `<g transform="rotate(-40 26 22)">${rect(8, 13, 36, 18, 4, '#9A5B2F') + rect(6, 11, 7, 22, 3, '#F2A922') + rect(39, 11, 7, 22, 3, '#F2A922')}</g>` + rect(4, 55, 30, 7, 3, '#9A5B2F')),
}
