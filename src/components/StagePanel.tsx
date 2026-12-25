import { useState } from "react";
import { motion } from "framer-motion";
import { StageStep, formatTimer } from "../stages";

interface StagePanelProps {
  title: string;
  stages: StageStep[];
  stageIndex: number;
  elapsedSeconds: number;
  estimateText: string;
  overtimeSeconds: number;
  onCancel: () => void;
  cancelling?: boolean;
}

export function StagePanel({
  title,
  stages,
  stageIndex,
  elapsedSeconds,
  estimateText,
  overtimeSeconds,
  onCancel,
  cancelling = false,
}: StagePanelProps) {
  const [showExplain, setShowExplain] = useState(false);

  const lastActiveIndex = Math.max(0, stages.length - 2);
  const clampedStage = Math.min(stageIndex, lastActiveIndex);

  const progressPct = Math.min(
    94,
    Math.round(((clampedStage + 0.6) / Math.max(1, stages.length - 1)) * 100)
  );
  const isOvertime = elapsedSeconds >= overtimeSeconds;
  const activeStages = stages.slice(0, -1);

  return (
    <div className="border-t border-line pt-7 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold text-ink">{title}</h2>
        <span
          aria-live="polite"
          className="font-mono text-sm font-medium text-ink"
        >
          {formatTimer(elapsedSeconds)}
        </span>
      </div>

      {/* Thin 4px progress bar */}
      <div>
        <div className="h-1 w-full overflow-hidden rounded-[4px] bg-mist">
          <motion.div
            className="h-full bg-accent"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          />
        </div>
        <p className="mt-2.5 text-sm text-muted">
          Estimated time: {estimateText} Stages below are estimated by elapsed
          time.
        </p>
      </div>

      {/* Stage list */}
      <ol className="space-y-2 text-[15px]" aria-live="polite">
        {activeStages.map((stage, idx) => {
          const isCompleted = idx < clampedStage;
          const isCurrent = idx === clampedStage;
          return (
            <motion.li
              key={stage.label}
              layout="position"
              transition={{ duration: 0.2 }}
              className={
                isCurrent
                  ? "border-l-[3px] border-accent pl-3 font-bold text-ink"
                  : isCompleted
                  ? "pl-3.5 text-muted"
                  : "pl-3.5 text-muted/60"
              }
            >
              <span>
                {idx + 1}. {stage.label}
              </span>
              {isCurrent && (
                <span className="block text-sm font-normal text-muted">
                  {stage.description}
                </span>
              )}
            </motion.li>
          );
        })}
      </ol>

      {isOvertime && (
        <p
          role="status"
          aria-live="polite"
          className="border-l-[3px] border-accent bg-mist/60 px-4 py-2.5 text-sm text-ink"
        >
          Still working. The GPU may be starting up or retrying. This is normal
          for the first run.
        </p>
      )}

      {/* Expandable plain-language stage explanation */}
      <div>
        <button
          type="button"
          onClick={() => setShowExplain((v) => !v)}
          aria-expanded={showExplain}
          className="text-sm font-medium text-green underline hover:text-ink"
        >
          {showExplain ? "Hide stage details" : "What is happening now?"}
        </button>
        {showExplain && (
          <ul className="mt-2.5 space-y-1.5 rounded-[4px] border border-line bg-white p-3.5 text-sm text-muted">
            {activeStages.map((stage, idx) => (
              <li key={stage.label}>
                <span className="font-semibold text-ink">
                  {idx + 1}. {stage.label}:
                </span>{" "}
                {stage.description}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs text-muted">
          Keep this tab open while your job runs.
        </p>
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          className="rounded-[4px] border border-line bg-white px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:border-ink disabled:opacity-50"
        >
          {cancelling ? "Cancelling..." : "Cancel"}
        </button>
      </div>
    </div>
  );
}
