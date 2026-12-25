import {
  HealthResponse,
  JobResponse,
  LoginResponse,
  PhotoJobStatusResponse,
  SolveQuality,
  ToolType,
} from "./types";

export const API_BASE = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000"
).replace(/\/+$/, "");

const AUTH_TOKEN_KEY = "eduai_auth_token";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getAuthToken();
  return {
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      clearAuthToken();
    }
    const message =
      (data && (data.error || data.detail)) ||
      `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function loginAdmin(
  email: string,
  password: string
): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonOrThrow<LoginResponse>(res);
  setAuthToken(data.token);
  return data;
}

export async function fetchCurrentUser(): Promise<{ email: string }> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<{ email: string }>(res);
}

export function logoutAdmin(): void {
  clearAuthToken();
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`);
  return parseJsonOrThrow<HealthResponse>(res);
}

export async function startGeneration(
  type: ToolType,
  prompt: string
): Promise<JobResponse> {
  const endpoint = type === "image" ? "/api/image" : "/api/animation";
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ prompt }),
  });
  return parseJsonOrThrow<JobResponse>(res);
}

export async function fetchJobStatus(jobId: string): Promise<JobResponse> {
  const res = await fetch(`${API_BASE}/api/jobs/${encodeURIComponent(jobId)}`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<JobResponse>(res);
}

export async function triggerWarmup(): Promise<{ status: string; provider: string }> {
  const res = await fetch(`${API_BASE}/api/warmup`, {
    method: "POST",
    headers: authHeaders(),
  });
  return parseJsonOrThrow<{ status: string; provider: string }>(res);
}

export function resolveFileUrl(fileUrl: string): string {
  const baseUrl =
    fileUrl.startsWith("http://") || fileUrl.startsWith("https://")
      ? fileUrl
      : `${API_BASE}${fileUrl}`;
  const token = getAuthToken();
  if (!token) return baseUrl;
  const sep = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${sep}token=${encodeURIComponent(token)}`;
}

export async function startOcrJob(file: File): Promise<{ job_id: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/api/ocr`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  return parseJsonOrThrow<{ job_id: string }>(res);
}

export async function startSolveJob(
  problem: string,
  quality: SolveQuality
): Promise<{ job_id: string }> {
  const res = await fetch(`${API_BASE}/api/solve`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ problem, quality }),
  });
  return parseJsonOrThrow<{ job_id: string }>(res);
}

export async function fetchPhotoJobStatus(
  jobId: string
): Promise<PhotoJobStatusResponse> {
  const res = await fetch(`${API_BASE}/api/jobs/${encodeURIComponent(jobId)}`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<PhotoJobStatusResponse>(res);
}

export async function cancelPhotoJob(
  jobId: string
): Promise<{ status: string; job_id: string }> {
  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/cancel`,
    {
      method: "POST",
      headers: authHeaders(),
    }
  );
  return parseJsonOrThrow<{ status: string; job_id: string }>(res);
}

export async function fetchSampleSolutionText(): Promise<string> {
  const res = await fetch("/sample-solution.txt");
  if (!res.ok) {
    throw new Error("Could not load sample solution text.");
  }
  return res.text();
}
