import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { HistoryHeaderStat, useBreakdown } from '../use/breakdown'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useGold } from '../use/gold'
import { useCulture } from '../use/culture'
import { useTechnology } from '../use/technology'
import { useTrade } from '../use/trade'
import { DEFAULT_RATES } from '../use/rates'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map: a city, an Academia, a Mercado, an Altar, a Fazenda, a wonder, a
// natural resource and a squad to feed.
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  const store = useTestScene(grid)

  me = makePlayer({ name: 'Player 1', technologies: [] })
  store.player = me
  store.IA = []
  store.barbarians = []

  Object.assign(at(0, 0), { owner: 'Player 1', city: makeCity() })
  at(0, 0).city!.resources.food = 3
  at(0, 0).city!.resources.production = 3
  at(0, 0).city!.resources.science = 2
  Object.assign(at(1, 0), { owner: 'Player 1', structure: 'academy' })
  Object.assign(at(2, 0), { owner: 'Player 1', structure: 'market' })
  Object.assign(at(3, 0), { owner: 'Player 1', structure: 'altar' })
  Object.assign(at(4, 0), {
    owner: 'Player 1',
    structure: 'farm',
    natural: 'golden_wheat',
  })
  Object.assign(at(5, 0), { owner: 'Player 1', wonder: 'hanging_gardens' })
  at(0, 0).units = makeUnits('Player 1', { spearman: 4 })

  useNation().applyNation(me, 'agrarian')
  useTechnology().grant(me, 'writing')
  useTechnology().grant(me, 'blacksmith')
  useTechnology().grant(me, 'advanced_agriculture')
  useTechnology().grant(me, 'center_1')
})

afterEach(() => {
  vi.restoreAllMocks()
})

const total = (stat: HistoryHeaderStat) =>
  useBreakdown()
    .getBreakdown(stat)!
    .lines.reduce((s, l) => s + l.value, 0)

const check = () => {
  expect(total('food')).toBeCloseTo(usePlayer().getFood(me))
  expect(total('production')).toBeCloseTo(usePlayer().getProduction(me))
  expect(total('science')).toBeCloseTo(usePlayer().getScience(me))
  expect(total('influence')).toBeCloseTo(usePlayer().getInfluence(me))
  expect(total('gold')).toBeCloseTo(useGold().getGoldIncome(me))
  expect(total('military')).toBeCloseTo(usePlayer().getMilitaryCapacity(me))
  expect(total('city')).toBe(me.cityLimit)
  expect(total('culture')).toBe(useCulture().getIncome(me))
  expect(total('trade')).toBe(useTrade().getRouteLimit(me))
}

const labels = (stat: HistoryHeaderStat) =>
  useBreakdown()
    .getBreakdown(stat)!
    .lines.map((l) => l.label)
    .join(' | ')

describe('header breakdown', () => {
  it('adds up to exactly what the header shows, for every number', () => {
    check()
  })

  it('still adds up with the match options changed', () => {
    useOptionsState().game.rates = {
      ...DEFAULT_RATES(),
      food: 2,
      production: 0.5,
      science: 2,
      influence: 0.5,
      gold: 2,
      militaryCapacity: 0.5,
      tradeRoutes: 2,
    }

    check()
    expect(labels('food')).toContain('Opção da partida (200%)')
  })

  it('names where each bonus comes from', () => {
    expect(labels('food')).toContain('Nação Agrária (+25%)')
    expect(labels('food')).toContain('Cidades (1)')
    expect(labels('food')).toContain('Fazenda (1)')
    expect(labels('food')).toContain('Tecnologia: Agricultura')
    expect(labels('food')).toContain('Maravilhas naturais')
    expect(labels('food')).toContain('Recursos naturais')
    expect(labels('food')).toContain('Manutenção das tropas')
    expect(labels('production')).toContain('Tecnologia Ferreiro (+20%)')
    expect(labels('science')).toContain('Construções (Academia)')
    expect(labels('science')).toContain('Tecnologia (por rodada)')
    expect(labels('influence')).toContain('Construções (Altar)')
    expect(labels('gold')).toContain('Construções (Mercado)')
    expect(labels('gold')).toContain('Manutenção das construções')
    expect(labels('city')).toContain('Tecnologia Centro I')
  })

  it('leaves out what changes nothing', () => {
    useBreakdown()
      .getBreakdown('food')!
      .lines.forEach((l) => expect(l.value).not.toBe(0))
    expect(labels('food')).not.toContain('Rotas comerciais')
  })

  it('is empty before a game', () => {
    APP().player = null

    expect(useBreakdown().getBreakdown('food')).toBeNull()
  })
})
