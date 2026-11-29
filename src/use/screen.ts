import { useMediaQuery } from '@vueuse/core'
import { Ref } from 'vue'

/** Widths below this are phones: the HUD gets compact (Tailwind's `md`). */
export const MOBILE_MAX_WIDTH = 767
/** Heights below this are phones lying on their side. */
export const MOBILE_MAX_HEIGHT = 500

const MOBILE_QUERY = `(max-width: ${MOBILE_MAX_WIDTH}px), (max-height: ${MOBILE_MAX_HEIGHT}px)`

let isMobile: Ref<boolean> | null = null

/**
 * The screen size the HUD follows. `isMobile` is true on phone-sized
 * screens: narrower than `md`, or lying on their side (low); one shared
 * query for the whole app.
 */
export const useScreen = () => {
  isMobile ??= useMediaQuery(MOBILE_QUERY)

  return { isMobile }
}

/** Read once, outside components (the Pixi setup). */
export const isMobileScreen = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.(MOBILE_QUERY).matches
