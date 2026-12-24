import type { ClientView } from '../../shared/view.ts'
import type { PanelId } from '../state.ts'
import { bankPanel } from './bank.ts'
import { mapPanel } from './map.ts'
import { menuPanel } from './menu.ts'
import { profilePanel } from './profile.ts'
import { reportPanel } from './report.ts'
import { restaurantPanel } from './restaurant.ts'
import { staffPanel } from './staff.ts'
import { storePanel } from './store.ts'

export const PANELS: Record<PanelId, (v: ClientView) => string> = { quan: restaurantPanel, bando: mapPanel, nhansu: staffPanel, thucdon: menuPanel, cuahang: storePanel, baocao: reportPanel, nganhang: bankPanel, hoso: profilePanel }
