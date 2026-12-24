import { CONFIG } from '../config.ts'
import type { GameState, Lot } from '../types.ts'
import { branchesOf, refitAll } from './land.ts'
import { dropCache } from './restaurant.ts'

/** Chuyển lô (cùng công trình) cho chủ mới */
export function giveLot(state: GameState, l: Lot, to: number) {
  const from = l.owner
  l.owner = to
  l.start = false
  l.protectedUntil = state.day + CONFIG.takeover.protectDays
  const b = state.branches.find((x) => x.lot === l.id)
  if (b) {
    b.owner = to
    b.customers = []
    b.delegated = false
    b.priceMul = 1
    for (const t of b.tables) {
      t.customer = null
      t.dirty = false
      t.claimed = false
    }
    if (from !== null) {
      // nhân viên theo chủ cũ về chi nhánh còn lại
      const home = branchesOf(state, from)[0]
      const p = state.players[from]!
      for (const s of p.staff)
        if (s.branchId === b.id) {
          s.task = null
          if (home) s.branchId = home.id
        }
      if (!home) p.staff = p.staff.filter((s) => s.branchId !== b.id)
    }
  }
  if (from !== null) refitAll(state, from)
  refitAll(state, to)
  dropCache(state)
  checkLandWin(state, to)
}

export const lotsToWin = (state: Pick<GameState, 'lots'>) => Math.ceil(state.lots.length * CONFIG.win.landShare)

export function checkLandWin(state: GameState, player: number) {
  if (!state.totalDays || state.status === 'ended') return
  let n = 0
  for (const l of state.lots) if (l.owner === player) n++
  if (n >= lotsToWin(state)) {
    state.status = 'ended'
    state.winner = player
    state.endReason = 'land'
  }
}
