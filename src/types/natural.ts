import type { HistoryTerrainStructure, HistoryTerrainType } from './map'
import type { HistoryMarvelResource } from './marvel'

export type HistoryNaturalId =
  | 'oud'
  | 'spices'
  | 'golden_wheat'
  | 'horses'
  | 'papyrus'
  | 'marble'
  | 'iron'
  | 'incense'
  | 'gems'
  | 'pearls'
  | 'shoal'
  | 'obsidian'

/**
 * A natural resource on a hex (src/defines/naturals.json): its bonus goes to
 * the hex's owner every round while one of its buildings stands there.
 */
export interface HistoryNatural {
  id: HistoryNaturalId
  name: string
  description: string
  /** Terrains it appears on (never snow or mountain) */
  terrain: HistoryTerrainType[]
  /** Buildings that extract it (any one of them) */
  structures: HistoryTerrainStructure[]
  bonuses: { resource: HistoryMarvelResource; value: number }[]
}
