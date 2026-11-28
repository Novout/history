import { HistoryNationId } from './nation'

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
}
