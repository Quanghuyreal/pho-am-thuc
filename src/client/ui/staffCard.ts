import { CONFIG, ROLE_NAMES } from '../../shared/config.ts'
import { dec, xu } from '../../shared/format.ts'
import type { Role, SkillId } from '../../shared/types.ts'
import { portraitSvg, type Face } from '../art/characters.ts'
import { bar, esc, stars } from './html.ts'

export interface CardData {
  name: string
  role: Role
  star: number
  level: number
  look: number
  skill: SkillId | null
  speed: number
  wage: number
  wageLabel?: string
  /** null với ứng viên chưa được thuê */
  mood: number | null
}

const cache = new Map<string, string>()
export function portrait(role: Role, look: number, face: Face = 'thuong') {
  const k = `${role}${look}${face}`
  let v = cache.get(k)
  if (!v) cache.set(k, (v = portraitSvg({ kind: role, look, face })))
  return v
}

export const moodWord = (m: number) => (m >= 72 ? 'Vui vẻ' : m >= 50 ? 'Ổn' : m >= 35 ? 'Chán nản' : 'Muốn nghỉ')

export function staffCard(d: CardData, footer = '') {
  const face: Face = d.mood === null ? 'vui' : d.mood >= 72 ? 'vui' : d.mood >= 48 ? 'thuong' : d.mood >= 30 ? 'met' : 'gian'
  const skill = d.skill ? CONFIG.skills[d.skill] : null
  return `<article class="card s${d.star}">
    <div class="row" style="align-items:flex-start;gap:12px">
      <div class="pt">${portrait(d.role, d.look, face)}<span class="lv">Cấp ${d.level}</span></div>
      <div class="grow">
        <div class="row sp"><span class="nm">${esc(d.name)}</span><span class="rl">${ROLE_NAMES[d.role]}</span></div>
        <div style="margin:4px 0 6px">${stars(d.star)}</div>
        <div class="kv">
          <span>Tốc độ</span><span>x${dec(d.speed, 2)}</span>
          <span>${d.wageLabel ?? 'Lương/ngày'}</span><span>${xu(d.wage)}</span>
          ${d.mood === null ? '' : `<span>Hài lòng</span><span class="row" style="justify-content:flex-end">${moodWord(d.mood)}<span style="width:62px">${bar(d.mood / 100)}</span></span>`}
        </div>
      </div>
    </div>
    ${skill ? `<div class="small" style="margin-top:12px"><span class="tag">${skill.name}</span> ${skill.desc}.</div>` : '<div style="height:12px"></div>'}
    ${footer}
  </article>`
}
