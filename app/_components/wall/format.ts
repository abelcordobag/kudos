/** Date and time of a kudo in the company time zone, the same on server and client. */
export const formatKudoDate = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

export const formatResetDate = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(new Date(iso))

/** "2026-12" → "December" (the round's name; the key is already in the company time zone). */
export const monthName = (monthKey: string) => {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(year, month - 1, 15)))
}

/** Points as the design shows them: "+20 XP". */
export const xp = (points: number) => `${points} XP`
