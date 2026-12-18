import { useCallback, useState } from "react";

const STORAGE_KEY = "lsm-recently-viewed";
const MAX_RECENT = 6;

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persists recently viewed verified providers in localStorage.
 */
export function useRecentlyViewed() {
  const [recentProviders, setRecentProviders] = useState(() => readStored());

  const recordViewedProvider = useCallback((provider) => {
    if (!provider || !provider._id) return;
    setRecentProviders((prev) => {
      const compact = {
        _id: provider._id,
        name: provider.name,
        category: provider.category,
        location: provider.location,
        hourlyRate: provider.hourlyRate,
        averageRating: provider.averageRating || 0,
        profileImage: provider.profileImage || ""
      };
      const next = [compact, ...prev.filter((item) => item._id !== provider._id)].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors cleanly
      }
      return next;
    });
  }, []);

  const clearRecentlyViewed = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setRecentProviders([]);
  }, []);

  return { recentProviders, recordViewedProvider, clearRecentlyViewed };
}
