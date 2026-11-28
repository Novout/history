import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useIA } from '../use/ia'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// 6x6 map: the human owns (2,2); IA 1 has its capital at (0,0)
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  grid[2 * 6 + 2].owner = 'Player 1'
  Object.assign(grid[0], { owner: 'IA 1', city: makeCity() })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  me.resources.influence = 500
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('annex food cost', () => {
  it('grows with every territory', () => {
    // 2 food per territory owned plus the new one
    expect(APP().getAnnexFoodCost(me)).toBe(4)

    at(3, 2).owner = me.name
    expect(APP().getAnnexFoodCost(me)).toBe(6)

    at(1, 2).owner = me.name
    expect(APP().getAnnexFoodCost(me)).toBe(8)
  })

  it('is paid with the influence', () => {
    me.resources.food = 30

    APP().annex(me, at(2, 1))

    expect(at(2, 1).owner).toBe(me.name)
    expect(me.resources.food).toBe(30 - 4)
    expect(me.resources.influence).toBe(500 - 10)
  })

  it('costs more food for each new hex', () => {
    me.resources.food = 30

    APP().annex(me, at(2, 1))
    useCycleState().round++
    APP().annex(me, at(3, 2))

    // 4 for the second territory, 6 for the third
    expect(me.resources.food).toBe(30 - 4 - 6)
  })

  it('needs enough food', () => {
    me.resources.food = 3

    APP().annex(me, at(2, 1))

    expect(at(2, 1).owner).toBeUndefined()
    expect(me.resources.food).toBe(3)
    expect(me.resources.influence).toBe(500)
    expect(APP().canAnnexThisRound(me)).toBe(true)
    expect(useToast().error).toHaveBeenCalledWith(
      'Você não tem comida suficiente para anexar este território!'
    )
  })

  it('is 30% cheaper for the Mercantil nation', () => {
    useNation().applyNation(me, 'mercantile')
    at(3, 2).owner = me.name
    at(1, 2).owner = me.name
    at(2, 1).owner = me.name
    at(2, 3).owner = me.name

    // 5 territories plus the new one: 2 * 6 = 12 food, 30% off = 8.4
    expect(APP().getAnnexFoodCost(me)).toBe(8)
  })
})

describe('IA and the annex food cost', () => {
  it('keeps its food reserve', () => {
    ia.resources.influence = 500
    // reserve 10 + 4 to annex: 13 is not enough
    ia.resources.food = 13

    useIA().annexTerritory(ia)

    expect(usePlayer().getTerritories(ia)).toHaveLength(1)

    ia.resources.food = 14
    useIA().annexTerritory(ia)

    expect(usePlayer().getTerritories(ia)).toHaveLength(2)
  })

  it('saves food for a new city before annexing more', () => {
    // (2,0) is not next to the capital: a spot for a new city
    at(2, 0).owner = ia.name
    ia.resources.influence = 500
    ia.resources.food = 40

    useIA().annexTerritory(ia)

    expect(usePlayer().getTerritories(ia)).toHaveLength(2)
  })

  it('does not build on the spot for its next city', () => {
    at(2, 0).owner = ia.name
    ia.resources.food = 40
    ia.resources.production = 100

    useIA().buildStructures(ia, useIA().getPersonality(ia))

    expect(at(2, 0).structure).toBeUndefined()
  })
})
