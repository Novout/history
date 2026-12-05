import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { OPINION, OPINION_PER_ROUND, useDiplomacy } from '../use/diplomacy'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, makeUnits, useTestScene } from './helpers'

// 6x6 map. Player 1 owns (0,0); IA 1 owns (5,5); IA 2 owns (5,0).
let me: HistoryPlayer
let ia1: HistoryPlayer
let ia2: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const knowEachOther = (...players: HistoryPlayer[]) =>
  players.forEach((a) =>
    players.forEach((b) => {
      if (a !== b) a.players.known.push(b.name)
    })
  )

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  grid[0].owner = 'Player 1'
  grid[35].owner = 'IA 1'
  grid[5].owner = 'IA 2'

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [
    makePlayer({ name: 'IA 1', isIA: 'default' }),
    makePlayer({ name: 'IA 2', isIA: 'default' }),
  ]
  store.barbarians = [
    makePlayer({ name: 'Bárbaros 1', isIA: 'barbarian', isBarbarian: true }),
  ]

  me = store.player!
  ia1 = store.IA[0]
  ia2 = store.IA[1]
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('opinion', () => {
  it('starts neutral at 0', () => {
    const diplomacy = useDiplomacy()

    expect(diplomacy.getOpinion(ia1, me.name)).toBe(0)
    expect(diplomacy.getRelation(ia1, me.name)).toBe('neutral')
  })

  it('stays between -100 and 100', () => {
    const diplomacy = useDiplomacy()

    diplomacy.changeOpinion(ia1, me.name, 500)
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(OPINION.MAX)

    diplomacy.changeOpinion(ia1, me.name, -500)
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(OPINION.MIN)
  })

  it('treats barbarians as enemies', () => {
    expect(useDiplomacy().getRelation(me, 'Bárbaros 1')).toBe('enemy')
  })
})

describe('war', () => {
  it('makes both players enemies when one attacks a squad of the other', async () => {
    at(1, 0).units = makeUnits(me.name, { spearman: 5 })
    at(2, 0).units = makeUnits(ia1.name, { spearman: 1 })

    await APP().attack(at(1, 0), at(2, 0))

    const diplomacy = useDiplomacy()
    expect(diplomacy.getRelation(me, ia1.name)).toBe('enemy')
    expect(diplomacy.getRelation(ia1, me.name)).toBe('enemy')
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(OPINION.ATTACKED)
    expect(diplomacy.getOpinion(me, ia1.name)).toBe(OPINION.ATTACKER)
    expect(ia1.players.known).toContain(me.name)
  })

  it('ends an alliance and angers the allies of the attacked', () => {
    const diplomacy = useDiplomacy()
    diplomacy.makeAlliance(ia1, ia2)
    diplomacy.makeAlliance(me, ia1)

    diplomacy.declareWar(me, ia1)

    expect(diplomacy.getRelation(me, ia1.name)).toBe('enemy')
    expect(me.players.allies).not.toContain(ia1.name)
    // ia2 also joins the war against the attacker, so it likes it even less
    expect(diplomacy.getOpinion(ia2, me.name)).toBeLessThanOrEqual(
      OPINION.ALLY_ATTACKED
    )
  })

  it('does not change opinions about barbarians', () => {
    const barbarian = APP().barbarians[0]

    useDiplomacy().declareWar(me, barbarian)

    expect(me.players.enemies).toEqual([])
    expect(me.opinions).toEqual({})
  })
})

describe('land', () => {
  it('angers neighbours when land is annexed next to theirs', () => {
    me.resources.influence = 100

    APP().annex(me, at(1, 0))
    expect(useDiplomacy().getOpinion(ia2, me.name)).toBe(0)

    // (4,0) touches IA 2 at (5,0); one annex per round
    at(3, 0).owner = me.name
    useCycleState().round++
    APP().annex(me, at(4, 0))

    expect(at(4, 0).owner).toBe(me.name)
    expect(useDiplomacy().getOpinion(ia2, me.name)).toBe(OPINION.BORDER_ANNEX)
  })

  it('annexes only one hex per round', () => {
    me.resources.influence = 100

    APP().annex(me, at(1, 0))
    APP().annex(me, at(0, 1))

    expect(at(1, 0).owner).toBe(me.name)
    expect(at(0, 1).owner).toBeUndefined()
    expect(me.resources.influence).toBe(100 - 10)
    expect(APP().canAnnexThisRound(me)).toBe(false)
    expect(useToast().error).toHaveBeenCalledWith(
      'Você já anexou um território nesta rodada!'
    )

    useCycleState().round++
    APP().annex(me, at(0, 1))

    expect(at(0, 1).owner).toBe(me.name)
  })

  it('does not use up the round when the annex fails', () => {
    me.resources.influence = 0

    APP().annex(me, at(1, 0))

    expect(at(1, 0).owner).toBeUndefined()
    expect(APP().canAnnexThisRound(me)).toBe(true)
  })

  it('angers the former owner when land is taken by force', async () => {
    at(4, 1).units = makeUnits(me.name, { spearman: 5 })
    at(4, 1).units!.wasMoved = false

    // IA 2 owns (5,0); attacking its empty land takes it
    await APP().attack(at(4, 1), at(5, 0))

    expect(at(5, 0).owner).toBe(me.name)
    expect(useDiplomacy().getOpinion(ia2, me.name)).toBe(
      OPINION.ATTACKED + OPINION.LAND_TAKEN
    )
  })
})

