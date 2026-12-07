import { acceptHMRUpdate, defineStore } from 'pinia'
import { HistoryPlayer } from '../types/player'
import { HistoryContainer } from '../types/sprite'
import { ApplicatonState } from '../types/stores'
import { useUtils } from '../use/utils'
import {
  HistoryTerrain,
  HistoryTerrainStructure,
  HistoryTerrainUnits,
} from '../types/map'
import { Color, Container, Graphics, Sprite, Text } from 'pixi.js'
import { usePlayer } from '../use/player'
import { useMap } from '../use/map'
import COST_DEFINE from '../defines/cost.json'
import CITY_DEFINE from '../defines/city.json'
import { useDefines } from '../use/defines'
import { useOptionsState } from './options'
import { useCycleState } from './cycle'
import { HistoryUnitType } from '../types/units'
import { useUnits } from '../use/units'
import { useToast } from 'vue-toastification'
import { nextTick } from 'vue'
import { useBattleStore } from './battle'
import { useBattle } from '../use/battle'
import { useDiplomacy } from '../use/diplomacy'
import { useNation } from '../use/nation'
import { useRecruit } from '../use/recruit'
import { MAX_ACADEMY_LEVEL, useTechnology } from '../use/technology'
import { useGold } from '../use/gold'
import { useConstruction } from '../use/construction'
import { useMarvels } from '../use/marvels'
import { useFragments } from '../use/fragments'
import { useReligion } from '../use/religion'
import { BARBARIAN_MARK } from '../use/colors'
import { useBarbarians } from '../use/barbarians'

/** Every building type, for the map badges (public/icons/structures). */
export const STRUCTURE_TYPES: HistoryTerrainStructure[] = [
  'farm',
  'lumber',
  'fishery',
  'academy',
  'altar',
  'market',
  'military_center',
  'military_academy',
  'quarry',
  'theater',
]

