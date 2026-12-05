import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer, HistoryRelation } from '../types/player'
import { usePlayer } from './player'
import { useUtils } from './utils'
import { useTrade } from './trade'

/** Opinion limits and one-off changes. Opinions go from -100 to 100. */
export const OPINION = {
  MIN: -100,
  MAX: 100,
  /** IAs ally when both think this well of each other; an IA accepts a human alliance from here. */
  ALLIANCE: 50,
  /** An alliance breaks when an IA's opinion of its ally falls below this. */
  BREAK_ALLIANCE: 10,
  /** Enemies make peace when both are at least here and no battle is going on. */
  PEACE: -20,
  /** An IA only declares war on players it thinks this badly of. */
  WAR: -30,
  /** The attacked player's opinion of the attacker when war is declared on it. */
  ATTACKED: -50,
  /** The attacker's opinion of the player it declares war on. */
  ATTACKER: -20,
  /** The attacked player's allies' opinion of the attacker. */
  ALLY_ATTACKED: -25,
  /** The former owner's opinion of a player that takes its land. */
  LAND_TAKEN: -15,
  /** Neighbours' opinion of a player that annexes land next to theirs. */
  BORDER_ANNEX: -3,
  /** The other side's opinion of a player that breaks an alliance. */
  BETRAYED: -30,
}

/** Opinion change every round, by situation. */
export const OPINION_PER_ROUND = {
  NO_BORDER: 2,
  BORDER: -1,
  AT_WAR_FIGHTING: -3,
  AT_WAR_IDLE: 2,
  ALLIES: 1,
  COMMON_ENEMY: 2,
  TRADE: 1,
}

export interface HistoryOpinionModifier {
  label: string
  value: number
}

/**
 * Relations between players: neutral, ally or enemy (`players.allies` and
 * `players.enemies`), driven by each player's opinion of the others.
 */
