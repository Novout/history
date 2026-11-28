import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useTechnology } from '../use/technology'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, useTestScene } from './helpers'

// The human knows no technology. Root technologies cost 4 to 8 science.
let me: HistoryPlayer
const APP = () => useApplicationStore()

beforeEach(() => {
  const store = useTestScene(makeGrid(6, 6))
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = []
  store.barbarians = []

  me = store.player!
  me.resources.science = 0
})

/** The start of a round, as game.next() runs it. */
const newRound = () => useTechnology().checkResearchNotice()

describe('research notice', () => {
  it('says nothing while no technology can be paid', () => {
    newRound()

    expect(APP().research.notice).toEqual([])
  })

  it('names the technologies the science now pays for', () => {
    me.resources.science = 4
    newRound()

    // Lavoura and Carpintaria cost 4
    expect(APP().research.notice).toEqual(['agriculture', 'woodworking'])
  })

  it('does not repeat what it already announced', () => {
    me.resources.science = 4
    newRound()
    useTechnology().dismissResearchNotice()

    newRound()
    expect(APP().research.notice).toEqual([])

    // more science: only the new ones are news
    me.resources.science = 5
    newRound()
    expect(APP().research.notice).toEqual(['fishing', 'archery'])
  })

  it('keeps an unread notice and adds to it', () => {
    me.resources.science = 4
    newRound()

    me.resources.science = 5
    newRound()

    expect(APP().research.notice).toEqual([
      'agriculture',
      'woodworking',
      'fishing',
      'archery',
    ])
  })

  it('drops a technology once it is researched', () => {
    me.resources.science = 4
    newRound()

    useTechnology().research(me, 'agriculture')

    expect(APP().research.notice).toEqual(['woodworking'])
  })

  it('drops what the science no longer pays for', () => {
    me.resources.science = 4
    newRound()

    me.resources.science = 0
    newRound()

    expect(APP().research.notice).toEqual([])
  })

  it('announces again a technology that became affordable again', () => {
    me.resources.science = 4
    newRound()
    useTechnology().dismissResearchNotice()

    me.resources.science = 0
    newRound()
    me.resources.science = 4
    newRound()

    expect(APP().research.notice).toEqual(['agriculture', 'woodworking'])
  })
})
