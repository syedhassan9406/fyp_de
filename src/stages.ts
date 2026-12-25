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

export function computeStageIndexFromList(
  stages: StageStep[],
  elapsedSeconds: number,
  isDone: boolean
): number {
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

export const OCR_STAGES: StageStep[] = [
  {
    label: "Uploading the photo",
    description: "Sending your resized photo securely to the server.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU if idle",
    description: "Starting the cloud OCR GPU container if it was asleep.",
    minSeconds: 5,
  },
  {
    label: "Loading the reading model",
    description: "Loading the vision-language model to read math notation.",
    minSeconds: 60,
  },
  {
    label: "Reading text and formulas",
    description: "Extracting the problem statement and mathematical expressions.",
    minSeconds: 120,
  },
  {
    label: "Done",
    description: "Text recognised.",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];

export const SAMPLE_OCR_STAGES: StageStep[] = [
  {
    label: "Uploading the photo",
    description: "Preparing the sample problem photo.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU if idle",
    description: "Simulating GPU container startup.",
    minSeconds: 1,
  },
  {
    label: "Loading the reading model",
    description: "Simulating OCR model initialization.",
    minSeconds: 2.5,
  },
  {
    label: "Reading text and formulas",
    description: "Extracting the quadratic function problem.",
    minSeconds: 4,
  },
  {
    label: "Done",
    description: "Text recognised.",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];

export const SOLVE_FAST_STAGES: StageStep[] = [
  {
    label: "Sending the problem",
    description: "Packaging your math problem for the solver pipeline.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU if idle",
    description: "Starting the cloud GPU container if it was asleep.",
    minSeconds: 5,
  },
  {
    label: "Loading the 27B language model",
    description: "Loading the 27B reasoning and coding model into GPU memory.",
    minSeconds: 90,
  },
  {
    label: "Solving the problem step by step",
    description: "Working through the mathematical solution and verifying steps.",
    minSeconds: 240,
  },
  {
    label: "Writing the animation code",
    description: "Generating a 3Blue1Brown-style Manim Python script.",
    minSeconds: 420,
  },
  {
    label: "Rendering the video",
    description: "Compiling the Manim scene into an MP4 video.",
    minSeconds: 540,
  },
  {
    label: "Checking and fixing errors if needed",
    description: "Verifying the rendered video and auto-fixing any issues.",
    minSeconds: 720,
  },
  {
    label: "Done",
    description: "Your solution video is ready!",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];

export const SAMPLE_SOLVE_STAGES: StageStep[] = [
  {
    label: "Sending the problem",
    description: "Preparing the sample quadratic problem.",
    minSeconds: 0,
  },
  {
    label: "Waking up the GPU if idle",
    description: "Simulating GPU container startup.",
    minSeconds: 1.5,
  },
  {
    label: "Loading the 27B language model",
    description: "Simulating model loading.",
    minSeconds: 4,
  },
  {
    label: "Solving the problem step by step",
    description: "Completing the square step by step.",
    minSeconds: 7.5,
  },
  {
    label: "Writing the animation code",
    description: "Preparing the Manim animation script.",
    minSeconds: 11.5,
  },
  {
    label: "Rendering the video",
    description: "Simulating video rendering.",
    minSeconds: 15.5,
  },
  {
    label: "Checking and fixing errors if needed",
    description: "Finalizing the pre-recorded sample.",
    minSeconds: 18,
  },
  {
    label: "Done",
    description: "Your solution video is ready!",
    minSeconds: Number.POSITIVE_INFINITY,
  },
];