export const useApplicationStore = defineStore('application', {
  state: (): ApplicatonState => ({
    context: null,
    viewport: null,
    terrainContainer: null,
    terrain: [],
    wrapWidth: 0,
    player: null,
    IA: [],
    tradeRoutes: [],
    religions: [],
    recruitQueue: [],
    research: { affordable: [], notice: [] },
    explored: [],
    eventNotice: null,
    barbarians: [],
    actives: {
      terrain: -1,
      terrainClicked: false,
      battleClicked: 0,
      squad: -1,
      diplomacy: '',
    },
    absolute: {
      battleWindow: false,
      battleInfo: false,
      terrainInfo: false,
      diplomacy: false,
      religion: false,
      culture: false,
      victory: false,
      technologies: false,
    },
  }),
  actions: {
    setNewPlayer(player: HistoryPlayer) {
      // Boreal starts on snow: a free snow hex, or one turned into snow
      const start = useNation().getStartTerrain(player)
      const id = useUtils().getSpawnTerrainID(start)

      if (start && this.terrain[id].type !== start)
        useMap().setTerrainType(id, start)

      this.setTerrainOwner(player, id, true)

      if (player.isBarbarian) {
        this.setBarbarianPlayer(player, id)

        return
      }

      if (player.isIA) this.IA.push(player)
      else this.player = player

      this.createCity(player, id, true)

      this.setStartTerritories(player, id)
    },
    /**
     * A nation that starts with extra land (`startTerritories`, Imperial)
     * owns the closest free hexes around its capital from the first round:
     * ring by ring, land only, never a hex with a city, a squad or an owner.
     */
    setStartTerritories(player: HistoryPlayer, capitalId: number) {
      let left = useNation().getBonus(player, 'startTerritories')

      if (left <= 0) return

      const utils = useUtils()
      const seen = new Set([capitalId])
      let ring = [this.terrain[capitalId]]

      while (left > 0 && ring.length > 0) {
        const next: HistoryTerrain[] = []

        for (const hex of ring)
          for (const near of utils.getNeighbourHexes(hex)) {
            if (seen.has(near.id)) continue

            seen.add(near.id)
            next.push(near)
          }

        // a random order inside a ring, so the land is not always a line
        next.sort(() => Math.random() - 0.5)

        for (const t of next) {
          if (left <= 0) break

          if (
            t.owner ||
            t.city ||
            t.units ||
            t.type === 'water' ||
            !t.isAttachable
          )
            continue

          // a fragment on it is part of the start, not a prize
          useFragments().clear(t)
          this.setTerrainOwner(player, t.id, true)
          left--
        }

        ring = next
      }
    },
    setBarbarianPlayer(player: HistoryPlayer, id: number) {
      this.barbarians.push(player)

      this.createCity(player, id, true)

      this.terrain[id].units = useDefines().getBarbarianUnits(player)

      this.setSquadSprite(this.terrain[id], player)
    },
    setTerrainOwner(
      player: HistoryPlayer,
      index: number,
      newPlayer: boolean = false
    ) {
      this.terrain[index].owner = player.name

      this.setTerrainColor(player, index, newPlayer)

      // annexing or taking a hex with a fragment pays its prize
      if (!newPlayer) useFragments().collect(player, this.terrain[index])
    },
    setTerrainColor(
      player: HistoryPlayer,
      index: number,
      newPlayer: boolean = false
    ) {
      const target = this.terrainContainer?.children[index] as HistoryContainer

      const tr = target.children.find((c) => c.type === 'territory')

      if (tr) target.removeChild(tr)

      const fog = target.children.find((c) => c.type === 'fog')

      if (!fog && (!newPlayer || !player.isIA)) {
        const terrain = useMap().hexOwner({
          id: index,
          x: 0,
          y: 0,
          color: new Color(player.color).toNumber(),
          barbarian: player.isBarbarian,
        })

        target?.addChild(terrain)
      }
    },
    resetTerrain(terrain: HistoryTerrain) {
      const target = this.terrainContainer?.children[
        terrain.id
      ] as HistoryContainer

      const tr = target.children.find((c) => c.type === 'territory')

      const city = target.children.find((c) => c.type === 'city')

      if (tr) target.removeChild(tr)
      if (city) target.removeChild(city)
      // the building went with its owner
      this.setStructureSprite(terrain.id, terrain)
    },
    annex(player: HistoryPlayer | null, terrain?: HistoryTerrain) {
      if (!player) return

      const target = terrain ? terrain.id : this.actives.terrain

      if (!this.terrain[target]?.isAttachable) return

      if (
        this.terrain[target].units &&
        this.terrain[target].units?.owner !== player.name
      )
        return

      if (!this.canAnnexThisRound(player)) {
        if (!player.isIA)
          useToast().error('Você já anexou um território nesta rodada!')

        return
      }

      const influenceValue = this.getAnnexCost(player)
      const foodValue = this.getAnnexFoodCost(player)

      if (
        !this.terrain[target].owner &&
        player.resources.influence >= influenceValue &&
        player.resources.food < foodValue
      ) {
        if (!player.isIA)
          useToast().error(
            'Você não tem comida suficiente para anexar este território!'
          )

        return
      }

      if (
        player.resources.influence >= influenceValue &&
        player.resources.food >= foodValue &&
        !this.terrain[target].owner
      ) {
        this.setTerrainOwner(player, target)
        useDiplomacy().onAnnex(player, this.terrain[target])

        player.resources.influence -= influenceValue
        player.resources.food -= foodValue
        const round = useCycleState().round
        player.annexesThisRound =
          player.lastAnnexRound === round
            ? (player.annexesThisRound ?? 1) + 1
            : 1
        player.lastAnnexRound = round
      }

      // Only the human closes their own info panel
      if (!player.isIA) this.absolute.terrainInfo = false
    },
    /**
     * Food to annex the next hex: `COLONIZE_ANNEX_FOOD` per territory owned
     * (plus the new one), with the nation annex discount.
     */
    getAnnexFoodCost(player: HistoryPlayer) {
      return Math.round(
        COST_DEFINE.COLONIZE_ANNEX_FOOD *
          (usePlayer().getTerritories(player).length + 1) *
          useNation().getBonus(player, 'annexCost')
      )
    },
    /** Each player annexes one hex per round, more with a nation bonus. */
    canAnnexThisRound(player: HistoryPlayer) {
      if (player.lastAnnexRound !== useCycleState().round) return true

      const limit = 1 + useNation().getBonus(player, 'annexPerRound')

      return (player.annexesThisRound ?? 1) < limit
    },
    getAnnexCost(player: HistoryPlayer) {
      return Math.round(
        COST_DEFINE.COLONIZE_ANNEX *
          (usePlayer().getTerritories(player).length + 1) *
          useNation().getBonus(player, 'annexCost')
      )
    },
    createCity(
      player: HistoryPlayer | null,
      index: number,
      newPlayer: boolean = false,
      cityName?: string
    ) {
      const terrain = this.terrain[index]

      // a capital may stand where its nation starts (Boreal: snow, which is
      // not colonizable otherwise)
      const startsHere =
        newPlayer && useNation().getStartTerrain(player) === terrain?.type

      // a nation of the sea (Marítima) founds cities on water; nobody else
      const onWater = terrain?.type === 'water'
      const waterCity = onWater && useNation().canColonizeWater(player)

      if (
        !player ||
        !terrain ||
        (onWater && !waterCity) ||
        // no city, capital included, ever stands on a mountain
        terrain.type === 'mountain' ||
        (!terrain.isColonizable && !startsHere && !waterCity) ||
        usePlayer().getCityTerritories(player).length >= player.cityLimit
      )
        return

      const food = COST_DEFINE.COLONIZE_FOOD
      const production = COST_DEFINE.COLONIZE_PRODUCTION

      if (
        (player.name === terrain.owner &&
          player.resources.food >= food &&
          player.resources.production >= production) ||
        newPlayer
      ) {
        if (!newPlayer) {
          player.resources.food -= food
          player.resources.production -= production
        }

        this.terrain[index].city = {
          name:
            cityName ||
            (newPlayer && !player.isIA
              ? useOptionsState().game.player.capital
              : useDefines().getRandomCityName()),
          // base yield of a new city: src/defines/city.json
          resources: {
            ...CITY_DEFINE.resources,
            multipliers: {
              influence: 1.0,
              food: 1.0,
              production: 1.0,
              science: 1.0,
            },
          },
          structure: {
            townHall: 1,
            wall: 0,
            militaryAcademy: 1,
          },
          // a new city follows its founder's religion
          religion: useReligion().getFounded(player)?.id,
        }

        // a city takes the hex: a fragment under it is lost without a prize
        useFragments().clear(this.terrain[index])

        // a city takes the hex: a building under way there is given up
        if (this.terrain[index].construction) {
          this.terrain[index].construction = undefined
          this.setStructureSprite(index, this.terrain[index])
        }

        const target = this.terrainContainer?.children[
          index
        ] as HistoryContainer

        const fog = target.children.find((c) => c.type === 'fog')

        if (!fog && (!newPlayer || !player.isIA)) {
          this.setCitySprite(index, this.terrain[index])
        }
      }
    },
    /**
     * The building on a hex: its badge where a city's castle would be (a
     * hex with a building never has a city). Redrawn only when it changed.
     */
    setStructureSprite(index: number, terrain: HistoryTerrain) {
      const target = this.terrainContainer?.children[index] as
        HistoryContainer | undefined

      if (!target) return

      const current = target.children.find(
        (c) => (c as HistoryContainer).type === 'structure'
      ) as (HistoryContainer & { structure?: string }) | undefined

      // a building under way shows its badge faded; a marvel (built or
      // under way) has its own badge and name
      const marvelId = terrain.construction?.marvel ?? terrain.marvel
      const shown = marvelId
        ? 'marvel'
        : (terrain.construction?.type ?? terrain.structure)
      const key = shown
        ? `${marvelId ?? shown}${terrain.construction ? ':building' : ''}`
        : undefined

      if (current?.structure === key) return

      if (current) {
        target.removeChild(current)
        current.destroy({ children: true })
      }

      if (!shown) return

      const badge = new Container() as HistoryContainer & {
        structure?: string
      }
      badge.type = 'structure'
      badge.structure = key
      badge.eventMode = 'none'
      badge.alpha = terrain.construction ? 0.45 : 1

      const icon = Sprite.from(
        marvelId ? `marvel_${marvelId}` : `structure_${shown}`
      )
      icon.anchor.set(0.5)
      icon.width = 58
      icon.height = 58
      icon.x = -32
      icon.y = -18

      badge.addChild(icon)

      const marvelName = useMarvels().getMarvel(marvelId)?.name

      if (marvelName) {
        const label = new Text({
          text: marvelName,
          style: {
            fontFamily: 'Arial',
            fontSize: 14,
            fontWeight: 'bold',
            fill: 0xddd6fe,
            align: 'center',
            dropShadow: { color: 0x000000, alpha: 0.8, blur: 2, distance: 1 },
          },
        })
        label.x = -32 - label.width / 2
        label.y = 14

        badge.addChild(label)
      }

      target.addChild(badge)
    },
    setCitySprite(index: number, terrain: HistoryTerrain) {
      const target = this.terrainContainer?.children[index] as HistoryContainer

      const city = target.children.find((c) => c.type === 'city')

      if (city) target.removeChild(city)

      if (!terrain.city) return

      const container = new Container() as HistoryContainer
      container.type = 'city'

      const owner = terrain.owner
        ? usePlayer().getPlayer(terrain.owner)
        : undefined

      const castleX = -32
      const castleY = -18
      // a barbarian tribe has a camp, not a castle: a tent on a dark badge
      // ringed in red, and its name in red
      const barbarian = !!owner && owner.isBarbarian
      const mark = new Color(BARBARIAN_MARK).toNumber()

      // Light badge keeps the owner-colored castle readable on any terrain
      const backdrop = new Graphics()
        .circle(castleX, castleY, 30)
        .fill(
          barbarian
            ? { color: 0x2b1a0e, alpha: 0.9 }
            : { color: 0xffffff, alpha: 0.8 }
        )
        .stroke(
          barbarian
            ? { width: 3, color: mark }
            : { width: 2, color: 0x000000, alpha: 0.4 }
        )

      const castle = Sprite.from(barbarian ? 'icon_camp' : 'icon_castle')
      castle.anchor.set(0.5)
      castle.width = 46
      castle.height = 46
      castle.x = castleX
      castle.y = castleY
      castle.tint = barbarian
        ? 0xf3d3b0
        : owner
          ? new Color(owner.color).toNumber()
          : 0xffffff

      const text = new Text({
        text: terrain.city.name,
        style: {
          fontFamily: 'Arial',
          fontSize: 20,
          fill: barbarian ? 0xff9a80 : 0xffffff,
          align: 'center',
          dropShadow: { color: 0x000000, alpha: 0.8, blur: 2, distance: 1 },
        },
      })
      text.x -= text.width / 2
      text.y += 10

      container.addChild(backdrop)
      container.addChild(castle)
      container.addChild(text)

      target.addChild(container)
    },
    upgradeCity(player: HistoryPlayer | null, terrain?: HistoryTerrain) {
      if (!player) return

      const target = terrain ? terrain.id : this.actives.terrain
      const city = this.terrain[target].city

      if (!city) return

      const food = COST_DEFINE.CITY_UPGRADE_FOOD[city.structure.townHall]
      const production =
        COST_DEFINE.CITY_UPGRADE_PRODUCTION[city.structure.townHall]

      if (
        player.resources.food >= food &&
        player.resources.production >= production
      ) {
        city.structure.townHall++
        this.terrain[target].structure = undefined

        player.resources.food -= food
        player.resources.production -= production
      }
    },
    /**
     * Raises a city's wall one level. Any wall needs Alvenaria.
     * Returns false if the wall did not go up.
     */
    upgradeWall(
      player: HistoryPlayer | null,
      terrain?: HistoryTerrain
    ): boolean {
      if (!player) return false

      const target = terrain ? terrain.id : this.actives.terrain
      const city = this.terrain[target].city

      if (!city) return false

      // a wall under siege cannot be raised: its pieces would get the new
      // level's HP and win back the damage already taken
      if (useBattleStore().isUnderSiege(this.terrain[target])) {
        if (!player.isIA)
          useToast().error(
            'A cidade está sob cerco: não é possível melhorar a muralha agora!'
          )

        return false
      }

      if (city.structure.wall >= useTechnology().getWallLimit(player)) {
        if (!player.isIA)
          useToast().error('Pesquise Alvenaria para construir muralhas!')

        return false
      }

      const food = COST_DEFINE.CITY_WALL_UPGRADE_FOOD[city.structure.wall]
      const production =
        COST_DEFINE.CITY_WALL_UPGRADE_PRODUCTION[city.structure.wall]

      if (
        player.resources.food < food ||
        player.resources.production < production
      )
        return false

      city.structure.wall++

      player.resources.food -= food
      player.resources.production -= production

      return true
    },
    /**
     * Raises a city's military academy one level. Above level 2 it needs
     * Militarismo, and 5 is the top. Returns false if it did not go up.
     */
    upgradeMilitarAcademy(
      player: HistoryPlayer | null,
      terrain?: HistoryTerrain
    ): boolean {
      if (!player) return false

      const target = terrain ? terrain.id : this.actives.terrain
      const city = this.terrain[target].city

      if (!city) return false

      if (
        city.structure.militaryAcademy >=
        useTechnology().getAcademyLimit(player)
      ) {
        if (!player.isIA && city.structure.militaryAcademy < MAX_ACADEMY_LEVEL)
          useToast().error(
            'Pesquise Militarismo para melhorar o Militar acima do nível 2!'
          )

        return false
      }

      const food =
        COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_FOOD[
          city.structure.militaryAcademy
        ]
      const production =
        COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_PRODUCTION[
          city.structure.militaryAcademy
        ]

      if (
        player.resources.food >= food &&
        player.resources.production >= production
      ) {
        city.structure.militaryAcademy++

        player.resources.food -= food
        player.resources.production -= production

        return true
      }

      return false
    },
    /**
     * Whether a building may go on a terrain, however it is paid: its
     * technology researched, the player's own annexed land, no city, a
     * terrain type it can be built on.
     */
    canPlaceStructure(
      player: HistoryPlayer | null,
      type: HistoryTerrainStructure,
      terrain: HistoryTerrain
    ): player is HistoryPlayer {
      if (!player) return false

      if (
        !useTechnology().isUnlocked(player, { kind: 'structure', id: type })
      ) {
        if (!player.isIA)
          useToast().error(
            'Pesquise a tecnologia necessária para construir isto!'
          )

        return false
      }

      // only on the player's own annexed land, outside cities and wonders,
      // and one construction at a time on a hex
      if (
        terrain.owner !== player.name ||
        terrain.city ||
        terrain.wonder ||
        terrain.marvel ||
        terrain.construction
      )
        return false

      return useDefines()
        .getStructureDefine(type)
        .isBuildable.includes(terrain.type)
    },
    setStructure(
      player: HistoryPlayer | null,
      type: HistoryTerrainStructure,
      terrain: HistoryTerrain
    ) {
      if (!this.canPlaceStructure(player, type, terrain)) return

      const { food, production } = usePlayer().getStructureCost(type, player)

      if (
        player.resources.food >= food &&
        player.resources.production >= production
      ) {
        // paid now, built over the next rounds (useConstruction)
        useConstruction().start(this.terrain[terrain.id], type, player)
        this.setStructureSprite(terrain.id, this.terrain[terrain.id])

        player.resources.food -= food
        player.resources.production -= production
      }
    },
    /**
     * Buys a building with gold instead of food and production; the same
     * rules apply (its technology researched first). Returns whether it was
     * built.
     */
    buyStructure(
      player: HistoryPlayer | null,
      type: HistoryTerrainStructure,
      terrain: HistoryTerrain
    ): boolean {
      if (!this.canPlaceStructure(player, type, terrain)) return false

      const gold = useGold()
      const cost = gold.getStructureGoldCost(type, player)

      if (gold.getGold(player) < cost) {
        if (!player.isIA) useToast().error('Ouro insuficiente!')

        return false
      }

      // gold buys the building finished
      this.terrain[terrain.id].structure = type
      this.setStructureSprite(terrain.id, this.terrain[terrain.id])
      player.gold = gold.getGold(player) - cost

      return true
    },
    async createSquad(
      player: HistoryPlayer | null,
      terrain: HistoryTerrain,
      name?: string
    ) {
      if (!player || name === '') return

      const units = useDefines().getUnits()

      units.owner = player.name
      units.squad = name || useDefines().getRandomSquadName()

      this.setSquad(terrain, units)

      if (player.isIA) return

      await nextTick

      const div = document.querySelector('#terrain-info-right')

      if (div) div.scrollTop = div.scrollHeight
    },
    setSquad(terrain: HistoryTerrain, squad: HistoryTerrainUnits) {
      this.terrain[terrain.id].units = squad

      this.setSquadSprite(terrain)
    },
    deleteSquad(terrain: HistoryTerrain, squad: HistoryTerrainUnits) {
      if (confirm('Você tem certeza que deseja deletar uma tropa inteira?')) {
        this.terrain[terrain.id].units = undefined
      }
    },
    /**
     * Pays for `units` and puts them in the city's recruit queue; the city's
     * production trains them over the next rounds (`useRecruit`). One order
     * per city. Returns false if the order is refused.
     */
    recruitUnits(
      player: HistoryPlayer | null,
      terrain: HistoryTerrain,
      units: Record<HistoryUnitType, number>
    ): boolean {
      if (!player) return false

      const recruit = useRecruit()
      const city = this.terrain[terrain.id]

      if (!city?.city || city.owner !== player.name) return false
      if (usePlayer().getUnitsCountInRecord(units) === 0) return false

      const locked = (
        ['spearman', 'archer', 'catapult', 'dragon'] as const
      ).some(
        (type) =>
          units[type] > 0 &&
          !useTechnology().isUnlocked(player, { kind: 'unit', id: type })
      )

      if (locked) {
        if (!player.isIA)
          useToast().error(
            'Pesquise a tecnologia necessária para recrutar estas tropas!'
          )

        return false
      }

      if (recruit.getCityOrder(city.id)) {
        if (!player.isIA)
          useToast().error('Esta cidade já está recrutando tropas!')

        return false
      }

      const { food, production, science, influence } =
        useUnits().getRecruitCost(units)

      // units still in training count against the military capacity too
      const count =
        usePlayer().getAllUnitsCount(player) +
        recruit.getQueuedUnits(player).weight

      // by weight, like the army and the queue: a catapult takes 3
      if (
        count + usePlayer().getUnitsWeightInRecord(units) >
        usePlayer().getMilitaryCapacity(player)
      ) {
        if (!player.isIA)
          useToast().error(
            'Você não pode recrutar mais do que a sua capacidade militar!'
          )

        return false
      }

      if (
        player.resources.food < food ||
        player.resources.production < production ||
        player.resources.science < science ||
        player.resources.influence < influence
      ) {
        if (!player.isIA)
          useToast().error(
            'Você não possui recursos suficientes para recrutar!'
          )

        return false
      }

      player.resources.food -= food
      player.resources.production -= production
      player.resources.influence -= influence
      player.resources.science -= science

      recruit.enqueue(player, city, units)

      return true
    },
    removeSquadFromTerrain(terrain: HistoryTerrain) {
      this.terrain[terrain.id].units = undefined

      this.removeSquadSprite(terrain)
    },
    /**
     * Moves a squad without checking the march rules. Used for conquests
     * after a battle or an attack on undefended land; players march with
     * `marchSquad`.
     */
    moveSquad(from: HistoryTerrain, to: HistoryTerrain) {
      const squad = from.units as HistoryTerrainUnits

      if (
        squad.inCombat ||
        !usePlayer().canEnter(
          usePlayer().getPlayer(squad.owner ?? '') || null,
          to
        )
      )
        return

      squad.wasMoved = true

      this.removeSquadFromTerrain(from)
      this.setSquad(to, squad)

      // a squad stepping on a fragment takes it
      useFragments().collect(
        usePlayer().getPlayer(squad.owner ?? '') || null,
        this.terrain[to.id]
      )
    },
    /**
     * A player's march: the squad raised in a city moves once per round to an
     * adjacent free hex. Returns false if the march breaks the rules.
     */
    marchSquad(
      player: HistoryPlayer | null,
      from: HistoryTerrain,
      to: HistoryTerrain
    ): boolean {
      if (!usePlayer().canMarch(player, from, to)) return false

      this.moveSquad(from, to)

      return true
    },
    async attack(from: HistoryTerrain, to: HistoryTerrain) {
      if (!from.units) return

      const attacker = usePlayer().getPlayer(
        from.units.owner as string
      ) as HistoryPlayer

      // squads cannot fight for hexes they cannot enter (water before Navegação)
      if (!attacker || !usePlayer().canEnter(attacker, to)) return

      // one battle at a time for a squad (or a city under siege)
      if (useBattleStore().isEngaged(to)) {
        if (!attacker.isIA) useToast().error('Esta tropa já está em batalha!')

        return
      }

      // a city with no squad is still defended by its wall (level 1 and up);
      // at level 0 it is undefended land
      const isEmptyCity =
        !to.units &&
        !!to.city &&
        to.city.structure.wall > 0 &&
        !!usePlayer().getPlayer(to.owner ?? '')

      if (!to.units && to.owner && !isEmptyCity) {
        if (attacker.players.allies.includes(to.owner)) return

        const owner = usePlayer().getPlayer(to.owner)

        if (owner && !this.declareWar(attacker, owner)) return

        const lostCity = to.city?.name
        // an undefended barbarian camp pays its prize too
        const wasCamp = useBarbarians().isCamp(to, owner)

        this.moveSquad(from, to)

        // an empire's undefended city is razed; a camp is settled below
        if (to.city && !wasCamp) to.city = undefined
        if (to.structure) to.structure = undefined
        to.construction = undefined

        this.setTerrainOwner(attacker, this.terrain[to.id].id, false)
        useDiplomacy().onLandTaken(attacker, owner ? owner.name : undefined)

        if (wasCamp) {
          // a city only within the winner's city limit, razed otherwise
          useBarbarians().settleCamp(attacker, this.terrain[to.id])
          useBarbarians().rewardCampTaken(attacker, this.terrain[to.id])
        }

        if (owner && owner === this.player)
          useToast().error(
            lostCity
              ? `${attacker.name} destruiu a cidade ${lostCity}!`
              : `${attacker.name} tomou um território seu!`
          )

        return
      }

      if (!to.units && !isEmptyCity) return

      const defender = usePlayer().getPlayer(
        (to.units ? to.units.owner : to.owner) as string
      ) as HistoryPlayer

      const squad = from.units as HistoryTerrainUnits

      if (attacker.players.allies.includes(defender.name)) {
        if (!attacker.isIA)
          useToast().error('Não é permitido atacar um aliado!')

        return
      }

      if (!this.declareWar(attacker, defender)) return

      squad.wasMoved = true
      squad.inCombat = true

      if (to.units) {
        to.units.wasMoved = true
        to.units.inCombat = true
      }

      useBattleStore().battles.push({
        terrainId: this.terrain[to.id].id,
        isActive: true,
        winner: undefined,
        attacker: from,
        defender: to,
        attackerOwner: attacker.name,
        defenderOwner: defender.name,
        round: {
          value: 1,
          attacker: useBattle().getUnitsCounter(from, 'attacker'),
          defender: useBattle().getUnitsCounter(to, 'defender'),
        },
      })

      if (defender === this.player) {
        useToast().warning(
          to.units
            ? `${attacker.name} atacou sua tropa no território ${to.id}!`
            : `${attacker.name} atacou as muralhas de ${to.city!.name}!`
        )

        return
      }

      // Only the human attacker gets the battle window
      if (attacker.isIA) return

      await nextTick

      this.absolute.terrainInfo = false
      this.actives.battleClicked = useBattleStore().battles.length - 1
      this.absolute.battleWindow = true

      useToast().info(`Guerra declarada contra ${defender.name}!`)
    },
    /**
     * Puts two players at war. The human player confirms it; the IA decides on
     * its own. Barbarians are always at war. Returns false if war was refused.
     */
    declareWar(attacker: HistoryPlayer, defender: HistoryPlayer): boolean {
      if (defender.isBarbarian || attacker.isBarbarian) return true
      if (attacker.players.enemies.includes(defender.name)) return true

      if (
        !attacker.isIA &&
        !confirm(`Deseja declarar guerra contra o jogador ${defender.name}?`)
      )
        return false

      useDiplomacy().declareWar(attacker, defender)

      if (defender === this.player)
        useToast().error(`${attacker.name} declarou guerra contra você!`)

      return true
    },
    setSquadSprite(tr: HistoryTerrain, player?: HistoryPlayer) {
      if (!tr.units) return

      const target = this.terrainContainer?.children[tr.id] as HistoryContainer

      this.removeSquadSprite(tr)

      const fog = target.children.find((c) => c.type === 'fog')

      if (fog) return

      player =
        player ||
        (usePlayer().getPlayer(tr.units.owner as string) as HistoryPlayer)

      const container = new Container() as HistoryContainer
      container.type = 'unit'
      // faded until the next round once the squad has used its move
      container.alpha = tr.units.wasMoved ? 0.5 : 1

      // a barbarian squad is a red box; an empire's is outlined in its colour
      const rect = player.isBarbarian
        ? new Graphics()
            .rect(0, 0, 80, 50)
            .fill({ color: 0x5a0f0f, alpha: 0.75 })
            .stroke({ width: 3, color: new Color(BARBARIAN_MARK).toNumber() })
        : new Graphics()
            .rect(0, 0, 80, 50)
            .stroke({ width: 2, color: new Color(player.color).toNumber() })
      rect.x = -25
      rect.y += 22

      const icon = Sprite.from('icon_unit')
      icon.x -= icon.width / 2
      icon.y += 30
      icon.height = 30
      icon.width = 30

      const text = new Text({
        text: usePlayer().getUnitsCountByWeightInTerrain(tr),
        style: {
          fontFamily: 'Arial',
          fontSize: 25,
          fill: 0xffffff,
          align: 'center',
        },
      }) as Text & Record<string, any>
      text.x -= text.width / 2 - 30
      text.y += 30
      text.type = 'city'

      container.addChild(rect)
      container.addChild(icon)
      container.addChild(text)

      target.addChild(container)
    },
    removeSquadSprite(tr: HistoryTerrain) {
      const target = this.terrainContainer?.children[tr.id] as HistoryContainer

      const unit = target.children.find((c) => c.type === 'unit')
      if (unit) target.removeChild(unit)
    },
  },
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useApplicationStore, import.meta.hot))
