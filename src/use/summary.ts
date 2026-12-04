import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { HistoryPlayer } from '../types/player'
import { useNation } from './nation'
import { usePlayer } from './player'
import { useWonders } from './wonders'
import { useMarvels } from './marvels'

export interface HistoryEmpireRow {
  name: string
  color: string
  nation: string
  isHuman: boolean
  isAlive: boolean
  isWinner: boolean
  defeatedRound?: number
  cities: number
  territories: number
  units: number
  technologies: number
  wonders: number
}

export interface HistoryBattleStats {
  fought: number
  won: number
  lost: number
  draws: number
}

/** The numbers shown on the victory or defeat screen. */
export const useSummary = () => {
  const APP = useApplicationStore()
  const BATTLE = useBattleStore()
  const player = usePlayer()
  const nation = useNation()

  /** Battles the player fought (finished ones), by result. */
  const getBattleStats = (p: HistoryPlayer | null): HistoryBattleStats => {
    const stats = { fought: 0, won: 0, lost: 0, draws: 0 }

    if (!p) return stats

    BATTLE.battles
      .filter(
        (b) =>
          !b.isActive &&
          (b.attackerOwner === p.name || b.defenderOwner === p.name)
      )
      .forEach((b) => {
        stats.fought++

        if (b.draw) stats.draws++
        else if (b.winner === p.name) stats.won++
        else if (b.winner) stats.lost++
      })

    return stats
  }

  const getRow = (p: HistoryPlayer, winner?: string): HistoryEmpireRow => ({
    name: p.name,
    color: p.color,
    nation: nation.getNation(p.nation)?.name ?? '—',
    isHuman: p === APP.player,
    isAlive: p.isAlive,
    isWinner: p.name === winner,
    defeatedRound: p.defeatedRound,
    cities: player.getCityTerritories(p).length,
    territories: player.getTerritories(p).length,
    units: Math.round(player.getAllUnitsCount(p)),
    technologies: p.technologies?.length ?? 0,
    // natural wonders and marvels the empire holds
    wonders:
      useWonders().getOwnedWonders(p).length + useMarvels().getOwned(p).length,
  })

  /**
   * Every empire of the game (barbarians left out): the winner first, then
   * the living ones by land, then the fallen, the last to fall first.
   */
  const getEmpires = (winner?: string): HistoryEmpireRow[] =>
    [APP.player, ...APP.IA]
      .filter((p): p is HistoryPlayer => !!p)
      .map((p) => getRow(p, winner))
      .sort(
        (a, b) =>
          Number(b.isWinner) - Number(a.isWinner) ||
          Number(b.isAlive) - Number(a.isAlive) ||
          b.territories - a.territories ||
          (b.defeatedRound ?? 0) - (a.defeatedRound ?? 0)
      )

  return { getBattleStats, getEmpires }
}
