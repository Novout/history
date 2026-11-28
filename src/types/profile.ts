import { HistoryIADifficulty } from './ia'

/** What a level unlocks; nations and biomes will be added here. */
export interface HistoryLevelReward {
  level: number
  kind: 'nation' | 'biome'
  /** Id of the nation or biome it unlocks */
  id: string
  name: string
}

/** One line of an XP award (what it was for and how much). */
export interface HistoryXpItem {
  label: string
  xp: number
}

/** XP given for a game that ended or was left. */
export interface HistoryXpAward {
  reason: 'end' | 'interrupt'
  items: HistoryXpItem[]
  /** Sum of the items, after the difficulty */
  total: number
  difficulty: HistoryIADifficulty
  levelBefore: number
  levelAfter: number
}

/** The player's progress, kept between games. */
export interface HistoryProfile {
  xp: number
}
