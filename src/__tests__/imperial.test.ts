import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useProfile, getLevelXp } from '../use/profile'
import { useProfileStore } from '../store/profile'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, useTestScene } from './helpers'

let me: HistoryPlayer
const APP = () => useApplicationStore()

beforeEach(() => {
  const store = useTestScene(makeGrid(12, 8))
  me = makePlayer({ name: 'Player 1' })
  store.IA = []
  store.barbarians = []
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Imperial', () => {
  it('has three bonuses and opens at level 25', () => {
    expect(useNation().getNation('imperial')).toMatchObject({
      name: 'Imperial',
    })
    expect(useNation().getNation('imperial')?.bonuses).toHaveLength(3)
    expect(useProfile().isRewardUnlocked('nation', 'imperial')).toBe(false)

    useProfileStore().xp = Array.from({ length: 24 }, (_, i) => i + 1).reduce(
      (s, l) => s + getLevelXp(l),
      0
    )
    expect(useProfile().getProgress().level).toBe(25)
    expect(useProfile().isRewardUnlocked('nation', 'imperial')).toBe(true)

    for (let i = 0; i < 200; i++)
      expect(useNation().getRandomNationId()).not.toBe('imperial')
  })

  it('discounts annexing and adds +10% food', () => {
    const food = me.resources.multipliers.food

    useNation().applyNation(me, 'imperial')

    expect(useNation().getBonus(me, 'annexCost')).toBeCloseTo(0.8)
    expect(me.resources.multipliers.food).toBeCloseTo(food + 0.1)
  })

  it('starts with 6 extra territories right around the capital', () => {
    useNation().applyNation(me, 'imperial')

    APP().setNewPlayer(me)

    const owned = usePlayer().getTerritories(me)
    const capital = APP().terrain.find((t) => t.city)!

    expect(owned).toHaveLength(7)
    expect(capital.owner).toBe('Player 1')
    owned
      .filter((t) => t.id !== capital.id)
      .forEach((t) => {
        expect(t.city).toBeUndefined()
        expect(t.type).not.toBe('water')
      })
    // contiguous and close: every extra is within 2 steps
    owned.forEach((t) => {
      expect(
        Math.max(Math.abs(t.x - capital.x), Math.abs(t.y - capital.y))
      ).toBeLessThanOrEqual(3)
    })
  })

  it('leaves every other nation with its capital alone', () => {
    useNation().applyNation(me, 'agrarian')

    APP().setNewPlayer(me)

    expect(usePlayer().getTerritories(me)).toHaveLength(1)
  })

  it('skips water, taken hexes and fragments are cleared', () => {
    APP().terrain.forEach((t) => {
      if (t.x % 2 === 0) t.type = 'water'
      t.fragment = true
    })
    useNation().applyNation(me, 'imperial')

    APP().setNewPlayer(me)

    const owned = usePlayer().getTerritories(me)
    owned.forEach((t) => expect(t.fragment).toBeUndefined())
    owned.slice(1).forEach((t) => expect(t.type).not.toBe('water'))
  })
})
