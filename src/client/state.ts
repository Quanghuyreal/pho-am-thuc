import type { LobbyView, Live, SavedGame } from '../shared/protocol.ts'
import type { ShopGroup } from '../shared/data/shop.ts'
import type { Cuisine, EnhanceResult, Feature, Placed, PromoKind, ShopKind } from '../shared/types.ts'
import type { Quality } from './three/stage.ts'
import type { LayerId } from './ui/layers.ts'
import type { ClientView } from '../shared/view.ts'

export type PanelId = 'quan' | 'bando' | 'nhansu' | 'thucdon' | 'cuahang' | 'baocao' | 'nganhang' | 'hoso'
export type ShopFilter = 'tatca' | 'vande' | 'lo' | 'sao'
export interface Settings {
  music: number
  sfx: number
  muted: boolean
  still: boolean
  /** nhãn độ hiếm và vòng sáng của nhân viên */
  tags: boolean
  quality: 'auto' | Quality
  autoReport: boolean
  tutorialDone: boolean
}
const load = (): Settings => {
  const d: Settings = { music: 0.5, sfx: 0.7, muted: false, still: matchMedia('(prefers-reduced-motion: reduce)').matches, tags: true, quality: 'auto', autoReport: true, tutorialDone: false }
  try {
    return { ...d, ...JSON.parse(localStorage.getItem('pat-settings') ?? '{}') }
  } catch {
    return d
  }
}
const profile = () => {
  try {
    return JSON.parse(localStorage.getItem('pat-profile') ?? '{}') as { name?: string; shop?: string; cuisine?: Cuisine }
  } catch {
    return {}
  }
}

/** Trạng thái phía trình duyệt: dữ liệu server gửi về và lựa chọn giao diện */
export const S = {
  screen: 'home' as 'home' | 'lobby' | 'game',
  homeTab: 'may' as 'may' | 'ban' | 'tiep',
  view: null as ClientView | null,
  live: null as Live | null,
  lobby: null as LobbyView | null,
  saves: [] as SavedGame[],
  online: false,
  panel: null as PanelId | null,
  autoOpened: false,
  /** chi nhánh của mình đang xem */
  branch: null as number | null,
  /** quán đang chiếu trên màn hình, có thể là quán đối thủ */
  focus: null as number | null,
  lot: null as number | null,
  /** chương trình tiếp thị đang chọn, người chạy và ngày bắt đầu */
  promoKind: 'pheBinh' as PromoKind,
  promoStaff: '',
  promoDay: '',
  /** người đang mở thẻ đầy đủ trong danh sách */
  staffOpen: null as number | null,
  staffTab: 'doi' as 'doi' | 'cho' | 'moi',
  roleFilter: 'all',
  rarityFilter: 'all',
  starFilter: 'all',
  branchFilter: 'quan' as 'quan' | 'tatca',
  staffSort: 'bac' as 'bac' | 'cap' | 'luong' | 'vui',
  /** số thẻ đang hiện trong danh sách dài */
  more: 12,
  /** danh sách tóm tắt mọi quán, bộ lọc và các quán đang chọn để áp dụng hàng loạt */
  listMode: false,
  shopFilter: 'tatca' as ShopFilter,
  picked: [] as number[],
  bulkMul: 1,
  menuTab: 'ban' as 'ban' | 'mon',
  dishScale: 'all',
  dishCountry: 'all',
  dishOwned: 'all' as 'all' | 'co' | 'chua' | 'mua',
  dishQuery: '',
  store: 'ban' as ShopGroup | 'sao',
  /** cấp bộ bàn ghế đang xem trong cửa hàng */
  setTier: 1,
  /** loại quán đang chọn để xây trên lô đất */
  kind: null as ShopKind | null,
  /** nhân viên đang chọn skill */
  skillFor: null as number | null,
  smash: null as null | { id: number; phase: 'san' | 'dap' | 'ok' | 'hong'; result: EnhanceResult | null; budget: number; from: { rarity: number; star: number } | null },
  /** bản nháp khi sắp xếp quán */
  edit: null as null | { branch: number; size: number; floor: number; items: Placed[]; sel: number | null; style: number | null; dirty: boolean },
  /** tầng đang xem trong quán, 0 là tầng trệt */
  floor: 0,
  welcoming: false,
  auction: null as number | null,
  auctionMin: false,
  confirm: '',
  wageEdit: {} as Record<number, number>,
  /** giá món đang kéo, chưa gửi */
  priceEdit: {} as Record<string, number>,
  maxBid: '',
  /** bảng Ngân hàng: đang vay mới, gộp khoản hay đổi tài sản */
  bank: { mode: 'vay' as 'vay' | 'gop' | 'doi', amount: 500, aid: Infinity, lots: [] as number[], merge: [] as number[], loan: null as number | null },
  /** lớp dữ liệu đang phủ lên bản đồ */
  layer: null as LayerId | null,
  /** mức đồ họa đang chạy thật */
  quality: 'vua' as Quality,
  modal: null as null | 'caidat' | 'huongdan' | 'thoat' | 'tin' | 'ungho',
  /** phần vừa mở, chờ giới thiệu bằng thẻ */
  unlocks: [] as Feature[],
  /** tin của người khác, gom lại thay vì hiện từng tin */
  news: [] as { id: number; day: number; text: string; fresh: boolean }[],
  profileTab: 'cap' as 'cap' | 'khach' | 'thanhtuu',
  /** đang ngắm thử một món làm đẹp chưa mua */
  preview: null as null | string,
  endClosed: false,
  tut: -1,
  renaming: false,
  settings: load(),
  form: {
    name: profile().name ?? '', shop: profile().shop ?? '', cuisine: (profile().cuisine ?? 'chauA') as Cuisine, hours: 3, custom: false, endless: false, small: 6, openAll: false, more: false, code: new URLSearchParams(location.search).get('phong')?.toUpperCase().slice(0, 6) ?? '',
    bots: [{ level: 'vua', on: true }, { level: 'vua', on: true }, { level: 'vua', on: true }, { level: 'vua', on: false }, { level: 'vua', on: false }] as { level: 'de' | 'vua' | 'kho'; on: boolean }[],
  },
}
if (S.form.code) S.homeTab = 'ban'

export function saveSettings() {
  try {
    localStorage.setItem('pat-settings', JSON.stringify(S.settings))
    localStorage.setItem('pat-profile', JSON.stringify({ name: S.form.name, shop: S.form.shop, cuisine: S.form.cuisine }))
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}
