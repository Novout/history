<template>
  <div
    class="flex items-start md:items-center justify-center absolute top-0 left-0 z-max bg-dark w-full h-screen bg-main overflow-hidden md:overflow-visible"
  >
    <!-- the project on GitHub -->
    <a
      href="https://github.com/Novout/history"
      target="_blank"
      rel="noopener noreferrer"
      title="Código no GitHub"
      aria-label="GitHub"
      data-link="github"
      class="fixed bottom-4 right-4 z-50 flex items-center justify-center w-11 h-11 rounded-full text-white text-3xl bg-black bg-opacity-50 hover:bg-opacity-80 transition"
    >
      <IconGithub />
    </a>
    <div
      class="flex flex-col gap-4 w-full lg:w-auto box-border max-h-screen md:max-h-11/12 overflow-y-auto md:overflow-visible p-4 md:p-6 md:rounded-xl shadow-xl bg-blur"
    >
      <!-- the player's level, kept between games -->
      <GameProfileLevel />
      <!-- the auto-saved game, above the new game options -->
      <div
        v-if="summary"
        data-save="continue"
        class="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6 p-3 rounded-lg text-white bg-white bg-opacity-10 border-2 border-solid border-white border-opacity-30"
      >
        <div class="flex flex-col gap-1">
          <p class="text-lg font-bold">
            Jogo salvo: {{ summary.empire }} · Rodada {{ summary.round }}
          </p>
          <p class="text-xs opacity-70">
            {{ SIZE_NAMES[summary.size] }} · {{ TYPE_NAMES[summary.type] }} · IA
            {{ DIFFICULTIES.find((d) => d.id === summary!.difficulty)?.name }}
            · dificuldade {{ summary.resourceLevel }} · salvo em
            {{ savedAtText }} · iniciar um novo jogo substitui este salvamento
          </p>
        </div>
        <Button @click.prevent.stop="onContinue">Continuar</Button>
      </div>
      <div class="flex flex-col md:flex-row gap-6 md:min-h-0">
        <div
          class="flex justify-between gap-3 md:gap-1.5 flex-col w-full md:w-64 text-white md:overflow-y-auto md:pr-1"
        >
          <H1>Jogador</H1>
          <div class="flex flex-col w-full gap-1">
            <H2>Nome do Império</H2>
            <InputText v-model="OPTIONS.game.player.name" />
          </div>
          <div class="flex flex-col w-full gap-1">
            <H2>Cor do Império</H2>
            <InputColor v-model="OPTIONS.game.player.color" />
          </div>
          <div class="flex flex-col w-full gap-1">
            <H2>Nome da Capital</H2>
            <InputText v-model="OPTIONS.game.player.capital" />
          </div>
          <div class="flex flex-col w-full gap-1">
            <H2>Agressividade da IA</H2>
            <div class="flex gap-1" role="radiogroup">
              <button
                v-for="level in DIFFICULTIES"
                :key="level.id"
                type="button"
                role="radio"
                :aria-checked="OPTIONS.game.difficulty === level.id"
                :data-difficulty="level.id"
                :title="level.description"
                class="flex-1 py-1 rounded-md text-sm font-bold cursor-pointer border-2 border-solid transition text-white"
                :class="
                  OPTIONS.game.difficulty === level.id
                    ? 'border-white bg-white bg-opacity-20'
                    : 'border-transparent bg-blur hover:border-gray-500'
                "
                @click="OPTIONS.game.difficulty = level.id"
              >
                {{ level.name }}
              </button>
            </div>
            <p class="text-xs opacity-70">{{ difficultyText }}</p>
          </div>
          <div class="flex flex-col w-full gap-1">
            <H2>Dificuldade</H2>
            <div class="flex gap-1" role="radiogroup">
              <button
                v-for="level in RESOURCE_LEVELS_LIST"
                :key="level"
                type="button"
                role="radio"
                :aria-checked="OPTIONS.game.resourceLevel === level"
                :data-resource-level="level"
                class="flex-1 py-1 rounded-md text-sm font-bold cursor-pointer border-2 border-solid transition text-white"
                :class="
                  OPTIONS.game.resourceLevel === level
                    ? 'border-white bg-white bg-opacity-20'
                    : 'border-transparent bg-blur hover:border-gray-500'
                "
                @click="OPTIONS.game.resourceLevel = level"
              >
                {{ level }}
              </button>
            </div>
            <p class="text-xs opacity-70" data-resource-level="text">
              {{ resourceLevelText }}
            </p>
          </div>
        </div>
        <div class="flex gap-4 flex-col w-full md:w-80 text-white">
          <H1>Nação</H1>
          <GameNewLeader />
          <div class="flex flex-col gap-2 md:overflow-y-auto md:pr-1">
            <div
              v-for="n in nation.getNations()"
              :key="n.id"
              :data-nation="n.id"
              class="flex flex-col gap-1 p-3 rounded-lg border-2 border-solid transition"
              :class="[
                OPTIONS.game.player.nation === n.id
                  ? 'border-white bg-white bg-opacity-20'
                  : 'border-transparent bg-blur hover:border-gray-500',
                nationLockLevel(n.id)
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer',
              ]"
              @click="pickNation(n.id)"
            >
              <div class="flex items-center justify-between">
                <p class="text-lg font-bold">{{ n.name }}</p>
                <p
                  v-if="nationLockLevel(n.id)"
                  :data-nation-lock="n.id"
                  class="text-xs font-bold text-amber-300"
                >
                  🔒 Libera no nível {{ nationLockLevel(n.id) }}
                </p>
                <p
                  v-else-if="OPTIONS.game.player.nation === n.id"
                  class="text-sm font-bold"
                >
                  ✓ Escolhida
                </p>
              </div>
              <p class="text-sm opacity-70">{{ n.description }}</p>
              <ul class="text-sm list-disc pl-5">
                <li v-for="b in n.bonuses" :key="b.label">{{ b.label }}</li>
              </ul>
            </div>
          </div>
        </div>
        <div
          class="flex justify-between gap-3 md:gap-1.5 flex-col w-full md:w-64 text-white md:overflow-y-auto md:pr-1"
        >
          <H1>Mapa</H1>
          <div class="flex flex-col justify-between w-full gap-5">
            <div class="flex flex-col w-full gap-2">
              <H2>Tamanho do Mapa</H2>
              <select
                class="text-xl bg-blur border border-none rounded p-0.5 text-white"
                :value="OPTIONS.map.size"
                :disabled="OPTIONS.map.type === 'world'"
                :title="
                  OPTIONS.map.type === 'world'
                    ? 'O Mapa-Mundi tem um tamanho fixo'
                    : ''
                "
                @change="
                  OPTIONS.setMapSize(
                    ($event.target as HTMLSelectElement)
                      .value as HistoryMapCreateOptions['size']
                  )
                "
              >
                <option value="small">Pequeno</option>
                <option value="medium">Médio</option>
                <option value="large">Grande</option>
                <option value="giant">Gigante</option>
              </select>
            </div>
            <div class="flex flex-col w-full gap-2">
              <H2>Bioma</H2>
              <select
                class="text-xl bg-blur border border-none p-0.5 rounded text-white"
                :value="OPTIONS.map.type"
                @change="
                  OPTIONS.setMapType(
                    ($event.target as HTMLSelectElement)
                      .value as HistoryMapCreateOptions['type']
                  )
                "
              >
                <option value="pangea">Pangeia</option>
                <option value="continents">Continentes</option>
                <option value="archipelago">Arquipélagos</option>
                <option value="world">Mapa-Mundi (a Terra)</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3 w-full">
              <div class="flex flex-col w-full gap-2 min-w-0">
                <H2>Terreno</H2>
                <select
                  class="text-base bg-blur border border-none p-0.5 rounded text-white w-full"
                  data-map-terrain
                  v-model="OPTIONS.map.terrain"
                  :disabled="OPTIONS.map.type === 'world'"
                  :title="
                    OPTIONS.map.type === 'world'
                      ? 'O Mapa-Mundi tem terreno fixo'
                      : ''
                  "
                >
                  <option value="normal">Normal</option>
                  <option value="desert">Mais deserto</option>
                  <option value="plain">Mais planícies</option>
                  <option value="forest">Mais florestas</option>
                </select>
              </div>
              <div class="flex flex-col w-full gap-2 min-w-0">
                <H2>Maravilhas</H2>
                <select
                  class="text-base bg-blur border border-none p-0.5 rounded text-white w-full"
                  data-map-wonders
                  v-model="OPTIONS.map.wonders"
                  title="Quantas maravilhas naturais o mapa tem"
                >
                  <option value="few">Menos</option>
                  <option value="normal">Normal</option>
                  <option value="many">Mais</option>
                </select>
              </div>
            </div>
            <label
              class="flex items-start gap-2 cursor-pointer"
              data-map-wrap
              title="Os hexágonos da borda direita ficam ao lado dos da esquerda"
            >
              <input
                type="checkbox"
                class="mt-1.5 cursor-pointer"
                v-model="OPTIONS.map.wrap"
              />
              <span class="flex flex-col">
                <span class="text-lg font-bold">Bordas interligadas</span>
                <span class="text-xs opacity-70">
                  Atravesse a borda direita e chegue à esquerda.
                </span>
              </span>
            </label>
            <!-- the two counts side by side, so the column fits without a scroll -->
            <div class="grid grid-cols-2 gap-3 w-full">
              <div class="flex flex-col gap-1">
                <H2>Impérios</H2>
                <input
                  class="bg-blur border-transparent w-14 p-1 text-lg text-white"
                  type="number"
                  :min="2"
                  :max="15"
                  v-model="OPTIONS.game.playersCount"
                />
              </div>
              <div class="flex flex-col gap-1">
                <H2>Bárbaros</H2>
                <input
                  class="bg-blur border-transparent w-14 p-1 text-lg text-white"
                  type="number"
                  :min="0"
                  :max="10"
                  v-model="OPTIONS.game.barbarians"
                />
              </div>
            </div>
            <GameNewRates />
          </div>
          <Button class="!flex-none md:!text-base" @click.prevent.stop="onClick"
            >Iniciar Jogo</Button
          >
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useOptionsState } from '../store/options'
  import { useStart } from '../use/start'
  import { useNation } from '../use/nation'
  import { useSave } from '../use/save'
  import { computed } from 'vue'
  import { HistoryIADifficulty } from '../types/ia'
  import { HistoryNationId } from '../types/nation'
  import { useProfile } from '../use/profile'
  import { useProfileStore } from '../store/profile'
  import { RESOURCE_LEVELS_LIST, getLevelFactor } from '../use/handicap'
  import { HistoryMapCreateOptions } from '../types/map'

  const SIZE_NAMES = {
    small: 'Pequeno',
    medium: 'Médio',
    large: 'Grande',
    giant: 'Gigante',
  }
  const TYPE_NAMES = {
    pangea: 'Pangeia',
    continents: 'Continentes',
    archipelago: 'Arquipélagos',
    world: 'Mapa-Mundi',
  }

  const DIFFICULTIES: {
    id: HistoryIADifficulty
    name: string
    description: string
  }[] = [
    {
      id: 'weak',
      name: 'Fraca',
      description: 'Demora a declarar guerra e só ataca com grande vantagem.',
    },
    {
      id: 'medium',
      name: 'Média',
      description: 'Equilibrada: guerreia quando está mais forte.',
    },
    {
      id: 'strong',
      name: 'Forte',
      description:
        'Declara guerra cedo, ataca de igual para igual e avança com tropas pequenas.',
    },
  ]

  const OPTIONS = useOptionsState()
  const profile = useProfile()
  const PROFILE = useProfileStore()

  /** The level a nation still waits for, or 0 when the player may pick it. */
  const nationLockLevel = (id: HistoryNationId): number => {
    void PROFILE.xp

    if (profile.isRewardUnlocked('nation', id)) return 0

    return (
      profile.getNextRewards().find((r) => r.kind === 'nation' && r.id === id)
        ?.level ?? 0
    )
  }

  const pickNation = (id: HistoryNationId) => {
    if (!nationLockLevel(id)) OPTIONS.game.player.nation = id
  }

  // a nation picked before (or by a profile reset) that is locked now
  if (nationLockLevel(OPTIONS.game.player.nation))
    OPTIONS.game.player.nation = 'agrarian'
  const nation = useNation()
  const autoSave = useSave()

  const { create } = useStart()

  // the auto-saved game, if any (production builds only)
  const saved = autoSave.read()
  const summary = saved ? autoSave.getSummary(saved) : null

  const resourceLevelText = computed(() => {
    const factor = getLevelFactor(OPTIONS.game.resourceLevel ?? 2)

    return factor === 1
      ? 'A IA ganha recursos na mesma quantidade que você.'
      : `A IA ganha ${Math.round(factor * 100)}% dos recursos que você ganharia.`
  })

  const difficultyText = computed(
    () =>
      DIFFICULTIES.find((d) => d.id === OPTIONS.game.difficulty)?.description ??
      ''
  )

  const savedAtText = computed(() =>
    summary
      ? new Date(summary.savedAt).toLocaleString('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : ''
  )

  const onContinue = () => {
    if (saved) create(saved)
  }

  const onClick = () => {
    if (
      !OPTIONS.game.player.name ||
      !OPTIONS.game.player.color ||
      !OPTIONS.game.player.capital
    )
      return

    create()
  }
</script>

<style>
  .bg-main {
    background-image: url('@/assets/bg.jpg');
  }
</style>
