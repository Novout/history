import { HistoryResourcesType, HistoryTerrainType } from './map'
import { HistoryTechnologyId } from './technology'

export type HistoryNationId =
  | 'agrarian'
  | 'militarist'
  | 'mercantile'
  | 'expansionist'
  | 'industrial'
  | 'caravan'
  | 'scholar'
  | 'boreal'
  | 'maritime'
  | 'forger'
  | 'imperial'

/**
 * One bonus of a nation. Bonuses on the player's stats are applied when the
 * player is created; the others are read when the rule runs.
 */
export type HistoryNationBonus = { label: string } & (
  | { type: 'multiplier'; resource: HistoryResourcesType; value: number }
  | { type: 'influenceBase'; value: number }
  | { type: 'militaryCapability'; value: number }
  | { type: 'cityLimit'; value: number }
  /** Extra hexes the player may annex per round */
  | { type: 'annexPerRound'; value: number }
  /** Extra trade routes the player may open */
  | { type: 'tradeRoutes'; value: number }
  /** Multiplies the influence cost of annexing */
  | { type: 'annexCost'; value: number }
  /** Multiplies the food and production cost of buildings */
  | { type: 'structureCost'; value: number }
  /** Multiplies the damage the player's squads deal */
  | { type: 'attack'; value: number }
  /** Multiplies the damage the player's squads take */
  | { type: 'defense'; value: number }
  /** Influence given at once for every trade route the player opens */
  | { type: 'routeInfluence'; value: number }
  /** Gold per round for every trade route the player takes part in */
  | { type: 'routeGold'; value: number }
  /** Multiplies the science cost of technologies */
  | { type: 'researchCost'; value: number }
  /** Technologies the player starts the game with, in this order */
  | { type: 'startTechnology'; technologies: HistoryTechnologyId[] }
  /** Buildings and marvels get this share more work each round (Forjadora) */
  | { type: 'constructionSpeed'; value: number }
  /** Free hexes around the capital that already belong to the player at the start */
  | { type: 'startTerritories'; value: number }
  /** Gold every round, flat (a leader's) */
  | { type: 'goldPerRound'; value: number }
  /** Share more production for the units being trained (a leader's) */
  | { type: 'recruitSpeed'; value: number }
  /** Multiplies the influence a conversion costs (a leader's) */
  | { type: 'conversionCost'; value: number }
  /** Culture every round (a culture's) */
  | { type: 'culturePerRound'; value: number }
  /** The player may found cities on water hexes */
  | { type: 'colonizeWater' }
  /** The terrain the capital starts on */
  | { type: 'startTerrain'; terrain: HistoryTerrainType }
  /** Food and production each of the player's hexes of a terrain yields */
  | {
      type: 'terrainYield'
      terrain: HistoryTerrainType
      food: number
      production: number
    }
)

export type HistoryNationBonusType = HistoryNationBonus['type']

export interface HistoryNation {
  id: HistoryNationId
  name: string
  description: string
  bonuses: HistoryNationBonus[]
}
