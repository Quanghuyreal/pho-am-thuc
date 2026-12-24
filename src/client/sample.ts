/** Trang mẫu để xem phong cách hình ảnh: mở /mau.html?tier=1..4&hour=9&zone=khuPho */
import Phaser from 'phaser'
import './style.css'
import type { Customer, CustomerType, Role, Table, Zone } from '../shared/types.ts'
import type { BranchView, PublicStaff } from '../shared/view.ts'
import { applyTheme, FONTS } from './theme.ts'
import { initTextures } from './art/textures.ts'
import { RestaurantScene } from './scenes/RestaurantScene.ts'
import { staffCard } from './ui/staffCard.ts'

applyTheme()
const q = new URLSearchParams(location.search)
const tier = Number(q.get('tier') ?? 2)
const hour = Number(q.get('hour') ?? 9)
const zone = (q.get('zone') ?? 'khuPho') as Zone

const nT = [4, 6, 10, 14][tier - 1]!
const tables: Table[] = Array.from({ length: nT }, (_, i) => ({ large: i % 3 === 2, customer: null, dirty: i === 1, claimed: false }))
const types: CustomerType[] = ['binhDan', 'giaDinh', 'sanhAn', 'khachVoi']
const customers: Customer[] = []
tables.forEach((t, i) => {
  if (t.dirty) return
  const type = t.large ? 'giaDinh' : types[(i + 2) % 4]!
  const state = (['eat', 'waitFood', 'eat', 'order'] as const)[i % 4]!
  customers.push({ id: i + 1, type, size: t.large ? 4 : i % 2 ? 2 : 1, look: i * 7 + 1, state, patience: i % 4 === 1 ? 15 : 35, maxPatience: 45, table: i, dish: ['pho', 'banhmi', 'goicuon'][i % 3]!, price: 30, food: 'none', quality: 0.6, costMul: 1, t: 0, claimed: false })
  t.customer = i + 1
})
customers.push({ id: 90, type: 'binhDan', size: 2, look: 2, state: 'queue', patience: 40, maxPatience: 45, table: -1, dish: 'pho', price: 30, food: 'none', quality: 0.6, costMul: 1, t: 0, claimed: false })
const S = (id: number, role: Role, star: number, level: number, task: PublicStaff['task']): PublicStaff => ({ id, name: 'A', role, star, level, skill: null, look: id, mood: 80, task, branchId: 1 })
const staff = [
  S(1, 'chef', 5, 7, { kind: 'cook', target: 2, table: 1, t: 1, dur: 5 }),
  S(2, 'chef', 2, 3, { kind: 'cook', target: 3, table: 1, t: 2, dur: 6 }),
  S(3, 'waiter', 3, 4, { kind: 'serve', target: 3, table: 2, t: 1.8, dur: 2.6 }),
  S(4, 'waiter', 1, 1, { kind: 'takeOrder', target: 4, table: 3, t: 0.8, dur: 3 }),
  S(5, 'cleaner', 2, 2, { kind: 'clean', target: 1, table: 1, t: 1.6, dur: 3 }),
  S(6, 'cashier', 3, 2, null),
  S(7, 'manager', 4, 5, null),
]
const view: BranchView = { id: 1, owner: 0, lot: 3, name: 'Phở Cô Ba', zone, tier, equip: { kitchen: tier, tables: tier, decor: tier }, stations: tier + 1, tables, customers, staff }

document.getElementById('ui')!.innerHTML = `<div style="position:absolute;right:14px;top:14px;width:372px;display:flex;flex-direction:column;gap:14px">
  ${staffCard({ name: 'Cô Ba Lành', role: 'chef', star: 5, level: 7, look: 1, skill: 'monNuoc', speed: 2.37, wage: 210, mood: 86 })}
  ${staffCard({ name: 'Nguyễn Tí', role: 'waiter', star: 3, level: 4, look: 4, skill: 'kheoNoi', speed: 1.61, wage: 78, mood: 52 })}
  ${staffCard({ name: 'Bé Na', role: 'cleaner', star: 1, level: 1, look: 5, skill: null, speed: 1, wage: 24, mood: 28 })}
</div>`

await Promise.all([document.fonts.load(`700 20px ${FONTS.title}`, 'Phở Ẩm'), document.fonts.load(`500 16px ${FONTS.body}`, 'ế')])
const dpr = Math.min(window.devicePixelRatio || 1, 2)
const scene = new RestaurantScene()
const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'stage', banner: false, backgroundColor: '#A9CF7F',
  scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr, height: innerHeight * dpr, zoom: 1 / dpr },
  scene: [],
})
game.events.once('ready', () => {
  initTextures(game.textures)
  game.registry.set('dpr', dpr)
  scene.setInsets({ top: 10, bottom: 10, right: 390 })
  scene.setClock({ hour, open: true, speed: q.get('still') ? 0.0001 : 1 })
  scene.apply(view)
  game.scene.add('restaurant', scene, true)
})
