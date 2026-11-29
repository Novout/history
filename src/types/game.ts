import { HistoryNationId } from './nation'
import { HistoryIADifficulty } from './ia'
import type { HistoryRates } from '../use/rates'

/** How the game ended for the human player. */
export interface HistoryGameResult {
  outcome: 'victory' | 'defeat'
  /** The last empire standing, when there is one */
  winner?: string
  /** Round the game ended in */
  round: number
}

export interface HistoryGameOptions {
  playersCount: number
  player: {
    name: string
    color: string
    capital: string
    nation: HistoryNationId
  }
  barbarians: number
  /** IA aggressiveness (older saves have none: medium) */
  difficulty: HistoryIADifficulty
  /** Difficulty 1-5: how much the IAs earn (older saves have none: 2) */
  resourceLevel: 1 | 2 | 3 | 4 | 5
  /**
   * Share of each quantity for every player: 0.5 low, 1 default, 2 high
   * (src/use/rates.ts; older saves have none: all 1)
   */
  rates?: Partial<HistoryRates>
}
