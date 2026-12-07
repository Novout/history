import { describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { useBreakdown } from '../use/breakdown'
import { useGold } from '../use/gold'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useRecruit } from '../use/recruit'
import { useReligion } from '../use/religion'
import { HistoryLeaderId } from '../types/leader'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

const scene = (leader?: HistoryLeaderId) => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[0], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[35], { owner: 'Other', city: makeCity() })

  const store = useTestScene(grid)
  const me = makePlayer({ name: 'Player 1', technologies: [] })
  store.player = me
  store.IA = [makePlayer({ name: 'Other', isIA: 'default' })]
  store.barbarians = []
  useNation().applyNation(me, 'agrarian')
  useNation().applyLeader(me, leader)

  return me
}

describe('leaders', () => {
  it('are historical figures with two bonuses each', () => {
    const leaders = useNation().getLeaders()

    expect(leaders.length).toBeGreaterThanOrEqual(8)
    expect(new Set(leaders.map((l) => l.id)).size).toBe(leaders.length)
    leaders.forEach((l) => {
      expect(l.bonuses, l.id).toHaveLength(2)
      l.bonuses.forEach((b) => expect(b.label).not.toBe(''))
    })
  })

  it('starts the human with one, and old saves with none', () => {
    expect(useOptionsState().game.player.leader).toBe('caesar')

    const me = scene(undefined)
    expect(me.leader).toBeUndefined()
  })

  it('gives IAs different leaders while any is free', () => {
    const all = useNation()
      .getLeaders()
      .map((l) => l.id)

    for (let i = 0; i < 100; i++)
      expect(useNation().getRandomLeaderId(all.slice(0, -1))).toBe(all.at(-1))
    expect(all).toContain(useNation().getRandomLeaderId(all))
  })

  it('adds to the nation’s bonuses', () => {
    const me = scene('pedro')

    // Agrária +1 city, Dom Pedro II +1
    expect(me.cityLimit).toBe(3 + 2)
    expect(me.resources.multipliers.science).toBeCloseTo(1.2)
    expect(me.resources.multipliers.food).toBeCloseTo(1.25)
    // multiplied bonuses combine: Agrária 0.7 x Hamurabi 0.85
    const other = scene('hammurabi')
    expect(useNation().getBonus(other, 'structureCost')).toBeCloseTo(0.7 * 0.85)
  })

  it('pays Mansa Musa gold every round', () => {
    const before = useGold().getGoldIncome(scene())

    expect(useGold().getGoldIncome(scene('mansa'))).toBe(before + 4)
  })

  it('trains troops 50% faster with Júlio César', () => {
    scene()
    const city = useApplicationStore().terrain[0]
    const before = useRecruit().getRecruitProduction(city)

    const me = scene('caesar')
    const after = useRecruit().getRecruitProduction(
      useApplicationStore().terrain[0]
    )

    expect(after).toBeCloseTo(before * 1.5)
    expect(me.militaryCapability).toBe(4)
  })

  it('converts cheaper with Joana d’Arc', () => {
    const cost = (leader?: HistoryLeaderId) => {
      const me = scene(leader)
      me.technologies = ['theology']
      me.resources.influence = 500
      useReligion().found(me, 'Luz', ['tithes', 'charity'])

      return useReligion().getConversionCost(
        me,
        useApplicationStore().terrain[35]
      )
    }

    expect(cost('joan')).toBe(Math.round(cost() * 0.7))
  })

  it('shows its part in the header tooltips, which still add up', () => {
    ;(['caesar', 'cleopatra', 'pedro', 'mansa', 'victoria'] as const).forEach(
      (id) => {
        const me = scene(id)
        const total = (
          stat: Parameters<ReturnType<typeof useBreakdown>['getBreakdown']>[0]
        ) =>
          useBreakdown()
            .getBreakdown(stat)!
            .lines.reduce((s, l) => s + l.value, 0)

        expect(total('food')).toBeCloseTo(usePlayer().getFood(me))
        expect(total('production')).toBeCloseTo(usePlayer().getProduction(me))
        expect(total('science')).toBeCloseTo(usePlayer().getScience(me))
        expect(total('influence')).toBeCloseTo(usePlayer().getInfluence(me))
        expect(total('gold')).toBeCloseTo(useGold().getGoldIncome(me))
        expect(total('military')).toBeCloseTo(
          usePlayer().getMilitaryCapacity(me)
        )
        expect(total('city')).toBe(me.cityLimit)
      }
    )

    scene('mansa')
    expect(
      useBreakdown()
        .getBreakdown('gold')!
        .lines.map((l) => l.label)
    ).toContain('Líder Mansa Musa')
  })
})
