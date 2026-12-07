import type { HistoryResourcesType } from './map'

/** A random event (src/defines/events.json); a negative value is a loss. */
export interface HistoryRandomEvent {
  id: string
  name: string
  description: string
  kind: 'resource' | 'gold' | 'units' | 'plague' | 'opinion'
  resource?: HistoryResourcesType
  value: number
}

/** The card the human sees about the round's event. */
export interface HistoryEventNotice {
  name: string
  description: string
  effect: string
  good: boolean
}
