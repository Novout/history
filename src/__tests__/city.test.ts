import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, makeResources, useTestScene } from './helpers'

// 6x6 map with bare plains (no yield of their own)
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const store = useTestScene(makeGrid(6, 6))
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = []
  store.barbarians = []

  me = store.player!
  me.resources.food = 500
  me.resources.production = 500
})

describe('a new city', () => {
  beforeEach(() => {
    at(2, 2).owner = me.name
    at(2, 2).resources = makeResources()
    APP().createCity(me, at(2, 2).id, true)
  })

  it('makes 3 food and 3 production of its own', () => {
    expect(at(2, 2).city?.resources).toMatchObject({
      food: 3,
      production: 3,
      science: 1.25,
    })
  })

  it('yields 4 of each per round with its town hall', () => {
    const player = usePlayer()

    // city 3 + town hall level 1, on a plain that yields nothing
    expect(player.getTerritoryYield(me, at(2, 2), 'food')).toBe(4)
    expect(player.getTerritoryYield(me, at(2, 2), 'production')).toBe(4)
    expect(player.getFood(me)).toBe(4)
    expect(player.getProduction(me)).toBe(4)
  })

  it('starts with no wall', () => {
    expect(at(2, 2).city?.structure.wall).toBe(0)
  })

  it('adds 6 military capacity per academy level', () => {
    const player = usePlayer()

    expect(player.getCityMilitaryCapacity(at(2, 2))).toBe(6)

    at(2, 2).city!.structure.militaryAcademy = 3
    expect(player.getCityMilitaryCapacity(at(2, 2))).toBe(18)
  })
})
