import START_DEFINE from '../defines/start.json'
import TRADE_DEFINE from '../defines/trade.json'
import { useApplicationStore } from '../store/application'
import { HistoryResourcesType, HistoryTerrain } from '../types/map'
import { HistoryMarvelResource } from '../types/marvel'
import { HistoryNationBonusType } from '../types/nation'
import { HistoryPlayer } from '../types/player'
import { STRUCTURE_NAMES } from './construction'
import { GOLD_DEFINE, useGold } from './gold'
import { useMarvels } from './marvels'
import { useNation } from './nation'
import { useNaturals } from './naturals'
import { usePlayer } from './player'
import { getRate, HistoryRateKey } from './rates'
import { useRecruit } from './recruit'
import { useReligion } from './religion'
import { useTechnology } from './technology'
import { useTrade } from './trade'
import { useCulture } from './culture'
import { VICTORY } from './victory'
import { useWonders } from './wonders'

export type HistoryHeaderStat =
  | 'influence'
  | 'city'
  | 'trade'
  | 'military'
  | 'science'
  | 'culture'
  | 'food'
  | 'production'
  | 'gold'

export interface HistoryBreakdownLine {
  label: string
  value: number
}

export interface HistoryBreakdown {
  title: string
  /** Where the number comes from; they add up to `total` */
  lines: HistoryBreakdownLine[]
  totalLabel: string
  total: number
  /** Extra facts that are not part of the sum */
  notes: string[]
}

const TITLES: Record<HistoryHeaderStat, string> = {
  influence: 'Influência por rodada',
  city: 'Limite de cidades',
  trade: 'Limite de rotas comerciais',
  military: 'Capacidade militar',
  science: 'Ciência por rodada',
  culture: 'Cultura por rodada',
  food: 'Comida por rodada',
  production: 'Produção por rodada',
  gold: 'Ouro por rodada',
}

/**
 * Where each number of the header comes from, for its tooltip. The lines
 * follow the same formulas as the totals (`usePlayer`, `useGold`,
 * `useTrade`), which stay the single source of the totals.
 */
