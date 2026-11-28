/** Tuning of an IA player, read from `src/defines/factors/<type>.json`. */
export interface HistoryIAPersonality {
  /** Own squad strength must be this many times the target's to attack it. */
  attackRatio: number
  /** Own army must be this many times a neighbour's to declare war on it. */
  warRatio: number
  /** No war is declared before this round. Barbarians are always fair game. */
  graceTurns: number
  /** Food kept in stock after spending, unless a city is threatened. */
  foodReserve: number
  /** Production kept in stock after spending, unless a city is threatened. */
  productionReserve: number
  /** Squads lighter than this (by unit weight) stay home to grow. */
  minSquadToMove: number
  /** Wall level built in a city that has enemies next to it. */
  wallLevelWhenThreatened: number
  /** Share of military capacity in use before the academy is upgraded. */
  academyUpgradeAt: number
  /** An attack is called off once its squad is weaker than this share of the defence. */
  retreatRatio: number
}

/** How aggressive the IA empires are, chosen on the new game screen. */
export type HistoryIADifficulty = 'weak' | 'medium' | 'strong'

export type HistoryIARecruitOrder = Record<
  'spearman' | 'archer' | 'catapult' | 'dragon' | 'wall' | 'barrier',
  number
>
