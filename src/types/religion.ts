import { HistoryMarvelResource } from './marvel'

/** What a belief pays: a yield every round, or military capacity. */
export type HistoryBeliefResource = HistoryMarvelResource

export interface HistoryBeliefEffect {
  resource: HistoryBeliefResource
  value: number
}

/** One bonus a founder may pick for its religion (src/defines/religion.json). */
export interface HistoryBelief {
  id: string
  name: string
  description: string
  /** Per city that follows the religion, to the player that founded it */
  founder: HistoryBeliefEffect[]
  /** Per city that follows the religion, to the player that owns that city */
  follower: HistoryBeliefEffect[]
  /** Share of the cost the founder pays to convert (1 = full price) */
  conversionCost?: number
  /** Conversions more the founder makes each round */
  extraConversions?: number
}

/** A religion founded by a player; its cities follow it (`city.religion`). */
export interface HistoryReligion {
  id: string
  name: string
  /** Name of the founding player */
  founder: string
  /** Ids of the beliefs it chose */
  beliefs: string[]
  /** Round it was founded */
  round: number
}