export const useBreakdown = () => {
  const APP = useApplicationStore()
  const player = usePlayer()
  const technology = useTechnology()
  const nation = useNation()

  const researched = (p: HistoryPlayer) =>
    technology.getTechnologies().filter((t) => p.technologies?.includes(t.id))

  const nationName = (p: HistoryPlayer) =>
    nation.getNation(p.nation)?.name ?? 'Nação'

  const leaderName = (p: HistoryPlayer) =>
    nation.getLeader(p.leader)?.name ?? 'Líder'

  /** What the leader alone adds of an additive bonus. */
  const fromLeader = (p: HistoryPlayer, type: string) =>
    (nation.getLeader(p.leader)?.bonuses ?? []).reduce(
      (s, b) => (b.type === type && 'value' in b ? s + b.value : s),
      0
    )

  /** What the adopted cultures add of an additive bonus. */
  const fromCultures = (p: HistoryPlayer, type: string) =>
    nation
      .getCultureBonuses(p)
      .reduce((s, b) => (b.type === type && 'value' in b ? s + b.value : s), 0)

  /** A stat split in the nation's part, the leader's and the cultures'. */
  const split = (
    p: HistoryPlayer,
    type: HistoryNationBonusType,
    total: number = nation.getBonus(p, type)
  ): HistoryBreakdownLine[] => {
    const leader = fromLeader(p, type)
    const cultures = fromCultures(p, type)

    return [
      { label: `Nação ${nationName(p)}`, value: total - leader - cultures },
      { label: `Líder ${leaderName(p)}`, value: leader },
      { label: 'Culturas', value: cultures },
    ]
  }

  const sum = (lines: HistoryBreakdownLine[]) =>
    lines.reduce((s, l) => s + l.value, 0)

  /** Natural wonders, marvels, religion and natural resources, apart. */
  const extras = (
    p: HistoryPlayer,
    resource: HistoryMarvelResource
  ): HistoryBreakdownLine[] => {
    const marvels = useMarvels().getMarvelBonus(p, resource)
    const religion = useReligion().getReligionBonus(p, resource)
    const naturals = useNaturals().getNaturalBonus(p, resource)
    const wonders =
      resource === 'militaryCapacity'
        ? 0
        : useWonders().getWonderBonus(p, resource) -
          marvels -
          religion -
          naturals

    return [
      { label: 'Maravilhas naturais', value: wonders },
      { label: 'Maravilhas construídas', value: marvels },
      { label: 'Religião', value: religion },
      { label: 'Recursos naturais', value: naturals },
    ]
  }

  const rateLine = (key: HistoryRateKey, incoming: number) => ({
    label: `Opção da partida (${getRate(key) * 100}%)`,
    value: incoming * (getRate(key) - 1),
  })

  /** What each kind of hex yields, with the technology bonus apart. */
  const hexLines = (
    p: HistoryPlayer,
    resource: 'food' | 'production' | 'science'
  ): HistoryBreakdownLine[] => {
    const groups = new Map<string, { count: number; value: number }>()
    const tile = technology.getTileYieldBonus(p, resource)
    let bonus = 0

    player.getTerritories(p).forEach((t: HistoryTerrain) => {
      let value = player.getTerritoryYield(p, t, resource)

      if (value === 0) return

      // the technology bonus only reaches hexes already yielding
      if (value - tile >= 1) {
        bonus += tile
        value -= tile
      }

      const label = t.city
        ? 'Cidades'
        : t.structure
          ? STRUCTURE_NAMES[t.structure]
          : 'Terreno da nação'
      const group = groups.get(label) ?? { count: 0, value: 0 }

      groups.set(label, { count: group.count + 1, value: group.value + value })
    })

    const names = researched(p)
      .filter((t) =>
        t.effects?.some(
          (e) => e.type === 'tileYield' && e.resource === resource
        )
      )
      .map((t) => t.name)

    return [
      ...[...groups].map(([label, g]) => ({
        label: `${label} (${g.count})`,
        value: g.value,
      })),
      { label: `Tecnologia: ${names.join(', ')}`, value: bonus },
    ]
  }

  /** The percentage bonuses on `base`, one line per source. */
  const multiplierLines = (
    p: HistoryPlayer,
    resource: HistoryResourcesType,
    base: number
  ): HistoryBreakdownLine[] => {
    const own = p.resources.multipliers[resource] - 1
    const fromNation = (nation.getNation(p.nation)?.bonuses ?? []).reduce(
      (s, b) =>
        b.type === 'multiplier' && b.resource === resource ? s + b.value : s,
      0
    )
    const techs = researched(p).flatMap((t) =>
      (t.effects ?? []).flatMap((e) =>
        e.type === 'multiplier' && e.resource === resource
          ? [{ name: t.name, value: e.value }]
          : []
      )
    )
    const leader = (nation.getLeader(p.leader)?.bonuses ?? []).reduce(
      (s, b) =>
        b.type === 'multiplier' && b.resource === resource ? s + b.value : s,
      0
    )
    const cultures = nation
      .getCultureBonuses(p)
      .reduce(
        (s, b) =>
          b.type === 'multiplier' && b.resource === resource ? s + b.value : s,
        0
      )
    const rest =
      own -
      fromNation -
      leader -
      cultures -
      techs.reduce((s, t) => s + t.value, 0)
    const buildings = player.getMultiplier(p, resource) - 1 - own
    const line = (label: string, share: number) => ({
      label: `${label} (${share > 0 ? '+' : ''}${Math.round(share * 100)}%)`,
      value: Math.abs(share) < 1e-9 ? 0 : base * share,
    })

    return [
      line(`Nação ${nationName(p)}`, fromNation),
      line(`Líder ${leaderName(p)}`, leader),
      line('Culturas', cultures),
      ...techs.map((t) => line(`Tecnologia ${t.name}`, t.value)),
      line('Outros bônus', rest),
      line('Construções (Academia)', buildings),
    ]
  }

  const upkeep = (p: HistoryPlayer, resource: HistoryResourcesType) => ({
    label: 'Manutenção das tropas',
    value: -player.getUnitsMaintenance(p, resource),
  })

  /** Food, production and science: hexes, bonuses, extras and upkeep. */
  const yieldLines = (
    p: HistoryPlayer,
    resource: 'food' | 'production' | 'science'
  ): HistoryBreakdownLine[] => {
    const hexes = hexLines(p, resource)
    const incoming: HistoryBreakdownLine[] = [
      ...hexes,
      ...multiplierLines(p, resource, sum(hexes)),
      ...(resource === 'science'
        ? [
            {
              label: 'Tecnologia (por rodada)',
              value: technology.getPerRoundBonus(p, 'science'),
            },
          ]
        : [
            {
              label: 'Rotas comerciais',
              value: useTrade().getTradeBonus(p)[resource],
            },
          ]),
      ...extras(p, resource),
    ]

    return [...incoming, rateLine(resource, sum(incoming)), upkeep(p, resource)]
  }

  const influenceLines = (p: HistoryPlayer): HistoryBreakdownLine[] => {
    const fromNation = nation.getBonus(p, 'influenceBase')
    const buildings = player
      .getTerritories(p)
      .reduce(
        (s, t) =>
          s +
          (t.structure
            ? player.getStructureValue(t, t.structure).influence
            : 0),
        0
      )
    const base: HistoryBreakdownLine[] = [
      { label: 'Base do império', value: p.influenceBase - fromNation },
      ...split(p, 'influenceBase'),
      { label: 'Construções (Altar)', value: buildings },
    ]
    const incoming = [
      ...base,
      ...multiplierLines(p, 'influence', sum(base)),
      ...extras(p, 'influence'),
    ]

    return [
      ...incoming,
      rateLine('influence', sum(incoming)),
      upkeep(p, 'influence'),
    ]
  }

  const goldLines = (p: HistoryPlayer): HistoryBreakdownLine[] => {
    const gold = useGold()
    const incoming: HistoryBreakdownLine[] = [
      { label: 'Base do império', value: GOLD_DEFINE.basePerRound },
      ...split(p, 'goldPerRound'),
      { label: 'Rotas comerciais', value: useTrade().getTradeBonus(p).gold },
      { label: 'Construções (Mercado)', value: gold.getStructureGold(p) },
      ...extras(p, 'gold'),
    ]

    return [
      ...incoming,
      rateLine('gold', sum(incoming)),
      {
        label: 'Manutenção das construções',
        value: -gold.getStructureUpkeep(p),
      },
    ]
  }

  const militaryLines = (p: HistoryPlayer): HistoryBreakdownLine[] => {
    const land = player.getTerritories(p)
    const cities = land.reduce(
      (s, t) => s + player.getCityMilitaryCapacity(t),
      0
    )
    const buildings = land.reduce(
      (s, t) => s + player.getStructureMilitaryCapacity(t),
      0
    )
    const flat: HistoryBreakdownLine[] = [
      ...split(p, 'militaryCapability', p.militaryCapability),
      { label: 'Militar das cidades', value: cities },
      { label: 'Centro Militar', value: buildings },
      ...extras(p, 'militaryCapacity'),
    ]
    const share = player.getMilitaryCapacityMultiplier(p)
    const multiplied = [
      ...flat,
      {
        label: `Academia Militar (+${Math.round(share * 100)}%)`,
        value: sum(flat) * share,
      },
    ]
    const rated = [...multiplied, rateLine('militaryCapacity', sum(multiplied))]

    return [
      ...rated,
      {
        label: 'Arredondamento',
        value: player.getMilitaryCapacity(p) - sum(rated),
      },
    ]
  }

  const cityLines = (p: HistoryPlayer): HistoryBreakdownLine[] => {
    const fromNation = nation.getBonus(p, 'cityLimit')
    const techs = researched(p).flatMap((t) =>
      (t.effects ?? []).flatMap((e) =>
        e.type === 'cityLimit'
          ? [{ label: `Tecnologia ${t.name}`, value: e.value }]
          : []
      )
    )
    const named: HistoryBreakdownLine[] = [
      { label: 'Base do império', value: START_DEFINE.cityLimit },
      ...split(p, 'cityLimit'),
      ...techs,
    ]

    return [
      ...named,
      { label: 'Outros bônus', value: p.cityLimit - sum(named) },
    ]
  }

  const tradeLines = (p: HistoryPlayer): HistoryBreakdownLine[] => {
    const named: HistoryBreakdownLine[] = [
      { label: 'Base do império', value: TRADE_DEFINE.routesPerPlayer },
      ...split(p, 'tradeRoutes'),
      { label: 'Tecnologia Comércio', value: technology.getTradeRouteBonus(p) },
    ]
    const rated = [...named, rateLine('tradeRoutes', sum(named))]

    return [
      ...rated,
      {
        label: 'Arredondamento',
        value: useTrade().getRouteLimit(p) - sum(rated),
      },
    ]
  }

  const getBreakdown = (stat: HistoryHeaderStat): HistoryBreakdown | null => {
    const p = APP.player

    if (!p) return null

    const notes: string[] = []
    let lines: HistoryBreakdownLine[]
    let total: number
    let totalLabel = 'Total por rodada'

    switch (stat) {
      case 'food':
      case 'production':
      case 'science':
        lines = yieldLines(p, stat)
        total =
          stat === 'food'
            ? player.getFood(p)
            : stat === 'production'
              ? player.getProduction(p)
              : player.getScience(p)
        break
      case 'culture': {
        const sources = useCulture().getSources(p)

        lines = [
          { label: 'Cidades', value: sources.cities },
          { label: 'Construções (Teatro)', value: sources.buildings },
          // culture bonuses from the cultures themselves
          { label: 'Culturas', value: sources.cultures },
        ]
        total = useCulture().getIncome(p)
        break
      }
      case 'influence':
        lines = influenceLines(p)
        total = player.getInfluence(p)
        break
      case 'gold':
        lines = goldLines(p)
        total = useGold().getGoldIncome(p)
        notes.push(
          `Vitória econômica: ${Math.floor(useGold().getGold(p))} de ${VICTORY.goldGoal} de ouro guardado`
        )
        break
      case 'military':
        lines = militaryLines(p)
        total = player.getMilitaryCapacity(p)
        totalLabel = 'Capacidade total'
        notes.push(
          `Em uso: ${Math.ceil(player.getAllUnitsCount(p))} (em treinamento: ${useRecruit().getQueuedUnits(p).weight})`
        )
        break
      case 'city':
        lines = cityLines(p)
        total = p.cityLimit
        totalLabel = 'Limite'
        notes.push(`Cidades fundadas: ${player.getCityTerritories(p).length}`)
        break
      case 'trade':
        lines = tradeLines(p)
        total = useTrade().getRouteLimit(p)
        totalLabel = 'Limite'
        notes.push(
          `Rotas abertas por você: ${useTrade().getOpenedRoutes(p).length}`
        )
        break
    }

    return {
      title: TITLES[stat],
      // only what actually changes the number
      lines: lines.filter((l) => Math.abs(l.value) > 0.001),
      totalLabel,
      total,
      notes,
    }
  }

  return { getBreakdown }
}
