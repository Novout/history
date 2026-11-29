import { Container, Graphics } from 'pixi.js'

export type HistoryGraphics = Graphics & Record<string, any>
export type HistoryContainer = Container<HistoryContainer> & Record<string, any>

export interface HistorySpriteHexagonOptions {
  id: number
  x: number
  y: number
  color: number
  /** Barbarian land: red double border instead of the owner's colour */
  barbarian?: boolean
}
