import { HistoryResources } from './map'

export type Player = string

export interface HistoryPlayerRelations {
  name: Player
  value: number
}

export type HistoryPlayerIA = 'default' | 'barbarian'

export type HistoryRelation = 'neutral' | 'ally' | 'enemy'

export interface HistoryPlayer {
  name: Player
  color: string
  isIA: HistoryPlayerIA | boolean
  isBarbarian: boolean
  isAlive: boolean
  players: {
    known: string[]
    allies: string[]
    enemies: string[]
  }
  /** What this player thinks of each other player, from -100 to 100 */
  opinions: Record<Player, number>
  /** Round of the last annexed hex: one annex per round */
  lastAnnexRound?: number
  resources: HistoryResources
  militaryCapability: number
  cityLimit: number
  influenceBase: number
}
