export default function Home() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-6 sm:px-10">
      <header className="flex items-center gap-3 border-b border-border py-6">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-control bg-primary font-bold text-white"
        >
          V
        </span>
        <span className="text-xl font-semibold">VocaStep</span>
      </header>
      <main
        id="main-content"
        className="flex flex-1 items-center py-12 sm:py-16"
      >
        <section
          aria-labelledby="welcome-title"
          className="w-full max-w-2xl space-y-6 rounded-panel border border-border bg-surface p-6 shadow-sm sm:p-10"
        >
          <p className="text-sm font-semibold text-primary">
            A Vocabulary Learning Platform
          </p>
          <h1
            id="welcome-title"
            className="text-3xl font-bold leading-tight sm:text-4xl"
          >
            A new step in your vocabulary journey.
          </h1>
          <p className="max-w-xl leading-relaxed text-text-muted">
            VocaStep is taking shape as a friendly place to practise English
            vocabulary at your chosen level.
          </p>
          <p className="rounded-control bg-primary-soft p-4 text-sm leading-relaxed">
            We are building the foundation. Sign-in, learning activities and
            progress reports will be available in a future release.
          </p>
        </section>
      </main>
      <footer className="border-t border-border py-6 text-sm text-text-muted">
        VocaStep · One step at a time.
      </footer>
    </div>
  );
}
