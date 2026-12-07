import { useToast } from 'vue-toastification'
import RELIGION_DEFINE from '../defines/religion.json'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import {
  HistoryBelief,
  HistoryBeliefResource,
  HistoryReligion,
} from '../types/religion'
import { useDiplomacy } from './diplomacy'
import { useNation } from './nation'
import { usePlayer } from './player'
import { useTechnology } from './technology'

export const RELIGION = RELIGION_DEFINE
const BELIEFS = RELIGION_DEFINE.beliefs as HistoryBelief[]

export type HistoryConversionKind = 'own' | 'ally' | 'foreign'

/**
 * Religion: once a player knows Teologia it may found one religion, picking
 * `beliefCount` beliefs from a list (`src/defines/religion.json`). Cities
 * follow a religion (`city.religion`): the founder's own cities do from the
 * start and any other city can be converted for influence, its own, allies'
 * or foreign ones (never an enemy's). Each belief pays the founder a bonus
 * for every city that follows (anywhere) and the owner of a following city a
 * bonus for it.
 */
export const useReligion = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const getBeliefs = (): HistoryBelief[] => BELIEFS

  const getBelief = (id: string): HistoryBelief | undefined =>
    BELIEFS.find((b) => b.id === id)

  const getReligions = (): HistoryReligion[] => APP.religions

  const getReligion = (id?: string): HistoryReligion | undefined =>
    id ? APP.religions.find((r) => r.id === id) : undefined

  /** The religion a player founded, if any. */
  const getFounded = (
    p: HistoryPlayer | null | undefined
  ): HistoryReligion | undefined =>
    p ? APP.religions.find((r) => r.founder === p.name) : undefined

  const getBeliefsOf = (religion?: HistoryReligion): HistoryBelief[] =>
    (religion?.beliefs ?? [])
      .map(getBelief)
      .filter((b): b is HistoryBelief => !!b)

  /** Every city on the map, with its terrain. */
  const getCities = (): HistoryTerrain[] => APP.terrain.filter((t) => t.city)

  /** Cities that follow the religion, whoever owns them. */
  const getFollowers = (id?: string): HistoryTerrain[] =>
    id ? getCities().filter((t) => t.city!.religion === id) : []

  const hasTheology = (p: HistoryPlayer | null | undefined) =>
    !!p && useTechnology().isUnlocked(p, { kind: 'feature', id: 'religion' })

  // ---------------------------------------------------------- founding

  /** Why the player cannot found a religion with these choices, or undefined. */
  const getFoundBlocker = (
    p: HistoryPlayer | null | undefined,
    name: string,
    beliefs: string[]
  ): string | undefined => {
    if (!p || p.isBarbarian || !p.isAlive) return 'Jogador inválido'
    if (!hasTheology(p)) return 'Pesquise a tecnologia Teologia'
    if (getFounded(p)) return 'Você já fundou uma religião'

    const clean = name.trim()

    if (clean.length === 0) return 'Dê um nome à religião'
    if (clean.length > RELIGION.maxNameLength)
      return `O nome pode ter até ${RELIGION.maxNameLength} letras`
    if (APP.religions.some((r) => r.name.toLowerCase() === clean.toLowerCase()))
      return 'Já existe uma religião com esse nome'
    if (
      new Set(beliefs).size !== RELIGION.beliefCount ||
      beliefs.some((b) => !getBelief(b))
    )
      return `Escolha ${RELIGION.beliefCount} bônus`
    if (p.resources.influence < RELIGION.foundCost.influence)
      return 'Influência insuficiente'

    return undefined
  }

  /**
   * Founds the player's religion: pays the cost and makes every city it owns
   * follow it. Returns the religion, or undefined when it could not.
   */
  const found = (
    p: HistoryPlayer | null | undefined,
    name: string,
    beliefs: string[]
  ): HistoryReligion | undefined => {
    const blocker = getFoundBlocker(p, name, beliefs)

    if (blocker || !p) {
      if (blocker && p && !p.isIA) useToast().error(`${blocker}!`)

      return undefined
    }

    p.resources.influence -= RELIGION.foundCost.influence

    const religion: HistoryReligion = {
      id: `religion-${APP.religions.length + 1}-${p.name}`,
      name: name.trim(),
      founder: p.name,
      beliefs: [...beliefs],
      round: CYCLE.round,
    }

    APP.religions.push(religion)

    usePlayer()
      .getCityTerritories(p)
      .forEach((t) => (APP.terrain[t.id].city!.religion = religion.id))

    if (p === APP.player) useToast().success(`${religion.name} foi fundada!`)
    else if (APP.player)
      useToast().info(`${p.name} fundou a religião ${religion.name}.`)

    return religion
  }

  // -------------------------------------------------------- conversion

  /** How a city stands to the player: its own, an ally's or a foreign one. */
  const getKind = (
    p: HistoryPlayer,
    terrain: HistoryTerrain
  ): HistoryConversionKind => {
    if (terrain.owner === p.name) return 'own'

    return p.players.allies.includes(terrain.owner ?? '') ? 'ally' : 'foreign'
  }

  /** Conversions the player's religion may make each round. */
  const getConversionLimit = (p: HistoryPlayer): number =>
    RELIGION.conversionsPerRound +
    getBeliefsOf(getFounded(p)).reduce(
      (sum, b) => sum + (b.extraConversions ?? 0),
      0
    )

  const getConversionsLeft = (p: HistoryPlayer): number =>
    getConversionLimit(p) -
    (p.lastConversionRound === CYCLE.round ? (p.conversionsThisRound ?? 0) : 0)

  /** Influence a conversion costs the founder. */
  const getConversionCost = (
    p: HistoryPlayer,
    terrain: HistoryTerrain
  ): number => {
    const base = RELIGION.conversionCost[getKind(p, terrain)]
    // a city of another faith is harder to turn
    const faith = terrain.city?.religion
      ? RELIGION.conversionCost.otherFaith
      : 0
    const discount = getBeliefsOf(getFounded(p)).reduce(
      (factor, b) => factor * (b.conversionCost ?? 1),
      1
    )

    // a leader may convert cheaper (Joana d'Arc)
    const leader = useNation().getBonus(p, 'conversionCost')

    return Math.max(1, Math.round((base + faith) * discount * leader))
  }

  /** Why the player cannot convert this city now, or undefined when it can. */
  const getConversionBlocker = (
    p: HistoryPlayer | null | undefined,
    terrain: HistoryTerrain | undefined
  ): string | undefined => {
    const religion = getFounded(p)

    if (!p || !religion) return 'Você não tem uma religião'
    if (!terrain?.city) return 'Não há cidade aqui'
    if (terrain.city.religion === religion.id) return 'Já segue a sua religião'

    const owner = terrain.owner ? usePlayer().getPlayer(terrain.owner) : null

    if (!owner || owner.isBarbarian)
      return 'Esta cidade não pode ser convertida'
    if (owner !== p && useDiplomacy().getRelation(p, owner.name) === 'enemy')
      return 'Cidades inimigas não aceitam sua fé'
    if (getConversionsLeft(p) <= 0)
      return 'Sem conversões restantes nesta rodada'
    if (p.resources.influence < getConversionCost(p, terrain))
      return 'Influência insuficiente'

    return undefined
  }

  /**
   * Converts the city to the player's religion, paying influence. A foreign
   * city's owner thinks worse of the player. Returns whether it was done.
   */
  const convert = (
    p: HistoryPlayer | null | undefined,
    hex: HistoryTerrain
  ): boolean => {
    const terrain = APP.terrain[hex.id]
    const blocker = getConversionBlocker(p, terrain)

    if (blocker || !p || !terrain) {
      if (blocker && p && !p.isIA) useToast().error(`${blocker}!`)

      return false
    }

    const religion = getFounded(p)!
    const kind = getKind(p, terrain)

    p.resources.influence -= getConversionCost(p, terrain)
    terrain.city!.religion = religion.id
    p.conversionsThisRound =
      p.lastConversionRound === CYCLE.round
        ? (p.conversionsThisRound ?? 0) + 1
        : 1
    p.lastConversionRound = CYCLE.round

    const owner = usePlayer().getPlayer(terrain.owner ?? '')

    if (owner && kind === 'foreign')
      useDiplomacy().changeOpinion(owner, p.name, RELIGION.foreignOpinion)

    if (p === APP.player)
      useToast().success(`${terrain.city!.name} agora segue ${religion.name}.`)
    else if (owner === APP.player)
      useToast().warning(
        `${p.name} converteu ${terrain.city!.name} para ${religion.name}.`
      )

    return true
  }

  /** Cities the player could convert, cheapest first (with their blockers). */
  const getTargets = (
    p: HistoryPlayer | null | undefined,
    visible?: (terrain: HistoryTerrain) => boolean
  ): HistoryTerrain[] => {
    const religion = getFounded(p)

    if (!p || !religion) return []

    return getCities()
      .filter((t) => t.city!.religion !== religion.id)
      .filter((t) => {
        const owner = usePlayer().getPlayer(t.owner ?? '')

        return !!owner && !owner.isBarbarian && (!visible || visible(t))
      })
      .sort((a, b) => getConversionCost(p, a) - getConversionCost(p, b))
  }

  // ----------------------------------------------------------- bonuses

  /**
   * What a player's religions add to one resource every round: the founder's
   * bonus for every city that follows its religion, and the follower bonus
   * of every city it owns, whatever religion that city follows.
   */
  const getReligionBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryBeliefResource
  ): number => {
    if (!p || APP.religions.length === 0) return 0

    const sum = (list: { resource: string; value: number }[]) =>
      list
        .filter((e) => e.resource === resource)
        .reduce((total, e) => total + e.value, 0)

    const founded = getFounded(p)
    const founder = founded
      ? getBeliefsOf(founded).reduce(
          (total, b) =>
            total + sum(b.founder) * getFollowers(founded.id).length,
          0
        )
      : 0
    const follower = APP.terrain
      .filter((t) => t.city?.religion && t.owner === p.name)
      .reduce(
        (total, t) =>
          total +
          getBeliefsOf(getReligion(t.city!.religion)).reduce(
            (s, b) => s + sum(b.follower),
            0
          ),
        0
      )

    return founder + follower
  }

  return {
    getBeliefs,
    getBelief,
    getReligions,
    getReligion,
    getFounded,
    getBeliefsOf,
    getFollowers,
    hasTheology,
    getFoundBlocker,
    found,
    getKind,
    getConversionLimit,
    getConversionsLeft,
    getConversionCost,
    getConversionBlocker,
    convert,
    getTargets,
    getReligionBonus,
  }
}
