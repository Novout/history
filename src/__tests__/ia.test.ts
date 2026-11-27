import { afterEach, describe, expect, it, vi } from 'vitest'
import { useIA } from '../use/ia'
import { HistoryActionsItem } from '../types/actions'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useIA', () => {
  describe('getFactor', () => {
    it('picks the action with the highest weight', () => {
      expect(
        useIA().getFactor([
          ['ANNEX', 10],
          ['COLONIZE', 80],
          ['RECRUIT_UNITS', 50],
        ]),
      ).toEqual(['COLONIZE', 80])
    })

    it('breaks ties at random', () => {
      const actions: HistoryActionsItem[] = [
        ['ANNEX', 100],
        ['COLONIZE', 100],
      ]
      const random = vi.spyOn(Math, 'random')

      random.mockReturnValue(0)
      expect(useIA().getFactor(actions)).toEqual(['ANNEX', 100])

      random.mockReturnValue(0.9)
      expect(useIA().getFactor(actions)).toEqual(['COLONIZE', 100])
    })

    it('returns a placeholder for no actions', () => {
      expect(useIA().getFactor([])).toEqual(['_', -Infinity])
    })
  })

  describe('runFactors', () => {
    it('does nothing for human players and barbarians', () => {
      const ia = useIA()

      // would throw on the empty store if it tried to run any action
      expect(() =>
        ia.runFactors({ isIA: false, isBarbarian: false } as any),
      ).not.toThrow()
      expect(() =>
        ia.runFactors({ isIA: 'default', isBarbarian: true } as any),
      ).not.toThrow()
    })
  })
})
