import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { useRecruit } from '../use/recruit'
import { useTechnology } from '../use/technology'
import { HistoryPlayer } from '../types/player'
import { HistoryTechnologyId } from '../types/technology'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has:
// - a city at (2,2): terrain 0/0 + city 1/1 + town hall 1 = 2 food, 2 production
// - a farm at (3,2): terrain 1 food + farm 2 = 3 food, 0 production
// - bare annexed land at (4,2) with 2 food and 2 production (yields nothing)
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const learn = (...ids: HistoryTechnologyId[]) => {
  me.technologies = [...me.technologies, ...ids]
}

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Player 1',
    structure: 'farm',
    resources: makeResources({ food: 1 }),
  })
  Object.assign(grid[2 * 6 + 4], {
    owner: 'Player 1',
    resources: makeResources({ food: 2, production: 2 }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = []
  store.barbarians = []

  me = store.player!
})

describe('technologies', () => {
  it('Agricultura needs Lavoura', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('agriculture')?.name).toBe('Lavoura')
    expect(technology.getTechnology('advanced_agriculture')?.name).toBe(
      'Agricultura'
    )
    expect(technology.getTechnology('advanced_agriculture')?.requires).toEqual([
      'agriculture',
    ])
  })

  it('Metais Pesados needs Ferreiro and Engenharia', () => {
    expect(useTechnology().getTechnology('heavy_metals')?.requires).toEqual([
      'blacksmith',
      'engineering',
    ])
  })

  it('gives no bonus before the research', () => {
    expect(useTechnology().getTileYieldBonus(me, 'food')).toBe(0)
    expect(useTechnology().getTileYieldBonus(me, 'production')).toBe(0)
  })
})

describe('Agricultura', () => {
  beforeEach(() => learn('agriculture', 'advanced_agriculture'))

  it('adds 1 food to every hex already yielding food', () => {
    const player = usePlayer()

    expect(player.getTerritoryYield(me, at(2, 2), 'food')).toBe(2 + 1)
    expect(player.getTerritoryYield(me, at(3, 2), 'food')).toBe(3 + 1)
    expect(player.getFood(me)).toBe(2 + 1 + (3 + 1))
  })

  it('leaves bare annexed land alone', () => {
    expect(usePlayer().getTerritoryYield(me, at(4, 2), 'food')).toBe(0)
  })

  it('does not touch production', () => {
    expect(usePlayer().getProduction(me)).toBe(2)
  })

  it('is raised by the food multiplier', () => {
    me.resources.multipliers.food = 1.5

    expect(usePlayer().getFood(me)).toBe((3 + 4) * 1.5)
  })
})

describe('Metais Pesados', () => {
  beforeEach(() =>
    learn('woodworking', 'blacksmith', 'engineering', 'heavy_metals')
  )

  it('adds 1 production to every hex already yielding production', () => {
    expect(usePlayer().getTerritoryYield(me, at(2, 2), 'production')).toBe(
      2 + 1
    )
    expect(usePlayer().getProduction(me)).toBe(3)
  })

  it('skips hexes with no production', () => {
    // the farm yields food only
    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'production')).toBe(0)
    expect(usePlayer().getTerritoryYield(me, at(4, 2), 'production')).toBe(0)
  })

  it('makes cities recruit faster', () => {
    expect(useRecruit().getCityProduction(at(2, 2))).toBe(3)
  })

  it('adds a lumber camp hex too', () => {
    Object.assign(at(4, 2), { type: 'forest', structure: 'lumber' })

    // 2 production of the forest + 2 of the lumber camp + 1
    expect(usePlayer().getTerritoryYield(me, at(4, 2), 'production')).toBe(5)
  })
})
