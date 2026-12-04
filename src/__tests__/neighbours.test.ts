import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useUtils } from '../use/utils'
import { makeGrid, useTestScene } from './helpers'

const APP = () => useApplicationStore()

beforeEach(() => {
  useTestScene(makeGrid(8, 6))
})

describe('getNeighbourHexes', () => {
  const scan = (id: number) => {
    const utils = useUtils()
    const from = APP().terrain[id]

    return APP()
      .terrain.filter((t) => utils.isAdjacentHex(from, t))
      .map((t) => t.id)
  }

  it('gives what scanning the whole map gives, in map order', () => {
    APP().terrain.forEach((t) =>
      expect(
        useUtils()
          .getNeighbourHexes(t)
          .map((n) => n.id)
      ).toEqual(scan(t.id))
    )
  })

  it('crosses the edge of a wrapping map', () => {
    APP().wrapWidth = 8

    APP().terrain.forEach((t) =>
      expect(
        useUtils()
          .getNeighbourHexes(t)
          .map((n) => n.id)
      ).toEqual(scan(t.id))
    )
    // the first column touches the last
    expect(
      useUtils()
        .getNeighbourHexes(APP().terrain[2 * 8])
        .some((n) => n.x === 7)
    ).toBe(true)
  })
})
