import {
  HistoryTerrainGenerate,
  HistoryTerrainStructure,
  HistoryTerrainType,
  HistoryTerrainUnits,
} from '../types/map'
import PANGEA_GENERATE_DEFINE from '../defines/terrain/generate/pangea.json'
import CONTINENTS_GENERATE_DEFINE from '../defines/terrain/generate/continents.json'
import ARCHIPELAGO_GENERATE_DEFINE from '../defines/terrain/generate/archipelago.json'
import FOREST_DEFINE from '../defines/terrain/forest.json'
import PLAIN_DEFINE from '../defines/terrain/plain.json'
import WATER_DEFINE from '../defines/terrain/water.json'
import TUNDRA_DEFINE from '../defines/terrain/tundra.json'
import DESERT_DEFINE from '../defines/terrain/desert.json'
import MOUNTAIN_DEFINE from '../defines/terrain/mountain.json'
import STONE_DEFINE from '../defines/terrain/stone.json'
import QUARRY_DEFINE from '../defines/buildings/quarry.json'
import THEATER_DEFINE from '../defines/buildings/theater.json'
import SNOW_DEFINE from '../defines/terrain/snow.json'
import FARM_DEFINE from '../defines/buildings/farm.json'
import LUMBER_DEFINE from '../defines/buildings/lumber.json'
import FISHERY_DEFINE from '../defines/buildings/fishery.json'
import ACADEMY_DEFINE from '../defines/buildings/academy.json'
import ALTAR_DEFINE from '../defines/buildings/altar.json'
import MARKET_DEFINE from '../defines/buildings/market.json'
import MILITARY_CENTER_DEFINE from '../defines/buildings/military_center.json'
import MILITARY_ACADEMY_DEFINE from '../defines/buildings/military_academy.json'
import DEFAULT_FACTOR_DEFINE from '../defines/factors/default.json'
import RANDOM_CITY_NAMES_DEFINE from '../defines/random/city_names.json'
import RANDOM_SQUAD_NAMES_DEFINE from '../defines/random/unit_squad_names.json'
import UNIT_ARCHER_DEFINE from '../defines/units/archer.json'
import UNIT_SPEARMAN_DEFINE from '../defines/units/spearman.json'
import UNIT_DRAGON_DEFINE from '../defines/units/dragon.json'
import UNIT_CATAPULT_DEFINE from '../defines/units/catapult.json'
import BARRIER_DEFINE from '../defines/units/barrier.json'
import WALL_DEFINE from '../defines/units/wall.json'
import { HistoryPlayer, HistoryPlayerIA } from '../types/player'
import { useUtils } from './utils'
import { HistoryUnit } from '../types/units'

