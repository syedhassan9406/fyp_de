import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { Loader2 } from "lucide-react";
import {
  cancelPhotoJob,
  fetchPhotoJobStatus,
  resolveFileUrl,
  startOcrJob,
  startSolveJob,
} from "../api";
import {
  OCR_STAGES,
  SAMPLE_OCR_STAGES,
  SAMPLE_SOLVE_STAGES,
  SOLVE_FAST_STAGES,
  computeStageIndexFromList,
  formatTimer,
} from "../stages";
import { SolveQuality } from "../types";
import { StagePanel } from "./StagePanel";

const SAMPLE_PROBLEM_TEXT =
  "Find the minimum value of the quadratic function f(x) = x^2 + 6x + 13 by completing the square.";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIM = 1600;
const SESSION_KEY = "eduai_photo_solve_state";

type Step = 1 | 2 | 3;

interface SavedSessionState {
  step: Step;
  activeJobId: string | null;
  activeJobKind: "ocr" | "solve" | null;
  startedAtIso: string | null;
  problem: string;
  formula: string;
  quality: SolveQuality;
}

function saveSession(state: SavedSessionState | null): void {
  try {
    if (!state) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage errors
  }
}

function loadSession(): SavedSessionState | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSessionState;
  } catch {
    return null;
  }
}

function isAllowedImageFile(file: File): boolean {
  const allowedTypes = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
  if (allowedTypes.has(file.type.toLowerCase())) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

async function resizeImageToMaxDim(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") {
    return file;
  }
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    if (width <= MAX_IMAGE_DIM && height <= MAX_IMAGE_DIM) {
      return file;
    }
    const scale = Math.min(MAX_IMAGE_DIM / width, MAX_IMAGE_DIM / height);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outType =
      file.type === "image/png" || file.type === "image/webp"
        ? file.type
        : "image/jpeg";

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outType, 0.9)
    );
    if (!blob) return file;
    return new File([blob], file.name, { type: outType });
  } finally {
    bitmap.close();
  }
}

