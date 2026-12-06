import { HistoryResourcesType, HistoryTerrainStructure } from './map'
import { HistoryUnitType } from './units'
import { HistoryMarvelId } from './marvel'

export type HistoryTechnologyId =
  | 'agriculture'
  | 'woodworking'
  | 'fishing'
  | 'archery'
  | 'trade'
  | 'writing'
  | 'engineering'
  | 'dragons'
  | 'blacksmith'
  | 'center_1'
  | 'center_2'
  | 'center_3'
  | 'masonry'
  | 'militarism'
  | 'unity'
  | 'coinage'
  | 'logistics'
  | 'flank'
  | 'navigation'
  | 'education'
  | 'advanced_agriculture'
  | 'heavy_metals'
  | 'theology'

/** Game features a technology can unlock, besides structures and units. */
export type HistoryTechnologyFeature =
  'advancedWalls' | 'advancedAcademy' | 'navigation' | 'religion'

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
    /** Marvels it lets the player build (src/defines/marvels.json) */
    marvels?: HistoryMarvelId[]
  }
  /** Lasting bonuses given to the player when researched */
  effects?: HistoryTechnologyEffect[]
}

export type HistoryTechnologyEffect = { label: string } & (
  | { type: 'multiplier'; resource: HistoryResourcesType; value: number }
  | { type: 'cityLimit'; value: number }
  /** +value on every own hex already yielding at least 1 of the resource */
  | { type: 'tileYield'; resource: HistoryResourcesType; value: number }
  /** +value trade routes the player may open (Comércio) */
  | { type: 'tradeRouteLimit'; value: number }
  /** +value of the resource every round, flat (Escrita: science) */
  | { type: 'perRound'; resource: HistoryResourcesType; value: number }
)

/** What a technology can unlock, as asked by `isUnlocked`. */
export type HistoryUnlockable =
  | { kind: 'structure'; id: HistoryTerrainStructure }
  | { kind: 'unit'; id: HistoryUnitType }
  | { kind: 'feature'; id: HistoryTechnologyFeature }
  | { kind: 'marvel'; id: HistoryMarvelId }
