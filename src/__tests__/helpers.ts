import { vi } from 'vitest'
import { Container } from 'pixi.js'
import {
  HistoryResources,
  HistoryTerrain,
  HistoryTerrainStructure,
} from '../types/map'
import { useConstruction } from '../use/construction'
import { HistoryPlayer } from '../types/player'
import { useDefines } from '../use/defines'
import { useTechnology } from '../use/technology'
import { useApplicationStore } from '../store/application'

/**
 * Loads `terrain` in the store with an empty Pixi scene (one container per
 * hex) and turns the sprite actions into spies, so store actions that draw
 * can run in tests.
 */
export const useTestScene = (terrain: HistoryTerrain[]) => {
  const APP = useApplicationStore()

  const scene = new Container()
  terrain.forEach(() => scene.addChild(new Container()))

  APP.terrain = terrain
  APP.terrainContainer = scene

  const noop = () => {}
  vi.spyOn(APP, 'setTerrainColor').mockImplementation(noop)
  vi.spyOn(APP, 'setCitySprite').mockImplementation(noop)
  vi.spyOn(APP, 'setStructureSprite').mockImplementation(noop)
  vi.spyOn(APP, 'setSquadSprite').mockImplementation(noop)
  vi.spyOn(APP, 'removeSquadSprite').mockImplementation(noop)
  vi.spyOn(APP, 'resetTerrain').mockImplementation(noop)

  return APP
}

export const makeResources = (
  values: Partial<Omit<HistoryResources, 'multipliers'>> = {}
): HistoryResources => ({
  influence: 0,
  production: 0,
  food: 0,
  science: 0,
  ...values,
  multipliers: { influence: 1, production: 1, food: 1, science: 1 },
})

export const makeTerrain = (
  values: Partial<HistoryTerrain> = {}
): HistoryTerrain => ({
  id: 0,
  x: 0,
  y: 0,
  isColonizable: true,
  isAccessible: true,
  isAttachable: true,
  isSpecialHex: false,
  owner: undefined,
  type: 'plain',
  resources: makeResources(),
  structure: undefined,
  city: undefined,
  units: undefined,
  ...values,
})

export const makeCity = (
  values: Partial<NonNullable<HistoryTerrain['city']>> = {}
): NonNullable<HistoryTerrain['city']> => ({
  name: 'Capital',
  resources: makeResources({ food: 1, production: 1, science: 1 }),
  structure: { townHall: 1, wall: 0, militaryAcademy: 1 },
  ...values,
})

export const makeUnits = (
  owner: string,
  counts: Partial<
    Record<'spearman' | 'archer' | 'catapult' | 'dragon', number>
  > = {}
) => {
  const units = useDefines().getUnits()

  units.owner = owner
  units.squad = 'Alpha'
  units.wasMoved = false
  units.spearman.count = counts.spearman ?? 0
  units.archer.count = counts.archer ?? 0
  units.catapult.count = counts.catapult ?? 0
  units.dragon.count = counts.dragon ?? 0

  return units
}

/**
 * A player for tests. It knows every technology unless `technologies` is
 * given, so tests about other rules are not blocked by research; technology
 * tests pass `technologies: []`. Technologies that raise hex yields every
 * round (`tileYield`, Agricultura and Metais Pesados) or the route limit
 * (`tradeRouteLimit`, Comércio) are left out, so income and trade tests keep
 * their plain numbers.
 */
export const makePlayer = (
  values: Partial<HistoryPlayer> = {}
): HistoryPlayer => ({
  name: 'Player 1',
  color: '#ff0000',
  isIA: false,
  isBarbarian: false,
  isAlive: true,
  players: { known: [], allies: [], enemies: [] },
  opinions: {},
  technologies: useTechnology()
    .getTechnologies()
    .filter(
      (t) =>
        !t.effects?.some(
          (e) => e.type === 'tileYield' || e.type === 'tradeRouteLimit'
        )
    )
    .map((t) => t.id),
  resources: makeResources({
    influence: 5,
    food: 30,
    production: 30,
    science: 2,
  }),
  militaryCapability: 0,
  cityLimit: 3,
  influenceBase: 3,
  ...values,
})

/** Builds a width x height grid of terrain with ids in row order, like map.create(). */
export const makeGrid = (width: number, height: number): HistoryTerrain[] => {
  const grid: HistoryTerrain[] = []

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      grid.push(makeTerrain({ id: grid.length, x, y }))
    }
  }

  return grid
}

/**
 * Places a building and finishes it at once: for tests about what a building
 * does, not how long it takes (useConstruction).
 */
export const build = (
  player: HistoryPlayer | null,
  type: HistoryTerrainStructure,
  terrain: HistoryTerrain
) => {
  const APP = useApplicationStore()

  APP.setStructure(player, type, terrain)
  useConstruction().finish(APP.terrain[terrain.id])
}

/** Finishes every building under way (after the IA placed some). */
export const finishConstructions = () =>
  useApplicationStore()
    .terrain.filter((t) => t.construction)
    .forEach((t) => useConstruction().finish(t))