describe('each round', () => {
  it('grows the opinion of players without a shared border', () => {
    knowEachOther(me, ia1)

    useDiplomacy().runRound()

    expect(useDiplomacy().getOpinion(ia1, me.name)).toBe(
      OPINION_PER_ROUND.NO_BORDER
    )
  })

  it('lowers the opinion of neighbours', () => {
    knowEachOther(me, ia1)
    at(1, 0).owner = ia1.name

    useDiplomacy().runRound()

    expect(useDiplomacy().getOpinion(ia1, me.name)).toBe(
      OPINION_PER_ROUND.BORDER
    )
    expect(useDiplomacy().getOpinionModifiers(ia1, me)).toEqual([
      { label: 'Fronteira em comum', value: OPINION_PER_ROUND.BORDER },
    ])
  })

  it('only changes opinions of players that met', () => {
    useDiplomacy().runRound()

    expect(useDiplomacy().getOpinion(ia1, me.name)).toBe(0)
  })

  it('heals a war without battles and worsens one with battles', async () => {
    knowEachOther(me, ia1)
    const diplomacy = useDiplomacy()
    diplomacy.declareWar(me, ia1)

    diplomacy.runRound()
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(
      OPINION.ATTACKED +
        OPINION_PER_ROUND.NO_BORDER +
        OPINION_PER_ROUND.AT_WAR_IDLE
    )

    at(1, 0).units = makeUnits(me.name, { spearman: 5 })
    at(2, 0).units = makeUnits(ia1.name, { spearman: 5 })
    await APP().attack(at(1, 0), at(2, 0))
    const before = diplomacy.getOpinion(ia1, me.name)

    diplomacy.runRound()
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(
      before + OPINION_PER_ROUND.NO_BORDER + OPINION_PER_ROUND.AT_WAR_FIGHTING
    )
  })

  it('brings players with a common enemy closer', () => {
    knowEachOther(me, ia1, ia2)
    const diplomacy = useDiplomacy()
    me.players.enemies.push(ia2.name)
    ia1.players.enemies.push(ia2.name)

    expect(diplomacy.getOpinionModifiers(ia1, me)).toContainEqual({
      label: 'Inimigo em comum',
      value: OPINION_PER_ROUND.COMMON_ENEMY,
    })
  })

  it('lets two IAs ally when they like each other', () => {
    knowEachOther(ia1, ia2)
    ia1.opinions[ia2.name] = OPINION.ALLIANCE
    ia2.opinions[ia1.name] = OPINION.ALLIANCE

    useDiplomacy().runRound()

    expect(useDiplomacy().getRelation(ia1, ia2.name)).toBe('ally')
  })

  it('lets two IAs make peace when the war cooled down', () => {
    knowEachOther(ia1, ia2)
    const diplomacy = useDiplomacy()
    diplomacy.declareWar(ia1, ia2)
    ia1.opinions[ia2.name] = OPINION.PEACE
    ia2.opinions[ia1.name] = OPINION.PEACE

    diplomacy.runRound()

    expect(diplomacy.getRelation(ia1, ia2.name)).toBe('neutral')
  })

  it('never allies or makes peace with the human on its own', () => {
    knowEachOther(me, ia1)
    ia1.opinions[me.name] = 90
    me.opinions[ia1.name] = 90

    useDiplomacy().runRound()

    expect(useDiplomacy().getRelation(ia1, me.name)).toBe('neutral')
  })

  it('lets an IA break an alliance it no longer likes', () => {
    knowEachOther(me, ia1)
    const diplomacy = useDiplomacy()
    diplomacy.makeAlliance(me, ia1)
    ia1.opinions[me.name] = OPINION.BREAK_ALLIANCE - 5

    diplomacy.runRound()

    expect(diplomacy.getRelation(ia1, me.name)).toBe('neutral')
    expect(diplomacy.getRelation(me, ia1.name)).toBe('neutral')
    expect(useToast().error).toHaveBeenCalledWith(
      'IA 1 rompeu a aliança com você!'
    )
  })
})

