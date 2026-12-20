export type ToolType = "image" | "animation";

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
