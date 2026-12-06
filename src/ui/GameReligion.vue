<template>
  <Modal>
    <div
      v-if="me"
      v-provider-close
      :esc="close"
      data-window="religion"
      class="flex flex-col gap-4 md:gap-5 w-full md:w-180 max-h-screen md:max-h-4/5 overflow-y-auto bg-blur text-white p-4 md:p-8 md:rounded-lg box-border"
    >
      <div class="flex items-center justify-between">
        <H1>Religião</H1>
        <div @click="close">
          <IconClose class="w-8 h-8 text-white cursor-pointer" />
        </div>
      </div>

      <!-- founding -->
      <template v-if="!own">
        <p v-if="!knowsTheology" class="text-sm" data-religion="locked">
          Pesquise a tecnologia <b>Teologia</b> (depois de Unidade) para fundar
          uma religião e converter cidades.
        </p>
        <template v-else>
          <p class="text-sm opacity-80">
            Dê um nome à sua fé e escolha {{ RELIGION.beliefCount }} bônus. Suas
            cidades a seguem desde o início e você pode converter outras, até as
            aliadas e estrangeiras.
          </p>
          <input
            v-model="name"
            class="bg-blur border-none p-2 text-white text-lg w-full box-border"
            type="text"
            :maxlength="RELIGION.maxNameLength"
            placeholder="Nome da religião"
            data-religion="name"
          />
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div
              v-for="belief in beliefs"
              :key="belief.id"
              :data-belief="belief.id"
              class="box-border flex flex-col gap-1 p-3 rounded-lg border-2 border-solid cursor-pointer"
              :class="
                chosen.includes(belief.id)
                  ? 'border-white bg-white bg-opacity-10'
                  : 'border-gray-600'
              "
              @click="toggle(belief.id)"
            >
              <p class="font-bold">{{ belief.name }}</p>
              <p class="text-xs opacity-80">{{ belief.description }}</p>
              <p class="text-xs">{{ effects(belief) }}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <Button data-religion="found" :disabled="!!blocker" @click="found"
              >Fundar</Button
            >
            <Influence>{{ RELIGION.foundCost.influence }}</Influence>
            <p v-if="blocker" class="text-xs text-red-400">{{ blocker }}</p>
          </div>
        </template>
      </template>

      <!-- the player's religion and its conversions -->
      <template v-else>
        <div
          class="box-border flex flex-col gap-2 p-3 rounded-lg border-2 border-solid border-violet-300 border-opacity-60"
        >
          <p class="text-xl font-bold" data-religion="mine">{{ own.name }}</p>
          <p class="text-sm opacity-80">
            {{ followers.length }}
            {{ followers.length === 1 ? 'cidade segue' : 'cidades seguem' }}
            esta fé
          </p>
          <div v-for="belief in ownBeliefs" :key="belief.id" class="text-sm">
            <b>{{ belief.name }}</b> — {{ belief.description }}
            <span class="opacity-80">{{ effects(belief) }}</span>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <H3>Converter cidades</H3>
          <p class="text-xs opacity-70">
            Conversões nesta rodada: {{ left }} de {{ limit }}. Cidades inimigas
            e bárbaras não aceitam. Converter uma cidade estrangeira piora a
            opinião dela sobre você.
          </p>
          <p v-if="targets.length === 0" class="text-sm opacity-80">
            Nenhuma cidade à vista para converter.
          </p>
          <div
            v-for="target in targets"
            :key="target.id"
            :data-target="target.id"
            class="flex flex-wrap items-center gap-2 justify-between p-2 rounded-lg bg-black bg-opacity-20"
          >
            <div class="flex flex-col min-w-40">
              <p class="font-bold">{{ target.city!.name }}</p>
              <p class="text-xs opacity-80">
                {{ target.owner }} · {{ KIND_NAME[kind(target)] }} ·
                {{ faith(target) }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <Influence>{{ cost(target) }}</Influence>
              <Button
                class="!flex-none !py-1 !px-3"
                :data-convert="target.id"
                :disabled="!!convertBlocker(target)"
                :title="convertBlocker(target)"
                @click="convert(target)"
                >Converter</Button
              >
            </div>
          </div>
        </div>
      </template>

      <!-- every religion of the game -->
      <div v-if="religions.length > 0" class="flex flex-col gap-1">
        <H3>Religiões do mundo</H3>
        <div
          v-for="religion in religions"
          :key="religion.id"
          class="flex flex-wrap justify-between gap-2 text-sm"
        >
          <p>
            <b>{{ religion.name }}</b> · {{ religion.founder }}
          </p>
          <p class="opacity-80">
            {{ beliefNames(religion) }} · {{ count(religion) }}
            {{ count(religion) === 1 ? 'cidade' : 'cidades' }}
          </p>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useApplicationStore } from '../store/application'
  import { useCycleState } from '../store/cycle'
  import { HistoryTerrain } from '../types/map'
  import { HistoryBelief, HistoryReligion } from '../types/religion'
  import { useMap } from '../use/map'
  import { HistoryConversionKind, RELIGION, useReligion } from '../use/religion'

  const KIND_NAME: Record<HistoryConversionKind, string> = {
    own: 'sua',
    ally: 'aliada',
    foreign: 'estrangeira',
  }
  const RESOURCE_NAME: Record<string, string> = {
    food: 'comida',
    production: 'produção',
    science: 'ciência',
    influence: 'influência',
    gold: 'ouro',
    militaryCapacity: 'capacidade militar',
  }

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const religion = useReligion()

  const me = computed(() => APP.player)
  const own = computed(() => {
    void APP.religions.length

    return religion.getFounded(me.value)
  })
  const knowsTheology = computed(() => religion.hasTheology(me.value))
  const beliefs = religion.getBeliefs()
  const ownBeliefs = computed(() => religion.getBeliefsOf(own.value))
  const religions = computed(() => APP.religions)

  const name = ref('')
  const chosen = ref<string[]>([])

  const toggle = (id: string) => {
    chosen.value = chosen.value.includes(id)
      ? chosen.value.filter((b) => b !== id)
      : chosen.value.length < RELIGION.beliefCount
        ? [...chosen.value, id]
        : [...chosen.value.slice(1), id]
  }

  const blocker = computed(() =>
    religion.getFoundBlocker(me.value, name.value, chosen.value)
  )

  const found = () => {
    if (religion.found(me.value, name.value, chosen.value)) {
      name.value = ''
      chosen.value = []
    }
  }

  const effectText = (e: { resource: string; value: number }) =>
    `+${e.value} ${RESOURCE_NAME[e.resource] ?? e.resource}`

  /** What a belief gives the founder and the owner of a city that follows. */
  const effects = (belief: HistoryBelief) =>
    [
      belief.founder.length
        ? `Fundador, por cidade fiel: ${belief.founder.map(effectText).join(', ')}.`
        : '',
      belief.follower.length
        ? `Dono da cidade fiel: ${belief.follower.map(effectText).join(', ')}.`
        : '',
      belief.conversionCost
        ? `Conversões ${Math.round((1 - belief.conversionCost) * 100)}% mais baratas.`
        : '',
      belief.extraConversions
        ? `+${belief.extraConversions} conversão por rodada.`
        : '',
    ]
      .filter(Boolean)
      .join(' ')

  const beliefNames = (r: HistoryReligion) =>
    religion
      .getBeliefsOf(r)
      .map((b) => b.name)
      .join(' e ')

  const count = (r: HistoryReligion) => religion.getFollowers(r.id).length
  const followers = computed(() => religion.getFollowers(own.value?.id))

  // ------------------------------------------------------- conversion

  // what the human sees of the map: only those cities can be converted
  const visibility = computed(() => {
    void CYCLE.round
    void followers.value.length

    return useMap().getVisibility()
  })

  const targets = computed(() =>
    religion.getTargets(me.value, (t) => visibility.value[t.id] === 'visible')
  )

  const limit = computed(() => religion.getConversionLimit(me.value!))
  const left = computed(() => {
    void followers.value.length

    return religion.getConversionsLeft(me.value!)
  })

  const kind = (t: HistoryTerrain) => religion.getKind(me.value!, t)
  const cost = (t: HistoryTerrain) => religion.getConversionCost(me.value!, t)
  const faith = (t: HistoryTerrain) =>
    religion.getReligion(t.city?.religion)?.name ?? 'sem religião'
  const convertBlocker = (t: HistoryTerrain) => {
    void left.value

    return religion.getConversionBlocker(me.value, t)
  }
  const convert = (t: HistoryTerrain) => {
    religion.convert(me.value, t)
  }

  const close = () => {
    APP.absolute.religion = false
  }
</script>
