import { ESTIMATED_LIMITS } from "../stages";
import { JobResponse, ToolType } from "../types";
import { LoadingStepper } from "./LoadingStepper";
import { ResultView } from "./ResultView";

const EXAMPLE_PROMPTS: Record<ToolType, string[]> = {
  image: [
    "A teacher explaining photosynthesis on a whiteboard, photorealistic",
    "A cozy university library at sunset",
    "Diagram of a plant cell with glowing organelles, educational illustration",
    "Students collaborating around a futuristic robotics lab table",
  ],
  animation: [
    "Explain eigenvectors with a linear transformation: show a plane, apply the matrix [[2,1],[1,2]], and show which vectors keep their direction",
    "Show how a derivative is the slope of a tangent line using a moving secant on y = x squared / 4",
    "Show why the area of a circle is pi r squared by rearranging 16 sectors into a rectangle",
    "Prove the Pythagorean theorem with squares on a 3-4-5 triangle",
    "Animate bubble sort on 5, 2, 9, 1, 7, 3",
  ],
};

const WHY_SLOW_TEXT: Record<ToolType, string> = {
  image:
    "When the GPU is idle, Modal starts a fresh container and loads Z-Image Turbo into memory (estimated 1–3 minutes). Once warm, subsequent images finish in about 5–15 seconds.",
  animation:
    "A cold start wakes the GPU, loads a 27B language model, writes Manim code, renders the video, and fixes errors up to 3 times (estimated 5–12 minutes). Once warm, animations usually finish in about 1–3 minutes.",
};

interface ToolPanelProps {
  type: ToolType;
  prompt: string;
  onPromptChange: (value: string) => void;
  isRunning: boolean;
  stageIndex: number;
  elapsedSeconds: number;
  job: JobResponse | null;
  submitError: string | null;
  onGenerate: () => void;
  onCancel: () => void;
  onReset: () => void;
}

export function ToolPanel({
  type,
  prompt,
  onPromptChange,
  isRunning,
  stageIndex,
  elapsedSeconds,
  job,
  submitError,
  onGenerate,
  onCancel,
  onReset,
}: ToolPanelProps) {
  const trimmedLen = prompt.trim().length;
  const isPromptValid = trimmedLen >= 3 && trimmedLen <= 400;
  const limits = ESTIMATED_LIMITS[type];

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor={`prompt-${type}`}
            className="text-base font-semibold text-ink"
          >
            {type === "image"
              ? "Describe the educational image you want to create"
              : "Describe the math or computer science concept to animate"}
          </label>
          <span
            className={`font-mono text-xs ${
              trimmedLen > 400 ? "text-error" : "text-muted"
            }`}
          >
            {prompt.length} / 400
          </span>
        </div>

        <textarea
          id={`prompt-${type}`}
          rows={3}
          maxLength={420}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          disabled={isRunning}
          placeholder={
            type === "image"
              ? "A teacher explaining photosynthesis on a whiteboard, photorealistic"
              : "Explain the Pythagorean theorem visually"
          }
          className="w-full resize-none rounded-[4px] border border-line bg-white p-4 text-base text-ink placeholder:text-muted/65 disabled:opacity-60"
        />

        {/* Example prompts as clean underlined green links */}
        <div className="space-y-2 pt-1">
          <p className="text-sm font-medium text-muted">Example prompts:</p>
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {EXAMPLE_PROMPTS[type].map((example) => (
              <li key={example}>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onPromptChange(example)}
                  className="text-left text-sm leading-snug text-green underline decoration-green/50 underline-offset-4 hover:text-ink hover:decoration-ink disabled:opacity-50"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {submitError && (
          <p className="text-sm font-medium text-error">{submitError}</p>
        )}

        <div className="pt-2">
          <button
            type="button"
            disabled={isRunning || !isPromptValid}
            onClick={onGenerate}
            className="rounded-[4px] bg-accent px-6 py-2.5 text-base font-semibold text-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning
              ? "Working..."
              : type === "image"
              ? "Make image"
              : "Make animation"}
          </button>
        </div>

        {/* Editorial callout for estimated time & why first run is slow */}
        <div className="border-t border-line pt-6">
          <div className="border-l-[3px] border-green bg-mist/60 px-4 py-3 text-sm text-muted space-y-1.5">
            <p>
              <span className="font-semibold text-ink">Estimated time:</span>{" "}
              warm {limits.warm}, first run after idle {limits.cold}.
            </p>
            <p>
              <span className="font-semibold text-ink">
                Why is the first run slow?
              </span>{" "}
              {WHY_SLOW_TEXT[type]}
            </p>
          </div>
        </div>
      </div>

      {/* Stepper or Result */}
      {isRunning && (
        <LoadingStepper
          type={type}
          stageIndex={stageIndex}
          elapsedSeconds={elapsedSeconds}
          onCancel={onCancel}
        />
      )}

      {!isRunning && job && (job.status === "done" || job.status === "failed") && (
        <ResultView
          type={type}
          job={job}
          prompt={prompt}
          onRetry={onGenerate}
          onReset={onReset}
        />
      )}
    </div>
  );
}
