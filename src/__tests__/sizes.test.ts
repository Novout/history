import { describe, expect, it } from 'vitest'
import { MAP_SIZES, useOptionsState } from '../store/options'
import { useMap } from '../use/map'
import { usePlayer } from '../use/player'
import { useUtils } from '../use/utils'
import { makeGrid, makePlayer, useTestScene } from './helpers'

const SIZES = ['small', 'medium', 'large', 'giant'] as const

describe('map size defaults', () => {
  it('starts with the medium map and its numbers', () => {
    const OPTIONS = useOptionsState()

    expect(OPTIONS.map.size).toBe('medium')
    expect(OPTIONS.game.playersCount).toBe(4)
    expect(OPTIONS.game.barbarians).toBe(1)
  })

  it('fills in the empires and barbarians of the chosen size', () => {
    const OPTIONS = useOptionsState()

    OPTIONS.setMapSize('small')
    expect(OPTIONS.game.playersCount).toBe(2)
    expect(OPTIONS.game.barbarians).toBe(1)

    OPTIONS.setMapSize('giant')
    expect(OPTIONS.map.size).toBe('giant')
    expect(OPTIONS.game.playersCount).toBe(8)
    expect(OPTIONS.game.barbarians).toBe(4)
  })

  it('grows with the map', () => {
    const counts = SIZES.map((s) => MAP_SIZES[s].empires)

    expect(counts).toEqual([...counts].sort((a, b) => a - b))
    expect(MAP_SIZES.small.empires).toBe(2)
    expect(MAP_SIZES.medium.empires).toBe(4)
  })

  it('still lets the player change the numbers afterwards', () => {
    const OPTIONS = useOptionsState()

    OPTIONS.setMapSize('small')
    OPTIONS.game.playersCount = 3

    expect(OPTIONS.game.playersCount).toBe(3)
    expect(OPTIONS.map.size).toBe('small')
  })

  it('reads the map dimensions from the same table', () => {
    const OPTIONS = useOptionsState()

    SIZES.forEach((size) => {
      OPTIONS.map.size = size
      expect(useMap().getSize()).toEqual({
        width: MAP_SIZES[size].width,
        height: MAP_SIZES[size].height,
      })
    })
  })

  it.each(SIZES)(
    'fits its default empires and barbarians on a %s map, apart',
    (size) => {
      const { width, height, empires, barbarians } = MAP_SIZES[size]

      for (let game = 0; game < 10; game++) {
        const APP = useTestScene(makeGrid(width, height))

        for (let i = 0; i < barbarians; i++)
          APP.setNewPlayer(
            makePlayer({
              name: `Bárbaros ${i + 1}`,
              isIA: 'barbarian',
              isBarbarian: true,
            })
          )
        for (let i = 0; i < empires; i++)
          APP.setNewPlayer(
            makePlayer({
              name: `Player ${i + 1}`,
              isIA: i === 0 ? false : 'default',
            })
          )

        const cities = usePlayer().getAllCityTerritories()
        expect(cities).toHaveLength(empires + barbarians)

        const utils = useUtils()
        cities.forEach((a) =>
          cities
            .filter((b) => b.id !== a.id)
            .forEach((b) =>
              expect(utils.getHexDistance(a, b)).toBeGreaterThanOrEqual(2)
            )
        )
      }
    }
  )
})
