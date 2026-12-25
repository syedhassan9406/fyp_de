import { formatTimer } from "../stages";

interface HeaderProps {
  provider: "mock" | "modal" | null;
  warmupState: "idle" | "warming" | "ready";
  warmupSeconds: number;
  warmupError: string | null;
  onWarmup: () => void;
  userEmail?: string | null;
  onLogout?: () => void;
}

export function Header({
  provider,
  warmupState,
  warmupSeconds,
  warmupError,
  onWarmup,
  userEmail,
  onLogout,
}: HeaderProps) {
  const remainingSeconds = Math.max(0, 8 * 60 - warmupSeconds);

  return (
    <header className="w-full bg-green text-white border-b-[3px] border-accent">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-2xl font-bold tracking-normal text-white">
              EduAI Studio
            </span>
            {provider && (
              <span className="text-sm text-white/75">
                {provider === "modal" ? "Modal GPU" : "Mock demo"}
              </span>
            )}
          </div>

          {userEmail && (
            <div className="flex flex-col items-start sm:items-end gap-1">
              <div className="flex flex-wrap items-center gap-3">
                {warmupState !== "idle" && (
                  <span className="text-sm text-white/95">
                    Warming up, usually ready in 3 to 8 minutes (
                    {formatTimer(remainingSeconds)})
                  </span>
                )}

                <button
                  type="button"
                  onClick={onWarmup}
                  disabled={warmupState === "warming"}
                  title="Click 5 minutes before the demo so results are fast."
                  className="rounded-[4px] border border-white/80 bg-transparent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Warm up GPUs
                </button>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="rounded-[4px] border border-white/50 bg-transparent px-3 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    Sign out
                  </button>
                )}
              </div>
              <p className="text-xs text-white/75">
                Click 5 minutes before the demo so results are fast.
              </p>
              {warmupError && (
                <p className="text-xs text-accent">{warmupError}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
