import { HistoryUnit } from './units'
import type { HistoryMarvelId } from './marvel'
import type { HistoryNaturalId } from './natural'

export type HistoryTerrainType =
  | 'forest'
  | 'plain'
  | 'water'
  | 'snow'
  | 'tundra'
  | 'desert'
  | 'mountain'
  | 'stone'
export type HistoryTerrainStructure =
  | 'farm'
  | 'lumber'
  | 'fishery'
  | 'academy'
  | 'altar'
  | 'market'
  | 'military_center'
  | 'military_academy'
  | 'quarry'
  | 'theater'
export type HistoryTerrainGenerate =
  'pangea' | 'continents' | 'archipelago' | 'world'

/** What the human sees of a hex: clear, faint (fog ring) or nothing. */
export type HistoryVisibility = 'visible' | 'fog' | 'black'

export type HistoryResourcesType =
  'influence' | 'production' | 'food' | 'science'

export interface HistoryResourcesBase {
  influence: number
  production: number
  food: number
  science: number
}

export interface HistoryResources extends HistoryResourcesBase {
  multipliers: {
    influence: number
    production: number
    food: number
    science: number
  }
}

export interface HistoryTerrainUnits {
  owner?: string
  squad?: string
  wasMoved: boolean
  inCombat: boolean
  archer: HistoryUnit<'archer'>
  catapult: HistoryUnit<'catapult'>
  dragon: HistoryUnit<'dragon'>
  spearman: HistoryUnit<'spearman'>
}

export interface HistoryTerrain {
  id: number
  x: number
  y: number
  isColonizable: boolean
  isAccessible: boolean
  isAttachable: boolean
  isSpecialHex: boolean
  owner: string | undefined
  type: HistoryTerrainType
  resources: HistoryResources
  structure: HistoryTerrainStructure | undefined
  city?: {
    name: string
    /** Id of the religion the city follows (src/use/religion.ts) */
    religion?: string
    resources: HistoryResources
    structure: {
      townHall: number
      wall: number
      militaryAcademy: number
    }
  }
  units?: HistoryTerrainUnits
  /** Texture variant drawn on the hex, kept so a restored game looks the same */
  texture?: string
  /** Id of the wonder on this hex (src/defines/wonders.json) */
  wonder?: string
  /** A building under way on this hex (src/use/construction.ts) */
  construction?: HistoryConstruction
  /** Id of the marvel built on this hex (src/defines/marvels.json) */
  marvel?: HistoryMarvelId
  /** A fragment lies here until a squad steps on it or the hex is annexed (src/use/fragments.ts) */
  fragment?: boolean
  /** Ids of the hexes the river that runs through this hex joins (src/use/rivers.ts) */
  river?: number[]
  /** Natural resource on the hex (src/use/naturals.ts) */
  natural?: HistoryNaturalId
}

/** A building being built: work done so far and work it needs. */
export interface HistoryConstruction {
  /** A building, or 'marvel' (then `marvel` says which one) */
  type: HistoryTerrainStructure | 'marvel'
  marvel?: HistoryMarvelId
  progress: number
  required: number
}
export interface HistoryMapHexagonCreateOptions {
  type: HistoryTerrainType
  data?: HistoryTerrain
  id: number
  radius: number
  x: number
  y: number
  typeDefine: any
  /** Texture file of this hex (one of its terrain's variants) */
  texture?: string
  /** Where the river that runs through the hex goes, as offsets to its neighbours' centres */
  river?: { x: number; y: number }[]
  resources: {
    food: number
    production: number
  }
}
/** How the land of a random map is mixed: the usual, or more of one kind. */
export type HistoryTerrainMix = 'normal' | 'desert' | 'plain' | 'forest'

/** How many natural wonders a new map gets: fewer, the usual or more. */
export type HistoryWonderLevel = 'few' | 'normal' | 'many'

export interface HistoryMapCreateOptions {
  radius: number
  size: 'small' | 'medium' | 'large' | 'giant'
  type: HistoryTerrainGenerate
  /** The left and right edges meet: the map wraps around (older saves: off) */
  wrap?: boolean
  /** More desert, plains or forests on a random map (older saves: normal) */
  terrain?: HistoryTerrainMix
  /** Fewer or more natural wonders than the size gives (older saves: normal) */
  wonders?: HistoryWonderLevel
}
