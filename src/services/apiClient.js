import { API_URL, handleAuthResponseStatus } from "../config/api";

/**
 * Shared HTTP helper with auth handling, AbortController support, and structured errors.
 */
export async function apiRequest(path, { method = "GET", body, token, adminAuth, headers = {}, signal, raw = false } = {}) {
  const reqHeaders = { ...headers };
  if (body !== undefined && !(body instanceof FormData)) {
    reqHeaders["Content-Type"] = reqHeaders["Content-Type"] || "application/json";
  }
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }
  if (adminAuth?.token) {
    reqHeaders.Authorization = `Bearer ${adminAuth.token}`;
  } else if (adminAuth?.adminKey) {
    reqHeaders["x-admin-key"] = adminAuth.adminKey;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? (typeof body === "string" || body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    signal
  });

  if (token) {
    handleAuthResponseStatus(response.status);
  }

  if (raw) {
    if (!response.ok) {
      const errText = await response.text();
      const err = new Error(errText || `Request failed with status ${response.status}`);
      err.status = response.status;
      throw err;
    }
    return response;
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text || "Unexpected server response" };
  }

  if (!response.ok) {
    const err = new Error(data?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

const memoryCache = new Map();

/**
 * Lightweight zero-dependency TTL cache for public GET JSON calls.
 */
export async function cachedFetchJson(url, { ttlMs = 45000, signal } = {}) {
  const now = Date.now();
  const entry = memoryCache.get(url);
  if (entry && entry.expiresAt > now) {
    return entry.data;
  }

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }
  const data = await response.json();
  memoryCache.set(url, { data, expiresAt: now + ttlMs });
  if (memoryCache.size > 60) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  return data;
}

export function invalidateClientCache(urlPrefix = "") {
  if (!urlPrefix) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.includes(urlPrefix)) {
      memoryCache.delete(key);
    }
  }
}