export const useDefines = () => {
  const utils = useUtils()

  const getTerrainGenerateDefine = (type: HistoryTerrainGenerate) => {
    switch (type) {
      case 'continents':
        return CONTINENTS_GENERATE_DEFINE
      case 'archipelago':
        return ARCHIPELAGO_GENERATE_DEFINE
      case 'pangea':
      default:
        return PANGEA_GENERATE_DEFINE
    }
  }

  const getTerrainDefine = (type: HistoryTerrainType) => {
    switch (type) {
      case 'forest':
        return FOREST_DEFINE
      case 'plain':
        return PLAIN_DEFINE
      case 'water':
        return WATER_DEFINE
      case 'snow':
        return SNOW_DEFINE
      case 'tundra':
        return TUNDRA_DEFINE
      case 'desert':
        return DESERT_DEFINE
      case 'mountain':
        return MOUNTAIN_DEFINE
      case 'stone':
        return STONE_DEFINE
      default:
        return FOREST_DEFINE
    }
  }

  /**
   * Texture files of a terrain type: its `texture` path with `{n}` replaced
   * by 1..`textureVariants`, or none (water).
   */
  const getTerrainTextures = (type: HistoryTerrainType): string[] => {
    const define = getTerrainDefine(type) as {
      texture?: string
      textureVariants?: number
    }

    if (!define.texture) return []

    return Array.from({ length: define.textureVariants ?? 1 }, (_, i) =>
      define.texture!.replace('{n}', String(i + 1))
    )
  }

  /** Every terrain texture file, to preload. */
  const getAllTerrainTextures = (): string[] =>
    (
      [
        'plain',
        'forest',
        'snow',
        'tundra',
        'desert',
        'mountain',
        'stone',
        'water',
      ] as HistoryTerrainType[]
    ).flatMap(getTerrainTextures)

  const getStructureDefine = (type: HistoryTerrainStructure): any => {
    switch (type) {
      case 'farm':
        return FARM_DEFINE
      case 'lumber':
        return LUMBER_DEFINE
      case 'fishery':
        return FISHERY_DEFINE
      case 'academy':
        return ACADEMY_DEFINE
      case 'altar':
        return ALTAR_DEFINE
      case 'market':
        return MARKET_DEFINE
      case 'military_center':
        return MILITARY_CENTER_DEFINE
      case 'military_academy':
        return MILITARY_ACADEMY_DEFINE
      case 'quarry':
        return QUARRY_DEFINE
      case 'theater':
        return THEATER_DEFINE
    }
  }

  const getIAType = (type: HistoryPlayerIA): any => {
    switch (type) {
      case 'default':
        return DEFAULT_FACTOR_DEFINE
    }
  }

  const getRandomCityName = (): string => {
    return utils.getRandomInArray(RANDOM_CITY_NAMES_DEFINE as string[])
  }

  const getRandomSquadName = (): string => {
    return utils.getRandomInArray(RANDOM_SQUAD_NAMES_DEFINE as string[])
  }

  const getBarbarianUnits = (player: HistoryPlayer): HistoryTerrainUnits => {
    return {
      owner: player.name,
      squad: 'Bárbaros',
      wasMoved: true,
      inCombat: true,
      archer: {
        type: UNIT_ARCHER_DEFINE.type,
        line: UNIT_ARCHER_DEFINE.line,
        count: 0,
        weight: UNIT_ARCHER_DEFINE.weight,
        attack: UNIT_ARCHER_DEFINE.attack,
        stack: UNIT_ARCHER_DEFINE.stack,
        HP: UNIT_ARCHER_DEFINE.HP,
        maxHP: UNIT_ARCHER_DEFINE.HP,
        time: UNIT_ARCHER_DEFINE.time,
        cost: UNIT_ARCHER_DEFINE.cost,
        maintenance: UNIT_ARCHER_DEFINE.maintenance,
      } as HistoryUnit<'archer'>,
      catapult: {
        type: UNIT_CATAPULT_DEFINE.type,
        line: UNIT_CATAPULT_DEFINE.line,
        count: 0,
        weight: UNIT_CATAPULT_DEFINE.weight,
        stack: UNIT_CATAPULT_DEFINE.stack,
        attack: UNIT_CATAPULT_DEFINE.attack,
        HP: UNIT_CATAPULT_DEFINE.HP,
        maxHP: UNIT_CATAPULT_DEFINE.HP,
        time: UNIT_CATAPULT_DEFINE.time,
        cost: UNIT_CATAPULT_DEFINE.cost,
        maintenance: UNIT_CATAPULT_DEFINE.maintenance,
      } as HistoryUnit<'catapult'>,
      dragon: {
        type: UNIT_DRAGON_DEFINE.type,
        line: UNIT_DRAGON_DEFINE.line,
        count: 0,
        weight: UNIT_DRAGON_DEFINE.weight,
        stack: UNIT_DRAGON_DEFINE.stack,
        attack: UNIT_DRAGON_DEFINE.attack,
        HP: UNIT_DRAGON_DEFINE.HP,
        maxHP: UNIT_DRAGON_DEFINE.HP,
        time: UNIT_DRAGON_DEFINE.time,
        cost: UNIT_DRAGON_DEFINE.cost,
        maintenance: UNIT_DRAGON_DEFINE.maintenance,
      } as HistoryUnit<'dragon'>,
      spearman: {
        type: UNIT_SPEARMAN_DEFINE.type,
        line: UNIT_SPEARMAN_DEFINE.line,
        count: Math.floor(Math.random() * 7) + 2,
        weight: UNIT_SPEARMAN_DEFINE.weight,
        stack: UNIT_SPEARMAN_DEFINE.stack,
        attack: UNIT_SPEARMAN_DEFINE.attack,
        HP: UNIT_SPEARMAN_DEFINE.HP,
        maxHP: UNIT_SPEARMAN_DEFINE.HP,
        time: UNIT_SPEARMAN_DEFINE.time,
        cost: UNIT_SPEARMAN_DEFINE.cost,
        maintenance: UNIT_SPEARMAN_DEFINE.maintenance,
      } as HistoryUnit<'spearman'>,
    }
  }

  const getUnits = (): HistoryTerrainUnits => {
    return {
      owner: undefined,
      squad: undefined,
      wasMoved: true,
      inCombat: false,
      archer: {
        type: UNIT_ARCHER_DEFINE.type,
        line: UNIT_ARCHER_DEFINE.line,
        count: 0,
        weight: UNIT_ARCHER_DEFINE.weight,
        stack: UNIT_ARCHER_DEFINE.stack,
        attack: UNIT_ARCHER_DEFINE.attack,
        HP: UNIT_ARCHER_DEFINE.HP,
        maxHP: UNIT_ARCHER_DEFINE.HP,
        time: UNIT_ARCHER_DEFINE.time,
        cost: UNIT_ARCHER_DEFINE.cost,
        maintenance: UNIT_ARCHER_DEFINE.maintenance,
      } as HistoryUnit<'archer'>,
      catapult: {
        type: UNIT_CATAPULT_DEFINE.type,
        line: UNIT_CATAPULT_DEFINE.line,
        count: 0,
        weight: UNIT_CATAPULT_DEFINE.weight,
        stack: UNIT_CATAPULT_DEFINE.stack,
        attack: UNIT_CATAPULT_DEFINE.attack,
        HP: UNIT_CATAPULT_DEFINE.HP,
        maxHP: UNIT_CATAPULT_DEFINE.HP,
        time: UNIT_CATAPULT_DEFINE.time,
        cost: UNIT_CATAPULT_DEFINE.cost,
        maintenance: UNIT_CATAPULT_DEFINE.maintenance,
      } as HistoryUnit<'catapult'>,
      dragon: {
        type: UNIT_DRAGON_DEFINE.type,
        line: UNIT_DRAGON_DEFINE.line,
        count: 0,
        weight: UNIT_DRAGON_DEFINE.weight,
        stack: UNIT_DRAGON_DEFINE.stack,
        attack: UNIT_DRAGON_DEFINE.attack,
        HP: UNIT_DRAGON_DEFINE.HP,
        maxHP: UNIT_DRAGON_DEFINE.HP,
        time: UNIT_DRAGON_DEFINE.time,
        cost: UNIT_DRAGON_DEFINE.cost,
        maintenance: UNIT_DRAGON_DEFINE.maintenance,
      } as HistoryUnit<'dragon'>,
      spearman: {
        type: UNIT_SPEARMAN_DEFINE.type,
        line: UNIT_SPEARMAN_DEFINE.line,
        count: 0,
        weight: UNIT_SPEARMAN_DEFINE.weight,
        stack: UNIT_SPEARMAN_DEFINE.stack,
        attack: UNIT_SPEARMAN_DEFINE.attack,
        HP: UNIT_SPEARMAN_DEFINE.HP,
        maxHP: UNIT_SPEARMAN_DEFINE.HP,
        time: UNIT_SPEARMAN_DEFINE.time,
        cost: UNIT_SPEARMAN_DEFINE.cost,
        maintenance: UNIT_SPEARMAN_DEFINE.maintenance,
      } as HistoryUnit<'spearman'>,
    }
  }

  const getBarrierDefine = () => {
    return BARRIER_DEFINE
  }

  const getWallDefine = () => {
    return WALL_DEFINE
  }

  return {
    getTerrainGenerateDefine,
    getTerrainDefine,
    getTerrainTextures,
    getAllTerrainTextures,
    getStructureDefine,
    getIAType,
    getRandomCityName,
    getRandomSquadName,
    getBarbarianUnits,
    getUnits,
    getBarrierDefine,
    getWallDefine,
  }
}
