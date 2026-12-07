<template>
  <Modal>
    <div
      v-if="me"
      v-provider-close
      :esc="close"
      data-window="victory"
      class="box-border flex flex-col gap-4 w-full md:w-150 max-h-screen md:max-h-4/5 overflow-y-auto bg-blur text-white p-4 md:p-8 md:rounded-lg"
    >
      <div class="flex items-center justify-between">
        <H1>🏆 Vitórias</H1>
        <div @click="close">
          <IconClose class="w-8 h-8 text-white cursor-pointer" />
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Ciência</H3>
        <p class="text-sm opacity-80">
          Pesquise a {{ VICTORY.science.name }}
          {{ VICTORY.science.levels }} vezes (na tela de Tecnologias, um nível
          por rodada), depois de todas as tecnologias finais.
        </p>
        <p data-victory="level">
          Seu progresso:
          <b>{{ victory.getLevel(me) }}/{{ VICTORY.science.levels }}</b>
        </p>
        <p v-if="missing" class="text-xs opacity-70" data-victory="missing">
          Faltam: {{ missing }}.
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Economia</H3>
        <p class="text-sm opacity-80">Guarde {{ VICTORY.goldGoal }} de ouro.</p>
        <p data-victory="gold">
          Seu ouro:
          <b>{{ Math.floor(me.gold ?? 0) }}/{{ VICTORY.goldGoal }}</b>
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Religião</H3>
        <p class="text-sm opacity-80">
          Faça a sua fé ser a da maioria das cidades de cada império de pé (a
          sua também), com pelo menos {{ VICTORY.religionMinCities }} cidades
          fiéis ao todo.
        </p>
        <p v-if="!faith" class="text-sm opacity-70" data-victory="faith">
          Funde uma religião primeiro (tecnologia Teologia).
        </p>
        <template v-else>
          <p data-victory="faith">
            {{ faith.religion.name }}:
            <b>{{ faith.followers }}/{{ VICTORY.religionMinCities }}</b>
            cidades fiéis ·
            <b>{{ converted }}/{{ faith.empires.length }}</b> impérios
            convertidos
          </p>
          <div
            v-for="empire in faithRows"
            :key="empire.name"
            class="flex justify-between gap-3 text-sm"
          >
            <span>{{ empire.name }}</span>
            <span :class="empire.converted ? 'text-green-400' : 'opacity-80'">
              {{ empire.following }}/{{ empire.total }} cidades
            </span>
          </div>
        </template>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Cultura</H3>
        <p class="text-sm opacity-80">
          Adote todas as culturas e depois junte {{ VICTORY.cultureGoal }} de
          cultura.
        </p>
        <p data-victory="culture">
          Culturas:
          <b>{{ me.cultures?.length ?? 0 }}/{{ totalCultures }}</b> · Cultura
          guardada:
          <b>{{ Math.floor(me.culture ?? 0) }}/{{ VICTORY.cultureGoal }}</b>
        </p>
        <p v-if="missingCultures" class="text-xs opacity-70">
          Faltam: {{ missingCultures }}.
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Conquista</H3>
        <p class="text-sm opacity-80">Seja o último império de pé.</p>
        <p>
          Impérios rivais de pé: <b>{{ standing }}</b>
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <H3>Rivais conhecidos</H3>
        <p v-if="rivals.length === 0" class="text-sm opacity-70">
          Nenhum ainda.
        </p>
        <div
          v-for="rival in rivals"
          :key="rival.name"
          class="flex justify-between gap-3 text-sm"
        >
          <span>{{ rival.name }}</span>
          <span class="opacity-80">
            Ascensão {{ victory.getLevel(rival) }}/{{
              VICTORY.science.levels
            }}
            · {{ Math.floor(rival.gold ?? 0) }} de ouro ·
            {{ rival.cultures?.length ?? 0 }}/{{ totalCultures }} culturas
          </span>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../store/application'
  import { useTechnology } from '../use/technology'
  import { useCulture } from '../use/culture'
  import { useVictory, VICTORY } from '../use/victory'

  const APP = useApplicationStore()
  const victory = useVictory()
  const technology = useTechnology()

  const me = computed(() => APP.player)

  const missing = computed(() =>
    victory
      .getMissing(me.value)
      .map((id) => technology.getTechnology(id)?.name ?? id)
      .join(', ')
  )

  const faith = computed(() => victory.getFaith(me.value))
  const converted = computed(
    () => faith.value?.empires.filter((e) => e.converted).length ?? 0
  )
  // only the human and the empires it has met are named
  const faithRows = computed(
    () =>
      faith.value?.empires.filter(
        (e) =>
          e.name === me.value?.name || me.value?.players.known.includes(e.name)
      ) ?? []
  )

  const totalCultures = useCulture().getCultures().length
  const missingCultures = computed(() =>
    victory
      .getMissingCultures(me.value)
      .map((c) => c.name)
      .join(', ')
  )

  const standing = computed(() => APP.IA.filter((p) => p.isAlive).length)

  /** The empires the human has met. */
  const rivals = computed(() =>
    APP.IA.filter((p) => p.isAlive && me.value?.players.known.includes(p.name))
  )

  const close = () => {
    APP.absolute.victory = false
  }
</script>
