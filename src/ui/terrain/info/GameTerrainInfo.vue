<template>
  <Modal>
    <div
      v-provider-close
      :esc="() => (APP.absolute.terrainInfo = false)"
      class="flex flex-col w-auto max-h-screen md:max-h-3/4 bg-blur p-5"
    >
      <div class="flex w-full text-white justify-between items-center mb-5">
        <div>
          <H1
            >Terreno {{ terrain.id }} -
            {{ name.getTerrainTypeName(terrain.type) }}</H1
          >
        </div>
        <Icon @click="APP.absolute.terrainInfo = false">
          <IconClose class="w-8 h-8 cursor-pointer" />
        </Icon>
      </div>
      <div class="flex overflow-y-auto gap-2 flex-wrap w-full">
        <div
          class="flex flex-col gap-5 w-80 overflow-y-auto text-white shadow-xl p-5"
        >
          <div class="flex flex-col w-full gap-2">
            <H2>Território</H2>
            <p class="text-lg" v-if="terrain.owner">
              Dominado por: <b>{{ terrain.owner }}</b>
            </p>
            <p>Produção: {{ terrain.resources.production }}</p>
            <p>Comida: {{ terrain.resources.food }}</p>
            <p v-if="OPTIONS.debug">
              Posição: {{ terrain.x }} - {{ terrain.y }}
            </p>
          </div>
          <GameTerrainInfoWonder :terrain="terrain" />
          <div v-if="terrain.city" class="flex flex-col w-full gap-2">
            <input
              class="bg-transparent p-1 text-white border-none text-xl font-bold hover:bg-blur"
              v-model="terrain.city.name"
              type="text"
            />
            <p>{{ terrain.city.structure.townHall }}</p>
            <p>
              Produção por Turno:
              {{ player.getTerritoryYield(owner, terrain, 'production') }}
            </p>
            <p>
              Comida por Turno:
              {{ player.getTerritoryYield(owner, terrain, 'food') }}
            </p>
            <p>Ciência por Turno: {{ terrain.city.resources.science * 2 }}</p>
            <p>
              Capacidade Militar:
              {{ player.getCityMilitaryCapacity(terrain) }}
            </p>
          </div>
          <GameTerrainInfoTrade :terrain="terrain" />
          <div class="flex flex-col gap-2 w-full">
            <H2>Ações</H2>
            <GameTerrainInfoActionContainer
              :class="[
                player.isAdjacentTerritory(APP.player, terrain) &&
                APP.canAnnexThisRound(APP.player!) &&
                APP.player!.resources.influence >=
                  APP.getAnnexCost(APP.player!) &&
                APP.player!.resources.food >= APP.getAnnexFoodCost(APP.player!)
                  ? ''
                  : 'pointer-events-none opacity-50',
              ]"
              v-if="!terrain.city && !terrain.owner && terrain.isAttachable"
            >
              <div class="flex gap-2 w-full">
                <Button @click="APP.annex(APP.player)">Anexar</Button>
                <Influence>{{ APP.getAnnexCost(APP.player!) }}</Influence>
                <Food>{{ APP.getAnnexFoodCost(APP.player!) }}</Food>
              </div>
              <p v-if="!APP.canAnnexThisRound(APP.player!)" class="text-sm">
                Você já anexou um território nesta rodada.
              </p>
            </GameTerrainInfoActionContainer>
            <GameTerrainInfoActionContainer
              :class="[
                APP.player!.resources.food >= COST_DEFINE.COLONIZE_FOOD &&
                APP.player!.resources.production >=
                  COST_DEFINE.COLONIZE_PRODUCTION
                  ? ''
                  : 'pointer-events-none opacity-50',
              ]"
              v-else-if="
                !terrain.city &&
                terrain.owner === APP.player?.name &&
                terrain.isColonizable
              "
            >
              <H3>Nova Cidade</H3>
              <div class="mt-5">
                <input
                  class="bg-blur border-none p-2 text-white text-lg w-full"
                  v-model="cityName"
                  type="text"
                />
              </div>
              <div class="flex gap-5 justify-between w-full">
                <Button
                  @click="
                    APP.createCity(
                      APP.player,
                      APP.actives.terrain,
                      false,
                      cityName
                    )
                  "
                  >Colonizar</Button
                >
                <Food>{{ COST_DEFINE.COLONIZE_FOOD }}</Food>
                <Production>{{ COST_DEFINE.COLONIZE_PRODUCTION }}</Production>
              </div>
            </GameTerrainInfoActionContainer>
            <GameTerrainInfoActionContainer
              v-if="
                player.canEnter(APP.player, terrain) &&
                player.getPossibleUnitsMove(APP.player, terrain).length > 0
              "
            >
              <H3>Mover Tropas</H3>
              <div
                class="flex items-center w-full justify-between p-2 gap-5"
                v-for="(tr, index) in player.getPossibleUnitsMove(
                  APP.player,
                  terrain
                )"
                :key="index"
              >
                <p class="text-xl truncate">{{ tr.units?.squad }}</p>
                <Button @click="APP.marchSquad(APP.player, tr, terrain)"
                  >Mover</Button
                >
              </div>
            </GameTerrainInfoActionContainer>
            <GameTerrainInfoActionContainer
              v-if="
                terrain.units?.owner !== APP.player?.name &&
                (terrain.units || terrain.owner) &&
                player.getPossibleUnitsAttack(APP.player, terrain).length > 0
              "
            >
              <H3>Atacar</H3>
              <div
                class="flex items-center w-full justify-between p-2 gap-5"
                v-for="(tr, index) in player.getPossibleUnitsAttack(
                  APP.player,
                  terrain
                )"
                :key="index"
              >
                <p class="text-xl truncate">{{ tr.units?.squad }}</p>
                <Button @click="APP.attack(tr, terrain)">Atacar</Button>
              </div>
            </GameTerrainInfoActionContainer>
          </div>
        </div>
        <div
          id="terrain-info-right"
          class="flex flex-col gap-2 w-80 overflow-y-auto text-white shadow-xl p-5"
        >
          <div
            class="flex flex-col gap-2 w-full"
            v-if="terrain.city && terrain.owner === APP.player?.name"
          >
            <H2>Construção</H2>
            <div
              :class="[
                terrain.city.structure.townHall === 5
                  ? 'pointer-events-none opacity-50'
                  : '',
              ]"
              class="flex items-center gap-2 mt-5"
            >
              <ButtonValue
                @click="APP.upgradeCity(APP.player)"
                :value="terrain.city.structure.townHall"
              >
                Prefeitura
              </ButtonValue>
              <Food>{{
                COST_DEFINE.CITY_UPGRADE_FOOD[terrain.city.structure.townHall]
              }}</Food>
              <Production>{{
                COST_DEFINE.CITY_UPGRADE_PRODUCTION[
                  terrain.city.structure.townHall
                ]
              }}</Production>
            </div>
            <div
              :class="[
                terrain.city.structure.townHall <=
                  terrain.city.structure.wall ||
                terrain.city.structure.wall === 5 ||
                wallLocked
                  ? 'pointer-events-none opacity-50'
                  : '',
              ]"
              class="flex flex-wrap items-center gap-2 mt-5"
            >
              <ButtonValue
                @click="APP.upgradeWall(APP.player)"
                :value="terrain.city.structure.wall"
              >
                Muralha
              </ButtonValue>
              <Food>{{
                COST_DEFINE.CITY_WALL_UPGRADE_FOOD[terrain.city.structure.wall]
              }}</Food>
              <Production>{{
                COST_DEFINE.CITY_WALL_UPGRADE_PRODUCTION[
                  terrain.city.structure.wall
                ]
              }}</Production>
              <p v-if="wallLocked" class="w-full text-xs">
                Requer a tecnologia Alvenaria para passar do nível 1
              </p>
            </div>
            <div
              data-city="academy"
              :class="[
                terrain.city.structure.townHall <=
                  terrain.city.structure.militaryAcademy ||
                terrain.city.structure.militaryAcademy === 5 ||
                academyLocked
                  ? 'pointer-events-none opacity-50'
                  : '',
              ]"
              class="flex flex-wrap items-center gap-2 mt-5"
            >
              <ButtonValue
                @click="APP.upgradeMilitarAcademy(APP.player)"
                :value="terrain.city.structure.militaryAcademy"
              >
                Militar
              </ButtonValue>
              <Food>{{
                COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_FOOD[
                  terrain.city.structure.militaryAcademy
                ]
              }}</Food>
              <Production>{{
                COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_PRODUCTION[
                  terrain.city.structure.militaryAcademy
                ]
              }}</Production>
              <p v-if="academyLocked" class="w-full text-xs">
                Requer a tecnologia Militarismo para passar do nível 2
              </p>
            </div>
          </div>
          <div
            class="flex flex-col gap-1 w-full"
            v-else-if="
              !terrain.city &&
              !terrain.wonder &&
              terrain.owner === APP.player?.name &&
              !terrain.structure
            "
          >
            <div
              v-if="FARM_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="lockedBy('farm') ? 'opacity-50 pointer-events-none' : ''"
            >
              <IconFarm class="w-8 h-8" />
              <Button @click="APP.setStructure(APP.player, 'farm', terrain)"
                >Fazenda</Button
              >
              <Food
                >{{ player.getStructureCost('farm', APP.player).food }}
              </Food>
              <Production>{{
                player.getStructureCost('farm', APP.player).production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'farm'"
                title="Comprar com ouro"
                @click="buy('farm')"
                ><Gold>{{
                  gold.getStructureGoldCost('farm', APP.player)
                }}</Gold></Button
              >
              <p v-if="lockedBy('farm')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('farm') }}
              </p>
            </div>
            <div
              v-if="LUMBER_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('lumber') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconLumber class="w-8 h-8" />
              <Button @click="APP.setStructure(APP.player, 'lumber', terrain)"
                >Madeireira</Button
              >
              <Food
                >{{ player.getStructureCost('lumber', APP.player).food }}
              </Food>
              <Production>{{
                player.getStructureCost('lumber', APP.player).production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'lumber'"
                title="Comprar com ouro"
                @click="buy('lumber')"
                ><Gold>{{
                  gold.getStructureGoldCost('lumber', APP.player)
                }}</Gold></Button
              >
              <p v-if="lockedBy('lumber')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('lumber') }}
              </p>
            </div>
            <div
              v-if="FISHERY_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('fishery') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconFishery class="w-8 h-8" />
              <Button @click="APP.setStructure(APP.player, 'fishery', terrain)"
                >Pesqueiro</Button
              >
              <Food
                >{{ player.getStructureCost('fishery', APP.player).food }}
              </Food>
              <Production>{{
                player.getStructureCost('fishery', APP.player).production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'fishery'"
                title="Comprar com ouro"
                @click="buy('fishery')"
                ><Gold>{{
                  gold.getStructureGoldCost('fishery', APP.player)
                }}</Gold></Button
              >
              <p v-if="lockedBy('fishery')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('fishery') }}
              </p>
            </div>
            <div
              v-if="ACADEMIC_CENTER_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('academic_center')
                  ? 'opacity-50 pointer-events-none'
                  : ''
              "
            >
              <IconAcademicCenter class="w-8 h-8" />
              <Button
                @click="
                  APP.setStructure(APP.player, 'academic_center', terrain)
                "
                >Centro Acadêmico</Button
              >
              <Food
                >{{
                  player.getStructureCost('academic_center', APP.player).food
                }}
              </Food>
              <Production>{{
                player.getStructureCost('academic_center', APP.player)
                  .production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'academic_center'"
                title="Comprar com ouro"
                @click="buy('academic_center')"
                ><Gold>{{
                  gold.getStructureGoldCost('academic_center', APP.player)
                }}</Gold></Button
              >
              <p v-if="lockedBy('academic_center')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('academic_center') }}
              </p>
            </div>
            <div
              v-if="ACADEMY_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="academy"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('academy') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconAcademy class="w-8 h-8" />
              <Button @click="APP.setStructure(APP.player, 'academy', terrain)"
                >Academia</Button
              >
              <Food
                >{{ player.getStructureCost('academy', APP.player).food }}
              </Food>
              <Production>{{
                player.getStructureCost('academy', APP.player).production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'academy'"
                title="Comprar com ouro"
                @click="buy('academy')"
                ><Gold>{{
                  gold.getStructureGoldCost('academy', APP.player)
                }}</Gold></Button
              >
              <Science>+{{ ACADEMY_DEFINE.resources.science[0] }}</Science>
              <p v-if="lockedBy('academy')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('academy') }}
              </p>
            </div>
            <div
              v-if="ALTAR_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="altar"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="lockedBy('altar') ? 'opacity-50 pointer-events-none' : ''"
            >
              <IconAltar class="w-8 h-8" />
              <Button @click="APP.setStructure(APP.player, 'altar', terrain)"
                >Altar</Button
              >
              <Food
                >{{ player.getStructureCost('altar', APP.player).food }}
              </Food>
              <Production>{{
                player.getStructureCost('altar', APP.player).production
              }}</Production>
              <Button
                class="!py-1 !px-2"
                :data-buy="'altar'"
                title="Comprar com ouro"
                @click="buy('altar')"
                ><Gold>{{
                  gold.getStructureGoldCost('altar', APP.player)
                }}</Gold></Button
              >
              <Influence>+{{ ALTAR_DEFINE.resources.influence[0] }}</Influence>
              <p v-if="lockedBy('altar')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('altar') }}
              </p>
            </div>
          </div>
          <div
            class="flex flex-col gap-1 w-full"
            v-else-if="
              !terrain.city &&
              terrain.owner === APP.player?.name &&
              terrain.structure
            "
          >
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'farm'"
              :terrain="terrain"
              :define="FARM_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'lumber'"
              :terrain="terrain"
              :define="LUMBER_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'fishery'"
              :terrain="terrain"
              :define="FISHERY_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'academic_center'"
              :terrain="terrain"
              :define="ACADEMIC_CENTER_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'academy'"
              :terrain="terrain"
              :define="ACADEMY_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'altar'"
              :terrain="terrain"
              :define="ALTAR_DEFINE"
            />
          </div>
          <GameTerrainInfoUnits
            v-if="
              APP.player?.name === terrain.owner ||
              terrain.units?.owner === APP.player?.name
            "
            :terrain="terrain"
          />
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { ref, computed } from 'vue'
  import { useApplicationStore } from '../../../store/application'
  import { useOptionsState } from '../../../store/options'
  import { usePlayer } from '../../../use/player'
  import { useName } from '../../../use/name'
  import COST_DEFINE from '../../../defines/cost.json'
  import FARM_DEFINE from '../../../defines/buildings/farm.json'
  import LUMBER_DEFINE from '../../../defines/buildings/lumber.json'
  import FISHERY_DEFINE from '../../../defines/buildings/fishery.json'
  import ACADEMIC_CENTER_DEFINE from '../../../defines/buildings/academic_center.json'
  import ACADEMY_DEFINE from '../../../defines/buildings/academy.json'
  import ALTAR_DEFINE from '../../../defines/buildings/altar.json'
  import { useDefines } from '../../../use/defines'
  import { useTechnology } from '../../../use/technology'
  import { useGold } from '../../../use/gold'
  import { useToast } from 'vue-toastification'
  import { HistoryTerrainStructure } from '../../../types/map'

  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()

  const player = usePlayer()
  const name = useName()
  const defines = useDefines()

  const terrain = computed(() => APP.terrain[APP.actives.terrain])

  const gold = useGold()
  /** Buys a building with gold (its technology must be researched). */
  const buy = (type: HistoryTerrainStructure) => {
    if (APP.buyStructure(APP.player, type, terrain.value))
      useToast().success('Construção comprada com ouro!')
  }
  // the city's owner, for its yields (technology bonuses)
  const owner = computed(() =>
    terrain.value.owner ? player.getPlayer(terrain.value.owner) || null : null
  )

  const cityName = ref(defines.getRandomCityName())

  const technology = useTechnology()

  /** Name of the technology a structure still needs, or '' when unlocked. */
  const lockedBy = (id: HistoryTerrainStructure) =>
    technology.isUnlocked(APP.player, { kind: 'structure', id })
      ? ''
      : (technology.getRequiredTechnology({ kind: 'structure', id })?.name ??
        '')

  /** The wall reached the highest level allowed without Alvenaria. */
  /** The military academy reached the highest level allowed without Militarismo. */
  const academyLocked = computed(
    () =>
      !!terrain.value.city &&
      terrain.value.city.structure.militaryAcademy >=
        technology.getAcademyLimit(APP.player) &&
      terrain.value.city.structure.militaryAcademy < 5
  )

  const wallLocked = computed(
    () =>
      !!terrain.value.city &&
      terrain.value.city.structure.wall >=
        technology.getWallLimit(APP.player) &&
      terrain.value.city.structure.wall < 5
  )
</script>
