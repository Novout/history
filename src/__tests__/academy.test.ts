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

const learnEducation = () => {
  useTechnology().research(me, 'writing')
  useTechnology().research(me, 'education')
}

describe('Educação', () => {
  it('needs Escrita and unlocks the Academia', () => {
    expect(useTechnology().isAvailable(me, 'education')).toBe(false)

    useTechnology().research(me, 'writing')
    expect(useTechnology().isAvailable(me, 'education')).toBe(true)

    expect(
      useTechnology().getRequiredTechnology({
        kind: 'structure',
        id: 'academy',
      })?.id
    ).toBe('education')
  })
})

describe('Academia', () => {
  it('cannot be built before Educação', () => {
    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('is built on annexed land and pays its cost', () => {
    learnEducation()

    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBe('academy')
    expect(me.resources.food).toBe(100 - 10)
    expect(me.resources.production).toBe(100 - 30)
  })

  it.each(['plain', 'forest', 'snow', 'tundra'] as const)(
    'is built on %s',
    (type) => {
      learnEducation()
      setType(3, 2, type)

      APP().setStructure(me, 'academy', at(3, 2))

      expect(at(3, 2).structure).toBe('academy')
    }
  )

  it('is not built on water', () => {
    learnEducation()
    setType(3, 2, 'water')

    APP().setStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(me.resources.production).toBe(100)
  })

  it('is not built on land that is not annexed', () => {
    learnEducation()

    APP().setStructure(me, 'academy', at(4, 2))
    at(4, 2).owner = 'IA 1'
    APP().setStructure(me, 'academy', at(4, 2))

    expect(at(4, 2).structure).toBeUndefined()
    expect(me.resources.production).toBe(100)
  })

  it('is not built on a city', () => {
    learnEducation()

    APP().setStructure(me, 'academy', at(2, 2))

    expect(at(2, 2).structure).toBeUndefined()
  })

  it('adds science every round', () => {
    learnEducation()
    const before = usePlayer().getScience(me)

    APP().setStructure(me, 'academy', at(3, 2))

    expect(usePlayer().getStructureValue(at(3, 2), 'academy').science).toBe(3)
    expect(usePlayer().getScience(me)).toBe(before + 3)
  })
})

describe('Centro Acadêmico', () => {
  beforeEach(() => {
    useTechnology().research(me, 'writing')
    at(2, 2).city!.resources.science = 5
    at(2, 2).resources.science = 0
  })

  it('raises the science of the whole empire by 20%', () => {
    expect(usePlayer().getScience(me)).toBeCloseTo(5)

    APP().setStructure(me, 'academic_center', at(3, 2))

    expect(usePlayer().getMultiplier(me, 'science')).toBeCloseTo(1.2)
    expect(usePlayer().getScience(me)).toBeCloseTo(6)
  })

  it('stacks with more centres and multiplies the academies too', () => {
    useTechnology().research(me, 'education')
    at(4, 2).owner = me.name
    at(3, 3).owner = me.name

    APP().setStructure(me, 'academic_center', at(3, 2))
    APP().setStructure(me, 'academic_center', at(4, 2))
    APP().setStructure(me, 'academy', at(3, 3))

    // (5 from the city + 3 from the academy) x (1 + 0.2 + 0.2)
    expect(usePlayer().getScience(me)).toBeCloseTo(8 * 1.4)
  })

  it('leaves the other resources alone', () => {
    const food = usePlayer().getFood(me)

    APP().setStructure(me, 'academic_center', at(3, 2))

    expect(usePlayer().getMultiplier(me, 'food')).toBe(1)
    expect(usePlayer().getFood(me)).toBe(food)
  })
})