export function SolveFromPhoto() {
  const [step, setStep] = useState<Step>(1);

  // Step 1: Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2: Text & quality
  const [problem, setProblem] = useState("");
  const [formula, setFormula] = useState("");
  const [quality, setQuality] = useState<SolveQuality>("l");

  // Running job state (OCR or Solve)
  const [runningKind, setRunningKind] = useState<"ocr" | "solve" | null>(null);
  const [isSampleRun, setIsSampleRun] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [isSubmittingOcr, setIsSubmittingOcr] = useState(false);
  const [isSubmittingSolve, setIsSubmittingSolve] = useState(false);

  // Errors
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [showErrorDetail, setShowErrorDetail] = useState(false);
  const [lastFailedAction, setLastFailedAction] = useState<"ocr" | "solve" | null>(null);

  // Step 3: Result state
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<number | null>(null);
  const [finishedSeconds, setFinishedSeconds] = useState<number | null>(null);
  const [resultIsSample, setResultIsSample] = useState(false);

  const pollTimeoutRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<number | null>(null);
  const simTimeoutRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (pollTimeoutRef.current !== null) {
      window.clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    if (tickIntervalRef.current !== null) {
      window.clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
    if (simTimeoutRef.current !== null) {
      window.clearTimeout(simTimeoutRef.current);
      simTimeoutRef.current = null;
    }
  }, []);

  const resetError = () => {
    setErrorMsg(null);
    setErrorDetail(null);
    setShowErrorDetail(false);
  };

  const getCurrentStages = useCallback(() => {
    if (runningKind === "ocr") {
      return isSampleRun ? SAMPLE_OCR_STAGES : OCR_STAGES;
    }
    return isSampleRun ? SAMPLE_SOLVE_STAGES : SOLVE_FAST_STAGES;
  }, [runningKind, isSampleRun]);

  const startTicking = useCallback(
    (startMs: number, stages: typeof OCR_STAGES) => {
      if (tickIntervalRef.current !== null) {
        window.clearInterval(tickIntervalRef.current);
      }
      const initialElapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      setElapsedSeconds(initialElapsed);
      setStageIndex(computeStageIndexFromList(stages, initialElapsed, false));

      tickIntervalRef.current = window.setInterval(() => {
        const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        setElapsedSeconds(elapsed);
        setStageIndex((prev) =>
          Math.max(prev, computeStageIndexFromList(stages, elapsed, false))
        );
      }, 1000);
    },
    []
  );

  const beginPollingRealJob = useCallback(
    (
      jobId: string,
      kind: "ocr" | "solve",
      startIso: string,
      savedProblem: string,
      savedFormula: string,
      savedQuality: SolveQuality
    ) => {
      cancelledRef.current = false;
      const startMs = Date.parse(startIso) || Date.now();
      const stages = kind === "ocr" ? OCR_STAGES : SOLVE_FAST_STAGES;

      setRunningKind(kind);
      setIsSampleRun(false);
      setActiveJobId(jobId);
      setStep(kind === "ocr" ? 2 : 3);
      resetError();

      saveSession({
        step: kind === "ocr" ? 2 : 3,
        activeJobId: jobId,
        activeJobKind: kind,
        startedAtIso: startIso,
        problem: savedProblem,
        formula: savedFormula,
        quality: savedQuality,
      });

      startTicking(startMs, stages);

      const scheduleNextPoll = () => {
        if (cancelledRef.current) return;
        const elapsed = (Date.now() - startMs) / 1000;
        const delayMs = elapsed >= 120 ? 5000 : 3000;

        pollTimeoutRef.current = window.setTimeout(async () => {
          if (cancelledRef.current) return;
          try {
            const res = await fetchPhotoJobStatus(jobId);
            if (cancelledRef.current) return;

            if (res.status === "running") {
              scheduleNextPoll();
              return;
            }

            clearTimers();
            const finalElapsed = Math.max(
              0,
              Math.floor((Date.now() - startMs) / 1000)
            );
            setRunningKind(null);
            setActiveJobId(null);
            saveSession(null);

            if (res.status === "failed") {
              setLastFailedAction(kind);
              setErrorMsg(
                res.error ||
                  (kind === "ocr"
                    ? "Could not read the photo."
                    : "Could not solve the problem.")
              );
              setErrorDetail(res.detail || res.error || null);
              return;
            }

            if (kind === "ocr") {
              const recognised = (res.text || "").trim();
              const formulaText = (res.formula || "").trim();
              setProblem(recognised);
              setFormula(formulaText);
              if (!recognised && !formulaText) {
                setLastFailedAction("ocr");
                setErrorMsg("No text found. Try a clearer, closer photo.");
                setErrorDetail(null);
              }
            } else {
              setFinishedSeconds(finalElapsed);
              setAttempts(res.attempts ?? 1);
              setVideoUrl(res.file_url ? resolveFileUrl(res.file_url) : null);
              setResultIsSample(false);
            }
          } catch (err) {
            if (cancelledRef.current) return;
            // Keep polling on transient network hiccups; surface clear error if auth failed
            if (err instanceof Error && /authentication|sign in/i.test(err.message)) {
              clearTimers();
              setRunningKind(null);
              setActiveJobId(null);
              saveSession(null);
              setLastFailedAction(kind);
              setErrorMsg(err.message);
              return;
            }
            scheduleNextPoll();
          }
        }, delayMs);
      };

      scheduleNextPoll();
    },
    [clearTimers, startTicking]
  );

  // Restore active job from sessionStorage on mount
  useEffect(() => {
    const saved = loadSession();
    if (saved && saved.activeJobId && saved.activeJobKind && saved.startedAtIso) {
      setProblem(saved.problem || "");
      setFormula(saved.formula || "");
      setQuality(saved.quality || "l");
      beginPollingRealJob(
        saved.activeJobId,
        saved.activeJobKind,
        saved.startedAtIso,
        saved.problem || "",
        saved.formula || "",
        saved.quality || "l"
      );
    }
    return () => {
      clearTimers();
    };
  }, [beginPollingRealJob, clearTimers]);

  // Cleanup object URL when preview changes
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleSelectFile = (file: File | null) => {
    resetError();
    if (!file) return;
    if (!isAllowedImageFile(file)) {
      setErrorMsg("Unsupported file type. Please upload a JPG, PNG, or WebP photo.");
      setErrorDetail(`Received: ${file.type || file.name}`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg("Photo is too large. Please choose an image under 5 MB.");
      setErrorDetail(`File size: ${(file.size / (1024 * 1024)).toFixed(2)} MB`);
      return;
    }

    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setIsSampleMode(false);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] || null;
    handleSelectFile(file);
  };

  const handleRemovePhoto = () => {
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsSampleMode(false);
    resetError();
  };

  const runRealOcr = async (fileToUpload: File) => {
    clearTimers();
    resetError();
    setLastFailedAction(null);
    setIsSubmittingOcr(true);
    try {
      const resized = await resizeImageToMaxDim(fileToUpload);
      if (resized.size > MAX_UPLOAD_BYTES) {
        setErrorMsg("Photo is still larger than 5 MB after resizing. Please crop closer.");
        return;
      }
      const { job_id } = await startOcrJob(resized);
      const nowIso = new Date().toISOString();
      beginPollingRealJob(job_id, "ocr", nowIso, "", "", quality);
    } catch (err) {
      setLastFailedAction("ocr");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not reach the backend to read the photo."
      );
      setErrorDetail(err instanceof Error ? err.stack || err.message : null);
    } finally {
      setIsSubmittingOcr(false);
    }
  };

  const handleTrySample = () => {
    clearTimers();
    resetError();
    setLastFailedAction(null);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setIsSampleMode(true);
    setPreviewUrl("/sample-problem.jpg");

    cancelledRef.current = false;
    const startMs = Date.now();
    setRunningKind("ocr");
    setIsSampleRun(true);
    setActiveJobId(null);
    setStep(2);
    startTicking(startMs, SAMPLE_OCR_STAGES);

    simTimeoutRef.current = window.setTimeout(() => {
      if (cancelledRef.current) return;
      clearTimers();
      setRunningKind(null);
      setIsSampleRun(false);
      setProblem(SAMPLE_PROBLEM_TEXT);
      setFormula("");
    }, 6000);
  };

  const handleSolve = async () => {
    if (isSubmittingSolve) return;
    const trimmed = problem.trim();
    resetError();
    setLastFailedAction(null);

    if (trimmed.length < 5) {
      setErrorMsg("Please enter a math problem of at least 5 characters.");
      return;
    }
    if (trimmed.length > 2000) {
      setErrorMsg("Problem text is too long (maximum 2000 characters).");
      return;
    }

    setIsSubmittingSolve(true);

    // Simulated sample run ONLY if sample photo was used and text is unchanged
    if (isSampleMode && trimmed === SAMPLE_PROBLEM_TEXT) {
      clearTimers();
      cancelledRef.current = false;
      const startMs = Date.now();
      setRunningKind("solve");
      setIsSampleRun(true);
      setActiveJobId(null);
      setStep(3);
      setIsSubmittingSolve(false);
      startTicking(startMs, SAMPLE_SOLVE_STAGES);

      simTimeoutRef.current = window.setTimeout(() => {
        if (cancelledRef.current) return;
        clearTimers();
        setRunningKind(null);
        setIsSampleRun(false);
        setFinishedSeconds(20);
        setAttempts(null);
        setVideoUrl("/sample-solution.mp4");
        setResultIsSample(true);
      }, 20000);
      return;
    }

    // Real backend solve
    clearTimers();
    try {
      const { job_id } = await startSolveJob(trimmed, quality);
      const nowIso = new Date().toISOString();
      beginPollingRealJob(job_id, "solve", nowIso, trimmed, formula, quality);
    } catch (err) {
      setLastFailedAction("solve");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not reach the backend to start solving."
      );
      setErrorDetail(err instanceof Error ? err.stack || err.message : null);
    } finally {
      setIsSubmittingSolve(false);
    }
  };

  const handleCancel = async () => {
    cancelledRef.current = true;
    setCancelling(true);
    clearTimers();

    const jobToCancel = activeJobId;
    const kind = runningKind;
    setRunningKind(null);
    setActiveJobId(null);
    setIsSampleRun(false);
    saveSession(null);

    if (jobToCancel) {
      try {
        await cancelPhotoJob(jobToCancel);
      } catch {
        // Ignore cancel errors
      }
    }

    setCancelling(false);
    if (kind === "ocr") {
      setStep(1);
    } else if (kind === "solve") {
      setStep(2);
    }
  };

  const handleRetry = () => {
    if (lastFailedAction === "ocr" && selectedFile) {
      runRealOcr(selectedFile);
    } else if (lastFailedAction === "solve") {
      handleSolve();
    } else {
      resetError();
    }
  };

  const handleStartOver = () => {
    cancelledRef.current = true;
    clearTimers();
    saveSession(null);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setStep(1);
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsSampleMode(false);
    setProblem("");
    setFormula("");
    setQuality("l");
    setRunningKind(null);
    setIsSampleRun(false);
    setActiveJobId(null);
    setElapsedSeconds(0);
    setStageIndex(0);
    setVideoUrl(null);
    setAttempts(null);
    setFinishedSeconds(null);
    setResultIsSample(false);
    setLastFailedAction(null);
    setIsSubmittingOcr(false);
    setIsSubmittingSolve(false);
    resetError();
  };

  const stepItems: { num: Step; label: string }[] = [
    { num: 1, label: "1 Photo" },
    { num: 2, label: "2 Check text" },
    { num: 3, label: "3 Video" },
  ];

  return (
    <div className="max-w-[760px] space-y-6">
      {/* 3-step header */}
      <nav aria-label="Solve from photo steps" className="flex flex-wrap gap-6 border-b border-line pb-3">
        {stepItems.map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          return (
            <span
              key={item.num}
              aria-current={isCurrent ? "step" : undefined}
              className={
                isCurrent
                  ? "text-sm font-bold text-green"
                  : isDone
                  ? "text-sm font-medium text-ink"
                  : "text-sm text-muted"
              }
            >
              {item.label}
            </span>
          );
        })}
      </nav>

      {/* Friendly error card */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-[4px] border border-error/40 bg-white p-4 space-y-2.5"
        >
          <p className="text-sm font-semibold text-error">{errorMsg}</p>
          <div className="flex flex-wrap items-center gap-3">
            {lastFailedAction && (
              <button
                type="button"
                onClick={handleRetry}
                className="rounded-[4px] bg-accent px-4 py-1.5 text-sm font-semibold text-ink hover:opacity-90"
              >
                Retry
              </button>
            )}
            {errorDetail && (
              <button
                type="button"
                onClick={() => setShowErrorDetail((v) => !v)}
                className="text-sm font-medium text-green underline"
              >
                {showErrorDetail ? "Hide details" : "Details"}
              </button>
            )}
          </div>
          {showErrorDetail && errorDetail && (
            <pre className="max-h-40 overflow-auto rounded-[4px] border border-line bg-bg p-3 font-mono text-xs text-error whitespace-pre-wrap">
              {errorDetail}
            </pre>
          )}
        </div>
      )}

      {/* STEP 1: PHOTO */}
      {step === 1 && !runningKind && (
        <div className="space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-[4px] border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? "border-green bg-mist/60"
                : "border-line bg-white"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
              className="sr-only"
              id="photo-upload-input"
            />

            {!previewUrl ? (
              <div className="space-y-3">
                <p className="text-base font-medium text-ink">
                  Drag and drop a photo of your math problem here
                </p>
                <p className="text-sm text-muted">
                  JPG, PNG, or WebP up to 5 MB
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <label
                    htmlFor="photo-upload-input"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className="cursor-pointer rounded-[4px] bg-accent px-5 py-2 text-sm font-semibold text-ink hover:opacity-90"
                  >
                    Choose photo or camera
                  </label>
                  <button
                    type="button"
                    onClick={handleTrySample}
                    className="rounded-[4px] border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:border-ink"
                  >
                    Try with the sample photo
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <img
                  src={previewUrl}
                  alt="Selected math problem"
                  className="mx-auto max-h-72 rounded-[4px] border border-line object-contain"
                />
                <div className="flex flex-wrap justify-center gap-3">
                  {selectedFile && (
                    <button
                      type="button"
                      disabled={isSubmittingOcr}
                      onClick={() => runRealOcr(selectedFile)}
                      className="inline-flex items-center gap-2 rounded-[4px] bg-accent px-5 py-2 text-sm font-semibold text-ink transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {isSubmittingOcr && (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      )}
                      {isSubmittingOcr ? "Reading photo..." : "Read problem from photo"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSubmittingOcr}
                    onClick={handleRemovePhoto}
                    className="rounded-[4px] border border-line bg-white px-4 py-2 text-sm font-medium text-ink transition-all hover:border-ink active:scale-[0.98] disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Selectable Sample Preset for Teachers */}
          <div className="rounded-[4px] border border-line bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Sample preset for teachers
                </h3>
                <p className="text-xs text-muted">
                  Select this pre-loaded textbook problem to preview the full
                  animation flow instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTrySample}
                className="rounded-[4px] border border-green bg-mist/60 px-3.5 py-1.5 text-sm font-semibold text-green transition-all hover:bg-mist active:scale-[0.98]"
              >
                Use sample photo
              </button>
            </div>
            <button
              type="button"
              onClick={handleTrySample}
              className="group flex w-full flex-col gap-3 rounded-[4px] border border-line bg-bg/60 p-3 text-left transition-all hover:border-green active:scale-[0.99] sm:flex-row sm:items-center"
            >
              <img
                src="/sample-problem.jpg"
                alt="Sample quadratic problem: Find the minimum value of f(x) = x^2 + 6x + 13"
                className="h-20 w-full rounded-[4px] border border-line bg-white object-contain sm:w-44 shrink-0"
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink group-hover:text-green">
                  Exercise 5.1 — Completing the square
                </p>
                <p className="text-xs text-muted">
                  “{SAMPLE_PROBLEM_TEXT}”
                </p>
              </div>
            </button>
          </div>

          <div className="rounded-[4px] border-l-[3px] border-green bg-mist/60 px-4 py-3 text-sm text-ink">
            Crop to one problem, good light. Printed text works best; handwriting
            may need corrections.
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                resetError();
                setIsSampleMode(false);
                setStep(2);
              }}
              className="text-sm font-medium text-green underline hover:text-ink"
            >
              Type the problem instead
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: CHECK TEXT */}
      {step === 2 && (
        <div className="space-y-5">
          {runningKind === "ocr" ? (
            <>
              <StagePanel
                title="Reading the photo"
                stages={getCurrentStages()}
                stageIndex={stageIndex}
                elapsedSeconds={elapsedSeconds}
                estimateText={
                  isSampleRun
                    ? "about 6 seconds (simulated sample)."
                    : "10 to 30 seconds when warm, 1 to 4 minutes after idle."
                }
                overtimeSeconds={isSampleRun ? 999 : 240}
                onCancel={handleCancel}
                cancelling={cancelling}
              />
              {/* Skeleton placeholder where the text box will appear */}
              <div aria-hidden="true" className="space-y-2 pt-2 animate-pulse">
                <div className="h-4 w-40 rounded-[4px] bg-mist" />
                <div className="h-28 w-full rounded-[4px] bg-mist" />
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {previewUrl && (
                <div className="flex items-center gap-4">
                  <img
                    src={previewUrl}
                    alt="Problem photo preview"
                    className="h-20 w-auto rounded-[4px] border border-line object-contain bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-sm font-medium text-green underline hover:text-ink"
                  >
                    Change photo
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="problem-text"
                    className="block text-sm font-semibold text-ink"
                  >
                    Problem text
                  </label>
                  {formula && formula !== problem.trim() && (
                    <button
                      type="button"
                      onClick={() => setProblem(formula)}
                      className="text-sm font-medium text-green underline hover:text-ink"
                    >
                      Use formula reading instead
                    </button>
                  )}
                </div>
                <textarea
                  id="problem-text"
                  rows={5}
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  placeholder="Enter or edit the math problem here..."
                  className="w-full rounded-[4px] border border-line bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60"
                />
                <p className="text-xs text-muted">
                  OCR can make mistakes. Please fix anything wrong before
                  continuing.
                </p>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-ink">
                  Video quality
                </legend>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
                    <input
                      type="radio"
                      name="solve-quality"
                      value="l"
                      checked={quality === "l"}
                      onChange={() => setQuality("l")}
                    />
                    Fast (480p)
                  </label>
                  <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
                    <input
                      type="radio"
                      name="solve-quality"
                      value="m"
                      checked={quality === "m"}
                      onChange={() => setQuality("m")}
                    />
                    HD (720p, slower)
                  </label>
                </div>
              </fieldset>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={isSubmittingSolve}
                  onClick={handleSolve}
                  className="inline-flex items-center gap-2 rounded-[4px] bg-accent px-6 py-2.5 text-base font-semibold text-ink transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmittingSolve && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {isSubmittingSolve ? "Solving..." : "Solve and make video"}
                </button>
                <button
                  type="button"
                  disabled={isSubmittingSolve}
                  onClick={handleStartOver}
                  className="rounded-[4px] border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink transition-all hover:border-ink active:scale-[0.98] disabled:opacity-50"
                >
                  Start over
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: VIDEO & WRITTEN SOLUTION */}
      {step === 3 && (
        <div className="space-y-5">
          {runningKind === "solve" ? (
            <>
              <StagePanel
                title="Solving and making video"
                stages={getCurrentStages()}
                stageIndex={stageIndex}
                elapsedSeconds={elapsedSeconds}
                estimateText={
                  isSampleRun
                    ? "about 20 seconds (simulated sample)."
                    : quality === "m"
                    ? "8 to 15 minutes when warm, 15 to 30 minutes after idle (HD 720p is slower than Fast 480p)."
                    : "5 to 10 minutes when warm, 10 to 25 minutes after idle. HD is slower."
                }
                overtimeSeconds={isSampleRun ? 999 : quality === "m" ? 900 : 720}
                onCancel={handleCancel}
                cancelling={cancelling}
              />
              {/* Skeleton placeholder where the video & solution will appear */}
              <div aria-hidden="true" className="space-y-3 pt-2 animate-pulse">
                <div className="h-64 w-full rounded-[4px] bg-mist" />
                <div className="h-10 w-64 rounded-[4px] bg-mist" />
                <div className="h-24 w-full rounded-[4px] bg-mist" />
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  {finishedSeconds !== null && (
                    <span className="font-medium text-ink">
                      Finished in {formatTimer(finishedSeconds)}
                    </span>
                  )}
                  {!resultIsSample && attempts !== null && (
                    <span>Attempts: {attempts}</span>
                  )}
                  {!resultIsSample && attempts !== null && attempts > 1 && (
                    <span className="rounded-[4px] bg-mist px-2.5 py-0.5 text-xs font-semibold text-green">
                      Fixed automatically after {attempts} attempt(s)
                    </span>
                  )}
                  {resultIsSample && (
                    <span className="rounded-[4px] bg-mist px-2.5 py-0.5 text-xs font-medium text-muted">
                      Sample result (pre-recorded)
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleStartOver}
                  className="rounded-[4px] border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-ink hover:border-ink"
                >
                  Start over
                </button>
              </div>

              {videoUrl && (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-[4px] border border-line bg-result-frame">
                    <video
                      src={videoUrl}
                      controls
                      className="w-full max-h-[440px]"
                    />
                  </div>
                  <div>
                    <a
                      href={videoUrl}
                      download="eduai-solution.mp4"
                      className="inline-block rounded-[4px] border border-line bg-white px-4 py-1.5 text-sm font-medium text-green underline hover:border-ink hover:text-ink"
                    >
                      Download MP4
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
