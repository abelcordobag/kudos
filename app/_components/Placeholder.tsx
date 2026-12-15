export function Placeholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-slate-600 dark:text-slate-400">{children}</p>
    </section>
  )
}
