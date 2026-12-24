/** Toàn bộ màu, chữ, khoảng cách của game. CSS và cảnh 3D đều lấy từ đây. */

export const COLORS = {
  cream: '#FFF6E5',
  creamDeep: '#F8E8C9',
  paper: '#FFFBF1',
  ink: '#3B2418',
  inkSoft: '#6B4A36',
  line: '#E2C9A0',
  tomato: '#D9432F',
  tomatoDeep: '#BC3424',
  turmeric: '#F2A922',
  turmericSoft: '#FCE1A6',
  leaf: '#4C8C4A',
  leafDeep: '#38703A',
  leafSoft: '#D9EBCF',
  tomatoSoft: '#FADBD2',
  profit: '#2F6B2F',
  loss: '#B02A1B',
  wood: '#9A5B2F',
  woodDark: '#5E3318',
  woodLight: '#C98B52',
  white: '#FFFFFF',
  gold: '#E0A100',
  silver: '#9AA7B0',
  bronze: '#B87333',
} as const

/** Sáu màu đối thủ chính, mỗi người kèm một biểu tượng để người mù màu phân biệt; màu thứ bảy dùng chung cho nhà đầu tư nhỏ */
export const PLAYER_STYLES = [
  { name: 'Xanh dương', color: '#2F6FD0', soft: '#CFE0FA', icon: 'nonla', iconName: 'Nón lá' },
  { name: 'Tím', color: '#8445B8', soft: '#E6D5F3', icon: 'sen', iconName: 'Hoa sen' },
  { name: 'Cam', color: '#BD5200', soft: '#FFDDBE', icon: 'trong', iconName: 'Trống đồng' },
  { name: 'Xanh ngọc', color: '#0B7F7C', soft: '#C4ECE8', icon: 'ca', iconName: 'Cá chép' },
  { name: 'Hồng sẫm', color: '#C02672', soft: '#F9D3E4', icon: 'denlong', iconName: 'Đèn lồng' },
  { name: 'Xanh ô liu', color: '#5D7210', soft: '#E3EBBE', icon: 'la', iconName: 'Lá chuối' },
  { name: 'Xám nâu', color: '#6F665E', soft: '#E6DFD6', icon: 'quay', iconName: 'Quầy nhỏ' },
] as const

/** Độ hiếm nhân viên C, B, A, S, SS, SSS, SSS+: luôn đi kèm chữ, không chỉ dựa vào màu. [nền nhãn, chữ] */
export const RARITY_STYLES = [
  ['#666C73', '#FFFFFF'], ['#38703A', '#FFFFFF'], ['#2460B8', '#FFFFFF'], ['#7A3AB0', '#FFFFFF'], ['#EDB21E', '#3B2418'], ['#B8281A', '#FFFFFF'], ['#3B2418', '#FFF6E5'],
] as const

export const ZONE_COLORS = {
  ngoaiO: { ground: '#A9CF7F', groundDark: '#8FB967' },
  sinhVien: { ground: '#E6D3B8', groundDark: '#CDB48F' },
  khuPho: { ground: '#E9CFA0', groundDark: '#D6B680' },
  hanhChinh: { ground: '#C3D3DE', groundDark: '#A2B7C6' },
  nhaGiau: { ground: '#CBE0B4', groundDark: '#E0A100' },
  trungTam: { ground: '#CFC6CE', groundDark: '#B4A9B6' },
} as const

export const FONTS = {
  title: "'Baloo 2', 'Be Vietnam Pro', system-ui, sans-serif",
  body: "'Be Vietnam Pro', system-ui, sans-serif",
} as const

export const SPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const
export const RADIUS = { s: 8, m: 14, l: 20, pill: 999 } as const
export const SIZE = { tap: 44, textMin: 14, text: 15, textL: 18, title: 22, titleL: 34, panel: 392, topbar: 56, navbar: 68 } as const

/** Cặp màu chữ / nền dùng trong giao diện; test kiểm tra tất cả đạt tương phản 4,5:1 */
export const TEXT_PAIRS: [string, string][] = [
  [COLORS.ink, COLORS.cream],
  [COLORS.ink, COLORS.creamDeep],
  [COLORS.ink, COLORS.turmeric],
  [COLORS.ink, COLORS.turmericSoft],
  [COLORS.ink, COLORS.leafSoft],
  [COLORS.ink, COLORS.tomatoSoft],
  [COLORS.inkSoft, COLORS.cream],
  [COLORS.inkSoft, COLORS.creamDeep],
  [COLORS.white, COLORS.tomatoDeep],
  [COLORS.white, COLORS.leafDeep],
  [COLORS.cream, COLORS.woodDark],
  [COLORS.profit, COLORS.cream],
  [COLORS.profit, COLORS.paper],
  [COLORS.profit, COLORS.creamDeep],
  [COLORS.loss, COLORS.cream],
  [COLORS.loss, COLORS.paper],
  [COLORS.loss, COLORS.creamDeep],
  ...RARITY_STYLES.map((r) => [r[1], r[0]] as [string, string]),
  ...PLAYER_STYLES.map((p) => [COLORS.white, p.color] as [string, string]),
  ...PLAYER_STYLES.map((p) => [COLORS.ink, p.soft] as [string, string]),
]

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

export function applyTheme(root: HTMLElement = document.documentElement) {
  const set = (k: string, v: string) => root.style.setProperty(k, v)
  for (const [k, v] of Object.entries(COLORS)) set(`--c-${kebab(k)}`, v)
  for (const [k, v] of Object.entries(FONTS)) set(`--f-${k}`, v)
  for (const [k, v] of Object.entries(SPACE)) set(`--s-${k}`, v + 'px')
  for (const [k, v] of Object.entries(RADIUS)) set(`--r-${k}`, v + 'px')
  for (const [k, v] of Object.entries(SIZE)) set(`--z-${kebab(k)}`, v + 'px')
  PLAYER_STYLES.forEach((p, i) => {
    set(`--p${i}`, p.color)
    set(`--p${i}-soft`, p.soft)
  })
  RARITY_STYLES.forEach((c, i) => {
    set(`--r${i}`, c[0])
    set(`--r${i}t`, c[1])
  })
}

export const hex = (c: string) => parseInt(c.slice(1), 16)