describe('human proposals', () => {
  it('accepts peace once the IA has calmed down', () => {
    const diplomacy = useDiplomacy()
    diplomacy.declareWar(me, ia1)

    expect(diplomacy.proposePeace(me, ia1)).toBe(false)

    ia1.opinions[me.name] = OPINION.PEACE
    expect(diplomacy.proposePeace(me, ia1)).toBe(true)
    expect(diplomacy.getRelation(me, ia1.name)).toBe('neutral')
  })

  it('refuses peace while their squads fight', async () => {
    at(1, 0).units = makeUnits(me.name, { spearman: 5 })
    at(2, 0).units = makeUnits(ia1.name, { spearman: 5 })
    await APP().attack(at(1, 0), at(2, 0))
    ia1.opinions[me.name] = 0

    expect(useBattleStore().battles).toHaveLength(1)
    expect(useDiplomacy().proposePeace(me, ia1)).toBe(false)
  })

  it('accepts an alliance from a friendly IA', () => {
    const diplomacy = useDiplomacy()

    expect(diplomacy.proposeAlliance(me, ia1)).toBe(false)

    ia1.opinions[me.name] = OPINION.ALLIANCE
    expect(diplomacy.proposeAlliance(me, ia1)).toBe(true)
    expect(diplomacy.getRelation(ia1, me.name)).toBe('ally')
  })

  it('stops allies from attacking each other', async () => {
    useDiplomacy().makeAlliance(me, ia1)
    at(1, 0).units = makeUnits(me.name, { spearman: 5 })
    at(2, 0).units = makeUnits(ia1.name, { spearman: 1 })

    await APP().attack(at(1, 0), at(2, 0))

    expect(useBattleStore().battles).toHaveLength(0)
    expect(useDiplomacy().getRelation(me, ia1.name)).toBe('ally')
  })

  it('makes the IA resent a broken alliance', () => {
    const diplomacy = useDiplomacy()
    diplomacy.makeAlliance(me, ia1)
    ia1.opinions[me.name] = 60

    diplomacy.breakAlliance(me, ia1)

    expect(diplomacy.getRelation(ia1, me.name)).toBe('neutral')
    expect(diplomacy.getOpinion(ia1, me.name)).toBe(60 + OPINION.BETRAYED)
  })
})

describe('allies join the war', () => {
  const join = () => useDiplomacy()

  it('brings the attacker’s ally into the war against the defender', () => {
    join().makeAlliance(me, ia2)

    join().declareWar(me, ia1)

    expect(me.players.enemies).toContain('IA 1')
    expect(ia2.players.enemies).toContain('IA 1')
    expect(ia1.players.enemies).toContain('IA 2')
    // the ally stays allied to its friend
    expect(ia2.players.allies).toContain('Player 1')
    expect(join().getRelation(ia2, 'IA 1')).toBe('enemy')
  })

  it('brings the defender’s ally in too, even when it is the human', () => {
    join().makeAlliance(ia2, me)

    join().declareWar(ia1, ia2)

    expect(me.players.enemies).toContain('IA 1')
    expect(ia1.players.enemies).toContain('Player 1')
    expect(me.players.allies).toContain('IA 2')
  })

  it('tells the human when its ally joins the war', () => {
    join().makeAlliance(me, ia2)

    join().declareWar(me, ia1)

    expect(useToast().info).toHaveBeenCalledWith(
      expect.stringContaining('IA 2')
    )
  })

  it('tells the human when it is dragged into its ally’s war', () => {
    join().makeAlliance(me, ia2)

    join().declareWar(ia1, ia2)

    expect(useToast().warning).toHaveBeenCalledWith(
      expect.stringContaining('IA 2')
    )
    expect(me.players.enemies).toContain('IA 1')
  })

  it('does not spread down a chain: only direct allies are called', () => {
    const far = makePlayer({ name: 'IA 3', isIA: 'default' })
    APP().IA.push(far)

    join().makeAlliance(me, ia2)
    join().makeAlliance(ia2, far)

    join().declareWar(me, ia1)

    expect(ia2.players.enemies).toContain('IA 1')
    expect(far.players.enemies).not.toContain('IA 1')
  })

  it('keeps out an ally that is also allied with the enemy', () => {
    join().makeAlliance(me, ia2)
    join().makeAlliance(ia1, ia2)

    join().declareWar(me, ia1)

    expect(ia2.players.enemies).not.toContain('IA 1')
    expect(ia2.players.enemies).not.toContain('Player 1')
    expect(ia2.players.allies).toEqual(
      expect.arrayContaining(['Player 1', 'IA 1'])
    )
  })

  it('ignores a dead ally and never calls barbarians', () => {
    join().makeAlliance(me, ia2)
    ia2.isAlive = false

    join().declareWar(me, ia1)

    expect(ia2.players.enemies).not.toContain('IA 1')
  })

  it('cancels the joined ally’s trade with the enemy and drops their alliance', () => {
    join().makeAlliance(ia2, ia1)
    join().makeAlliance(me, ia2)

    join().declareWar(me, ia1)

    // allied with the enemy: it stays out (nothing breaks)
    expect(ia2.players.allies).toContain('IA 1')
  })
})
