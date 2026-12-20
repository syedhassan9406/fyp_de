import { motion } from "framer-motion";
import {
  ANIMATION_STAGES,
  ESTIMATED_LIMITS,
  IMAGE_STAGES,
  formatTimer,
} from "../stages";
import { ToolType } from "../types";

interface LoadingStepperProps {
  type: ToolType;
  stageIndex: number;
  elapsedSeconds: number;
  onCancel: () => void;
}

export function LoadingStepper({
  type,
  stageIndex,
  elapsedSeconds,
  onCancel,
}: LoadingStepperProps) {
  const stages = type === "image" ? IMAGE_STAGES : ANIMATION_STAGES;
  const limits = ESTIMATED_LIMITS[type];
  const lastActiveIndex = stages.length - 2;
  const clampedStage = Math.min(stageIndex, lastActiveIndex);

  const progressPct = Math.min(
    94,
    Math.round(((clampedStage + 0.6) / (stages.length - 1)) * 100)
  );
  const isOvertime = elapsedSeconds >= limits.overtimeThresholdSeconds;

  return (
    <div className="border-t border-line pt-7 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold text-ink">
          {type === "image" ? "Making image" : "Making animation"}
        </h2>
        <span className="font-mono text-sm font-medium text-ink">
          {formatTimer(elapsedSeconds)}
        </span>
      </div>

      {/* Thin 4px progress bar in marigold on mist track */}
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
          Estimated time: warm {limits.warm}, first run after idle {limits.cold}.
          Stages below are time-based estimates.
        </p>
      </div>

      {/* Plain text list of stages with current one in bold */}
      <ol className="space-y-2 text-[15px]">
        {stages.map((stage, idx) => {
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
        <p className="border-l-[3px] border-accent bg-mist/60 px-4 py-2.5 text-sm text-ink">
          Still working, the GPU is starting up. This is normal for the first
          run.
        </p>
      )}

      <div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-[4px] border border-line bg-white px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:border-ink"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
