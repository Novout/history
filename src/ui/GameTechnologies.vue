<template>
  <Modal>
    <div
      v-if="me"
      v-provider-close
      :esc="close"
      class="flex flex-col gap-3 md:gap-5 w-full md:w-auto max-w-full max-h-screen md:max-h-11/12 overflow-auto bg-blur text-white p-3 md:p-8 md:rounded-lg"
    >
      <div class="flex items-center justify-between">
        <H1>Tecnologias</H1>
        <div class="flex items-center gap-5">
          <Science>{{ me.resources.science.toFixed(0) }}</Science>
          <div @click="close">
            <IconClose class="w-8 h-8 text-white cursor-pointer" />
          </div>
        </div>
      </div>
      <p class="text-sm opacity-80">
        Estruturas, tropas e rotas comerciais são liberadas pesquisando
        tecnologias com ciência. O lanceiro não precisa de pesquisa.
      </p>

      <div
        ref="tree"
        class="relative flex-shrink-0"
        :style="{ width: `${width}px`, height: `${height}px` }"
      >
        <!-- requirement → technology: white once researched, grey before -->
        <svg
          class="absolute top-0 left-0 pointer-events-none"
          :width="width"
          :height="height"
        >
          <path
            v-for="link in layout.links"
            :key="`${link.from}-${link.to}`"
            :d="linkPath(link.from, link.to)"
            :data-link="`${link.from}-${link.to}`"
            :stroke="
              technology.hasTechnology(me, link.to) ? '#ffffff' : '#6b7280'
            "
            stroke-width="3"
            fill="none"
          />
        </svg>

        <div
          v-for="node in layout.nodes"
          :key="node.id"
          :data-technology="node.id"
          class="absolute box-border overflow-hidden flex flex-col gap-1 p-3 rounded-lg border-2 border-solid bg-dark-800"
          :class="statusClass(node.id)"
          :style="{
            left: `${x(node.column)}px`,
            top: `${y(node.row)}px`,
            width: `${CARD_WIDTH}px`,
            height: `${cardHeight}px`,
          }"
        >
          <div class="flex items-center justify-between">
            <p class="font-bold">{{ tech(node.id).name }}</p>
            <Science>{{ technology.getResearchCost(me, node.id) }}</Science>
          </div>
          <p class="text-xs opacity-80">{{ tech(node.id).description }}</p>
          <p v-if="unlocksText(node.id)" class="text-xs">
            Libera: <b>{{ unlocksText(node.id) }}</b>
          </p>
          <p v-if="tech(node.id).effects?.length" class="text-xs">
            Efeito:
            <b class="text-green-400">{{
              tech(node.id)
                .effects!.map((e) => e.label)
                .join(', ')
            }}</b>
          </p>

          <div class="mt-auto">
            <p
              v-if="technology.hasTechnology(me, node.id)"
              class="text-sm font-bold text-green-400"
            >
              ✓ Pesquisada
            </p>
            <Button
              v-else-if="technology.isAvailable(me, node.id)"
              class="w-full !p-1 !text-base"
              :class="
                technology.canResearch(me, node.id)
                  ? ''
                  : 'pointer-events-none opacity-50'
              "
              @click="research(node.id)"
              >Pesquisar</Button
            >
            <p v-else class="text-xs opacity-60">
              Requer: {{ tech(node.id).requires.map(name).join(', ') }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, ref, watch } from 'vue'
  import { useToast } from 'vue-toastification'
  import { useApplicationStore } from '../store/application'
  import { useTechnology } from '../use/technology'
  import { useMarvels } from '../use/marvels'
  import { HistoryTechnologyId } from '../types/technology'

  const CARD_WIDTH = 220
  /** Cards are at least this tall; they grow to fit the tallest content. */
  const CARD_MIN_HEIGHT = 150
  /** border-2 on both sides: the scroll height leaves it out */
  const CARD_BORDER = 4
  const GAP_X = 80
  const GAP_Y = 16

  const STRUCTURE_NAMES: Record<string, string> = {
    farm: 'Fazenda',
    lumber: 'Madeireira',
    fishery: 'Pesqueiro',
    academy: 'Academia',
    altar: 'Altar',
    market: 'Mercado',
    military_center: 'Centro Militar',
    military_academy: 'Academia Militar',
  }
  const UNIT_NAMES: Record<string, string> = {
    archer: 'Arqueiro',
    catapult: 'Catapulta',
    dragon: 'Dragão',
  }
  const FEATURE_NAMES: Record<string, string> = {
    advancedWalls: 'Muralhas nas cidades',
    advancedAcademy: 'Militar acima do nível 2',
    navigation: 'Tropas sobre a água',
    religion: 'Fundar religião',
  }

  const APP = useApplicationStore()
  const technology = useTechnology()
  const toast = useToast()

  const me = computed(() => APP.player)

  const layout = technology.getTreeLayout()

  /**
   * Every card's height: the tallest content among the cards (a long effect
   * and the Pesquisar button take room), never below `CARD_MIN_HEIGHT`. It
   * was a fixed 150px, and a card with more text hid its button.
   */
  const cardHeight = ref(CARD_MIN_HEIGHT)
  const tree = ref<HTMLElement | null>(null)

  const fitCards = async () => {
    await nextTick()

    const cards = tree.value?.querySelectorAll<HTMLElement>('[data-technology]')

    if (!cards?.length) return

    const tallest = Math.max(...[...cards].map((c) => c.scrollHeight))

    cardHeight.value = Math.max(cardHeight.value, tallest + CARD_BORDER)
  }

  onMounted(fitCards)
  // a card's content changes with its state (button, Pesquisada, Requer)
  watch(() => me.value?.technologies.length, fitCards)

  const x = (column: number) => column * (CARD_WIDTH + GAP_X)
  const y = (row: number) => row * (cardHeight.value + GAP_Y)

  const width = x(layout.columns - 1) + CARD_WIDTH
  const height = computed(() => y(layout.rows - 1) + cardHeight.value)

  const nodeOf = (id: HistoryTechnologyId) =>
    layout.nodes.find((n) => n.id === id)!

  /** A curve from the right side of the requirement to the left of the technology. */
  const linkPath = (from: HistoryTechnologyId, to: HistoryTechnologyId) => {
    const a = nodeOf(from)
    const b = nodeOf(to)

    const x1 = x(a.column) + CARD_WIDTH
    const y1 = y(a.row) + cardHeight.value / 2
    const x2 = x(b.column)
    const y2 = y(b.row) + cardHeight.value / 2
    const middle = (x1 + x2) / 2

    return `M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`
  }

  const tech = (id: HistoryTechnologyId) => technology.getTechnology(id)!

  const name = (id: HistoryTechnologyId) =>
    technology.getTechnology(id)?.name ?? id

  const unlocksText = (id: HistoryTechnologyId) => {
    const unlocks = tech(id).unlocks

    return [
      ...unlocks.structures.map((s) => STRUCTURE_NAMES[s] ?? s),
      ...unlocks.units.map((u) => UNIT_NAMES[u] ?? u),
      ...unlocks.features.map((f) => FEATURE_NAMES[f] ?? f),
      ...(unlocks.marvels ?? []).map(
        (m) => `Maravilha: ${useMarvels().getMarvel(m)?.name ?? m}`
      ),
    ].join(', ')
  }

  const statusClass = (id: HistoryTechnologyId) => {
    if (technology.hasTechnology(me.value, id)) return 'border-white'
    if (technology.isAvailable(me.value, id)) return 'border-gray-400'

    return 'border-gray-700 opacity-70'
  }

  const research = (id: HistoryTechnologyId) => {
    if (technology.research(me.value, id))
      toast.success(`${name(id)} pesquisada!`)
  }

  const close = () => {
    APP.absolute.technologies = false
  }
</script>
