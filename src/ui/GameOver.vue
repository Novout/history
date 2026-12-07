<template>
  <Modal v-if="result" class="!bg-opacity-70">
    <div
      data-game-over
      :data-outcome="result.outcome"
      class="flex flex-col gap-4 md:gap-6 max-w-full max-h-screen md:max-h-11/12 overflow-auto bg-blur text-white p-4 md:p-8 md:rounded-xl shadow-xl w-full md:w-[720px]"
    >
      <div class="flex flex-col items-center gap-2 text-center">
        <p class="text-4xl md:text-6xl">{{ isVictory ? '🏆' : '⚔️' }}</p>
        <p
          class="text-3xl md:text-5xl font-bold"
          :class="isVictory ? 'text-amber-300' : 'text-red-400'"
        >
          {{ isVictory ? 'Vitória!' : 'Derrota!' }}
        </p>
        <p class="text-lg opacity-90">{{ subtitle }}</p>
      </div>

      <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
        <div
          v-for="stat in stats"
          :key="stat.label"
          class="flex flex-col items-center gap-1 p-3 rounded-lg bg-white bg-opacity-10"
        >
          <p class="text-2xl font-bold">{{ stat.value }}</p>
          <p class="text-xs uppercase tracking-wide opacity-70">
            {{ stat.label }}
          </p>
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <H2>Impérios</H2>
        <table class="w-full text-sm border-collapse">
          <thead>
            <tr class="text-left opacity-70">
              <th class="py-1 pr-2">Império</th>
              <th class="py-1 pr-2">Nação</th>
              <th class="py-1 pr-2 text-right">Cidades</th>
              <th class="py-1 pr-2 text-right">Territórios</th>
              <th class="py-1 pr-2 text-right">Tropas</th>
              <th class="py-1 pr-2 text-right">Tecnologias</th>
              <th class="py-1 pr-2 text-right">Maravilhas</th>
              <th class="py-1">Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="empire in empires"
              :key="empire.name"
              :data-empire="empire.name"
              class="border-t border-white border-opacity-10"
              :class="empire.isHuman ? 'font-bold' : ''"
            >
              <td class="py-1 pr-2">
                <span class="flex items-center gap-2">
                  <span
                    class="inline-block w-3 h-3 rounded-full"
                    :style="{ backgroundColor: empire.color }"
                  />
                  {{ empire.name }}{{ empire.isHuman ? ' (você)' : '' }}
                </span>
              </td>
              <td class="py-1 pr-2">{{ empire.nation }}</td>
              <td class="py-1 pr-2 text-right">{{ empire.cities }}</td>
              <td class="py-1 pr-2 text-right">{{ empire.territories }}</td>
              <td class="py-1 pr-2 text-right">{{ empire.units }}</td>
              <td class="py-1 pr-2 text-right">{{ empire.technologies }}</td>
              <td class="py-1 pr-2 text-right">{{ empire.wonders }}</td>
              <td class="py-1">
                <span v-if="empire.isWinner" class="text-amber-300"
                  >Vencedor</span
                >
                <span v-else-if="empire.isAlive" class="text-green-400"
                  >De pé</span
                >
                <span v-else class="text-red-400"
                  >Caiu na rodada {{ empire.defeatedRound }}</span
                >
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        v-if="award"
        data-game-over="xp"
        class="flex flex-col gap-2 p-4 rounded-lg bg-white bg-opacity-10"
      >
        <div class="flex items-center justify-between">
          <H2>Experiência</H2>
          <p class="text-2xl font-bold text-amber-300">+{{ award.total }} XP</p>
        </div>
        <div class="flex flex-wrap gap-x-5 gap-y-1 text-sm opacity-90">
          <span v-for="item in award.items" :key="item.label"
            >{{ item.label }}: +{{ item.xp }}</span
          >
          <span v-if="award.difficulty !== 'medium'" class="opacity-80"
            >IA {{ award.difficulty === 'strong' ? 'Forte' : 'Fraca' }}: ×{{
              LEVELS_DEFINE.difficulty[award.difficulty]
            }}</span
          >
        </div>
        <p
          v-if="award.levelAfter > award.levelBefore"
          data-game-over="level-up"
          class="text-lg font-bold text-amber-300"
        >
          Subiu para o nível {{ award.levelAfter }}!
        </p>
        <GameProfileLevel compact />
      </div>

      <Button data-game-over="menu" @click="toMainMenu"
        >Voltar ao menu principal</Button
      >
    </div>
  </Modal>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../store/application'
  import { VICTORY } from '../use/victory'
  import { useCycleState } from '../store/cycle'
  import { useStart } from '../use/start'
  import { useSummary } from '../use/summary'
  import { usePlayer } from '../use/player'
  import { useProfileStore } from '../store/profile'
  import { LEVELS_DEFINE } from '../use/profile'

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const summary = useSummary()
  const player = usePlayer()
  const { exit } = useStart()

  const PROFILE = useProfileStore()

  const result = computed(() => CYCLE.result)
  // the XP this game just paid (set when it ended)
  const award = computed(() =>
    PROFILE.lastAward?.reason === 'end' ? PROFILE.lastAward : null
  )
  const isVictory = computed(() => result.value?.outcome === 'victory')

  const subtitle = computed(() => {
    const r = result.value

    if (!r) return ''
    const winner = r.winner ?? APP.player?.name

    if (r.type === 'culture')
      return `${winner} venceu pela cultura, com todas as culturas adotadas e ${VICTORY.cultureGoal} de cultura, na rodada ${r.round}.`
    if (r.type === 'religion')
      return `${winner} venceu pela religião, levando a sua fé à maioria das cidades de todos os impérios, na rodada ${r.round}.`
    if (r.type === 'economy')
      return `${winner} venceu pela economia, com ${VICTORY.goldGoal} de ouro, na rodada ${r.round}.`
    if (r.type === 'science')
      return `${winner} venceu pela ciência, concluindo a ${VICTORY.science.name}, na rodada ${r.round}.`
    if (r.outcome === 'victory')
      return `${APP.player?.name} é o último império de pé, na rodada ${r.round}.`
    if (r.winner) return `${r.winner} dominou o mapa na rodada ${r.round}.`

    return `Seu império caiu na rodada ${r.round}.`
  })

  const empires = computed(() => summary.getEmpires(result.value?.winner))

  const stats = computed(() => {
    const me = APP.player
    const battles = summary.getBattleStats(me)
    const row = empires.value.find((e) => e.isHuman)
    const defeated = empires.value.filter((e) => !e.isHuman && !e.isAlive)

    return [
      { label: 'Rodadas', value: result.value?.round ?? 0 },
      {
        label: 'Batalhas (V/D/E)',
        value: `${battles.won}/${battles.lost}/${battles.draws}`,
      },
      { label: 'Impérios derrotados', value: defeated.length },
      { label: 'Cidades', value: row?.cities ?? 0 },
      { label: 'Territórios', value: row?.territories ?? 0 },
      {
        label: 'Tecnologias',
        value: `${me?.technologies.length ?? 0}`,
      },
      { label: 'Tropas', value: row?.units ?? 0 },
      {
        label: 'Poder econômico',
        value: player.getEconomicPower(me),
      },
      {
        label: 'Poder militar',
        value: player.getMilitaryPower(me),
      },
    ]
  })

  const toMainMenu = () => exit({ save: false })
</script>
