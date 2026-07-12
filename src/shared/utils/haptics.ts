import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

export const hapticLight = async () => {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Silently ignore — haptics are a nice-to-have, never block UI
  }
}

export const hapticMedium = async () => {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Medium })
  } catch {
    // Silently ignore — haptics are a nice-to-have, never block UI
  }
}

export const hapticHeavy = async () => {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Heavy })
  } catch {
    // Silently ignore — haptics are a nice-to-have, never block UI
  }
}