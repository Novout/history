import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useDiplomacy } from '../use/diplomacy'
import { useIA } from '../use/ia'
import { usePlayer } from '../use/player'
import { RELIGION, useReligion } from '../use/religion'
import { useTechnology } from '../use/technology'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// 6x6 map. Me: cities at (0,0) and (1,0). Ally: city (5,0). Foreign: (0,5).
// Enemy: city (5,5).
let me: HistoryPlayer
let ally: HistoryPlayer
let foreign: HistoryPlayer
let enemy: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  const put = (x: number, y: number, owner: string, name: string) =>
    Object.assign(grid[y * 6 + x], { owner, city: makeCity({ name }) })

  put(0, 0, 'Me', 'Alfa')
  put(1, 0, 'Me', 'Beta')
  put(5, 0, 'Ally', 'Gama')
  put(0, 5, 'Foreign', 'Delta')
  put(5, 5, 'Enemy', 'Epsilon')

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Me' })
  ally = makePlayer({ name: 'Ally', isIA: 'default' })
  foreign = makePlayer({ name: 'Foreign', isIA: 'default' })
  enemy = makePlayer({ name: 'Enemy', isIA: 'default' })
  store.player = me
  store.IA = [ally, foreign, enemy]
  store.barbarians = []
  me.resources.influence = 500
  useDiplomacy().makeAlliance(me, ally)
  me.players.enemies.push('Enemy')
  enemy.players.enemies.push('Me')
})

afterEach(() => {
  vi.restoreAllMocks()
})

const found = (beliefs = ['tithes', 'charity'], name = 'Luz') =>
  useReligion().found(me, name, beliefs)

describe('founding', () => {
  it('needs the technology Teologia, which Unidade leads to', () => {
    me.technologies = []

    expect(
      useReligion().getFoundBlocker(me, 'Luz', ['tithes', 'charity'])
    ).toMatch(/Teologia/)
    expect(
      useTechnology().getRequiredTechnology({ kind: 'feature', id: 'religion' })
        ?.id
    ).toBe('theology')
    expect(useTechnology().getTechnology('theology')?.requires).toEqual([
      'unity',
    ])
  })

  it('takes a name, the right number of different beliefs and the influence', () => {
    const r = useReligion()

    expect(r.getFoundBlocker(me, '', ['tithes', 'charity'])).toBeTruthy()
    expect(r.getFoundBlocker(me, 'Luz', ['tithes'])).toBeTruthy()
    expect(r.getFoundBlocker(me, 'Luz', ['tithes', 'tithes'])).toBeTruthy()
    expect(r.getFoundBlocker(me, 'Luz', ['tithes', 'nope'])).toBeTruthy()
    expect(
      r.getFoundBlocker(me, 'x'.repeat(40), ['tithes', 'charity'])
    ).toBeTruthy()

    me.resources.influence = 5
    expect(r.getFoundBlocker(me, 'Luz', ['tithes', 'charity'])).toMatch(
      /Influência/
    )

    me.resources.influence = 500
    expect(r.getFoundBlocker(me, 'Luz', ['tithes', 'charity'])).toBeUndefined()
  })

  it('pays, and the founder’s own cities follow it', () => {
    const religion = found()!

    expect(religion).toMatchObject({ name: 'Luz', founder: 'Me' })
    expect(me.resources.influence).toBe(500 - RELIGION.foundCost.influence)
    expect(at(0, 0).city!.religion).toBe(religion.id)
    expect(at(1, 0).city!.religion).toBe(religion.id)
    expect(at(5, 0).city!.religion).toBeUndefined()
    expect(useReligion().getFounded(me)?.id).toBe(religion.id)
  })

  it('is once per player and the name is unique', () => {
    found()

    expect(found(['wisdom', 'labor'], 'Outra')).toBeUndefined()
    expect(
      useReligion().getFoundBlocker(foreign, 'luz', ['wisdom', 'labor'])
    ).toMatch(/nome/)
  })

  it('a city the founder builds later follows it too', () => {
    const religion = found()!
    at(2, 0).owner = 'Me'
    me.cityLimit = 5
    me.resources.food = 500
    me.resources.production = 500

    APP().createCity(me, at(2, 0).id, false, 'Nova')

    expect(at(2, 0).city?.religion).toBe(religion.id)
  })
})

