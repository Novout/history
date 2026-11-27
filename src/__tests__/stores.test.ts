import { describe, expect, it } from 'vitest'
import { useCycleState } from '../store/cycle'
import { useGlobalStore } from '../store/global'
import { useBattleStore } from '../store/battle'
import { useApplicationStore } from '../store/application'
import { useBattle } from '../use/battle'
import { makePlayer, makeUnits } from './helpers'

describe('stores', () => {
  it('starts the cycle at round 1, not started', () => {
    const CYCLE = useCycleState()

    expect(CYCLE.round).toBe(1)
    expect(CYCLE.started).toBe(false)
    expect(CYCLE.exists).toBe(true)
  })

  it('resets every store on global reset', () => {
    const CYCLE = useCycleState()
    const APP = useApplicationStore()
    const BATTLE = useBattleStore()

    CYCLE.round = 7
    CYCLE.started = true
    APP.player = makePlayer()
    BATTLE.battles.push(useBattle().generateRandomBattle())

    useGlobalStore().reset()

    expect(CYCLE.round).toBe(1)
    expect(CYCLE.started).toBe(false)
    expect(APP.player).toBeNull()
    expect(BATTLE.battles).toEqual([])
  })

  it('lists only the unfinished battles of the human player', () => {
    useApplicationStore().player = makePlayer({ name: 'Player 1' })
    const BATTLE = useBattleStore()

    const mine = useBattle().generateRandomBattle()
    mine.attacker.units = makeUnits('Player 1', { spearman: 1 })

    const won = useBattle().generateRandomBattle()
    won.attacker.units = makeUnits('Player 1', { spearman: 1 })
    won.winner = 'Player 1'

    const others = useBattle().generateRandomBattle()
    others.attacker.units = makeUnits('IA 1', { spearman: 1 })
    others.defender.units = makeUnits('IA 2', { spearman: 1 })

    BATTLE.battles = [mine, won, others]

    expect(BATTLE.getPlayerBattles).toEqual([mine])
  })
})
