import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBreakdown } from '../use/breakdown'
import { CULTURES, useCulture } from '../use/culture'
import { useGold } from '../use/gold'
import { useIA } from '../use/ia'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useTrade } from '../use/trade'
import { HistoryPlayer } from '../types/player'
import {
  build,
  finishConstructions,
  makeCity,
  makeGrid,
  makePlayer,
  useTestScene,
} from './helpers'

let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[0], { owner: 'Me', city: makeCity() })
  grid[1].owner = 'Me'

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Me', technologies: [] })
  store.player = me
  store.IA = []
  store.barbarians = []
  me.resources.food = 500
  me.resources.production = 500
  me.gold = 100
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('culture', () => {
  it('forms a tree whose requirements exist and come cheaper', () => {
    const ids = CULTURES.map((c) => c.id)

    expect(new Set(ids).size).toBe(ids.length)
    CULTURES.forEach((c) => {
      expect(c.bonuses.length).toBeGreaterThan(0)
      c.requires.forEach((r) => {
        expect(ids).toContain(r)
        expect(useCulture().getCulture(r)!.cost).toBeLessThan(c.cost)
      })
    })
    expect(useCulture().getTier('renaissance')).toBe(2)
  })

  it('comes from cities, the Teatro and cultures', () => {
    expect(useCulture().getIncome(me)).toBe(1)

    build(me, 'theater', at(1, 0))
    expect(useCulture().getIncome(me)).toBe(4)

    me.cultures = ['art']
    expect(useCulture().getIncome(me)).toBe(6)
    expect(useCulture().getSources(me)).toEqual({
      cities: 1,
      buildings: 3,
      cultures: 2,
    })
  })

  it('needs the stock and what comes before', () => {
    expect(useCulture().adopt(me, 'art')).toBe(false)

    me.culture = 100
    expect(useCulture().adopt(me, 'music')).toBe(false)
    expect(useCulture().adopt(me, 'art')).toBe(true)
    expect(me.culture).toBe(92)
    expect(useCulture().adopt(me, 'art')).toBe(false)
    expect(useCulture().adopt(me, 'music')).toBe(true)
  })

  it('gives its bonuses where the rules read them, and the tooltips add up', () => {
    useNation().applyNation(me, 'agrarian')
    me.culture = 1000
    const limit = me.cityLimit
    const routes = useTrade().getRouteLimit(me)
    const gold = useGold().getGoldIncome(me)

    useCulture()
      .getCultures()
      .forEach(() =>
        useCulture()
          .getCultures()
          .forEach((c) => useCulture().adopt(me, c.id))
      )

    expect(me.cultures).toHaveLength(CULTURES.length)
    expect(me.cityLimit).toBe(limit + 1)
    expect(useTrade().getRouteLimit(me)).toBe(routes + 1)
    expect(useGold().getGoldIncome(me)).toBe(gold + 3)
    expect(useNation().getBonus(me, 'attack')).toBeCloseTo(1.1)

    const total = (stat: 'food' | 'science' | 'influence' | 'gold' | 'city') =>
      useBreakdown()
        .getBreakdown(stat)!
        .lines.reduce((s, l) => s + l.value, 0)

    expect(total('food')).toBeCloseTo(usePlayer().getFood(me))
    expect(total('science')).toBeCloseTo(usePlayer().getScience(me))
    expect(total('influence')).toBeCloseTo(usePlayer().getInfluence(me))
    expect(total('gold')).toBeCloseTo(useGold().getGoldIncome(me))
    expect(total('city')).toBe(me.cityLimit)
  })
})

describe('the Teatro and the IA', () => {
  it('stands on land, not on water', () => {
    at(1, 0).type = 'water'
    APP().setStructure(me, 'theater', at(1, 0))

    expect(at(1, 0).construction).toBeUndefined()
  })

  it('builds one Teatro and adopts what it can', () => {
    me.gold = 100
    me.culture = 100

    useIA().buildTheater(me, useIA().getPersonality(me))
    useIA().buildTheater(me, useIA().getPersonality(me))
    finishConstructions()
    useIA().researchTechnologies(me)

    expect(APP().terrain.filter((t) => t.structure === 'theater').length).toBe(
      1
    )
    expect(me.cultures!.length).toBeGreaterThan(0)
  })
})
