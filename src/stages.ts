import { ToolType } from "./types";

export interface StageStep {
  label: string;
  description: string;
  minSeconds: number;
}

export const IMAGE_STAGES: StageStep[] = [
  {
    label: "Sending prompt",
    description: "Packaging your text prompt for Z-Image Turbo.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU (if idle)",
    description: "Allocating a cloud GPU container if it was asleep.",
    minSeconds: 1,
  },
  {
    label: "Loading the model",
    description: "Preparing Z-Image Turbo weights in GPU memory.",
    minSeconds: 4,
  },
  {
    label: "Painting the image (8 steps)",
    description: "Running 8 fast diffusion steps to synthesize your image.",
    minSeconds: 7,
  },
  {
    label: "Done",
    description: "Your image is ready!",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];

export const ANIMATION_STAGES: StageStep[] = [
  {
    label: "Sending prompt",
    description: "Sending your concept to the Manim animation pipeline.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU",
    description: "Starting the GPU container for Qwen3.8 + Manim.",
    minSeconds: 2,
  },
  {
    label: "Loading the 27B model",
    description: "Loading the 27B language model into GPU memory.",
    minSeconds: 8,
  },
  {
    label: "AI is writing Manim code",
    description: "Drafting a 3Blue1Brown-style Python Manim scene.",
    minSeconds: 16,
  },
  {
    label: "Rendering the video",
    description: "Compiling scenes and frames into an MP4 video.",
    minSeconds: 24,
  },
  {
    label: "Checking and fixing errors (if needed)",
    description: "Verifying the render and auto-fixing up to 3 attempts.",
    minSeconds: 33,
  },
  {
    label: "Done",
    description: "Your animation is ready!",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];

export const ESTIMATED_LIMITS: Record<
  ToolType,
  { warm: string; cold: string; overtimeThresholdSeconds: number }
> = {
  image: {
    warm: "5–15 seconds",
    cold: "1–3 minutes",
    overtimeThresholdSeconds: 180,
  },
  animation: {
    warm: "1–3 minutes",
    cold: "5–12 minutes",
    overtimeThresholdSeconds: 720,
  },
};

export function computeStageIndex(
  type: ToolType,
  elapsedSeconds: number,
  isDone: boolean
): number {
  const stages = type === "image" ? IMAGE_STAGES : ANIMATION_STAGES;
  if (isDone) {
    return stages.length - 1;
  }
  const lastBeforeDone = stages.length - 2;
  let idx = 0;
  for (let i = 0; i <= lastBeforeDone; i++) {
    if (elapsedSeconds >= stages[i].minSeconds) {
      idx = i;
    }
  }
  return idx;
}

export function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
