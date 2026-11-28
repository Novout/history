<template>
  <div v-if="terrain.city" class="flex flex-col gap-2 w-full">
    <H2>Rota comercial</H2>

    <template v-if="route">
      <p>
        <b>{{ cityName(route.from) }}</b> ({{ route.fromOwner }}) →
        <b>{{ cityName(route.to) }}</b> ({{ route.toOwner }})
      </p>
      <p class="text-sm">
        {{ route.fromOwner }}: <Food>+{{ TRADE_DEFINE.origin.food }}</Food>
        <Production>+{{ TRADE_DEFINE.origin.production }}</Production>
        <Gold>+{{ TRADE_DEFINE.origin.gold }}</Gold>
      </p>
      <p class="text-sm">
        {{ route.toOwner }}: <Food>+{{ TRADE_DEFINE.destination.food }}</Food>
        <Production>+{{ TRADE_DEFINE.destination.production }}</Production>
        <Gold>+{{ TRADE_DEFINE.destination.gold }}</Gold>
      </p>
      <Button v-if="isMine" @click="cancel">Cancelar rota</Button>
    </template>

    <template v-else-if="terrain.owner === APP.player?.name">
      <p v-if="!tradeUnlocked" class="text-sm opacity-80">
        Pesquise a tecnologia {{ tradeTechnology }} para abrir rotas comerciais.
      </p>
      <p v-else-if="isFull" class="text-sm opacity-80">
        Limite de rotas atingido ({{ opened }}/{{ limit }}). Cancele uma rota
        para abrir outra.
      </p>
      <p v-else-if="partners.length === 0" class="text-sm opacity-80">
        Nenhuma cidade disponível. É preciso conhecer outro império que não
        esteja em guerra com você, com uma cidade sem rota.
      </p>
      <template v-else>
        <select
          v-model="target"
          class="text-lg bg-blur border-none rounded p-1 text-white"
        >
          <option v-for="t in partners" :key="t.id" :value="t.id">
            {{ t.city?.name }} - {{ t.owner }}
          </option>
        </select>
        <p class="text-sm">
          Você recebe <Food>+{{ TRADE_DEFINE.origin.food }}</Food>
          <Production>+{{ TRADE_DEFINE.origin.production }}</Production>
          <Gold>+{{ TRADE_DEFINE.origin.gold }}</Gold> por rodada; o outro
          império recebe
          <Food>+{{ TRADE_DEFINE.destination.food }}</Food>
          <Production>+{{ TRADE_DEFINE.destination.production }}</Production>
          <Gold>+{{ TRADE_DEFINE.destination.gold }}</Gold
          >.
        </p>
        <Button @click="create">Criar rota</Button>
      </template>
      <p class="text-xs opacity-70">
        Rotas abertas: {{ opened }}/{{ limit }}. Cada cidade tem uma rota. A
        rota é cancelada em caso de guerra.
      </p>
    </template>

    <p v-else class="text-sm opacity-80">Sem rota comercial.</p>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useToast } from 'vue-toastification'
  import { useApplicationStore } from '../../../store/application'
  import { useTrade } from '../../../use/trade'
  import { useTechnology } from '../../../use/technology'
  import TRADE_DEFINE from '../../../defines/trade.json'
  import { HistoryTerrain } from '../../../types/map'

  const props = defineProps<{
    terrain: HistoryTerrain
  }>()

  const APP = useApplicationStore()
  const trade = useTrade()
  const toast = useToast()

  const route = computed(() => trade.getCityRoute(props.terrain.id))
  const partners = computed(() => trade.getPartnerCities(APP.player))
  const opened = computed(() => trade.getOpenedRoutes(APP.player).length)
  const limit = computed(() => trade.getRouteLimit(APP.player))
  const isFull = computed(() => opened.value >= limit.value)

  const technology = useTechnology()
  const tradeUnlocked = computed(() =>
    technology.isUnlocked(APP.player, { kind: 'feature', id: 'tradeRoutes' })
  )
  const tradeTechnology = technology.getRequiredTechnology({
    kind: 'feature',
    id: 'tradeRoutes',
  })?.name
  const isMine = computed(
    () =>
      !!route.value &&
      [route.value.fromOwner, route.value.toOwner].includes(
        APP.player?.name ?? ''
      )
  )

  const target = ref<number | undefined>(partners.value[0]?.id)

  watch(partners, (list) => {
    if (!list.some((t) => t.id === target.value)) target.value = list[0]?.id
  })

  const cityName = (id: number) => APP.terrain[id]?.city?.name ?? `${id}`

  const create = () => {
    if (target.value === undefined) return

    const destination = APP.terrain[target.value]

    if (trade.createRoute(APP.player, props.terrain, destination))
      toast.success(
        `Rota comercial aberta com ${destination.city?.name} (${destination.owner})!`
      )
  }

  const cancel = () => {
    if (route.value) trade.cancelRoute(route.value, 'cancelada por você')
  }
</script>
