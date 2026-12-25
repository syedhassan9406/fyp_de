import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import {
  clearAuthToken,
  fetchCurrentUser,
  fetchHealth,
  fetchJobStatus,
  getAuthToken,
  logoutAdmin,
  startGeneration,
  triggerWarmup,
} from "./api";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { LoginView } from "./components/LoginView";
import { RecentResults } from "./components/RecentResults";
import { SolveFromPhoto } from "./components/SolveFromPhoto";
import { ToolPanel } from "./components/ToolPanel";
import { computeStageIndex } from "./stages";
import { JobResponse, MainTabType, RecentResult, ToolType } from "./types";

interface ToolState {
  prompt: string;
  isRunning: boolean;
  stageIndex: number;
  elapsedSeconds: number;
  job: JobResponse | null;
  submitError: string | null;
}

const INITIAL_TOOL_STATE: Record<ToolType, ToolState> = {
  image: {
    prompt: "",
    isRunning: false,
    stageIndex: 0,
    elapsedSeconds: 0,
    job: null,
    submitError: null,
  },
  animation: {
    prompt: "",
    isRunning: false,
    stageIndex: 0,
    elapsedSeconds: 0,
    job: null,
    submitError: null,
  },
};

export function App() {
  const [activeTab, setActiveTab] = useState<MainTabType>("image");
  const [provider, setProvider] = useState<"mock" | "modal" | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [tools, setTools] =
    useState<Record<ToolType, ToolState>>(INITIAL_TOOL_STATE);
  const [recentResults, setRecentResults] = useState<RecentResult[]>([]);

  const [warmupState, setWarmupState] = useState<"idle" | "warming" | "ready">(
    "idle"
  );
  const [warmupSeconds, setWarmupSeconds] = useState(0);
  const [warmupError, setWarmupError] = useState<string | null>(null);

  const pollTimers = useRef<Record<ToolType, number | null>>({
    image: null,
    animation: null,
  });
  const tickTimers = useRef<Record<ToolType, number | null>>({
    image: null,
    animation: null,
  });
  const activeJobIds = useRef<Record<ToolType, string | null>>({
    image: null,
    animation: null,
  });
  const cancelledJobs = useRef<Set<string>>(new Set());

  const stopTimers = useCallback((type: ToolType) => {
    if (pollTimers.current[type] !== null) {
      window.clearInterval(pollTimers.current[type]!);
      pollTimers.current[type] = null;
    }
    if (tickTimers.current[type] !== null) {
      window.clearInterval(tickTimers.current[type]!);
      tickTimers.current[type] = null;
    }
  }, []);

  useEffect(() => {
    fetchHealth()
      .then((res) => setProvider(res.provider))
      .catch(() => setProvider(null));

    const token = getAuthToken();
    if (token) {
      fetchCurrentUser()
        .then((res) => setAuthEmail(res.email))
        .catch(() => {
          clearAuthToken();
          setAuthEmail(null);
        })
        .finally(() => setAuthChecking(false));
    } else {
      setAuthChecking(false);
    }

    return () => {
      stopTimers("image");
      stopTimers("animation");
    };
  }, [stopTimers]);

  const handleLogout = () => {
    stopTimers("image");
    stopTimers("animation");
    logoutAdmin();
    setAuthEmail(null);
    setTools(INITIAL_TOOL_STATE);
    setRecentResults([]);
  };

  useEffect(() => {
    if (warmupState !== "warming") return;
    const id = window.setInterval(() => {
      setWarmupSeconds((s) => {
        if (s + 1 >= 8 * 60) {
          setWarmupState("ready");
          return 8 * 60;
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [warmupState]);

  const handleWarmup = async () => {
    setWarmupError(null);
    try {
      await triggerWarmup();
      setWarmupSeconds(0);
      setWarmupState("warming");
    } catch (err) {
      setWarmupError(
        err instanceof Error ? err.message : "Could not reach backend."
      );
    }
  };

  const handleGenerate = async (type: ToolType) => {
    const currentPrompt = tools[type].prompt.trim();
    if (currentPrompt.length < 3 || currentPrompt.length > 400) return;

    stopTimers(type);

    setTools((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        isRunning: true,
        stageIndex: 0,
        elapsedSeconds: 0,
        job: null,
        submitError: null,
      },
    }));

    try {
      const created = await startGeneration(type, currentPrompt);
      const jobId = created.job_id;
      activeJobIds.current[type] = jobId;

      tickTimers.current[type] = window.setInterval(() => {
        setTools((prev) => {
          const cur = prev[type];
          if (!cur.isRunning) return prev;
          const nextElapsed = cur.elapsedSeconds + 1;
          const computed = computeStageIndex(type, nextElapsed, false);
          return {
            ...prev,
            [type]: {
              ...cur,
              elapsedSeconds: nextElapsed,
              stageIndex: Math.max(cur.stageIndex, computed),
            },
          };
        });
      }, 1000);

      pollTimers.current[type] = window.setInterval(async () => {
        if (cancelledJobs.current.has(jobId)) {
          stopTimers(type);
          return;
        }

        try {
          const status = await fetchJobStatus(jobId);
          if (cancelledJobs.current.has(jobId)) return;

          if (status.status === "done") {
            stopTimers(type);
            setTools((prev) => ({
              ...prev,
              [type]: {
                ...prev[type],
                isRunning: false,
                elapsedSeconds: status.elapsed_seconds,
                stageIndex: computeStageIndex(type, status.elapsed_seconds, true),
                job: status,
              },
            }));

            if (status.file_url) {
              setRecentResults((prev) => [
                {
                  id: status.job_id,
                  type,
                  prompt: currentPrompt,
                  fileUrl: status.file_url!,
                  code: status.code,
                  attempts: status.attempts,
                  elapsedSeconds: status.elapsed_seconds,
                  createdAt: new Date().toISOString(),
                },
                ...prev.filter((item) => item.id !== status.job_id),
              ]);
            }
          } else if (status.status === "failed") {
            stopTimers(type);
            setTools((prev) => ({
              ...prev,
              [type]: {
                ...prev[type],
                isRunning: false,
                elapsedSeconds: status.elapsed_seconds,
                job: status,
              },
            }));
          } else {
            setTools((prev) => {
              const cur = prev[type];
              const syncedElapsed = Math.max(
                cur.elapsedSeconds,
                status.elapsed_seconds
              );
              const computed = computeStageIndex(type, syncedElapsed, false);
              return {
                ...prev,
                [type]: {
                  ...cur,
                  elapsedSeconds: syncedElapsed,
                  stageIndex: Math.max(cur.stageIndex, computed),
                },
              };
            });
          }
        } catch {
          // Transient polling network hiccup
        }
      }, 2000);
    } catch (err) {
      stopTimers(type);
      setTools((prev) => ({
        ...prev,
        [type]: {
          ...prev[type],
          isRunning: false,
          submitError:
            err instanceof Error ? err.message : "Failed to start generation.",
        },
      }));
    }
  };

  const handleCancel = (type: ToolType) => {
    const jobId = activeJobIds.current[type];
    if (jobId) {
      cancelledJobs.current.add(jobId);
      activeJobIds.current[type] = null;
    }
    stopTimers(type);
    setTools((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        isRunning: false,
        stageIndex: 0,
        elapsedSeconds: 0,
        job: null,
        submitError: null,
      },
    }));
  };

  const handleReset = (type: ToolType) => {
    setTools((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        job: null,
        submitError: null,
      },
    }));
  };

  const handleSelectRecent = (item: RecentResult) => {
    if (tools[item.type].isRunning) {
      setActiveTab(item.type);
      return;
    }
    setActiveTab(item.type);
    setTools((prev) => ({
      ...prev,
      [item.type]: {
        ...prev[item.type],
        prompt: item.prompt,
        isRunning: false,
        submitError: null,
        job: {
          job_id: item.id,
          type: item.type,
          status: "done",
          started_at: item.createdAt,
          elapsed_seconds: item.elapsedSeconds,
          file_url: item.fileUrl,
          code: item.code,
          attempts: item.attempts,
        },
      },
    }));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg text-ink">
        <Header
          provider={provider}
          warmupState={warmupState}
          warmupSeconds={warmupSeconds}
          warmupError={warmupError}
          onWarmup={handleWarmup}
          userEmail={authEmail}
          onLogout={handleLogout}
        />

        <main className="mx-auto max-w-5xl px-4 pt-8 sm:px-6">
          {authChecking ? (
            <p className="text-base text-muted">Checking session...</p>
          ) : !authEmail ? (
            <LoginView onSuccess={(email) => setAuthEmail(email)} />
          ) : (
            <div className="max-w-[760px]">
              <div className="mb-7">
                <h1 className="font-serif text-2xl font-bold text-ink sm:text-[28px]">
                  Open-source AI tools for teaching and visual explanation
                </h1>
                <p className="mt-1.5 text-base text-muted">
                  Generate educational illustrations or 3Blue1Brown-style Manim
                  animations from a short text prompt.
                </p>
              </div>

              {/* Simple tabs with 3px green underline */}
              <div className="mb-8 flex gap-8 border-b border-line">
                <button
                  type="button"
                  onClick={() => setActiveTab("image")}
                  className={`-mb-px pb-3 text-base font-semibold transition-colors ${
                    activeTab === "image"
                      ? "border-b-[3px] border-green text-ink"
                      : "border-b-[3px] border-transparent text-muted hover:text-ink"
                  }`}
                >
                  Image
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("animation")}
                  className={`-mb-px pb-3 text-base font-semibold transition-colors ${
                    activeTab === "animation"
                      ? "border-b-[3px] border-green text-ink"
                      : "border-b-[3px] border-transparent text-muted hover:text-ink"
                  }`}
                >
                  Animation
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("solve")}
                  className={`-mb-px pb-3 text-base font-semibold transition-colors ${
                    activeTab === "solve"
                      ? "border-b-[3px] border-green text-ink"
                      : "border-b-[3px] border-transparent text-muted hover:text-ink"
                  }`}
                >
                  Solve from photo
                </button>
              </div>

              {/* Immediate tab switch without AnimatePresence mode="wait" so it never stalls blank */}
              <motion.div
                key={activeTab}
                initial={{ opacity: 0.4 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15 }}
              >
                {activeTab === "solve" ? (
                  <SolveFromPhoto />
                ) : (
                  <ToolPanel
                    type={activeTab}
                    prompt={tools[activeTab].prompt}
                    onPromptChange={(val) =>
                      setTools((prev) => ({
                        ...prev,
                        [activeTab]: {
                          ...prev[activeTab],
                          prompt: val,
                          submitError: null,
                        },
                      }))
                    }
                    isRunning={tools[activeTab].isRunning}
                    stageIndex={tools[activeTab].stageIndex}
                    elapsedSeconds={tools[activeTab].elapsedSeconds}
                    job={tools[activeTab].job}
                    submitError={tools[activeTab].submitError}
                    onGenerate={() => handleGenerate(activeTab)}
                    onCancel={() => handleCancel(activeTab)}
                    onReset={() => handleReset(activeTab)}
                  />
                )}
              </motion.div>
            </div>
          )}
        </main>

        {authEmail && (
          <RecentResults items={recentResults} onSelect={handleSelectRecent} />
        )}

        <Footer />
      </div>
    </MotionConfig>
  );
}

export default App;
