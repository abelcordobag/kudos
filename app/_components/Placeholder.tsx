export function Placeholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h1 className="font-display text-[26px]">{title}</h1>
      <p className="text-muted">{children}</p>
    </section>
  )
}
