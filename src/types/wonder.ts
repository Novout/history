/** What a wonder can give its owner every round. */
export type HistoryWonderResource =
  'food' | 'production' | 'science' | 'influence' | 'gold'

export interface HistoryWonderBonus {
  resource: HistoryWonderResource
  /** Added to the owner's income every round */
  value: number
}

/** A rare hex that pays a bonus to whoever owns it (src/defines/wonders.json). */
export interface HistoryWonder {
  id: string
  name: string
  description: string
  bonuses: HistoryWonderBonus[]
}