describe('converting cities', () => {
  beforeEach(() => {
    found()
  })

  it('converts allied and foreign cities for influence, never an enemy’s', () => {
    const r = useReligion()

    expect(r.getConversionBlocker(me, at(5, 0))).toBeUndefined()
    expect(r.getConversionBlocker(me, at(0, 5))).toBeUndefined()
    expect(r.getConversionBlocker(me, at(5, 5))).toMatch(/inimigas/)
    expect(r.getConversionBlocker(me, at(2, 2))).toBeTruthy()
    expect(r.getConversionBlocker(me, at(0, 0))).toMatch(/Já segue/)
  })

  it('costs by relation, more for a city of another faith', () => {
    const r = useReligion()

    expect(r.getConversionCost(me, at(5, 0))).toBe(RELIGION.conversionCost.ally)
    expect(r.getConversionCost(me, at(0, 5))).toBe(
      RELIGION.conversionCost.foreign
    )

    at(0, 5).city!.religion = 'other'
    expect(r.getConversionCost(me, at(0, 5))).toBe(
      RELIGION.conversionCost.foreign + RELIGION.conversionCost.otherFaith
    )
  })

  it('pays influence and turns the city; a foreign owner likes you less', () => {
    const before = me.resources.influence
    const cost = useReligion().getConversionCost(me, at(0, 5))

    expect(useReligion().convert(me, at(0, 5))).toBe(true)

    expect(at(0, 5).city!.religion).toBe(useReligion().getFounded(me)!.id)
    expect(me.resources.influence).toBe(before - cost)
    expect(useDiplomacy().getOpinion(foreign, 'Me')).toBe(
      RELIGION.foreignOpinion
    )
  })

  it('an ally does not mind', () => {
    useReligion().convert(me, at(5, 0))

    expect(useDiplomacy().getOpinion(ally, 'Me')).toBe(0)
  })

  it('allows one conversion a round, more with Evangelização', () => {
    expect(useReligion().convert(me, at(5, 0))).toBe(true)
    expect(useReligion().getConversionBlocker(me, at(0, 5))).toMatch(/rodada/)
    expect(useReligion().convert(me, at(0, 5))).toBe(false)

    useCycleState().round++
    expect(useReligion().convert(me, at(0, 5))).toBe(true)
  })

  it('gives extra conversions and a discount to the Evangelização founder', () => {
    const other = makePlayer({ name: 'Other', isIA: 'default' })
    other.resources.influence = 500
    APP().IA.push(other)
    useReligion().found(other, 'Missão', ['evangelism', 'wisdom'])

    expect(useReligion().getConversionLimit(other)).toBe(
      RELIGION.conversionsPerRound + 1
    )
    expect(useReligion().getConversionLimit(me)).toBe(
      RELIGION.conversionsPerRound
    )

    const foreignCost = RELIGION.conversionCost.foreign
    expect(useReligion().getConversionCost(other, at(0, 5))).toBeLessThan(
      foreignCost
    )
  })

  it('needs enough influence', () => {
    me.resources.influence = 1

    expect(useReligion().convert(me, at(0, 5))).toBe(false)
    expect(at(0, 5).city!.religion).toBeUndefined()
    expect(useToast().error).toHaveBeenCalled()
  })

  it('lists the targets cheapest first and only what can be seen', () => {
    const all = useReligion().getTargets(me)

    expect(all.map((t) => t.city!.name)).toEqual(['Gama', 'Delta', 'Epsilon'])
    expect(
      useReligion()
        .getTargets(me, (t) => t.owner !== 'Foreign')
        .map((t) => t.city!.name)
    ).toEqual(['Gama', 'Epsilon'])
  })
})

describe('bonuses', () => {
  it('pays the founder per city that follows and the owner per city', () => {
    const r = useReligion()

    // tithes: founder +2 gold per follower city, follower +1 gold
    // charity: founder +1 influence per follower city, follower +2 food
    found(['tithes', 'charity'])

    // both of its cities follow: founder 2 x 2 gold + owner 2 x 1 gold
    expect(r.getReligionBonus(me, 'gold')).toBe(6)
    expect(r.getReligionBonus(me, 'influence')).toBe(2)
    expect(r.getReligionBonus(me, 'food')).toBe(4)
    expect(r.getReligionBonus(ally, 'food')).toBe(0)

    // the ally's city converted: the founder is paid for it, the ally too
    r.convert(me, at(5, 0))

    expect(r.getReligionBonus(me, 'gold')).toBe(2 * 3 + 2)
    expect(r.getReligionBonus(ally, 'food')).toBe(2)
    expect(r.getReligionBonus(ally, 'gold')).toBe(1)
  })

  it('reaches the round’s income and military capacity', () => {
    const food = usePlayer().getFood(me)

    found(['charity', 'crusade'])

    expect(usePlayer().getFood(me)).toBeGreaterThan(food)
    expect(useReligion().getReligionBonus(me, 'militaryCapacity')).toBe(
      1 * 2 + 2 * 2
    )
  })

  it('changes nothing for a game with no religion', () => {
    expect(useReligion().getReligionBonus(me, 'gold')).toBe(0)
  })
})

describe('the IA', () => {
  it('founds a religion once it knows Teologia and converts within its reserve', () => {
    foreign.resources.influence = 400
    foreign.technologies = foreign.technologies.filter((t) => t !== 'theology')
    useIA().manageReligion(foreign)
    expect(useReligion().getFounded(foreign)).toBeUndefined()

    foreign.technologies.push('theology')
    useIA().manageReligion(foreign)

    const religion = useReligion().getFounded(foreign)
    expect(religion).toBeTruthy()
    expect(religion!.beliefs).toHaveLength(RELIGION.beliefCount)
    expect(at(0, 5).city!.religion).toBe(religion!.id)

    // next round it converts the cheapest city it may
    useCycleState().round++
    useIA().manageReligion(foreign)
    expect(
      APP().terrain.filter((t) => t.city?.religion === religion!.id).length
    ).toBeGreaterThan(1)
  })

  it('does not spend what it keeps to annex', () => {
    foreign.resources.influence = 20
    foreign.technologies.push('theology')

    useIA().manageReligion(foreign)

    expect(useReligion().getFounded(foreign)).toBeUndefined()
  })
})
