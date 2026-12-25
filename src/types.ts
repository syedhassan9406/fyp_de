export type ToolType = "image" | "animation";
export type MainTabType = ToolType | "solve";
export type SolveQuality = "l" | "m";

export type JobStatus = "queued" | "running" | "done" | "failed";

export interface JobResponse {
  job_id: string;
  type?: ToolType;
  status: JobStatus;
  started_at: string;
  elapsed_seconds: number;
  attempts?: number;
  error?: string;
  detail?: string;
  code?: string;
  file_url?: string;
}

export interface RecentResult {
  id: string;
  type: ToolType;
  prompt: string;
  fileUrl: string;
  code?: string;
  attempts?: number;
  elapsedSeconds: number;
  createdAt: string;
}

export interface HealthResponse {
  provider: "mock" | "modal";
}

export interface LoginResponse {
  token: string;
  email: string;
}

export interface PhotoJobStatusResponse {
  status: "running" | "done" | "failed";
  text?: string;
  formula?: string;
  solution?: string;
  code?: string;
  attempts?: number;
  file_url?: string;
  error?: string;
  detail?: string;
}
