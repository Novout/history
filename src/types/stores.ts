import { Application, Container } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { HistoryMapCreateOptions, HistoryTerrain } from './map'
import { HistoryPlayer } from './player'
import { HistoryGameOptions, HistoryGameResult } from './game'
import { HistoryBattle } from './battle'
import { HistoryTradeRoute } from './trade'
import { HistoryRecruitOrder } from './recruit'

export interface ApplicatonState {
  context: Application | null
  viewport: Viewport | null
  terrainContainer: Container | null
  terrain: HistoryTerrain[]
  player: HistoryPlayer | null
  IA: HistoryPlayer[]
  barbarians: HistoryPlayer[]
  tradeRoutes: HistoryTradeRoute[]
  /** Terrain ids the human has seen at least once (shown in fog later) */
  explored: number[]
  /** Units being trained, one order per city */
  recruitQueue: HistoryRecruitOrder[]
  actives: {
    terrain: number
    terrainClicked: boolean
    battleClicked: number
    /** Terrain id of the squad selected on the map, -1 for none */
    squad: number
    /** Player shown in the diplomacy window */
    diplomacy: string
  }
  absolute: {
    battleWindow: boolean
    battleInfo: boolean
    terrainInfo: boolean
    diplomacy: boolean
    technologies: boolean
  }
}

export interface OptionsState {
  map: HistoryMapCreateOptions
  game: HistoryGameOptions
  debug: boolean
}

export interface GlobalState {}

export interface CycleState {
  exists: boolean
  started: boolean
  round: number
  /** Set when the game is over: shows the victory or defeat screen */
  result: HistoryGameResult | null
  /** Round the player's XP was last given for (levels: no round paid twice) */
  xpRound: number
}

export interface BattleState {
  battles: HistoryBattle[]
}
