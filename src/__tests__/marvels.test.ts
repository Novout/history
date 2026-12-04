import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useConstruction } from '../use/construction'
import { useMarvels, MARVEL_REFUND_SHARE } from '../use/marvels'
import { usePlayer } from '../use/player'
import { useWonders } from '../use/wonders'
import { useIA } from '../use/ia'
import { useTechnology } from '../use/technology'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import { useDefines } from '../use/defines'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

// 6x6 map of plains. Player 1 (agrarian) and Player 2 (agrarian) each have a
// city and a few annexed hexes.
let one: HistoryPlayer
let two: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const setType = (x: number, y: number, type: HistoryTerrainType) => {
  const define = useDefines().getTerrainDefine(type)

  Object.assign(at(x, y), {
    type,
    isAccessible: define.isAccessible,
    isColonizable: define.isColonizable,
    isAttachable: define.isAttachable,
    resources: makeResources(),
  })
}

beforeEach(() => {
  const grid = makeGrid(6, 6)
  const store = useTestScene(grid)

  Object.assign(at(0, 0), { owner: 'Player 1', city: makeCity() })
  at(1, 0).owner = 'Player 1'
  at(2, 0).owner = 'Player 1'
  Object.assign(at(0, 5), { owner: 'Player 2', city: makeCity() })
  at(1, 5).owner = 'Player 2'
  at(2, 5).owner = 'Player 2'

  one = makePlayer({ name: 'Player 1' })
  two = makePlayer({ name: 'Player 2' })
  one.nation = 'agrarian'
  two.nation = 'agrarian'
  ;[one, two].forEach((p) => {
    // makePlayer leaves out the technologies that raise yields
    p.technologies.push('advanced_agriculture', 'education', 'heavy_metals')
    p.resources.food = 1000
    p.resources.production = 1000
  })

  store.player = one
  store.IA = [two]
  store.barbarians = []
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('requirements', () => {
  it('builds on the right terrain, for the right nation, with the technology', () => {
    const m = useMarvels()

    // the granary: plain, agrarian or expansionist, Agricultura
    expect(m.getBlocker(one, 'imperial_granary', at(1, 0))).toBeUndefined()
    expect(m.canBuild(one, 'imperial_granary', at(1, 0))).toBe(true)

    setType(1, 0, 'forest')
    expect(m.getBlocker(one, 'imperial_granary', at(1, 0))).toMatch(/terreno/i)

    one.nation = 'industrial'
    expect(m.getBlocker(one, 'imperial_granary')).toMatch(/nação/i)

    one.nation = 'agrarian'
    one.technologies = one.technologies.filter(
      (t) => t !== 'advanced_agriculture'
    )
    expect(m.getBlocker(one, 'imperial_granary')).toMatch(/Agricultura/)
  })

  it('needs the land to be the player’s own and free', () => {
    const m = useMarvels()

    expect(m.getBlocker(one, 'imperial_granary', at(3, 3))).toBeTruthy()
    expect(m.getBlocker(one, 'imperial_granary', at(0, 0))).toBeTruthy()

    at(1, 0).structure = 'farm'
    expect(m.getBlocker(one, 'imperial_granary', at(1, 0))).toBeTruthy()
  })

  it('leaves a nation-free marvel to any nation', () => {
    one.nation = 'industrial'

    expect(
      useMarvels().getBlocker(one, 'grand_temple', at(1, 0))
    ).toBeUndefined()
  })

  it('is unlocked by technologies', () => {
    one.technologies = []
    const m = useMarvels()

    expect(m.isUnlocked(one, 'colossus')).toBe(false)
    expect(
      useTechnology().getRequiredTechnology({ kind: 'marvel', id: 'colossus' })
        ?.id
    ).toBe('navigation')

    useTechnology().grant(one, 'fishing')
    useTechnology().grant(one, 'navigation')
    expect(m.isUnlocked(one, 'colossus')).toBe(true)
  })

  it('lets every marvel be unlocked by some technology', () => {
    useMarvels()
      .getMarvels()
      .forEach((marvel) =>
        expect(
          useTechnology().getRequiredTechnology({
            kind: 'marvel',
            id: marvel.id,
          })
        ).toBeTruthy()
      )
  })
})

describe('building a marvel', () => {
  it('pays at once and leaves a construction on the hex', () => {
    const marvel = useMarvels().getMarvel('imperial_granary')!

    expect(useMarvels().build(one, 'imperial_granary', at(1, 0))).toBe(true)

    expect(at(1, 0).marvel).toBeUndefined()
    expect(at(1, 0).construction).toMatchObject({
      type: 'marvel',
      marvel: 'imperial_granary',
      progress: 0,
      required: marvel.cost.production,
    })
    expect(one.resources.food).toBe(1000 - marvel.cost.food)
    expect(one.resources.production).toBe(1000 - marvel.cost.production)
  })

  it('refuses without the resources, charging nothing', () => {
    one.resources.production = 5

    expect(useMarvels().build(one, 'imperial_granary', at(1, 0))).toBe(false)
    expect(at(1, 0).construction).toBeUndefined()
    expect(one.resources.production).toBe(5)
  })

  it('refuses a second site of a marvel the player already builds', () => {
    useMarvels().build(one, 'imperial_granary', at(1, 0))

    expect(useMarvels().build(one, 'imperial_granary', at(2, 0))).toBe(false)
  })

  it('stands after enough rounds, with its name in the construction list', () => {
    useMarvels().build(one, 'imperial_granary', at(1, 0))
    expect(useConstruction().getConstructionName(at(1, 0))).toBe(
      'Celeiro Imperial'
    )

    for (let i = 0; i < 100 && !at(1, 0).marvel; i++)
      useConstruction().runConstructions()

    expect(at(1, 0).marvel).toBe('imperial_granary')
    expect(at(1, 0).construction).toBeUndefined()
    // no city on a marvel, no building on it
    expect(at(1, 0).isColonizable).toBe(false)
    expect(APP().canPlaceStructure(one, 'farm', at(1, 0))).toBe(false)
  })

  it('can be rushed with gold like any building', async () => {
    const { useGold } = await import('../use/gold')

    useMarvels().build(one, 'imperial_granary', at(1, 0))
    one.gold = 100000

    expect(useGold().rushConstruction(one, at(1, 0))).toBe(true)
    expect(at(1, 0).marvel).toBe('imperial_granary')
  })
})

describe('unique in the whole game', () => {
  it('cannot be built again once it stands, by anyone', () => {
    useMarvels().build(one, 'imperial_granary', at(1, 0))
    at(1, 0).construction!.progress = 9999
    useConstruction().runConstructions()

    expect(useMarvels().isTaken('imperial_granary')).toBe(true)
    expect(useMarvels().build(one, 'imperial_granary', at(2, 0))).toBe(false)
    expect(useMarvels().build(two, 'imperial_granary', at(1, 5))).toBe(false)
    expect(
      useMarvels().getBlocker(two, 'imperial_granary', at(1, 5))
    ).toContain('Player 1')
  })

  it('goes to the first to finish; the rival’s work is cancelled and part of the cost returns', () => {
    const marvel = useMarvels().getMarvel('imperial_granary')!

    useMarvels().build(one, 'imperial_granary', at(1, 0))
    useMarvels().build(two, 'imperial_granary', at(1, 5))
    expect(useMarvels().getBuilders('imperial_granary')).toHaveLength(2)

    const foodBefore = two.resources.food
    const productionBefore = two.resources.production

    // Player 1 is ahead
    at(1, 0).construction!.progress = marvel.cost.production
    at(1, 5).construction!.progress = 3

    useConstruction().runConstructions()

    expect(at(1, 0).marvel).toBe('imperial_granary')
    expect(at(1, 5).construction).toBeUndefined()
    expect(at(1, 5).marvel).toBeUndefined()
    expect(two.resources.food).toBe(
      foodBefore + Math.floor(marvel.cost.food * MARVEL_REFUND_SHARE)
    )
    expect(two.resources.production).toBe(
      productionBefore +
        Math.floor(marvel.cost.production * MARVEL_REFUND_SHARE)
    )
    // and it can be built nowhere else
    expect(useMarvels().getBuilders('imperial_granary')).toHaveLength(0)
  })

  it('gives it to the one furthest past the goal when both finish in a round', () => {
    const marvel = useMarvels().getMarvel('imperial_granary')!

    useMarvels().build(one, 'imperial_granary', at(1, 0))
    useMarvels().build(two, 'imperial_granary', at(1, 5))

    at(1, 0).construction!.progress = marvel.cost.production + 1
    at(1, 5).construction!.progress = marvel.cost.production + 50

    useConstruction().runConstructions()

    expect(at(1, 5).marvel).toBe('imperial_granary')
    expect(at(1, 0).marvel).toBeUndefined()
    expect(at(1, 0).construction).toBeUndefined()
    expect(
      useMarvels()
        .getMarvels()
        .filter((m) => m.id === 'imperial_granary')
    ).toHaveLength(1)
    expect(APP().terrain.filter((t) => t.marvel)).toHaveLength(1)
  })

  it('leaves different marvels to be built side by side', () => {
    useMarvels().build(one, 'imperial_granary', at(1, 0))
    useMarvels().build(two, 'grand_temple', at(1, 5))

    at(1, 0).construction!.progress = 9999
    useConstruction().runConstructions()

    expect(at(1, 0).marvel).toBe('imperial_granary')
    expect(at(1, 5).construction?.marvel).toBe('grand_temple')
  })
})

describe('bonuses', () => {
  const finish = (x: number, y: number) => {
    at(x, y).construction!.progress = 9999
    useConstruction().runConstructions()
  }

  it('adds the marvel’s yields to its owner every round', () => {
    const food = usePlayer().getFood(one)
    const production = usePlayer().getProduction(one)

    useMarvels().build(one, 'imperial_granary', at(1, 0))
    finish(1, 0)

    expect(useMarvels().getMarvelBonus(one, 'food')).toBe(8)
    expect(usePlayer().getFood(one)).toBeGreaterThan(food)
    expect(usePlayer().getProduction(one)).toBeGreaterThan(production)
    expect(useWonders().getWonderBonus(one, 'food')).toBe(8)
    expect(useMarvels().getMarvelBonus(two, 'food')).toBe(0)
  })

  it('adds military capacity', () => {
    const before = usePlayer().getMilitaryCapacity(one)

    useMarvels().build(one, 'grand_temple', at(1, 0))
    finish(1, 0)
    expect(usePlayer().getMilitaryCapacity(one)).toBe(before)

    one.nation = 'militarist'
    useMarvels().build(one, 'great_wall', at(2, 0))
    finish(2, 0)

    expect(usePlayer().getMilitaryCapacity(one)).toBe(before + 8)
  })

  it('follows the land: whoever takes the hex gets the bonus', () => {
    useMarvels().build(one, 'grand_temple', at(1, 0))
    finish(1, 0)
    expect(useMarvels().getMarvelBonus(one, 'influence')).toBe(6)

    at(1, 0).owner = 'Player 2'

    expect(useMarvels().getMarvelBonus(one, 'influence')).toBe(0)
    expect(useMarvels().getMarvelBonus(two, 'influence')).toBe(6)
    // still unique: nobody can build it again
    expect(useMarvels().isTaken('grand_temple')).toBe(true)
  })

  it('stays on the land of a fallen empire', () => {
    useMarvels().build(one, 'grand_temple', at(1, 0))
    finish(1, 0)

    expect(useMarvels().getBuilt('grand_temple')?.id).toBe(at(1, 0).id)
  })
})

describe('the IA', () => {
  it('builds a marvel its nation allows, one at a time', () => {
    two.cityLimit = 1

    useIA().buildMarvel(two, useIA().getPersonality(two))

    const sites = APP().terrain.filter(
      (t) => t.construction?.marvel && t.owner === 'Player 2'
    )
    expect(sites).toHaveLength(1)

    useIA().buildMarvel(two, useIA().getPersonality(two))
    expect(
      APP().terrain.filter(
        (t) => t.construction?.marvel && t.owner === 'Player 2'
      )
    ).toHaveLength(1)
  })

  it('does not start one it cannot pay without touching its reserves', () => {
    two.resources.production = 20

    useIA().buildMarvel(two, useIA().getPersonality(two))

    expect(APP().terrain.some((t) => t.construction?.marvel)).toBe(false)
  })

  it('does not build on a marvel hex', () => {
    useMarvels().build(one, 'grand_temple', at(1, 0))
    at(1, 0).construction!.progress = 9999
    useConstruction().runConstructions()

    useIA().buildStructures(one, useIA().getPersonality(one))

    expect(at(1, 0).structure).toBeUndefined()
  })
})

describe('badges', () => {
  it('has an icon file for every marvel', () => {
    const files = Object.keys(
      import.meta.glob('../../public/icons/marvels/*.svg', { query: '?url' })
    )

    useMarvels()
      .getMarvels()
      .forEach((m) =>
        expect(files.some((f) => f.endsWith(`/${m.id}.svg`))).toBe(true)
      )
  })
})
