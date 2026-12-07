import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useIA } from '../use/ia'
import { useCulture } from '../use/culture'
import { useReligion } from '../use/religion'
import { useTechnology } from '../use/technology'
import { useVictory, VICTORY } from '../use/victory'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

let me: HistoryPlayer
let rival: HistoryPlayer
const APP = () => useApplicationStore()
const CYCLE = () => useCycleState()

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[0], { owner: 'Me', city: makeCity() })
  Object.assign(grid[35], { owner: 'Rival', city: makeCity() })

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Me' })
  rival = makePlayer({ name: 'Rival', isIA: 'default' })
  // every technology (makePlayer leaves the yield ones out)
  ;[me, rival].forEach(
    (p) =>
      (p.technologies = useTechnology()
        .getTechnologies()
        .map((t) => t.id))
  )
  store.player = me
  store.IA = [rival]
  store.barbarians = []
  CYCLE().exists = true
  CYCLE().round = 1
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('economic victory', () => {
  it('is nobody’s below the goal', () => {
    me.gold = VICTORY.goldGoal - 1

    useVictory().checkVictories()

    expect(CYCLE().result).toBeFalsy()
  })

  it('ends the game for the player that holds the gold', () => {
    me.gold = VICTORY.goldGoal

    useVictory().checkVictories()

    expect(CYCLE().result).toMatchObject({
      outcome: 'victory',
      winner: 'Me',
      type: 'economy',
    })
    expect(CYCLE().exists).toBe(false)
  })

  it('is a defeat when a rival gets there', () => {
    rival.gold = VICTORY.goldGoal

    useVictory().checkVictories()

    expect(CYCLE().result).toMatchObject({
      outcome: 'defeat',
      winner: 'Rival',
      type: 'economy',
    })
  })

  it('does not count a fallen empire', () => {
    rival.gold = VICTORY.goldGoal
    rival.isAlive = false

    useVictory().checkVictories()

    expect(CYCLE().result).toBeFalsy()
  })
})

describe('science victory', () => {
  const research = (p: HistoryPlayer) => {
    p.resources.science = 10000
    const done = useVictory().researchFinal(p)
    CYCLE().round++

    return done
  }

  it('needs every final technology of the tree', () => {
    const finals = useVictory().getFinalRequires()
    const required = useTechnology()
      .getTechnologies()
      .flatMap((t) => t.requires)

    expect(finals).toContain('dragons')
    expect(finals).toContain('theology')
    finals.forEach((id) => expect(required).not.toContain(id))

    me.resources.science = 10000
    me.technologies = me.technologies.filter((t) => t !== 'dragons')
    expect(useVictory().getFinalBlocker(me)).toBe(
      'Requer Domesticação de Dragões'
    )
    expect(useVictory().researchFinal(me)).toBe(false)

    me.technologies = []
    expect(useVictory().getFinalBlocker(me)).toBe(
      `Faltam ${finals.length} tecnologias finais`
    )
  })

  it('can be reached by the IA\u2019s research order', () => {
    rival.technologies = []
    rival.resources.science = 100000

    for (let i = 0; i < 6; i++) useIA().researchTechnologies(rival)

    expect(useVictory().getMissing(rival)).toEqual([])
  })

  it('costs more each level and allows one a round', () => {
    me.resources.science = 10000
    const first = useVictory().getFinalCost(me)

    expect(useVictory().researchFinal(me)).toBe(true)
    expect(me.resources.science).toBe(10000 - first)
    expect(useVictory().getFinalCost(me)).toBe(first + VICTORY.science.costStep)
    expect(useVictory().getFinalBlocker(me)).toBe('Só um nível por rodada')

    CYCLE().round++
    expect(useVictory().researchFinal(me)).toBe(true)
    expect(useVictory().getLevel(me)).toBe(2)
  })

  it('refuses without the science', () => {
    me.resources.science = 1

    expect(useVictory().getFinalBlocker(me)).toBe('Ciência insuficiente')
  })

  it('wins the game at the tenth research, not before', () => {
    for (let i = 1; i < VICTORY.science.levels; i++) research(me)

    expect(useVictory().getLevel(me)).toBe(9)
    expect(CYCLE().result).toBeFalsy()

    research(me)

    expect(CYCLE().result).toMatchObject({
      outcome: 'victory',
      type: 'science',
    })
  })

  it('warns the human when a rival is half way', () => {
    for (let i = 0; i < 4; i++) research(rival)
    expect(useToast().warning).not.toHaveBeenCalled()

    research(rival)

    expect(useToast().warning).toHaveBeenCalledWith(
      expect.stringContaining('5/10')
    )
  })

  it('is pursued by the IA', () => {
    rival.resources.science = 10000

    useIA().researchTechnologies(rival)

    expect(useVictory().getLevel(rival)).toBe(1)
  })
})

