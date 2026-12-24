import { circle, INK, path, rect, svgDoc } from './svg.ts'

const i = (b: string, s = 24) => svgDoc(s, s, b, '0 0 32 32')
export const ICON = {
  xu: i(circle(16, 16, 12, '#F2A922') + rect(12.5, 12.5, 7, 7, 1, '#FFF0C9', INK, 1.6)),
  /** danh tiếng: ngón tay cái giơ lên */
  sao: i(path('M10 14l5 -11q5 0 4 6l-1 4h8q3 1 2 4l-2 8q-1 2 -4 2H10z', '#F2A922') + rect(3, 13, 7, 14, 2, '#4C8C4A')),
  /** Sao Bếp Vàng: huy hiệu tròn có mũ đầu bếp */
  bepvang: i(path('M10 20L7 30l5 -2l4 2.500l4 -2.500l5 2l-3 -10z', '#D9432F', INK, 1.800) + circle(16, 13, 11, '#E0A100') + circle(16, 13, 8.200, '#FFD870', '#B87A10', 1.200) + path('M11.500 14.500a3.300 3.300 0 1 1 1 -6a3.800 3.800 0 0 1 7 0a3.300 3.300 0 1 1 1 6v4h-9z', '#fff', INK, 1.500)),
  da: i(path('M9 5h14l6 8L16 28L3 13z', '#5FC3E4') + path('M3 13h26M9 5l3 8l4 15l4 -15l3 -8M12 13l4 -8l4 8', 'none', INK, 1.300) + path('M10 7l-3 4', 'none', '#fff', 2)),
  cuahang: i(path('M5 11h22l-2 17H7z', '#5FB7B0') + path('M11 14V9a5 5 0 0 1 10 0v5', 'none', INK, 2.600) + circle(16, 20, 4, '#F2A922', INK, 1.600), 26),
  ngay: i(rect(4, 7, 24, 21, 4, '#fff') + path('M4 14h24', 'none', INK, 2) + rect(4, 7, 24, 7, 3, '#D9432F') + path('M10 4v6M22 4v6', 'none', INK, 2.6)),
  gio: i(circle(16, 16, 12, '#fff') + path('M16 9v7l5 3', 'none', INK, 2.6)),
  quan: i(path('M5 14v13h22V14z', '#fff') + path('M3 14L6 5h20l3 9q-3 4 -6.5 0q-3 4 -6.5 0q-3 4 -6.5 0q-3 4 -6.5 0z', '#D9432F') + rect(12, 19, 8, 8, 1, '#F2A922'), 26),
  bando: i(path('M3 8l8 -4l10 4l8 -4v20l-8 4l-10 -4l-8 4z', '#D9EBCF') + path('M11 4v20M21 8v20', 'none', INK, 2) + path('M16 20q-5 -5 -5 -8.500a5 5 0 0 1 10 0q0 3.5 -5 8.500z', '#D9432F') + circle(16, 11.5, 1.8, '#fff', null), 26),
  nhansu: i(path('M4 28q0 -10 12 -10t12 10z', '#4C8C4A') + circle(16, 12, 8, '#F2C196') + path('M7 10q0 -8 9 -8t9 8q-9 -4 -18 0z', '#F2A922'), 26),
  thucdon: i(rect(6, 3, 20, 26, 3, '#FFFBF1') + path('M10 10h12M10 15h12M10 20h8', 'none', '#D9432F', 2.4), 26),
  baocao: i(rect(4, 4, 24, 24, 4, '#FFFBF1') + rect(8, 17, 4, 7, 1, '#4C8C4A', INK, 1.4) + rect(14, 12, 4, 12, 1, '#F2A922', INK, 1.4) + rect(20, 8, 4, 16, 1, '#4C8C4A', INK, 1.4), 26),
  nganhang: i(path('M3 12L16 4l13 8z', '#F2A922') + rect(5, 13, 4, 10, 1, '#FFFBF1', INK, 1.8) + rect(14, 13, 4, 10, 1, '#FFFBF1', INK, 1.8) + rect(23, 13, 4, 10, 1, '#FFFBF1', INK, 1.8) + rect(3, 23, 26, 5, 1, '#F2A922'), 26),
  xoaytrai: i(path('M8 13a10 10 0 1 1 -1 8', 'none', INK, 3.4) + path('M3 7l5 7l7 -3', 'none', INK, 3.4)),
  xoayphai: i(path('M24 13a10 10 0 1 0 1 8', 'none', INK, 3.4) + path('M29 7l-5 7l-7 -3', 'none', INK, 3.4)),
  cong: i(path('M16 6v20M6 16h20', 'none', INK, 4)),
  tru: i(path('M6 16h20', 'none', INK, 4)),
  muctieu: i(circle(16, 16, 12, '#fff') + circle(16, 16, 7.500, '#D9432F') + circle(16, 16, 3, '#fff', null) + path('M16 16L27 5M23 4l4 1l1 4', 'none', INK, 2.200)),
  tim: i(path('M16 27Q3 18 5 10Q8 4 16 10Q24 4 27 10Q29 18 16 27z', '#D9432F'), 20),
  khoa: i(path('M10 14v-4a6 6 0 0 1 12 0v4', 'none', INK, 3) + rect(6, 14, 20, 13, 3, '#F2A922'), 20),
  caidat: i(path('M13 3h6l1 4l4 2l4 -1l3 5l-3 3l0 2l3 3l-3 5l-4 -1l-4 2l-1 4h-6l-1 -4l-4 -2l-4 1l-3 -5l3 -3l0 -2l-3 -3l3 -5l4 1l4 -2z', '#C98B52', INK, 2) + circle(16, 17, 5, '#FFF6E5')),
  dong: i(path('M8 8L24 24M24 8L8 24', 'none', INK, 4)),
  dung: i(rect(8, 6, 6, 20, 2, INK, null) + rect(18, 6, 6, 20, 2, INK, null), 20),
  chay: i(path('M9 5L26 16L9 27z', INK), 20),
  bua: svgDoc(64, 64, path('M50 52L30 28', 'none', INK, 9) + path('M50 52L30 28', 'none', '#C98B52', 5) + `<g transform="rotate(-40 26 22)">${rect(8, 13, 36, 18, 4, '#9A5B2F') + rect(6, 11, 7, 22, 3, '#F2A922') + rect(39, 11, 7, 22, 3, '#F2A922')}</g>` + rect(4, 55, 30, 7, 3, '#9A5B2F')),
}

