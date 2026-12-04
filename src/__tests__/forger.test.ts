import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useConstruction } from '../use/construction'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useProfile } from '../use/profile'
import { useProfileStore } from '../store/profile'
import { getLevelXp } from '../use/profile'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Player 1' })
  store.player = me
  store.IA = []
  store.barbarians = []
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Forjadora', () => {
  it('has three bonuses and opens at level 3', () => {
    expect(useNation().getNation('forger')).toMatchObject({
      name: 'Forjadora',
    })
    expect(useNation().getNation('forger')?.bonuses).toHaveLength(3)
    expect(useProfile().isRewardUnlocked('nation', 'forger')).toBe(false)

    useProfileStore().xp = [1, 2].reduce((s, l) => s + getLevelXp(l), 0)
    expect(useProfile().getProgress().level).toBe(3)
    expect(useProfile().isRewardUnlocked('nation', 'forger')).toBe(true)
  })

  it('is never drawn for an IA', () => {
    for (let i = 0; i < 200; i++)
      expect(useNation().getRandomNationId()).not.toBe('forger')
  })

  it('gives +15% production', () => {
    const before = me.resources.multipliers.production

    useNation().applyNation(me, 'forger')

    expect(me.resources.multipliers.production).toBeCloseTo(before + 0.15)
  })

  it('makes every forest hex yield 2 food and 4 production', () => {
    Object.assign(at(3, 2), { type: 'forest' })
    useNation().applyNation(me, 'forger')

    expect(useNation().getTerrainResources(me, at(3, 2))).toMatchObject({
      food: 2,
      production: 4,
    })
    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'production')).toBe(4)
    expect(
      usePlayer().getTerritoryYield(makePlayer(), at(3, 2), 'production')
    ).not.toBe(4)
  })

  it('builds 50% faster', () => {
    const plain = useConstruction().getRate(me)

    useNation().applyNation(me, 'forger')
    me.resources.multipliers.production = 1

    expect(useConstruction().getRate(me)).toBeCloseTo(plain * 1.5, 5)
  })
})
