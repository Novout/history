import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useNation } from '../use/nation'
import { useTechnology } from '../use/technology'
import { useProfile } from '../use/profile'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, useTestScene } from './helpers'

let me: HistoryPlayer

beforeEach(() => {
  const store = useTestScene(makeGrid(6, 6))
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  me = store.player!
})

describe('Erudita', () => {
  it('has three research bonuses', () => {
    expect(useNation().getNation('scholar')).toMatchObject({ name: 'Erudita' })
    expect(useNation().getNation('scholar')?.bonuses).toHaveLength(3)
  })

  it('makes 25% more science', () => {
    const before = me.resources.multipliers.science

    useNation().applyNation(me, 'scholar')

    expect(me.resources.multipliers.science).toBeCloseTo(before + 0.25)
  })

  it('starts with Escrita, so the Academia is open', () => {
    useNation().applyNation(me, 'scholar')

    expect(me.technologies).toEqual(['writing'])
    expect(
      useTechnology().isUnlocked(me, { kind: 'structure', id: 'academy' })
    ).toBe(true)
  })

  it('pays 20% less for technologies', () => {
    const technology = useTechnology()
    const cost = technology.getTechnology('masonry')!.cost

    expect(technology.getResearchCost(me, 'masonry')).toBe(cost)

    useNation().applyNation(me, 'scholar')

    expect(technology.getResearchCost(me, 'masonry')).toBe(
      Math.round(cost * 0.8)
    )

    me.resources.science = Math.round(cost * 0.8)
    expect(technology.research(me, 'masonry')).toBe(true)
    expect(me.resources.science).toBe(0)
  })

  it('leaves other nations at full price', () => {
    const technology = useTechnology()

    useNation().applyNation(me, 'agrarian')

    expect(technology.getResearchCost(me, 'masonry')).toBe(
      technology.getTechnology('masonry')!.cost
    )
  })

  it('opens at level 10 and never goes to an IA', () => {
    expect(useProfile().isRewardUnlocked('nation', 'scholar')).toBe(false)

    for (let i = 0; i < 200; i++)
      expect(useNation().getRandomNationId()).not.toBe('scholar')
  })
})
