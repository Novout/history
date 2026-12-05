<template>
  <div
    v-if="built"
    data-terrain="marvel"
    class="box-border flex flex-col gap-2 w-full p-3 rounded-lg border-2 border-solid border-violet-300 border-opacity-70 bg-violet-900 bg-opacity-30"
  >
    <div class="flex items-center gap-2">
      <img :src="`/icons/marvels/${built.id}.svg`" alt="" class="w-9 h-9" />
      <div class="flex flex-col">
        <p class="text-xs uppercase tracking-wide text-violet-300">
          Maravilha única
        </p>
        <p class="text-lg font-bold">{{ built.name }}</p>
      </div>
    </div>
    <p class="text-sm opacity-80">{{ built.description }}</p>
    <div class="flex flex-wrap items-center gap-3">
      <span class="text-sm">Por rodada:</span>
      <GameTerrainInfoMarvelBonuses :bonuses="built.bonuses" />
    </div>
    <p class="text-xs" :class="mine ? 'text-green-400' : 'opacity-70'">
      {{
        mine
          ? 'Sua: o bônus entra na sua renda a cada rodada.'
          : terrain.owner
            ? `De ${terrain.owner}: conquiste o território para ficar com o bônus.`
            : 'Anexe ou conquiste este território para receber o bônus.'
      }}
    </p>
  </div>

  <div
    v-else-if="options.length > 0"
    data-terrain="marvel-options"
    class="flex flex-col gap-2 w-full mt-5"
  >
    <H2>Maravilhas</H2>
    <p class="text-xs opacity-70">
      Cada maravilha existe uma só vez no jogo. Se outro império terminar antes,
      a sua obra é cancelada e parte do custo volta.
    </p>
    <div
      v-for="item in options"
      :key="item.marvel.id"
      :data-marvel="item.marvel.id"
      class="box-border flex flex-col gap-2 p-3 rounded-lg border-2 border-solid border-violet-300 border-opacity-40"
      :class="item.blocker ? 'opacity-60' : ''"
    >
      <div class="flex items-center gap-2">
        <img
          :src="`/icons/marvels/${item.marvel.id}.svg`"
          alt=""
          class="w-7 h-7"
        />
        <p class="font-bold">{{ item.marvel.name }}</p>
      </div>
      <p class="text-xs opacity-80">{{ item.marvel.description }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <GameTerrainInfoMarvelBonuses :bonuses="item.marvel.bonuses" />
      </div>
      <p class="text-xs opacity-70">
        Nações:
        {{ item.nations }} · Terreno: {{ item.terrains }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          :data-build-marvel="item.marvel.id"
          :disabled="!!item.blocker || !item.affordable"
          @click="build(item.marvel.id)"
          >Construir</Button
        >
        <Food
          ><span :class="short(item.marvel.cost.food, 'food')">{{
            item.marvel.cost.food
          }}</span></Food
        >
        <Production
          ><span :class="short(item.marvel.cost.production, 'production')">{{
            item.marvel.cost.production
          }}</span></Production
        >
        <span class="text-xs opacity-80">⏳ {{ item.rounds }}</span>
      </div>
      <p v-if="item.blocker" class="text-xs" data-marvel-blocker>
        {{ item.blocker }}
      </p>
      <p
        v-else-if="!item.affordable"
        class="text-xs"
        data-marvel-blocker="resources"
      >
        Falta comida ou produção para começar
      </p>
      <p v-else-if="item.rivals > 0" class="text-xs text-amber-300">
        {{ item.rivals === 1 ? 'Outro império' : `${item.rivals} impérios` }}
        já constroem esta maravilha: só o primeiro a terminar fica com ela.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../../store/application'
  import { useCycleState } from '../../../store/cycle'
  import { HistoryTerrain } from '../../../types/map'
  import { HistoryMarvelId } from '../../../types/marvel'
  import { useConstruction } from '../../../use/construction'
  import { useMarvels } from '../../../use/marvels'
  import { useNation } from '../../../use/nation'
  import { useName } from '../../../use/name'

  const props = defineProps<{ terrain: HistoryTerrain }>()

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const marvels = useMarvels()
  const construction = useConstruction()
  const name = useName()

  const built = computed(() => marvels.getMarvel(props.terrain.marvel))
  const mine = computed(() => props.terrain.owner === APP.player?.name)

  /** Marvels that fit this hex for the human's nation, with what blocks them. */
  const options = computed(() => {
    // the round changes who builds what
    void CYCLE.round

    const t = props.terrain
    const me = APP.player

    if (
      !me ||
      t.owner !== me.name ||
      t.city ||
      t.wonder ||
      t.structure ||
      t.construction
    )
      return []

    return marvels
      .getMarvels()
      .filter(
        (m) => m.terrain.includes(t.type) && marvels.isNationAllowed(me, m)
      )
      .map((marvel) => ({
        marvel,
        blocker: marvels.getBlocker(me, marvel.id, t),
        affordable: marvels.canAfford(me, marvel.id),
        rounds: roundsText(marvel.id),
        rivals: marvels
          .getBuilders(marvel.id)
          .filter((b) => b.owner !== me.name).length,
        nations: marvel.nations.length
          ? marvel.nations
              .map((id) => useNation().getNation(id)?.name ?? id)
              .join(', ')
          : 'todas',
        terrains: marvel.terrain
          .map((type) => name.getTerrainTypeName(type))
          .join(', '),
      }))
  })

  const roundsText = (id: HistoryMarvelId) => {
    const rounds = construction.getMarvelRounds(id, APP.player)

    return rounds === 1 ? '1 rodada' : `${rounds} rodadas`
  }

  /** The cost in red when the human cannot pay that resource. */
  const short = (cost: number, resource: 'food' | 'production') =>
    (APP.player?.resources[resource] ?? 0) < cost
      ? 'text-red-400 font-bold'
      : ''

  const build = (id: HistoryMarvelId) => {
    marvels.build(APP.player, id, props.terrain)
  }
</script>
