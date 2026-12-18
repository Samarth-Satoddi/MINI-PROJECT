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
