export function ProblemMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section role="alert" className="mx-auto max-w-md space-y-2 rounded-[20px] border border-line bg-surface p-6 text-center">
      <h1 className="font-display text-xl">{title}</h1>
      <p className="text-muted">{children}</p>
    </section>
  )
}
