import { HistoryTerrainStructure } from './map'
import { HistoryUnitType } from './units'

export type HistoryTechnologyId =
  | 'agriculture'
  | 'woodworking'
  | 'fishing'
  | 'archery'
  | 'trade'
  | 'writing'
  | 'engineering'
  | 'dragons'

/** Game features a technology can unlock, besides structures and units. */
export type HistoryTechnologyFeature = 'tradeRoutes'

export interface HistoryTechnology {
  id: HistoryTechnologyId
  name: string
  description: string
  /** Science paid to research it */
  cost: number
  /** Technologies researched before this one */
  requires: HistoryTechnologyId[]
  unlocks: {
    structures: HistoryTerrainStructure[]
    units: HistoryUnitType[]
    features: HistoryTechnologyFeature[]
  }
}

/** What a technology can unlock, as asked by `isUnlocked`. */
export type HistoryUnlockable =
  | { kind: 'structure'; id: HistoryTerrainStructure }
  | { kind: 'unit'; id: HistoryUnitType }
  | { kind: 'feature'; id: HistoryTechnologyFeature }
