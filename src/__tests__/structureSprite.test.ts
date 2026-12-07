import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Container } from 'pixi.js'
import { STRUCTURE_TYPES, useApplicationStore } from '../store/application'
import { HistoryContainer } from '../types/sprite'
import { makeGrid } from './helpers'

// a bare Pixi scene: one container per hex, with the real sprite actions
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const badges = (id: number) =>
  (APP().terrainContainer!.children[id] as HistoryContainer).children.filter(
    (c) => (c as HistoryContainer).type === 'structure'
  ) as (HistoryContainer & { structure?: string })[]

beforeEach(() => {
  // no textures in tests: Pixi warns about the missing assets
  vi.spyOn(console, 'warn').mockImplementation(() => {})

  const grid = makeGrid(6, 6)
  const scene = new Container()
  grid.forEach(() => scene.addChild(new Container()))

  APP().terrain = grid
  APP().terrainContainer = scene
})

describe('building badges on the map', () => {
  it('has a badge for every building type', () => {
    expect([...STRUCTURE_TYPES].sort()).toEqual(
      [
        'academy',
        'altar',
        'farm',
        'fishery',
        'lumber',
        'market',
        'military_center',
        'quarry',
        'theater',
        'military_academy',
      ].sort()
    )
  })

  it('draws the badge of the building on its hex', () => {
    at(3, 2).structure = 'farm'

    APP().setStructureSprite(at(3, 2).id, at(3, 2))

    expect(badges(at(3, 2).id)).toHaveLength(1)
    expect(badges(at(3, 2).id)[0].structure).toBe('farm')
  })

  it('draws nothing on a hex without a building', () => {
    APP().setStructureSprite(at(3, 2).id, at(3, 2))

    expect(badges(at(3, 2).id)).toHaveLength(0)
  })

  it('keeps the badge while the building stays, never stacking it', () => {
    at(3, 2).structure = 'altar'
    APP().setStructureSprite(at(3, 2).id, at(3, 2))
    const first = badges(at(3, 2).id)[0]

    APP().setStructureSprite(at(3, 2).id, at(3, 2))

    expect(badges(at(3, 2).id)).toEqual([first])
  })

  it('swaps the badge when the building changes, and drops it when it goes', () => {
    at(3, 2).structure = 'farm'
    APP().setStructureSprite(at(3, 2).id, at(3, 2))

    at(3, 2).structure = 'academy'
    APP().setStructureSprite(at(3, 2).id, at(3, 2))
    expect(badges(at(3, 2).id).map((b) => b.structure)).toEqual(['academy'])

    at(3, 2).structure = undefined
    APP().setStructureSprite(at(3, 2).id, at(3, 2))
    expect(badges(at(3, 2).id)).toHaveLength(0)
  })

  it('goes when the land is lost (resetTerrain)', () => {
    at(3, 2).structure = 'lumber'
    APP().setStructureSprite(at(3, 2).id, at(3, 2))

    at(3, 2).structure = undefined
    APP().resetTerrain(at(3, 2))

    expect(badges(at(3, 2).id)).toHaveLength(0)
  })
})
