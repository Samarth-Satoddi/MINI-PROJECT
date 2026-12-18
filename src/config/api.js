// Central API configuration for production (Vercel) and local development
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function handleAuthResponseStatus(response, hadAuthToken = Boolean(localStorage.getItem("token"))) {
  if (response.status === 401 && hadAuthToken) {
    window.dispatchEvent(new Event("auth-expired"));
  }
}

export default API_URL;
