import type { DatFile, StateResponse } from "./types";

export class UnauthorizedError extends Error {
  constructor() {
    super("unauthorized");
  }
}

export async function apiCall(
  method: string,
  path: string,
  body?: unknown
): Promise<StateResponse> {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Panje": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  const data = (await res.json()) as StateResponse;
  return data;
}

export async function apiLogin(password: string): Promise<{ ok?: boolean; error?: string }> {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const j = await res.json();
  if (!res.ok) return { error: j.error || "Login failed" };
  return { ok: true };
}

export async function apiGetLogs(): Promise<string[]> {
  const res = await fetch("/api/logs");
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) return [];
  return (await res.json()) as string[];
}

export async function apiGetDats(): Promise<DatFile[]> {
  const res = await fetch("/api/dat");
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) return [];
  return (await res.json()) as DatFile[];
}

export async function apiUploadDat(file: File): Promise<StateResponse> {
  const res = await fetch("/api/dat/" + encodeURIComponent(file.name), {
    method: "POST",
    headers: { "X-Panje": "1" },
    body: file,
  });
  if (res.status === 401) throw new UnauthorizedError();
  return (await res.json()) as StateResponse;
}

export async function apiDeleteDat(name: string): Promise<void> {
  const res = await fetch("/api/dat/" + encodeURIComponent(name), {
    method: "DELETE",
    headers: { "X-Panje": "1" },
  });
  if (res.status === 401) throw new UnauthorizedError();
}

export async function apiChangePassword(password: string): Promise<{ ok?: boolean; error?: string }> {
  const res = await fetch("/api/password", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Panje": "1" },
    body: JSON.stringify({ password }),
  });
  const j = await res.json();
  if (!res.ok) return { error: j.error || "Failed" };
  return { ok: true };
}
