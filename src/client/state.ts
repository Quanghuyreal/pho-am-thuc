import type { LobbyView, Live, SavedGame } from '../shared/protocol.ts'
import type { ClientView } from '../shared/view.ts'

export type PanelId = 'quan' | 'bando' | 'nhansu' | 'thucdon' | 'baocao'
export interface Settings {
  music: number
  sfx: number
  muted: boolean
  still: boolean
  autoReport: boolean
  tutorialDone: boolean
}
const load = (): Settings => {
  const d: Settings = { music: 0.5, sfx: 0.7, muted: false, still: matchMedia('(prefers-reduced-motion: reduce)').matches, autoReport: true, tutorialDone: false }
  try {
    return { ...d, ...JSON.parse(localStorage.getItem('pat-settings') ?? '{}') }
  } catch {
    return d
  }
}
const profile = () => {
  try {
    return JSON.parse(localStorage.getItem('pat-profile') ?? '{}') as { name?: string; shop?: string }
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
  staffTab: 'doi' as 'doi' | 'cho' | 'moi',
  roleFilter: 'all',
  confirm: '',
  wageEdit: {} as Record<number, number>,
  maxBid: '',
  loan: 1000,
  modal: null as null | 'caidat' | 'huongdan' | 'thoat',
  endClosed: false,
  tut: -1,
  renaming: false,
  settings: load(),
  form: {
    name: profile().name ?? '', shop: profile().shop ?? '', hours: 3, custom: false, endless: false, code: new URLSearchParams(location.search).get('phong')?.toUpperCase().slice(0, 6) ?? '',
    bots: [{ level: 'vua', on: true }, { level: 'vua', on: true }, { level: 'vua', on: true }] as { level: 'de' | 'vua' | 'kho'; on: boolean }[],
  },
}
if (S.form.code) S.homeTab = 'ban'

export function saveSettings() {
  try {
    localStorage.setItem('pat-settings', JSON.stringify(S.settings))
    localStorage.setItem('pat-profile', JSON.stringify({ name: S.form.name, shop: S.form.shop }))
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}
