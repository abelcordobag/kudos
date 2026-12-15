/** Public-demo notice, always visible on /login and on every app page. Not dismissible. */
export function DemoBanner({ resetIntervalHours }: { resetIntervalHours: number | null }) {
  const reset =
    resetIntervalHours === null
      ? 'The data is fictional.'
      : `The data is fictional and resets every ${resetIntervalHours} ${resetIntervalHours === 1 ? 'hour' : 'hours'}.`
  return (
    <aside
      role="note"
      aria-label="Public demo notice"
      className="border-b border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100"
    >
      <p className="mx-auto max-w-5xl px-4 py-2 text-xs leading-relaxed sm:text-sm">
        <strong className="font-semibold">This is a public demo.</strong> Anyone can sign in as any user, including the admin, to try every flow.{' '}
        {reset} Every action is recorded, malicious ones included. In a real deployment the admin role would come from the identity provider.
      </p>
    </aside>
  )
}
