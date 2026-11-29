import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useIA } from '../use/ia'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useConstruction } from '../use/construction'
import { HistoryPlayer } from '../types/player'
import {
  finishConstructions,
  makeCity,
  makeGrid,
  makePlayer,
  useTestScene,
} from './helpers'

// 6x6 map, all of it IA 1's land, with a city at (2,2): room for many
// buildings, and food and production to pay for all of them.
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const built = () => APP().terrain.filter((t) => t.structure).length

const rich = () => {
  ia.resources.food = 5000
  ia.resources.production = 5000
}

beforeEach(() => {
  const grid = makeGrid(6, 6)
  grid.forEach((t) => (t.owner = 'IA 1'))
  grid[2 * 6 + 2].city = makeCity()

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  ia = makePlayer({
    name: 'IA 1',
    isIA: 'default',
    technologies: ['agriculture', 'woodworking'],
  })
  store.IA = [ia]
  store.barbarians = []
  ia.gold = 0
})

describe('the IA keeps its buildings paid', () => {
  it('stops building before the upkeep takes its gold income below 0', () => {
    const ai = useIA()

    for (let round = 0; round < 5; round++) {
      rich()
      ai.buildStructures(ia, ai.getPersonality(ia))
      finishConstructions()
    }

    expect(useGold().getGoldIncome(ia)).toBeGreaterThanOrEqual(0)
    // the base income pays for that many buildings
    expect(built()).toBe(GOLD_DEFINE.basePerRound / GOLD_DEFINE.structureUpkeep)
  })

  it('counts the buildings still under way', () => {
    const ai = useIA()
    rich()

    ai.buildStructures(ia, ai.getPersonality(ia))

    expect(useConstruction().getPlayerConstructions(ia).length).toBe(
      GOLD_DEFINE.basePerRound / GOLD_DEFINE.structureUpkeep
    )
    expect(ai.getProjectedGoldIncome(ia)).toBe(0)
  })

  it('builds a Mercado when its income runs out, then builds on', () => {
    const ai = useIA()
    ia.technologies.push('coinage')

    for (let round = 0; round < 5; round++) {
      rich()
      ai.buildNeededStructures(ia, ai.getPersonality(ia))
      ai.buildStructures(ia, ai.getPersonality(ia))
      finishConstructions()
    }

    const markets = APP().terrain.filter((t) => t.structure === 'market')

    expect(markets.length).toBeGreaterThan(0)
    expect(built()).toBeGreaterThan(
      GOLD_DEFINE.basePerRound / GOLD_DEFINE.structureUpkeep
    )
    expect(useGold().getGoldIncome(ia)).toBeGreaterThanOrEqual(0)
  })

  it('never buys with gold a building it could not keep', () => {
    const ai = useIA()
    rich()
    ai.buildStructures(ia, ai.getPersonality(ia))
    finishConstructions()
    ia.resources.food = 0
    ia.resources.production = 0
    ia.gold = 5000
    const before = built()

    ai.spendGold(ia, [])

    expect(built()).toBe(before)
  })

  it('always may build a Mercado, which pays for itself', () => {
    const ai = useIA()
    rich()
    ai.buildStructures(ia, ai.getPersonality(ia))

    expect(ai.canKeepUpStructure(ia, 'farm')).toBe(false)
    expect(ai.canKeepUpStructure(ia, 'market')).toBe(true)
  })
})