export const iconPaths: Record<string, string> = {
  denlong: path('M16 3v4M16 25v5', 'none', INK, 1.8) + path('M8 16Q8 7 16 7Q24 7 24 16Q24 25 16 25Q8 25 8 16z', '#fff', INK, 1.8) + path('M13 7.500Q10 16 13 24.500M19 7.500Q22 16 19 24.500', 'none', INK, 1.300),
  la: path('M5 27Q3 10 27 4Q30 24 12 26z', '#fff', INK, 1.8) + path('M5 28Q12 17 24 8M12 20l-1 -7M16 16l-0.500 -6M13 20l8 0M17 15.500l8 -0.500', 'none', INK, 1.3),
  quay: path('M6 14v13h20V14z', '#fff', INK, 1.8) + path('M4 14L7 6h18l3 8z', '#fff', INK, 1.8) + path('M12 6l-1 8M20 6l1 8M11 20h10', 'none', INK, 1.5),
  nonla: path('M3 22Q16 27 29 22L17.5 6Q16 4 14.5 6z', '#fff', INK, 1.8) + path('M8 17Q16 20 24 17', 'none', INK, 1.4),
  sen: path('M16 26Q4 24 4 14Q10 14 12 18Q10 10 16 5Q22 10 20 18Q22 14 28 14Q28 24 16 26z', '#fff', INK, 1.8) + path('M16 26Q12 18 16 10Q20 18 16 26', 'none', INK, 1.3),
  trong: circle(16, 16, 11, '#fff', INK, 1.8) + circle(16, 16, 6, 'none', INK, 1.4) + path('M16 11l1.5 3.4l3.6 .4l-2.7 2.4l.8 3.6l-3.2 -1.9l-3.2 1.9l.8 -3.6l-2.7 -2.4l3.6 -.4z', INK, null),
  ca: path('M4 16Q12 6 22 14L29 8Q27 16 29 24L22 18Q12 26 4 16z', '#fff', INK, 1.8) + circle(10, 15, 1.6, INK, null) + path('M15 12Q18 16 15 20', 'none', INK, 1.3),
}
/** Búa đấu giá đánh dấu lô sắp lên sàn */
export const gavelSvg = () => svgDoc(56, 62, path('M28 60l-6 -9Q4 48 4 26Q4 3 28 3Q52 3 52 26Q52 48 34 51z', '#FFE08A', INK, 2.4) + path('M38 40L24 24', 'none', INK, 7) + path('M38 40L24 24', 'none', '#9A5B2F', 3.6) + `<g transform="rotate(-42 22 21)">${rect(11, 14, 23, 13, 3, '#B5673F', INK, 2)}</g>`)
/** Biểu tượng tròn của người chơi */
export const iconSvg = (color: string, icon: string, size = 28) => svgDoc(size, size, `<circle cx="16" cy="16" r="15" fill="${color}" stroke="${INK}" stroke-width="1.6"/><g transform="translate(3.2 3.2) scale(.8)">${iconPaths[icon]}</g>`, '0 0 32 32')
