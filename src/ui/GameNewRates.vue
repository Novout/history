<template>
  <div class="flex flex-col w-full gap-2" data-rates>
    <H2>Recursos</H2>
    <button
      type="button"
      class="flex items-center justify-between gap-2 py-1 px-2 rounded-md text-sm text-white cursor-pointer bg-blur border-2 border-solid border-transparent hover:border-gray-500"
      data-rates-open
      @click="open = true"
    >
      <span>Opções</span>
      <span class="opacity-70">{{ summary }}</span>
    </button>

    <div
      v-if="open"
      class="fixed inset-0 z-max flex items-center justify-center bg-black bg-opacity-60"
      @click.self="open = false"
    >
      <div
        class="flex flex-col gap-4 p-6 rounded-xl shadow-xl bg-dark-700 text-white w-md max-w-full"
        data-rates-panel
      >
        <div class="flex items-center justify-between">
          <H1>Recursos</H1>
          <button
            type="button"
            class="text-xl cursor-pointer opacity-80 hover:opacity-100"
            title="Fechar"
            @click="open = false"
          >
            ✕
          </button>
        </div>
        <p class="text-xs opacity-70">
          Quanto cada um rende para todos os jogadores, você e a IA: Baixo
          (50%), Padrão (100%) ou Alto (200%). Custos e manutenção não mudam.
        </p>
        <div
          v-for="key in RATE_KEYS"
          :key="key"
          class="flex items-center justify-between gap-3"
          :data-rate="key"
        >
          <p class="text-sm font-bold">{{ RATE_NAMES[key] }}</p>
          <div class="flex gap-1" role="radiogroup">
            <button
              v-for="level in RATE_LEVELS"
              :key="level.value"
              type="button"
              role="radio"
              :aria-checked="rate(key) === level.value"
              :data-rate-value="level.value"
              :title="`${level.name} (${level.value * 100}%)`"
              class="w-14 py-1 rounded-md text-xs font-bold cursor-pointer border-2 border-solid transition text-white"
              :class="
                rate(key) === level.value
                  ? 'border-white bg-white bg-opacity-20'
                  : 'border-transparent bg-blur hover:border-gray-500'
              "
              @click="setRate(key, level.value)"
            >
              {{ level.name }}
            </button>
          </div>
        </div>
        <div class="flex justify-between gap-3">
          <Button @click.prevent.stop="reset">Restaurar padrão</Button>
          <Button @click.prevent.stop="open = false">Pronto</Button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useOptionsState } from '../store/options'
  import {
    DEFAULT_RATES,
    HistoryRateKey,
    RATE_KEYS,
    RATE_LEVELS,
    RATE_NAMES,
  } from '../use/rates'

  const OPTIONS = useOptionsState()

  const open = ref(false)

  const rate = (key: HistoryRateKey) => OPTIONS.game.rates?.[key] ?? 1

  const setRate = (key: HistoryRateKey, value: number) => {
    OPTIONS.game.rates = { ...DEFAULT_RATES(), ...OPTIONS.game.rates }
    OPTIONS.game.rates[key] = value
  }

  const reset = () => (OPTIONS.game.rates = DEFAULT_RATES())

  /** "Padrão", or how many quantities were changed. */
  const summary = computed(() => {
    const changed = RATE_KEYS.filter((key) => rate(key) !== 1).length

    if (changed === 0) return 'Padrão'

    return changed === 1 ? '1 alterado' : `${changed} alterados`
  })
</script>
