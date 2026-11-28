import { HistoryTerrain } from './map'
import { HistoryUnitLineType, HistoryUnitType } from './units'

export type HistoryBattleRoundPlayerItem = [
  HistoryUnitType,
  HistoryUnitLineType,
  number
]
export type HistoryBattleRoundPlayer = HistoryBattleRoundPlayerItem[]

export interface HistoryBattleRound {
  value: number
  attacker: HistoryBattleRoundPlayer
  defender: HistoryBattleRoundPlayer
}

/** Units (or wall pieces) lost, by type. */
export type HistoryBattleLosses = Partial<Record<HistoryUnitType, number>>

/** What happened in the last battle round that was fought. */
export interface HistoryBattleReport {
  /** Game round (cycle round) in which it was fought */
  gameRound: number
  /** Battle round number that was fought */
  battleRound: number
  attacker: HistoryBattleLosses
  defender: HistoryBattleLosses
}

export interface HistoryBattle {
  terrainId: number
  isActive: boolean
  winner?: string
  /** Both sides were destroyed in the same round */
  draw?: boolean
  /** The attacker called its units back: the defender holds the hex */
  retreated?: boolean
  attacker: HistoryTerrain
  defender: HistoryTerrain
  /** Player names, kept after their squads are gone */
  attackerOwner?: string
  defenderOwner?: string
  round?: HistoryBattleRound
  lastReport?: HistoryBattleReport
}

export interface HistoryBattleSlotUnit {
  index: number
  lineType: HistoryUnitLineType
  unitType: HistoryUnitType
  stack: number
  value: number
}
