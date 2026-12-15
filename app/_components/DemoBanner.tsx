/** Public-demo notice, always visible on /login and on every app page. Not dismissible. */
export function DemoBanner({ resetIntervalHours }: { resetIntervalHours: number | null }) {
  const reset =
    resetIntervalHours === null
      ? 'The data is fictional.'
      : `The data is fictional and resets every ${resetIntervalHours} ${resetIntervalHours === 1 ? 'hour' : 'hours'}.`
  return (
    <aside role="note" aria-label="Public demo notice" className="bg-accent text-on-accent">
      <p className="mx-auto max-w-[1200px] px-6 py-2 text-center text-xs leading-snug font-medium sm:text-[13px]">
        <strong className="font-semibold">This is a public demo.</strong> Anyone can sign in as any user, including the admin, to try every flow.{' '}
        {reset} Every action is recorded, malicious ones included. In a real deployment the admin role would come from the identity provider.
      </p>
    </aside>
  )
}
