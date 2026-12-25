import { RARITY, ROLE_NAMES } from '../../shared/config.ts'
import { SKILL } from '../../shared/data/skills.ts'
import { dec, pct, xu } from '../../shared/format.ts'
import { promoSkill } from '../../shared/rules/marketing.ts'
import { staffSpeed } from '../../shared/rules/staff.ts'
import type { Role, SkillId } from '../../shared/types.ts'
import type { Face } from '../three/people.ts'
import { personShot } from '../three/thumbs.ts'
import { bar, esc, stars } from './html.ts'
import { marketerPerks } from './promo.ts'

export interface CardData {
  name: string
  role: Role
  rarity: number
  star: number
  level: number
  look: number
  skills: SkillId[]
  wage: number
  wageLabel?: string
  /** null với ứng viên chưa được thuê */
  mood: number | null
}
export const portrait = (role: Role, look: number, face: Face = 'thuong', w = 92) => personShot(role, look, face, w)
export const moodWord = (m: number) => (m >= 72 ? 'Vui vẻ' : m >= 50 ? 'Ổn' : m >= 35 ? 'Chán nản' : 'Muốn nghỉ')
export const rarityTag = (r: number) => `<span class="rar r${r}">${RARITY[r]}</span>`
export const faceOf = (m: number | null): Face => (m === null || m >= 72 ? 'vui' : m >= 48 ? 'thuong' : m >= 30 ? 'met' : 'gian')

export function staffCard(d: CardData, footer = '') {
  return `<article class="card r${d.rarity}">
    <div class="row" style="align-items:flex-start;gap:12px">
      <div class="pt">${portrait(d.role, d.look, faceOf(d.mood))}<span class="lv">Cấp ${d.level}</span></div>
      <div class="grow">
        <div class="row sp"><span class="nm">${esc(d.name)}</span>${rarityTag(d.rarity)}</div>
        <div class="row sp" style="margin:2px 0 6px">${stars(d.star)}<span class="rl">${ROLE_NAMES[d.role]}</span></div>
        <div class="kv">
          ${d.role === 'marketer' ? `<span>Tay nghề</span><span>${pct(promoSkill({ ...d, mood: d.mood ?? 100 }))}</span>` : `<span>Tốc độ</span><span>x${dec(staffSpeed(d), 2)}</span>`}
          <span>${d.wageLabel ?? 'Lương/ngày'}</span><span>${xu(d.wage)}</span>
          ${d.mood === null ? '' : `<span>Hài lòng</span><span class="row" style="justify-content:flex-end">${moodWord(d.mood)}<span style="width:56px">${bar(d.mood / 100)}</span></span>`}
        </div>
      </div>
    </div>
    ${d.role === 'marketer' ? marketerPerks({ ...d, mood: 100 }) : ''}
    <div class="skills">${d.skills.map((k) => (SKILL[k] ? `<div class="small"><span class="tag">${SKILL[k].name}</span> ${SKILL[k].desc}.</div>` : '')).join('')}</div>
    ${footer}
  </article>`
}
