<template>
  <div
    class="flex items-center justify-center absolute top-0 left-0 z-max bg-dark w-full h-screen bg-main"
  >
    <div
      class="flex flex-col gap-4 max-h-screen md:max-h-3/4 p-6 rounded-xl shadow-xl bg-blur"
    >
      <!-- the player's level, kept between games -->
      <GameProfileLevel />
      <!-- the auto-saved game, above the new game options -->
      <div
        v-if="summary"
        data-save="continue"
        class="flex items-center justify-between gap-6 p-3 rounded-lg text-white bg-white bg-opacity-10 border-2 border-solid border-white border-opacity-30"
      >
        <div class="flex flex-col gap-1">
          <p class="text-lg font-bold">
            Jogo salvo: {{ summary.empire }} · Rodada {{ summary.round }}
          </p>
          <p class="text-xs opacity-70">
            {{ SIZE_NAMES[summary.size] }} · {{ TYPE_NAMES[summary.type] }} · IA
            {{ DIFFICULTIES.find((d) => d.id === summary!.difficulty)?.name }}
            · salvo em {{ savedAtText }} · iniciar um novo jogo substitui este
            salvamento
          </p>
        </div>
        <Button @click.prevent.stop="onContinue">Continuar</Button>
      </div>
      <div class="flex gap-6 min-h-0">
        <div class="flex justify-between gap-8 flex-col w-64 text-white">
          <H1>Jogador</H1>
          <div class="flex flex-col w-full gap-2">
            <H2>Nome do Império</H2>
            <InputText v-model="OPTIONS.game.player.name" />
          </div>
          <div class="flex flex-col w-full gap-2">
            <H2>Cor do Império</H2>
            <InputColor v-model="OPTIONS.game.player.color" />
          </div>
          <div class="flex flex-col w-full gap-2">
            <H2>Nome da Capital</H2>
            <InputText v-model="OPTIONS.game.player.capital" />
          </div>
          <div class="flex flex-col w-full gap-2">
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
        </div>
        <div class="flex gap-4 flex-col w-80 text-white">
          <H1>Nação</H1>
          <div class="flex flex-col gap-2 overflow-y-auto pr-1">
            <div
              v-for="n in nation.getNations()"
              :key="n.id"
              :data-nation="n.id"
              class="flex flex-col gap-1 p-3 rounded-lg cursor-pointer border-2 border-solid transition"
              :class="
                OPTIONS.game.player.nation === n.id
                  ? 'border-white bg-white bg-opacity-20'
                  : 'border-transparent bg-blur hover:border-gray-500'
              "
              @click="OPTIONS.game.player.nation = n.id"
            >
              <div class="flex items-center justify-between">
                <p class="text-lg font-bold">{{ n.name }}</p>
                <p
                  v-if="OPTIONS.game.player.nation === n.id"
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
        <div class="flex justify-between gap-8 flex-col w-64 text-white">
          <H1>Mapa</H1>
          <div class="flex flex-col w-full gap-2">
            <H2>Tamanho do Mapa</H2>
            <select
              class="text-xl bg-blur border border-none rounded p-0.5 text-white"
              :value="OPTIONS.map.size"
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
              v-model="OPTIONS.map.type"
            >
              <option value="pangea">Pangeia</option>
              <option value="continents">Continentes</option>
              <option value="archipelago">Arquipélagos</option>
            </select>
          </div>
          <div class="flex flex-col w-full gap-2">
            <H2>Impérios</H2>
            <input
              class="bg-blur border-transparent w-10 p-1 text-lg text-white"
              type="number"
              :min="2"
              :max="15"
              v-model="OPTIONS.game.playersCount"
            />
          </div>
          <div class="flex flex-col w-full gap-2">
            <H2>Bárbaros</H2>
            <input
              class="bg-blur border-transparent w-10 p-1 text-lg text-white"
              type="number"
              :min="0"
              :max="10"
              v-model="OPTIONS.game.barbarians"
            />
          </div>
          <Button @click.prevent.stop="onClick">Iniciar Jogo</Button>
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
  const nation = useNation()
  const autoSave = useSave()

  const { create } = useStart()

  // the auto-saved game, if any (production builds only)
  const saved = autoSave.read()
  const summary = saved ? autoSave.getSummary(saved) : null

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
