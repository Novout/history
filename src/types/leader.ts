import type { HistoryNationBonus } from './nation'

export type HistoryLeaderId =
  | 'caesar'
  | 'cleopatra'
  | 'alexander'
  | 'hammurabi'
  | 'genghis'
  | 'qin'
  | 'joan'
  | 'victoria'
  | 'pedro'
  | 'mansa'

/** A historical leader and its two bonuses (src/defines/leaders.json). */
export interface HistoryLeader {
  id: HistoryLeaderId
  name: string
  title: string
  bonuses: HistoryNationBonus[]
}
