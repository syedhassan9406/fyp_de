import { HealthResponse, JobResponse, ToolType } from "./types";

export const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, "") || "http://localhost:8000";

const TOKEN_KEY = "eduai-token";

export class UnauthorizedError extends Error {
  constructor(message = "Admin sign-in required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data && (data.error || data.detail)) ||
      `Request failed with status ${res.status}`;
    if (res.status === 401) {
      clearToken();
      throw new UnauthorizedError(message);
    }
    throw new Error(message);
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`);
  return parseJsonOrThrow<HealthResponse>(res);
}

export async function loginAdmin(
  email: string,
  password: string
): Promise<{ token: string; email: string }> {
  const res = await fetch(`${API_BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonOrThrow<{ token: string; email: string }>(res);
  setToken(data.token);
  return data;
}

export async function checkSession(): Promise<{ email: string }> {
  const res = await fetch(`${API_BASE}/api/me`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<{ email: string }>(res);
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
  const base =
    fileUrl.startsWith("http://") || fileUrl.startsWith("https://")
      ? fileUrl
      : `${API_BASE}${fileUrl}`;
  const token = getToken();
  if (!token) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}token=${encodeURIComponent(token)}`;
}
