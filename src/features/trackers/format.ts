// Digits only: labels often print the IMEI in groups
export const cleanImei = (raw: string) => raw.replace(/\D/g, '')

// 15 digits whose last is the Luhn check digit of the rest (the server checks the same)
export const isImei = (raw: string): boolean => {
  const imei = cleanImei(raw)
  if (imei.length !== 15) return false
  let sum = 0
  for (let i = 0; i < 14; i++) {
    let d = Number(imei[i])
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return (10 - (sum % 10)) % 10 === Number(imei[14])
}

// "just now", "4 min ago", "3 hr ago", "2 days ago"
export const ago = (iso: string | null, now = Date.now()): string | null => {
  if (!iso) return null
  const minutes = Math.floor((now - Date.parse(iso)) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}
