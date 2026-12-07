<template>
  <Modal>
    <div
      v-provider-close
      :esc="() => (APP.absolute.terrainInfo = false)"
      class="flex flex-col w-full md:w-auto max-h-screen md:max-h-3/4 bg-blur p-3 md:p-5 overflow-y-auto md:overflow-visible"
    >
      <div
        class="flex w-full text-white justify-between items-center mb-3 md:mb-5"
      >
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
      <div class="flex md:overflow-y-auto gap-2 flex-wrap w-full">
        <div
          class="flex flex-col gap-5 w-full md:w-80 md:overflow-y-auto text-white shadow-xl p-2 md:p-5"
        >
          <div class="flex flex-col w-full gap-2">
            <H2>Território</H2>
            <p class="text-lg" v-if="terrain.owner">
              Dominado por: <b>{{ terrain.owner }}</b>
            </p>
            <p>Produção: {{ shownResources.production }}</p>
            <p>Comida: {{ shownResources.food }}</p>
            <p v-if="terrain.river" class="text-sky-300" data-terrain="river">
              Rio: +{{ RIVER_FOOD_BONUS }} de comida
            </p>
            <p v-if="OPTIONS.debug">
              Posição: {{ terrain.x }} - {{ terrain.y }}
            </p>
          </div>
          <GameTerrainInfoWonder :terrain="terrain" />
          <GameTerrainInfoNatural :terrain="terrain" />
          <GameTerrainInfoMarvels v-if="terrain.marvel" :terrain="terrain" />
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
            <p v-if="cityReligion" data-city="religion">
              Religião: <b>{{ cityReligion }}</b>
            </p>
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
                (terrain.isColonizable ||
                  (terrain.type === 'water' &&
                    useNation().canColonizeWater(APP.player)))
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
          class="flex flex-col gap-2 w-full md:w-80 md:overflow-y-auto text-white shadow-xl p-2 md:p-5"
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
                data-city-upgrade="townHall"
                :disabled="
                  terrain.city.structure.townHall === 5 ||
                  !!cityLacks('townHall')
                "
                @click="APP.upgradeCity(APP.player)"
                :value="terrain.city.structure.townHall"
              >
                Prefeitura
              </ButtonValue>
              <Food
                ><span :class="cityLackClass('townHall', 'food')">{{
                  COST_DEFINE.CITY_UPGRADE_FOOD[terrain.city.structure.townHall]
                }}</span></Food
              >
              <Production
                ><span :class="cityLackClass('townHall', 'production')">{{
                  COST_DEFINE.CITY_UPGRADE_PRODUCTION[
                    terrain.city.structure.townHall
                  ]
                }}</span></Production
              >
            </div>
            <div
              :class="[
                terrain.city.structure.townHall <=
                  terrain.city.structure.wall ||
                terrain.city.structure.wall === 5 ||
                wallLocked ||
                underSiege
                  ? 'pointer-events-none opacity-50'
                  : '',
              ]"
              class="flex flex-wrap items-center gap-2 mt-5"
            >
              <ButtonValue
                data-city-upgrade="wall"
                :disabled="
                  terrain.city.structure.townHall <=
                    terrain.city.structure.wall ||
                  terrain.city.structure.wall === 5 ||
                  wallLocked ||
                  underSiege ||
                  !!cityLacks('wall')
                "
                @click="APP.upgradeWall(APP.player)"
                :value="terrain.city.structure.wall"
              >
                Muralha
              </ButtonValue>
              <Food
                ><span :class="cityLackClass('wall', 'food')">{{
                  COST_DEFINE.CITY_WALL_UPGRADE_FOOD[
                    terrain.city.structure.wall
                  ]
                }}</span></Food
              >
              <Production
                ><span :class="cityLackClass('wall', 'production')">{{
                  COST_DEFINE.CITY_WALL_UPGRADE_PRODUCTION[
                    terrain.city.structure.wall
                  ]
                }}</span></Production
              >
              <p v-if="wallLocked" class="w-full text-xs">
                Requer a tecnologia Alvenaria
              </p>
              <p
                v-if="underSiege"
                class="w-full text-xs"
                data-city="wall-siege"
              >
                A cidade está sob cerco: a muralha não pode ser melhorada até o
                fim da batalha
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
                data-city-upgrade="academy"
                :disabled="
                  terrain.city.structure.townHall <=
                    terrain.city.structure.militaryAcademy ||
                  terrain.city.structure.militaryAcademy === 5 ||
                  academyLocked ||
                  !!cityLacks('academy')
                "
                @click="APP.upgradeMilitarAcademy(APP.player)"
                :value="terrain.city.structure.militaryAcademy"
              >
                Militar
              </ButtonValue>
              <Food
                ><span :class="cityLackClass('academy', 'food')">{{
                  COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_FOOD[
                    terrain.city.structure.militaryAcademy
                  ]
                }}</span></Food
              >
              <Production
                ><span :class="cityLackClass('academy', 'production')">{{
                  COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_PRODUCTION[
                    terrain.city.structure.militaryAcademy
                  ]
                }}</span></Production
              >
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
              !terrain.marvel &&
              terrain.owner === APP.player?.name &&
              !terrain.structure &&
              !terrain.construction
            "
          >
            <p class="text-xs opacity-70" data-structure="upkeep">
              A obra leva algumas rodadas: quanto mais produção, mais rápido.
              Cada construção custa
              <Gold class="!inline-flex">{{
                GOLD_DEFINE.structureUpkeep
              }}</Gold>
              de ouro por rodada.
            </p>
            <div
              v-if="FARM_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="lockedBy('farm') ? 'opacity-50 pointer-events-none' : ''"
            >
              <IconFarm class="w-8 h-8" />
              <Button
                :disabled="!!lacks('farm')"
                @click="APP.setStructure(APP.player, 'farm', terrain)"
                >Fazenda</Button
              >
              <Food data-cost-food="farm"
                ><span :class="lackClass('farm', 'food')">{{
                  player.getStructureCost('farm', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="farm"
                ><span :class="lackClass('farm', 'production')">{{
                  player.getStructureCost('farm', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'farm'"
                title="Comprar com ouro"
                @click="buy('farm')"
                ><Gold>{{
                  gold.getStructureGoldCost('farm', APP.player)
                }}</Gold></Button
              >
              <span class="text-xs opacity-80" data-build-rounds="farm"
                >⏳ {{ buildRounds('farm') }}</span
              >
              <p v-if="lockedBy('farm')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('farm') }}
              </p>
              <p
                v-else-if="lacks('farm')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="farm"
              >
                Falta {{ lacksText('farm') }}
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
              <Button
                :disabled="!!lacks('lumber')"
                @click="APP.setStructure(APP.player, 'lumber', terrain)"
                >Madeireira</Button
              >
              <Food data-cost-food="lumber"
                ><span :class="lackClass('lumber', 'food')">{{
                  player.getStructureCost('lumber', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="lumber"
                ><span :class="lackClass('lumber', 'production')">{{
                  player.getStructureCost('lumber', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'lumber'"
                title="Comprar com ouro"
                @click="buy('lumber')"
                ><Gold>{{
                  gold.getStructureGoldCost('lumber', APP.player)
                }}</Gold></Button
              >
              <span class="text-xs opacity-80" data-build-rounds="lumber"
                >⏳ {{ buildRounds('lumber') }}</span
              >
              <p v-if="lockedBy('lumber')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('lumber') }}
              </p>
              <p
                v-else-if="lacks('lumber')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="lumber"
              >
                Falta {{ lacksText('lumber') }}
              </p>
            </div>
            <div
              v-if="THEATER_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('theater') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconTheater class="w-8 h-8" />
              <Button
                :disabled="!!lacks('theater')"
                @click="APP.setStructure(APP.player, 'theater', terrain)"
                >Teatro</Button
              >
              <Food data-cost-food="theater"
                ><span :class="lackClass('theater', 'food')">{{
                  player.getStructureCost('theater', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="theater"
                ><span :class="lackClass('theater', 'production')">{{
                  player.getStructureCost('theater', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'theater'"
                title="Comprar com ouro"
                @click="buy('theater')"
                ><Gold>{{
                  gold.getStructureGoldCost('theater', APP.player)
                }}</Gold></Button
              >
              <span class="text-xs opacity-80" data-build-rounds="theater"
                >⏳ {{ buildRounds('theater') }}</span
              >
              <p v-if="lockedBy('theater')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('theater') }}
              </p>
              <p
                v-else-if="lacks('theater')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="theater"
              >
                Falta {{ lacksText('theater') }}
              </p>
            </div>
            <div
              v-if="QUARRY_DEFINE.isBuildable.includes(terrain.type)"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('quarry') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconQuarry class="w-8 h-8" />
              <Button
                :disabled="!!lacks('quarry')"
                @click="APP.setStructure(APP.player, 'quarry', terrain)"
                >Pedreira</Button
              >
              <Food data-cost-food="quarry"
                ><span :class="lackClass('quarry', 'food')">{{
                  player.getStructureCost('quarry', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="quarry"
                ><span :class="lackClass('quarry', 'production')">{{
                  player.getStructureCost('quarry', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'quarry'"
                title="Comprar com ouro"
                @click="buy('quarry')"
                ><Gold>{{
                  gold.getStructureGoldCost('quarry', APP.player)
                }}</Gold></Button
              >
              <span class="text-xs opacity-80" data-build-rounds="quarry"
                >⏳ {{ buildRounds('quarry') }}</span
              >
              <p v-if="lockedBy('quarry')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('quarry') }}
              </p>
              <p
                v-else-if="lacks('quarry')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="quarry"
              >
                Falta {{ lacksText('quarry') }}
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
              <Button
                :disabled="!!lacks('fishery')"
                @click="APP.setStructure(APP.player, 'fishery', terrain)"
                >Pesqueiro</Button
              >
              <Food data-cost-food="fishery"
                ><span :class="lackClass('fishery', 'food')">{{
                  player.getStructureCost('fishery', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="fishery"
                ><span :class="lackClass('fishery', 'production')">{{
                  player.getStructureCost('fishery', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'fishery'"
                title="Comprar com ouro"
                @click="buy('fishery')"
                ><Gold>{{
                  gold.getStructureGoldCost('fishery', APP.player)
                }}</Gold></Button
              >
              <span class="text-xs opacity-80" data-build-rounds="fishery"
                >⏳ {{ buildRounds('fishery') }}</span
              >
              <p v-if="lockedBy('fishery')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('fishery') }}
              </p>
              <p
                v-else-if="lacks('fishery')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="fishery"
              >
                Falta {{ lacksText('fishery') }}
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
              <Button
                :disabled="!!lacks('academy')"
                @click="APP.setStructure(APP.player, 'academy', terrain)"
                >Academia</Button
              >
              <Food data-cost-food="academy"
                ><span :class="lackClass('academy', 'food')">{{
                  player.getStructureCost('academy', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="academy"
                ><span :class="lackClass('academy', 'production')">{{
                  player.getStructureCost('academy', APP.player).production
                }}</span></Production
              >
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
              <Science title="Ciência de todo o império"
                >+{{ ACADEMY_DEFINE.multipliers.science[0] * 100 }}%</Science
              >
              <span class="text-xs opacity-80" data-build-rounds="academy"
                >⏳ {{ buildRounds('academy') }}</span
              >
              <p v-if="lockedBy('academy')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('academy') }}
              </p>
              <p
                v-else-if="lacks('academy')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="academy"
              >
                Falta {{ lacksText('academy') }}
              </p>
            </div>
            <div
              v-if="ALTAR_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="altar"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="lockedBy('altar') ? 'opacity-50 pointer-events-none' : ''"
            >
              <IconAltar class="w-8 h-8" />
              <Button
                :disabled="!!lacks('altar')"
                @click="APP.setStructure(APP.player, 'altar', terrain)"
                >Altar</Button
              >
              <Food data-cost-food="altar"
                ><span :class="lackClass('altar', 'food')">{{
                  player.getStructureCost('altar', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="altar"
                ><span :class="lackClass('altar', 'production')">{{
                  player.getStructureCost('altar', APP.player).production
                }}</span></Production
              >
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
              <span class="text-xs opacity-80" data-build-rounds="altar"
                >⏳ {{ buildRounds('altar') }}</span
              >
              <p v-if="lockedBy('altar')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('altar') }}
              </p>
              <p
                v-else-if="lacks('altar')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="altar"
              >
                Falta {{ lacksText('altar') }}
              </p>
            </div>
            <div
              v-if="MARKET_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="market"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('market') ? 'opacity-50 pointer-events-none' : ''
              "
            >
              <IconMarket class="w-8 h-8" />
              <Button
                :disabled="!!lacks('market')"
                @click="APP.setStructure(APP.player, 'market', terrain)"
                >Mercado</Button
              >
              <Food data-cost-food="market"
                ><span :class="lackClass('market', 'food')">{{
                  player.getStructureCost('market', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="market"
                ><span :class="lackClass('market', 'production')">{{
                  player.getStructureCost('market', APP.player).production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'market'"
                title="Comprar com ouro"
                @click="buy('market')"
                ><Gold>{{
                  gold.getStructureGoldCost('market', APP.player)
                }}</Gold></Button
              >
              <Gold title="Ouro por rodada">+{{ MARKET_DEFINE.gold[0] }}</Gold>
              <span class="text-xs opacity-80" data-build-rounds="market"
                >⏳ {{ buildRounds('market') }}</span
              >
              <p v-if="lockedBy('market')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('market') }}
              </p>
              <p
                v-else-if="lacks('market')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="market"
              >
                Falta {{ lacksText('market') }}
              </p>
            </div>
            <div
              v-if="MILITARY_CENTER_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="military_center"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('military_center')
                  ? 'opacity-50 pointer-events-none'
                  : ''
              "
            >
              <IconMilitaryCenter class="w-8 h-8" />
              <Button
                :disabled="!!lacks('military_center')"
                @click="
                  APP.setStructure(APP.player, 'military_center', terrain)
                "
                >Centro Militar</Button
              >
              <Food data-cost-food="military_center"
                ><span :class="lackClass('military_center', 'food')">{{
                  player.getStructureCost('military_center', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="military_center"
                ><span :class="lackClass('military_center', 'production')">{{
                  player.getStructureCost('military_center', APP.player)
                    .production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'military_center'"
                title="Comprar com ouro"
                @click="buy('military_center')"
                ><Gold>{{
                  gold.getStructureGoldCost('military_center', APP.player)
                }}</Gold></Button
              >
              <Militar title="Capacidade militar"
                >+{{ MILITARY_CENTER_DEFINE.militaryCapacity[0] }}</Militar
              >
              <span
                class="text-xs opacity-80"
                data-build-rounds="military_center"
                >⏳ {{ buildRounds('military_center') }}</span
              >
              <p v-if="lockedBy('military_center')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('military_center') }}
              </p>
              <p
                v-else-if="lacks('military_center')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="military_center"
              >
                Falta {{ lacksText('military_center') }}
              </p>
            </div>
            <div
              v-if="MILITARY_ACADEMY_DEFINE.isBuildable.includes(terrain.type)"
              data-structure="military_academy"
              class="flex flex-wrap items-center gap-2 mt-5"
              :class="
                lockedBy('military_academy')
                  ? 'opacity-50 pointer-events-none'
                  : ''
              "
            >
              <IconMilitaryAcademy class="w-8 h-8" />
              <Button
                :disabled="!!lacks('military_academy')"
                @click="
                  APP.setStructure(APP.player, 'military_academy', terrain)
                "
                >Academia Militar</Button
              >
              <Food data-cost-food="military_academy"
                ><span :class="lackClass('military_academy', 'food')">{{
                  player.getStructureCost('military_academy', APP.player).food
                }}</span></Food
              >
              <Production data-cost-production="military_academy"
                ><span :class="lackClass('military_academy', 'production')">{{
                  player.getStructureCost('military_academy', APP.player)
                    .production
                }}</span></Production
              >
              <Button
                class="!py-1 !px-2"
                :data-buy="'military_academy'"
                title="Comprar com ouro"
                @click="buy('military_academy')"
                ><Gold>{{
                  gold.getStructureGoldCost('military_academy', APP.player)
                }}</Gold></Button
              >
              <Militar title="Capacidade militar"
                >+{{
                  Math.round(
                    MILITARY_ACADEMY_DEFINE.militaryCapacityMultiplier[0] * 100
                  )
                }}%</Militar
              >
              <span
                class="text-xs opacity-80"
                data-build-rounds="military_academy"
                >⏳ {{ buildRounds('military_academy') }}</span
              >
              <p v-if="lockedBy('military_academy')" class="w-full text-xs">
                Requer a tecnologia {{ lockedBy('military_academy') }}
              </p>
              <p
                v-else-if="lacks('military_academy')"
                class="w-full text-xs font-bold text-red-400"
                data-lacks="military_academy"
              >
                Falta {{ lacksText('military_academy') }}
              </p>
            </div>
          </div>
          <div
            v-else-if="
              terrain.construction && terrain.owner === APP.player?.name
            "
            class="flex flex-col gap-2 w-full mt-5 border-2 border-light-50 rounded-lg p-5"
            data-construction
          >
            <H2
              >Em construção:
              {{ construction.getConstructionName(terrain) }}</H2
            >
            <div class="w-full h-3 rounded-full bg-dark-800 overflow-hidden">
              <div
                class="h-full rounded-full bg-amber-400 transition-all"
                :style="{
                  width: `${Math.round(construction.getProgress(terrain) * 100)}%`,
                }"
              />
            </div>
            <p class="text-sm">
              {{
                construction.getRoundsLeft(terrain) === 1
                  ? 'Pronto na próxima rodada'
                  : `Faltam ${construction.getRoundsLeft(terrain)} rodadas`
              }}
              <span class="opacity-70">
                ({{ Math.round(terrain.construction.progress) }}/{{
                  terrain.construction.required
                }}
                de produção, +{{ construction.getRate(APP.player).toFixed(1) }}
                por rodada)
              </span>
            </p>
            <div class="flex items-center gap-2">
              <Button
                data-rush-construction
                :disabled="
                  gold.getGold(APP.player) <
                  gold.getConstructionRushCost(terrain)
                "
                @click="rushConstruction"
                >Adiantar</Button
              >
              <Gold>{{ gold.getConstructionRushCost(terrain) }}</Gold>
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
              v-if="terrain.structure === 'theater'"
              :terrain="terrain"
              :define="THEATER_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'quarry'"
              :terrain="terrain"
              :define="QUARRY_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'fishery'"
              :terrain="terrain"
              :define="FISHERY_DEFINE"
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
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'market'"
              :terrain="terrain"
              :define="MARKET_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'military_center'"
              :terrain="terrain"
              :define="MILITARY_CENTER_DEFINE"
            />
            <GameTerrainInfoStructureItem
              v-if="terrain.structure === 'military_academy'"
              :terrain="terrain"
              :define="MILITARY_ACADEMY_DEFINE"
            />
          </div>
          <GameTerrainInfoMarvels v-if="!terrain.marvel" :terrain="terrain" />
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
  import QUARRY_DEFINE from '../../../defines/buildings/quarry.json'
  import THEATER_DEFINE from '../../../defines/buildings/theater.json'
  import FISHERY_DEFINE from '../../../defines/buildings/fishery.json'
  import ACADEMY_DEFINE from '../../../defines/buildings/academy.json'
  import ALTAR_DEFINE from '../../../defines/buildings/altar.json'
  import MARKET_DEFINE from '../../../defines/buildings/market.json'
  import MILITARY_CENTER_DEFINE from '../../../defines/buildings/military_center.json'
  import MILITARY_ACADEMY_DEFINE from '../../../defines/buildings/military_academy.json'
  import { useDefines } from '../../../use/defines'
  import { useTechnology } from '../../../use/technology'
  import { GOLD_DEFINE, useGold } from '../../../use/gold'
  import { useToast } from 'vue-toastification'
  import { HistoryTerrainStructure } from '../../../types/map'
  import { useConstruction } from '../../../use/construction'
  import { RIVER_FOOD_BONUS } from '../../../use/rivers'
  import { useReligion } from '../../../use/religion'
  import { useNation } from '../../../use/nation'
  import { useBattleStore } from '../../../store/battle'

  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()

  const player = usePlayer()
  const name = useName()
  const defines = useDefines()

  const terrain = computed(() => APP.terrain[APP.actives.terrain])

  const gold = useGold()
  // what the hex yields for the human (Boreal: snow gives food and production)
  const shownResources = computed(() =>
    useNation().getTerrainResources(APP.player, terrain.value)
  )
  /** Buys a building with gold (its technology must be researched). */
  const buy = (type: HistoryTerrainStructure) => {
    if (APP.buyStructure(APP.player, type, terrain.value))
      useToast().success('Construção comprada com ouro!')
  }

  // buildings take rounds; production speeds them up
  const construction = useConstruction()
  const buildRounds = (type: HistoryTerrainStructure) => {
    const rounds = construction.getBuildRounds(type, APP.player)

    return rounds === 1 ? '1 rodada' : `${rounds} rodadas`
  }
  /** Food and production the human still lacks to build `type` (undefined when it has enough). */
  const lacks = (type: HistoryTerrainStructure) => {
    const cost = player.getStructureCost(type, APP.player)
    const food = Math.max(0, cost.food - (APP.player?.resources.food ?? 0))
    const production = Math.max(
      0,
      cost.production - (APP.player?.resources.production ?? 0)
    )

    return food > 0 || production > 0 ? { food, production } : undefined
  }

  /** The cost in red when the human cannot pay that resource. */
  const lackClass = (
    type: HistoryTerrainStructure,
    resource: 'food' | 'production'
  ) => (lacks(type)?.[resource] ? 'text-red-400 font-bold' : '')

  const lacksText = (type: HistoryTerrainStructure) => {
    const missing = lacks(type)

    if (!missing) return ''

    return [
      missing.food > 0 ? `${Math.ceil(missing.food)} de comida` : '',
      missing.production > 0
        ? `${Math.ceil(missing.production)} de produção`
        : '',
    ]
      .filter(Boolean)
      .join(' e ')
  }

  /**
   * Food and production the human still lacks for the next level of a city
   * upgrade (Prefeitura, Muralha, Militar); undefined when it can pay.
   */
  const cityLacks = (kind: 'townHall' | 'wall' | 'academy') => {
    const city = terrain.value.city
    const me = APP.player

    if (!city || !me) return undefined

    const [foods, productions, level] =
      kind === 'townHall'
        ? [
            COST_DEFINE.CITY_UPGRADE_FOOD,
            COST_DEFINE.CITY_UPGRADE_PRODUCTION,
            city.structure.townHall,
          ]
        : kind === 'wall'
          ? [
              COST_DEFINE.CITY_WALL_UPGRADE_FOOD,
              COST_DEFINE.CITY_WALL_UPGRADE_PRODUCTION,
              city.structure.wall,
            ]
          : [
              COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_FOOD,
              COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_PRODUCTION,
              city.structure.militaryAcademy,
            ]
    const food = Math.max(0, (foods[level] ?? 0) - me.resources.food)
    const production = Math.max(
      0,
      (productions[level] ?? 0) - me.resources.production
    )

    return food > 0 || production > 0 ? { food, production } : undefined
  }

  /** The cost in red when the human cannot pay that resource. */
  const cityLackClass = (
    kind: 'townHall' | 'wall' | 'academy',
    resource: 'food' | 'production'
  ) => (cityLacks(kind)?.[resource] ? 'text-red-400 font-bold' : '')

  /** The religion the city on this hex follows, if any. */
  const cityReligion = computed(
    () => useReligion().getReligion(terrain.value.city?.religion)?.name
  )

  /** Finishes the construction on this hex now, for gold. */
  const rushConstruction = () => {
    if (!gold.rushConstruction(APP.player, terrain.value))
      useToast().error('Ouro insuficiente!')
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

  /** The military academy reached the highest level allowed without Militarismo. */
  const academyLocked = computed(
    () =>
      !!terrain.value.city &&
      terrain.value.city.structure.militaryAcademy >=
        technology.getAcademyLimit(APP.player) &&
      terrain.value.city.structure.militaryAcademy < 5
  )

  // a city under siege cannot raise its wall until the battle ends
  const underSiege = computed(() =>
    useBattleStore().isUnderSiege(terrain.value)
  )

  /** No wall without Alvenaria. */
  const wallLocked = computed(
    () =>
      !!terrain.value.city &&
      terrain.value.city.structure.wall >=
        technology.getWallLimit(APP.player) &&
      terrain.value.city.structure.wall < 5
  )
</script>
