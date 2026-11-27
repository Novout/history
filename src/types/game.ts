import { HistoryNationId } from './nation'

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
