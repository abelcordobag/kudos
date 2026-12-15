export function ProblemMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section role="alert" className="mx-auto max-w-md space-y-2 rounded-2xl border border-slate-200 p-6 text-center dark:border-slate-800">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-slate-600 dark:text-slate-400">{children}</p>
    </section>
  )
}
