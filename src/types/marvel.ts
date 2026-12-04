import { HistoryNationId } from './nation'
import { HistoryTerrainType } from './map'
import { HistoryWonderResource } from './wonder'

export type HistoryMarvelId =
  | 'colossus'
  | 'great_wall'
  | 'athens_academy'
  | 'grand_bazaar'
  | 'imperial_granary'
  | 'titan_forge'
  | 'ice_citadel'
  | 'grand_temple'
  | 'dragon_roost'

/** What a marvel gives its owner: a yield every round or military capacity. */
export type HistoryMarvelResource = HistoryWonderResource | 'militaryCapacity'

export interface HistoryMarvelBonus {
  resource: HistoryMarvelResource
  value: number
}

/**
 * A marvel: a unique building (one in the whole game, for one nation) that
 * needs a technology, a kind of land and, often, certain nations
 * (src/defines/marvels.json).
 */
export interface HistoryMarvel {
  id: HistoryMarvelId
  name: string
  description: string
  /** Terrains it can be built on */
  terrain: HistoryTerrainType[]
  /** Nations that may build it; empty means any nation */
  nations: HistoryNationId[]
  /** Paid when the work starts; the production is also the work it needs */
  cost: { food: number; production: number }
  bonuses: HistoryMarvelBonus[]
}
