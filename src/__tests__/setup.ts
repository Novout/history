import { beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// Toasts need the Vue plugin to be installed; tests only care that they are called.
const toast = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}

vi.mock('vue-toastification', () => ({
  useToast: () => toast,
  POSITION: {},
}))

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})
