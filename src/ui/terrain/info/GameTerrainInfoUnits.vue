<template>
  <div class="flex flex-col w-full gap-2">
    <div class="mt-2" />
    <H2 v-if="terrain.units"
      >Tropas <span class="border-b">{{ terrain.units?.squad }}</span></H2
    >
    <p v-if="terrain.units">
      Controlado por: <b>{{ terrain.units?.owner }}</b>
    </p>
    <div>
      <div v-if="terrain.units?.squad" class="">
        <div class="flex gap-2 items-center">
          <IconUnitSpear class="w-5 h-5" />
          <p class="text-lg">Lanceiro</p>
          <p>{{ terrain.units.spearman.count }}</p>
        </div>
        <div class="flex gap-2 items-center">
          <IconUnitArcher class="w-5 h-5" />
          <p class="text-lg">Arqueiro</p>
          <p>{{ terrain.units.archer.count }}</p>
        </div>
        <div class="flex gap-2 items-center">
          <IconUnitCatapult class="w-5 h-5" />
          <p class="text-lg">Catapulta</p>
          <p>{{ terrain.units.catapult.count }}</p>
        </div>
        <div class="flex gap-2 items-center">
          <IconUnitDragon class="w-5 h-5" />
          <p class="text-lg">Dragão</p>
          <p>{{ terrain.units.dragon.count }}</p>
        </div>
      </div>
    </div>
    <div
      v-if="terrain.city && terrain.owner === APP.player?.name"
      class="flex flex-col gap-5 w-auto border border-dark-100 shadow-lg p-5 rounded-lg bg-dark-800"
    >
      <H2 class="mb-2">Criar Tropas</H2>
      <div v-if="order" class="flex flex-col gap-2">
        <H3>Recrutando</H3>
        <GameRecruitProgress :order="order" />
        <p class="text-xs opacity-70" data-recruit="production">
          Por rodada, a cidade põe {{ cityProduction }} de produção no
          recrutamento, mais {{ empireBonus }} do império. Só é possível
          recrutar de novo quando as tropas ficarem prontas.
        </p>
        <div
          v-if="order.owner === APP.player?.name"
          class="flex flex-wrap items-center gap-2"
          data-recruit="rush"
        >
          <Button
            :class="canRush ? '' : 'pointer-events-none opacity-50'"
            @click="onRush"
            >Adiantar</Button
          >
          <Gold>{{ rushCost }}</Gold>
          <p class="w-full text-xs opacity-70">
            Paga em ouro a produção que falta: as tropas ficam prontas agora.
          </p>
        </div>
      </div>
      <template v-else>
        <div
          v-if="!terrain.units?.squad"
          class="flex gap-2 w-full items-center"
        >
          <input
            v-model="name"
            type="text"
            class="bg-blur h-8 w-40 text-white text-lg border-none"
          />
          <Button
            @click="APP.createSquad(APP.player, terrain, name)"
            class="flex-1"
            >Criar</Button
          >
        </div>
        <div v-if="terrain.units?.squad">
          <div class="flex gap-2 items-center">
            <IconUnitSpear class="w-7 h-7" />
            <input
              :min="0"
              class="bg-transparent border-transparent w-10 text-white text-xl"
              v-model="recruit.spearman"
              type="number"
            />
          </div>
          <div
            class="flex gap-2 items-center"
            :class="unitLockedBy('archer') ? 'opacity-50' : ''"
          >
            <IconUnitArcher class="w-7 h-7" />
            <input
              :min="0"
              :disabled="!!unitLockedBy('archer')"
              class="bg-transparent border-transparent w-10 text-white text-xl"
              v-model="recruit.archer"
              type="number"
            />
            <p v-if="unitLockedBy('archer')" class="text-xs">
              Requer {{ unitLockedBy('archer') }}
            </p>
          </div>
          <div
            class="flex gap-2 items-center"
            :class="unitLockedBy('catapult') ? 'opacity-50' : ''"
          >
            <IconUnitCatapult class="w-7 h-7" />
            <input
              :min="0"
              :disabled="!!unitLockedBy('catapult')"
              class="bg-transparent border-transparent w-10 text-white text-xl"
              v-model="recruit.catapult"
              type="number"
            />
            <p v-if="unitLockedBy('catapult')" class="text-xs">
              Requer {{ unitLockedBy('catapult') }}
            </p>
          </div>
          <div
            class="flex gap-2 items-center"
            :class="unitLockedBy('dragon') ? 'opacity-50' : ''"
          >
            <IconUnitDragon class="w-7 h-7" />
            <input
              :min="0"
              :disabled="!!unitLockedBy('dragon')"
              class="bg-transparent border-transparent w-10 text-white text-xl"
              v-model="recruit.dragon"
              type="number"
            />
            <p v-if="unitLockedBy('dragon')" class="text-xs">
              Requer {{ unitLockedBy('dragon') }}
            </p>
          </div>
        </div>
        <p>
          Custo Base:
          <Resources
            :resources="{
              food: player.getUnitsCostInBaseResources(recruit, 'food'),
              production: player.getUnitsCostInBaseResources(
                recruit,
                'production'
              ),
              science: player.getUnitsCostInBaseResources(recruit, 'science'),
              influence: player.getUnitsCostInBaseResources(
                recruit,
                'influence'
              ),
            }"
          />
        </p>
        <p>
          Manutenção:
          <Resources
            :resources="{
              food: player.getUnitsMaintenanceInBaseResources(recruit, 'food'),
              production: player.getUnitsMaintenanceInBaseResources(
                recruit,
                'production'
              ),
              science: player.getUnitsMaintenanceInBaseResources(
                recruit,
                'science'
              ),
              influence: player.getUnitsMaintenanceInBaseResources(
                recruit,
                'influence'
              ),
            }"
          />
        </p>
        <p v-if="totalRecruit > 0">
          Tempo: <b>{{ recruitRounds }}</b>
          {{ recruitRounds === 1 ? 'rodada' : 'rodadas' }}
          <span class="text-sm opacity-70" data-recruit="production"
            >({{ cityProduction }} da cidade + {{ planningBonus }} do império
            por rodada)</span
          >
        </p>
        <template v-if="terrain.units?.squad">
          <Button
            data-recruit="button"
            :disabled="!!recruitBlocker"
            @click="onRecruit"
            >Recrutar</Button
          >
          <p
            v-if="recruitBlocker && totalRecruit > 0"
            class="text-xs font-bold text-red-400"
            data-recruit="blocker"
          >
            {{ recruitBlocker }}
          </p>
        </template>
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { HistoryTerrain } from '../../../types/map'
  import { useApplicationStore } from '../../../store/application'
  import { ref, reactive, computed } from 'vue'
  import { useDefines } from '../../../use/defines'
  import { usePlayer } from '../../../use/player'
  import { useRecruit } from '../../../use/recruit'
  import { useUnits } from '../../../use/units'
  import { useTechnology } from '../../../use/technology'
  import { HistoryUnitType } from '../../../types/units'
  import { useGold } from '../../../use/gold'
  import { useToast } from 'vue-toastification'

  const APP = useApplicationStore()

  const defines = useDefines()
  const player = usePlayer()

  const name = ref(defines.getRandomSquadName())

  const recruit = reactive({
    spearman: 0,
    archer: 0,
    catapult: 0,
    dragon: 0,
  } as Record<HistoryUnitType, number>)

  const props = defineProps<{
    terrain: HistoryTerrain
  }>()

  const recruitQueue = useRecruit()
  const technology = useTechnology()

  /** Name of the technology a unit still needs, or '' when unlocked. */
  const unitLockedBy = (id: HistoryUnitType) =>
    technology.isUnlocked(APP.player, { kind: 'unit', id })
      ? ''
      : (technology.getRequiredTechnology({ kind: 'unit', id })?.name ?? '')

  const order = computed(() => recruitQueue.getCityOrder(props.terrain.id))
  const cityProduction = computed(() =>
    Number(recruitQueue.getCityProduction(props.terrain).toFixed(1))
  )
  // the empire's share: now, and for an order not placed yet (one more order
  // to split it with)
  const round1 = (n: number) => Number(n.toFixed(1))
  const empireBonus = computed(() =>
    round1(
      recruitQueue.getRecruitProduction(props.terrain) -
        recruitQueue.getCityProduction(props.terrain)
    )
  )
  const planningBonus = computed(() =>
    round1(
      recruitQueue.getRecruitProduction(props.terrain, { planning: true }) -
        recruitQueue.getCityProduction(props.terrain)
    )
  )
  const totalRecruit = computed(() => player.getUnitsCountInRecord(recruit))
  const recruitRounds = computed(() =>
    recruitQueue.getRecruitRounds(props.terrain, recruit)
  )

  const toast = useToast()
  const goldApi = useGold()
  const rushCost = computed(() =>
    order.value ? goldApi.getRushCost(order.value) : 0
  )
  const canRush = computed(() => goldApi.getGold(APP.player) >= rushCost.value)

  const onRush = () => {
    if (!order.value) return

    if (goldApi.rushOrder(APP.player, order.value))
      toast.success('Treinamento adiantado com ouro!')
    else if (!canRush.value) toast.error('Ouro insuficiente!')
    else toast.error('As tropas não podem chegar à cidade agora.')
  }

  /**
   * Why the human cannot recruit what is typed in now (the same rules as
   * `APP.recruitUnits`), or '' when it can: nothing chosen, a unit whose
   * technology is missing, the military capacity, or too few resources.
   */
  const recruitBlocker = computed(() => {
    const me = APP.player

    if (!me || totalRecruit.value <= 0) return 'Escolha as unidades'

    const types = ['spearman', 'archer', 'catapult', 'dragon'] as const
    const locked = types.find(
      (type) => recruit[type] > 0 && unitLockedBy(type) !== ''
    )

    if (locked) return `Requer ${unitLockedBy(locked)}`

    const queued = recruitQueue.getQueuedUnits(me).weight

    if (
      player.getAllUnitsCount(me) +
        queued +
        player.getUnitsWeightInRecord(recruit) >
      player.getMilitaryCapacity(me)
    )
      return 'Sem capacidade militar para tantas tropas'

    const cost = useUnits().getRecruitCost(recruit)
    const missing = (
      [
        ['food', 'comida'],
        ['production', 'produção'],
        ['science', 'ciência'],
        ['influence', 'influência'],
      ] as const
    )
      .filter(([key]) => me.resources[key] < cost[key])
      .map(
        ([key, label]) =>
          `${Math.ceil(cost[key] - me.resources[key])} de ${label}`
      )

    return missing.length > 0 ? `Falta ${missing.join(', ')}` : ''
  })

  const onRecruit = () => {
    if (!APP.recruitUnits(APP.player, props.terrain, recruit)) return

    recruit.spearman = 0
    recruit.archer = 0
    recruit.catapult = 0
    recruit.dragon = 0
  }
</script>
