import { HistoryUnitType } from './units'

/** Units a city is training; they join the city's squad when done. */
export interface HistoryRecruitOrder {
  /** Terrain id of the city */
  terrainId: number
  owner: string
  units: Record<HistoryUnitType, number>
  /** Production the order needs: the production cost of its units */
  required: number
  /** Production put in so far; the city adds its production every round */
  progress: number
  /** Game round the order was placed */
  startedRound: number
}
