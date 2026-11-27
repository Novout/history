/** A trade route between a city (origin) and another player's city (destination). */
export interface HistoryTradeRoute {
  /** Terrain id of the origin city; its owner opened the route */
  from: number
  /** Terrain id of the destination city */
  to: number
  fromOwner: string
  toOwner: string
  /** Game round the route was opened */
  createdRound: number
}
