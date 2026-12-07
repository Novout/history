import type { HistoryLeaderId } from './leader'
import type { HistoryCultureId } from './culture'
import { HistoryResources } from './map'
import { HistoryNationId } from './nation'
import { HistoryTechnologyId } from './technology'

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
  /** Round of the last annexed hex and how many were annexed in it */
  lastAnnexRound?: number
  annexesThisRound?: number
  /** Levels of the final technology researched, and the round of the last one (src/use/victory.ts) */
  finalResearch?: number
  lastFinalRound?: number
  /** Round of the last conversion and how many were made in it (src/use/religion.ts) */
  lastConversionRound?: number
  conversionsThisRound?: number
  /** Nation type, with its three bonuses (barbarians have none) */
  nation?: HistoryNationId
  /** Historical leader, with its two bonuses */
  leader?: HistoryLeaderId
  /** Culture stock and the cultures adopted (src/use/culture.ts) */
  culture?: number
  cultures?: HistoryCultureId[]
  /** Round the player lost its last city */
  defeatedRound?: number
  /** Technologies researched */
  technologies: HistoryTechnologyId[]
  resources: HistoryResources
  /** Gold in stock: from trade routes, spent to rush training or buy buildings (older saves have none) */
  gold?: number
  militaryCapability: number
  cityLimit: number
  influenceBase: number
}
