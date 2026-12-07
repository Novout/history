import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useDiplomacy } from '../use/diplomacy'
import { EVENTS, useRandomEvents } from '../use/randomEvents'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

let me: HistoryPlayer
let other: HistoryPlayer
const APP = () => useApplicationStore()
const event = (id: string) => EVENTS.find((e) => e.id === id)!

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[0], { owner: 'Me', city: makeCity({ name: 'Roma' }) })
  Object.assign(grid[35], { owner: 'Other', city: makeCity() })

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Me' })
  other = makePlayer({ name: 'Other', isIA: 'default' })
  store.player = me
  store.IA = [other]
  store.barbarians = []
  useCycleState().round = 25
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('events', () => {
  it('has good and bad ones, each with a name and a text', () => {
    expect(EVENTS.filter((e) => e.value > 0).length).toBeGreaterThan(3)
    expect(EVENTS.filter((e) => e.value < 0).length).toBeGreaterThan(3)
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length)
    EVENTS.forEach((e) => {
      expect(e.name).toBeTruthy()
      expect(e.description).toBeTruthy()
    })
  })

  it('grows with the rounds', () => {
    // round 25: twice the base value
    me.resources.food = 10

    expect(useRandomEvents().apply(me, event('harvest'))).toBe('+50 de comida')
    expect(me.resources.food).toBe(60)
  })

  it('never takes a stock below zero', () => {
    me.resources.food = 7
    me.gold = 3

    expect(useRandomEvents().apply(me, event('drought'))).toBe('-7 de comida')
    useRandomEvents().apply(me, event('theft'))

    expect(me.resources.food).toBe(0)
    expect(me.gold).toBe(0)
    expect(useRandomEvents().fits(me, event('drought'))).toBe(false)
    expect(useRandomEvents().fits(me, event('theft'))).toBe(false)
  })

  it('sends volunteers to a city, making a squad if needed', () => {
    expect(useRandomEvents().apply(me, event('volunteers'))).toContain('Roma')

    expect(APP().terrain[0].units?.owner).toBe('Me')
    expect(APP().terrain[0].units?.spearman.count).toBe(6)
  })

  it('kills a quarter of the troops in a plague', () => {
    APP().terrain[0].units = makeUnits('Me', { spearman: 8, archer: 4 })

    expect(useRandomEvents().apply(me, event('plague'))).toBe(
      '3 soldados perdidos'
    )
    expect(APP().terrain[0].units?.spearman.count).toBe(6)
    expect(APP().terrain[0].units?.archer.count).toBe(3)
  })

  it('changes what the known empires think', () => {
    expect(useRandomEvents().fits(me, event('envoys'))).toBe(false)
    me.players.known.push('Other')

    useRandomEvents().apply(me, event('envoys'))

    expect(useDiplomacy().getOpinion(other, 'Me')).toBe(10)
  })
})

describe('the round’s events', () => {
  it('does nothing in the first rounds', () => {
    useCycleState().round = 2
    vi.spyOn(Math, 'random').mockReturnValue(0)

    useRandomEvents().runRandomEvents()

    expect(APP().eventNotice).toBeNull()
  })

  it('tells the human what happened to it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)

    useRandomEvents().runRandomEvents()

    expect(APP().eventNotice).toMatchObject({
      name: 'Colheita Farta',
      good: true,
    })
    // the IA is struck too
    expect(other.resources.food).toBeGreaterThan(30)
  })

  it('usually passes quietly, clearing the old news', () => {
    APP().eventNotice = {
      name: 'x',
      description: 'y',
      effect: 'z',
      good: true,
    }
    vi.spyOn(Math, 'random').mockReturnValue(0.99)

    useRandomEvents().runRandomEvents()

    expect(APP().eventNotice).toBeNull()
  })
})