describe('the IA saving for the economic victory', () => {
  it('stops buying buildings once half way there', () => {
    const hex = APP().terrain[34]
    hex.owner = 'Rival'
    rival.gold = VICTORY.goldGoal / 2

    useIA().spendGold(rival, [])

    expect(hex.structure).toBeUndefined()
    expect(rival.gold).toBe(VICTORY.goldGoal / 2)
  })
})

describe('religious victory', () => {
  // Me has 4 cities, the rival 3
  beforeEach(() => {
    const own = [0, 1, 2, 3]
    const theirs = [35, 34, 33]
    own.forEach((i) =>
      Object.assign(APP().terrain[i], { owner: 'Me', city: makeCity() })
    )
    theirs.forEach((i) =>
      Object.assign(APP().terrain[i], { owner: 'Rival', city: makeCity() })
    )
    me.resources.influence = 1000
    useReligion().found(me, 'Luz', ['tithes', 'charity'])
  })

  const convert = (...ids: number[]) =>
    ids.forEach(
      (i) =>
        (APP().terrain[i].city!.religion = useReligion().getFounded(me)!.id)
    )

  it('needs the majority of every living empire', () => {
    convert(35)

    // the rival keeps 2 of its 3
    expect(useVictory().hasFaith(me)).toBe(false)

    convert(34)
    expect(useVictory().hasFaith(me)).toBe(true)
  })

  it('needs a minimum of faithful cities', () => {
    APP().terrain[2].city = undefined
    APP().terrain[3].city = undefined
    convert(35, 34)

    // 2 of its own + 2 of the rival: under the minimum
    expect(useVictory().getFaith(me)!.followers).toBeLessThan(
      VICTORY.religionMinCities
    )
    expect(useVictory().hasFaith(me)).toBe(false)
  })

  it('loses it if its own cities turn to another faith', () => {
    convert(35, 34)
    ;[0, 1].forEach((i) => (APP().terrain[i].city!.religion = 'other'))

    expect(useVictory().hasFaith(me)).toBe(false)
  })

  it('ends the game at the end of the round', () => {
    convert(35, 34)

    useVictory().checkVictories()

    expect(CYCLE().result).toMatchObject({
      outcome: 'victory',
      winner: 'Me',
      type: 'religion',
    })
  })

  it('is nobody’s without a religion', () => {
    expect(useVictory().getFaith(rival)).toBeUndefined()
    expect(useVictory().hasFaith(rival)).toBe(false)
  })

  it('is a defeat when a rival gets there, with a warning before', () => {
    APP().religions = []
    rival.resources.influence = 1000
    const faith = useReligion().found(rival, 'Sombra', ['tithes', 'charity'])!
    ;[0, 1].forEach((i) => (APP().terrain[i].city!.religion = faith.id))

    // only 2 of my 4: one empire short
    useVictory().checkVictories()
    expect(CYCLE().result).toBeFalsy()
    expect(useToast().warning).toHaveBeenCalledWith(
      expect.stringContaining('Sombra')
    )

    APP().terrain[2].city!.religion = faith.id
    useVictory().checkVictories()

    expect(CYCLE().result).toMatchObject({
      outcome: 'defeat',
      winner: 'Rival',
      type: 'religion',
    })
  })
})

describe('cultural victory', () => {
  const all = () =>
    useCulture()
      .getCultures()
      .map((c) => c.id)

  it('needs every culture and then the culture saved up', () => {
    me.culture = VICTORY.cultureGoal
    me.cultures = all().slice(1)
    expect(useVictory().hasCultureVictory(me)).toBe(false)

    me.cultures = all()
    me.culture = VICTORY.cultureGoal - 1
    expect(useVictory().hasCultureVictory(me)).toBe(false)

    me.culture = VICTORY.cultureGoal
    expect(useVictory().hasCultureVictory(me)).toBe(true)
  })

  it('ends the game, for or against the human', () => {
    rival.cultures = all()
    rival.culture = VICTORY.cultureGoal

    useVictory().checkVictories()

    expect(CYCLE().result).toMatchObject({
      outcome: 'defeat',
      winner: 'Rival',
      type: 'culture',
    })
  })

  it('warns when a rival has every culture', () => {
    rival.cultures = all()
    rival.culture = 10

    useVictory().checkVictories()

    expect(CYCLE().result).toBeFalsy()
    expect(useToast().warning).toHaveBeenCalledWith(
      expect.stringContaining(`10/${VICTORY.cultureGoal}`)
    )
  })
})
