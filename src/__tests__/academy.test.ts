import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { useTechnology } from '../use/technology'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed (3,2).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const setType = (x: number, y: number, type: HistoryTerrainType) => {
  const define = useDefines().getTerrainDefine(type)

  Object.assign(at(x, y), {
    type,
    isAccessible: define.isAccessible,
    isColonizable: define.isColonizable,
    resources: makeResources(),
  })
}

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = []
  store.barbarians = []

  me = store.player!
  me.resources.food = 100
  me.resources.production = 100
  me.resources.science = 100
})

const learnWriting = () => {
  useTechnology().research(me, 'writing')
}

describe('Escrita', () => {
  it('unlocks the Academia', () => {
    expect(
      useTechnology().getRequiredTechnology({
        kind: 'structure',
        id: 'academy',
      })?.id
    ).toBe('writing')
  })
})

describe('Academia', () => {
  it('cannot be built before Escrita', () => {
    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('is built on annexed land and pays its cost', () => {
    learnWriting()
    const science = me.resources.science

    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBe('academy')
    expect(me.resources.food).toBe(100 - 10)
    expect(me.resources.production).toBe(100 - 30)
    expect(me.resources.science).toBe(science)
  })

  it.each(['plain', 'forest', 'snow', 'tundra'] as const)(
    'is built on %s',
    (type) => {
      learnWriting()
      setType(3, 2, type)

      APP().setStructure(me, 'academy', at(3, 2))

      expect(at(3, 2).structure).toBe('academy')
    }
  )

  it('is not built on water', () => {
    learnWriting()
    setType(3, 2, 'water')

    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(me.resources.production).toBe(100)
  })

  it('is not built on land that is not annexed', () => {
    learnWriting()

    APP().setStructure(me, 'academy', at(4, 2))
    at(4, 2).owner = 'IA 1'
    APP().setStructure(me, 'academy', at(4, 2))

    expect(at(4, 2).structure).toBeUndefined()
    expect(me.resources.production).toBe(100)
  })

  it('is not built on a city', () => {
    learnWriting()

    APP().setStructure(me, 'academy', at(2, 2))

    expect(at(2, 2).structure).toBeUndefined()
  })

  describe('science', () => {
    beforeEach(() => {
      learnWriting()
      at(2, 2).city!.resources.science = 5
      at(2, 2).resources.science = 0
    })

    it('adds 3 science on its hex and 10% to the whole empire', () => {
      expect(usePlayer().getScience(me)).toBeCloseTo(5)

      APP().setStructure(me, 'academy', at(3, 2))

      expect(usePlayer().getStructureValue(at(3, 2), 'academy').science).toBe(3)
      expect(usePlayer().getMultiplier(me, 'science')).toBeCloseTo(1.1)
      // (5 from the city + 3 from the academy) x 1.1
      expect(usePlayer().getScience(me)).toBeCloseTo(8 * 1.1)
    })

    it('stacks: every academy adds its 3 and its 10%', () => {
      at(4, 2).owner = me.name

      APP().setStructure(me, 'academy', at(3, 2))
      APP().setStructure(me, 'academy', at(4, 2))

      // (5 + 3 + 3) x (1 + 0.1 + 0.1)
      expect(usePlayer().getScience(me)).toBeCloseTo(11 * 1.2)
    })

    it('leaves the other resources alone', () => {
      const food = usePlayer().getFood(me)

      APP().setStructure(me, 'academy', at(3, 2))

      expect(usePlayer().getMultiplier(me, 'food')).toBe(1)
      expect(usePlayer().getFood(me)).toBe(food)
    })
  })
})

describe('Educação', () => {
  beforeEach(() => {
    at(2, 2).city!.resources.science = 5
    at(2, 2).resources.science = 0
  })

  it('needs Escrita and unlocks no building', () => {
    expect(useTechnology().isAvailable(me, 'education')).toBe(false)
    learnWriting()
    expect(useTechnology().isAvailable(me, 'education')).toBe(true)
    expect(
      useTechnology().getTechnology('education')?.unlocks.structures
    ).toEqual([])
  })

  it('adds 1 science to every hex already making science', () => {
    learnWriting()
    APP().setStructure(me, 'academy', at(3, 2))
    const before = usePlayer().getScience(me)

    useTechnology().research(me, 'education')

    // the city (5) and the academy (3) both get +1, times 1.1
    expect(usePlayer().getScience(me)).toBeCloseTo(before + 2 * 1.1)
  })

  it('skips hexes with no science', () => {
    learnWriting()
    useTechnology().research(me, 'education')

    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'science')).toBe(0)
    expect(usePlayer().getTerritoryYield(me, at(2, 2), 'science')).toBe(6)
  })
})