export const useDiplomacy = () => {
  const APP = useApplicationStore()
  const BATTLE = useBattleStore()

  const player = usePlayer()
  const utils = useUtils()

  // ----------------------------------------------------------- opinion

  const getOpinion = (p: HistoryPlayer, name: string): number =>
    p.opinions?.[name] ?? 0

  const changeOpinion = (p: HistoryPlayer, name: string, delta: number) => {
    if (!p.opinions) p.opinions = {}

    p.opinions[name] = Math.max(
      OPINION.MIN,
      Math.min(OPINION.MAX, getOpinion(p, name) + delta)
    )
  }

  const getRelation = (p: HistoryPlayer, name: string): HistoryRelation => {
    if (player.isBarbarian(name) || p.isBarbarian) return 'enemy'
    if (p.players.enemies.includes(name)) return 'enemy'
    if (p.players.allies.includes(name)) return 'ally'

    return 'neutral'
  }

  // --------------------------------------------------------- situation

  const sharesBorder = (a: HistoryPlayer, b: HistoryPlayer) => {
    const land = APP.terrain.filter((t) => t.owner === b.name)

    return APP.terrain.some(
      (t) => t.owner === a.name && land.some((o) => utils.isAdjacentHex(t, o))
    )
  }

  const isFighting = (a: HistoryPlayer, b: HistoryPlayer) =>
    BATTLE.battles.some((battle) => {
      if (!battle.isActive) return false

      const names = [battle.attackerOwner, battle.defenderOwner]

      return names.includes(a.name) && names.includes(b.name)
    })

  const getCommonEnemies = (a: HistoryPlayer, b: HistoryPlayer) =>
    a.players.enemies.filter(
      (name) =>
        name !== b.name &&
        b.players.enemies.includes(name) &&
        !player.isBarbarian(name) &&
        (player.getPlayer(name) || undefined)?.isAlive
    )

  /** Why `p`'s opinion of `o` changes this round. */
  const getOpinionModifiers = (
    p: HistoryPlayer,
    o: HistoryPlayer
  ): HistoryOpinionModifier[] => {
    const modifiers: HistoryOpinionModifier[] = []

    if (sharesBorder(p, o))
      modifiers.push({
        label: 'Fronteira em comum',
        value: OPINION_PER_ROUND.BORDER,
      })
    else
      modifiers.push({
        label: 'Sem fronteira',
        value: OPINION_PER_ROUND.NO_BORDER,
      })

    const relation = getRelation(p, o.name)

    if (relation === 'enemy') {
      if (isFighting(p, o))
        modifiers.push({
          label: 'Batalhas em andamento',
          value: OPINION_PER_ROUND.AT_WAR_FIGHTING,
        })
      else
        modifiers.push({
          label: 'Guerra sem batalhas',
          value: OPINION_PER_ROUND.AT_WAR_IDLE,
        })
    }

    if (relation === 'ally')
      modifiers.push({ label: 'Aliança', value: OPINION_PER_ROUND.ALLIES })

    if (getCommonEnemies(p, o).length > 0)
      modifiers.push({
        label: 'Inimigo em comum',
        value: OPINION_PER_ROUND.COMMON_ENEMY,
      })

    if (useTrade().getRoutesBetween(p, o).length > 0)
      modifiers.push({
        label: 'Rota comercial',
        value: OPINION_PER_ROUND.TRADE,
      })

    return modifiers
  }

  // --------------------------------------------------------- relations

  const meet = (a: HistoryPlayer, b: HistoryPlayer) => {
    if (!a.players.known.includes(b.name)) a.players.known.push(b.name)
    if (!b.players.known.includes(a.name)) b.players.known.push(a.name)
  }

  const remove = (list: string[], name: string) => {
    const index = list.indexOf(name)

    if (index >= 0) list.splice(index, 1)
  }

  /**
   * Makes two players enemies (the war itself, without calling allies): an
   * alliance between them ends, trade stops and they think worse of each
   * other, and so do the defender's allies of the attacker. Returns false
   * when there was nothing to do.
   */
  const startWar = (attacker: HistoryPlayer, defender: HistoryPlayer) => {
    if (attacker.isBarbarian || defender.isBarbarian) return false
    if (attacker.players.enemies.includes(defender.name)) return false

    meet(attacker, defender)

    remove(attacker.players.allies, defender.name)
    remove(defender.players.allies, attacker.name)

    attacker.players.enemies.unshift(defender.name)
    if (!defender.players.enemies.includes(attacker.name))
      defender.players.enemies.unshift(attacker.name)

    // war ends their trade
    useTrade().cancelRoutesBetween(attacker, defender)

    changeOpinion(attacker, defender.name, OPINION.ATTACKER)
    changeOpinion(defender, attacker.name, OPINION.ATTACKED)

    defender.players.allies.forEach((name) => {
      const ally = player.getPlayer(name)

      if (ally) changeOpinion(ally, attacker.name, OPINION.ALLY_ATTACKED)
    })

    return true
  }

  /**
   * An ally joins its friend's war against `enemy`: it becomes the enemy's
   * enemy too (the human gets a toast either way). An ally that is also
   * allied with the enemy stays out, and so does a dead or barbarian one.
   */
  const joinWar = (
    ally: HistoryPlayer,
    friend: HistoryPlayer,
    enemy: HistoryPlayer
  ) => {
    if (ally.isBarbarian || !ally.isAlive || ally === enemy) return
    if (ally.players.allies.includes(enemy.name)) return

    if (!startWar(ally, enemy)) return

    const toast = useToast()

    if (ally === APP.player)
      toast.warning(
        `Seu aliado ${friend.name} está em guerra: você entrou em guerra com ${enemy.name}!`
      )
    else if (friend === APP.player)
      toast.info(
        `Seu aliado ${ally.name} entrou na guerra ao seu lado contra ${enemy.name}.`
      )
    else if (enemy === APP.player)
      toast.warning(
        `${ally.name} entrou na guerra contra você, ao lado de ${friend.name}.`
      )
  }

  /**
   * `attacker` attacks `defender`: both become enemies, an alliance between
   * them ends, and the defender and its allies think worse of the attacker.
   * Then each side's allies join it: the attacker's allies go to war with the
   * defender, and the defender's allies with the attacker. Only direct
   * allies are called, so a war does not spread down a chain of alliances.
   */
  const declareWar = (attacker: HistoryPlayer, defender: HistoryPlayer) => {
    // the allies as they stood before the war broke any alliance
    const attackerAllies = [...attacker.players.allies]
    const defenderAllies = [...defender.players.allies]

    if (!startWar(attacker, defender)) return

    attackerAllies.forEach((name) => {
      const ally = player.getPlayer(name)

      if (ally && ally !== defender) joinWar(ally, attacker, defender)
    })
    defenderAllies.forEach((name) => {
      const ally = player.getPlayer(name)

      if (ally && ally !== attacker) joinWar(ally, defender, attacker)
    })
  }

  const makePeace = (a: HistoryPlayer, b: HistoryPlayer) => {
    remove(a.players.enemies, b.name)
    remove(b.players.enemies, a.name)
  }

  const makeAlliance = (a: HistoryPlayer, b: HistoryPlayer) => {
    makePeace(a, b)
    meet(a, b)

    if (!a.players.allies.includes(b.name)) a.players.allies.push(b.name)
    if (!b.players.allies.includes(a.name)) b.players.allies.push(a.name)
  }

  /** `breaker` leaves the alliance; the other side takes it badly. */
  const breakAlliance = (breaker: HistoryPlayer, other: HistoryPlayer) => {
    remove(breaker.players.allies, other.name)
    remove(other.players.allies, breaker.name)

    changeOpinion(other, breaker.name, OPINION.BETRAYED)
  }

  // ------------------------------------------------------------ events

  /** Neighbours dislike land annexed next to theirs. */
  const onAnnex = (p: HistoryPlayer, terrain: HistoryTerrain) => {
    const owners = new Set(
      APP.terrain
        .filter(
          (t) =>
            t.owner && t.owner !== p.name && utils.isAdjacentHex(t, terrain)
        )
        .map((t) => t.owner as string)
    )

    owners.forEach((name) => {
      const neighbour = player.getPlayer(name)

      if (neighbour && !neighbour.isBarbarian)
        changeOpinion(neighbour, p.name, OPINION.BORDER_ANNEX)
    })
  }

  /** The former owner of a hex taken by force dislikes the taker. */
  const onLandTaken = (taker: HistoryPlayer, formerOwner?: string) => {
    if (!formerOwner || formerOwner === taker.name) return

    const owner = player.getPlayer(formerOwner)

    if (owner && !owner.isBarbarian)
      changeOpinion(owner, taker.name, OPINION.LAND_TAKEN)
  }

  // ------------------------------------------------------------- round

  const getDiplomats = () =>
    player.getAllPlayers().filter((p) => p && p.isAlive && !p.isBarbarian)

  /**
   * Once per round: opinions drift by situation, then IAs make peace, ally or
   * break alliances. The human is only ever dropped from an alliance; peace
   * and alliances with the human go through its proposals.
   */
  const runRound = () => {
    const players = getDiplomats()
    const toast = useToast()

    players.forEach((p) =>
      players.forEach((o) => {
        if (p === o || !p.players.known.includes(o.name)) return

        const delta = getOpinionModifiers(p, o).reduce(
          (sum, m) => sum + m.value,
          0
        )

        changeOpinion(p, o.name, delta)
      })
    )

    players.forEach((a, i) =>
      players.slice(i + 1).forEach((b) => {
        const relation = getRelation(a, b.name)
        const ab = getOpinion(a, b.name)
        const ba = getOpinion(b, a.name)
        const bothIA = !!a.isIA && !!b.isIA

        if (relation === 'ally') {
          const breaker = [a, b].find(
            (p) =>
              p.isIA &&
              getOpinion(p, (p === a ? b : a).name) < OPINION.BREAK_ALLIANCE
          )

          if (!breaker) return

          const other = breaker === a ? b : a
          breakAlliance(breaker, other)

          if (other === APP.player)
            toast.error(`${breaker.name} rompeu a aliança com você!`)

          return
        }

        if (!bothIA) return

        if (
          relation === 'enemy' &&
          ab >= OPINION.PEACE &&
          ba >= OPINION.PEACE &&
          !isFighting(a, b)
        )
          makePeace(a, b)
        else if (
          relation === 'neutral' &&
          ab >= OPINION.ALLIANCE &&
          ba >= OPINION.ALLIANCE
        )
          makeAlliance(a, b)
      })
    )
  }

  // ------------------------------------------------ human proposals

  /** The IA accepts peace if it does not hate the human and no battle is on. */
  const canAcceptPeace = (ia: HistoryPlayer, human: HistoryPlayer) =>
    getRelation(ia, human.name) === 'enemy' &&
    getOpinion(ia, human.name) >= OPINION.PEACE &&
    !isFighting(ia, human)

  const canAcceptAlliance = (ia: HistoryPlayer, human: HistoryPlayer) =>
    getRelation(ia, human.name) === 'neutral' &&
    getOpinion(ia, human.name) >= OPINION.ALLIANCE

  const proposePeace = (human: HistoryPlayer, ia: HistoryPlayer) => {
    if (!canAcceptPeace(ia, human)) return false

    makePeace(human, ia)

    return true
  }

  const proposeAlliance = (human: HistoryPlayer, ia: HistoryPlayer) => {
    if (!canAcceptAlliance(ia, human)) return false

    makeAlliance(human, ia)

    return true
  }

  return {
    getOpinion,
    changeOpinion,
    getRelation,
    sharesBorder,
    isFighting,
    getCommonEnemies,
    getOpinionModifiers,
    meet,
    declareWar,
    makePeace,
    makeAlliance,
    breakAlliance,
    onAnnex,
    onLandTaken,
    runRound,
    canAcceptPeace,
    canAcceptAlliance,
    proposePeace,
    proposeAlliance,
  }
}
