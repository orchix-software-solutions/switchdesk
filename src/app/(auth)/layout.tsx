export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-panel border border-line bg-surface p-6">
        <p className="mb-6 text-section text-ink">Switchdesk</p>
        {children}
      </div>
    </main>
  );
}
