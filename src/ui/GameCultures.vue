<template>
  <Modal>
    <div
      v-if="me"
      v-provider-close
      :esc="close"
      data-window="culture"
      class="box-border flex flex-col gap-4 w-full md:w-auto max-w-full max-h-screen md:max-h-11/12 overflow-auto bg-blur text-white p-3 md:p-8 md:rounded-lg"
    >
      <div class="flex items-center justify-between gap-5">
        <H1>🎭 Cultura</H1>
        <div class="flex items-center gap-5">
          <p class="text-lg font-bold" data-culture="stock">
            {{ Math.floor(culture.getStock(me)) }}
          </p>
          <div @click="close">
            <IconClose class="w-8 h-8 text-white cursor-pointer" />
          </div>
        </div>
      </div>
      <p class="text-sm opacity-80" data-culture="sources">
        Por rodada: {{ sources.cities }} das cidades,
        {{ sources.buildings }} dos Teatros e {{ sources.cultures }} das
        culturas.
      </p>

      <div class="flex flex-col md:flex-row gap-4 items-stretch md:items-start">
        <div
          v-for="(column, tier) in columns"
          :key="tier"
          class="flex flex-col gap-3 w-full md:w-60"
        >
          <div
            v-for="item in column"
            :key="item.id"
            :data-culture-card="item.id"
            class="box-border flex flex-col gap-1 p-3 rounded-lg border-2 border-solid bg-dark-800"
            :class="
              culture.hasCulture(me, item.id)
                ? 'border-pink-300'
                : culture.isAvailable(me, item.id)
                  ? 'border-gray-400'
                  : 'border-gray-700 opacity-70'
            "
          >
            <div class="flex justify-between gap-2">
              <p class="font-bold">{{ item.name }}</p>
              <p class="text-sm">🎭 {{ item.cost }}</p>
            </div>
            <p class="text-xs opacity-80">{{ item.description }}</p>
            <p class="text-xs">
              <b class="text-green-400">{{
                item.bonuses.map((b) => b.label).join(', ')
              }}</b>
            </p>
            <p
              v-if="culture.hasCulture(me, item.id)"
              class="text-sm font-bold text-pink-300"
            >
              ✓ Adotada
            </p>
            <Button
              v-else-if="culture.isAvailable(me, item.id)"
              class="w-full !p-1 !text-base"
              :data-adopt="item.id"
              :disabled="!culture.canAdopt(me, item.id)"
              @click="culture.adopt(me, item.id)"
              >Adotar</Button
            >
            <p v-else class="text-xs opacity-60">
              Requer: {{ item.requires.map(name).join(', ') }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../store/application'
  import { HistoryCultureId } from '../types/culture'
  import { useCulture } from '../use/culture'

  const APP = useApplicationStore()
  const culture = useCulture()

  const me = computed(() => APP.player)
  const sources = computed(() => culture.getSources(me.value))

  // one column per tier of the tree
  const columns = culture.getCultures().reduce(
    (list, item) => {
      const tier = culture.getTier(item.id)
      ;(list[tier] ??= []).push(item)

      return list
    },
    [] as ReturnType<typeof culture.getCultures>[]
  )

  const name = (id: HistoryCultureId) => culture.getCulture(id)?.name ?? id

  const close = () => {
    APP.absolute.culture = false
  }
</script>
