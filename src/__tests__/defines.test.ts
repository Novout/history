import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDefines } from '../use/defines'
import { useName } from '../use/name'
import { HistoryTerrainType } from '../types/map'
import CITY_NAMES from '../defines/random/city_names.json'
import { makePlayer } from './helpers'

/** The texture files in public/textures, as /public/textures/<name>.svg */
const TEXTURE_FILES = Object.keys(import.meta.glob('/public/textures/*.svg'))

const TERRAIN_TYPES: HistoryTerrainType[] = [
  'forest',
  'plain',
  'water',
  'snow',
  'tundra',
  'desert',
  'mountain',
  'stone',
]

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useDefines', () => {
  it('has a definition with resources for every terrain type', () => {
    const defines = useDefines()

    TERRAIN_TYPES.forEach((type) => {
      const define = defines.getTerrainDefine(type)

      expect(define.backgroundColor).toMatch(/^0x[0-9A-F]{6}$/i)
      expect(define.resources.length).toBeGreaterThan(0)
    })
  })

  it('allows cities only on forest and plain', () => {
    const defines = useDefines()

    expect(
      TERRAIN_TYPES.filter((t) => defines.getTerrainDefine(t).isColonizable)
    ).toEqual(['forest', 'plain'])
  })

  it('makes every terrain but mountains annexable, water and mountains closed', () => {
    const defines = useDefines()

    TERRAIN_TYPES.forEach((type) => {
      const define = defines.getTerrainDefine(type)

      expect(define.isAccessible).toBe(type !== 'water' && type !== 'mountain')
      expect(define.isAttachable).toBe(type !== 'mountain')
    })
  })

  it('points textured terrain to its variants in public/textures', () => {
    const defines = useDefines()

    ;(
      [
        'forest',
        'plain',
        'snow',
        'tundra',
        'desert',
        'mountain',
        'stone',
      ] as const
    ).forEach((type) => {
      const textures = defines.getTerrainTextures(type)

      expect(textures).toHaveLength(8)
      textures.forEach((texture, i) => {
        expect(texture).toBe(`/textures/${type}-${i + 1}.svg`)
        expect(TEXTURE_FILES).toContain(`/public${texture}`)
      })
    })
    expect(defines.getTerrainTextures('water')).toEqual([])
    expect(defines.getAllTerrainTextures()).toHaveLength(56)
  })

  it('returns the structure and IA definitions', () => {
    const defines = useDefines()

    expect(defines.getStructureDefine('farm').resources.food[0]).toBe(2)
    expect(defines.getStructureDefine('lumber').resources.production[0]).toBe(2)
    expect(defines.getStructureDefine('fishery').resources.food).toEqual(
      defines.getStructureDefine('farm').resources.food
    )
    expect(defines.getStructureDefine('fishery').isBuildable).toEqual(['water'])
    expect(defines.getStructureDefine('academy').multipliers).toBeDefined()
    expect(defines.getStructureDefine('academy').resources.science[0]).toBe(3)
    expect(defines.getIAType('default')).toHaveProperty('attackRatio')
  })

  it('creates an empty army with full HP', () => {
    const units = useDefines().getUnits()

    expect(units.owner).toBeUndefined()
    ;(['spearman', 'archer', 'catapult', 'dragon'] as const).forEach((type) => {
      expect(units[type].count).toBe(0)
      expect(units[type].HP).toBe(units[type].maxHP)
    })
  })

  it('creates a fresh army object on every call', () => {
    const defines = useDefines()

    const a = defines.getUnits()
    a.spearman.count = 10

    expect(defines.getUnits().spearman.count).toBe(0)
  })

  it('gives barbarians 2 to 8 spearmen', () => {
    const barbarian = makePlayer({ name: 'Bárbaro 1', isBarbarian: true })
    const random = vi.spyOn(Math, 'random')

    random.mockReturnValue(0)
    const min = useDefines().getBarbarianUnits(barbarian)
    random.mockReturnValue(0.9999)
    const max = useDefines().getBarbarianUnits(barbarian)

    expect(min.owner).toBe('Bárbaro 1')
    expect(min.squad).toBe('Bárbaros')
    expect(min.spearman.count).toBe(2)
    expect(max.spearman.count).toBe(8)
    expect(min.archer.count + min.catapult.count + min.dragon.count).toBe(0)
  })

  it('picks city names from the name list', () => {
    expect(CITY_NAMES).toContain(useDefines().getRandomCityName())
  })
})

describe('useName', () => {
  it('translates every terrain type', () => {
    const { getTerrainTypeName } = useName()

    expect(TERRAIN_TYPES.map(getTerrainTypeName)).toEqual([
      'Floresta',
      'Campo',
      'Água',
      'Neve',
      'Tundra',
      'Deserto',
      'Montanha',
      'Pedras',
    ])
  })
})

describe('Deserto', () => {
  it('gives 1 production and no food, never a city', () => {
    const define = useDefines().getTerrainDefine('desert')

    expect(define.resources).toEqual([
      { production: 1, food: 0, influence: 0, science: 0 },
    ])
    expect(define.isAccessible).toBe(true)
    expect(define.isAttachable).toBe(true)
    expect(define.isColonizable).toBe(false)
  })

  it('is named, and buildings that fit barren land go on it', () => {
    expect(useName().getTerrainTypeName('desert')).toBe('Deserto')
    ;(['academy', 'altar', 'market'] as const).forEach((type) =>
      expect(useDefines().getStructureDefine(type).isBuildable).toContain(
        'desert'
      )
    )
    expect(useDefines().getStructureDefine('farm').isBuildable).not.toContain(
      'desert'
    )
  })
})
