import type { HistoryNationBonus } from './nation'

export type HistoryCultureId =
  | 'oral_tradition'
  | 'art'
  | 'warrior_code'
  | 'philosophy'
  | 'music'
  | 'honor'
  | 'law'
  | 'patronage'
  | 'renaissance'
  | 'nationhood'

/** A culture, adopted with culture points (src/defines/cultures.json). */
export interface HistoryCulture {
  id: HistoryCultureId
  name: string
  description: string
  cost: number
  requires: HistoryCultureId[]
  bonuses: HistoryNationBonus[]
}
