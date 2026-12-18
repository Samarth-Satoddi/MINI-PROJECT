import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import ProviderCard from "../components/ProviderCard";
import { CardGridSkeleton } from "../components/LoadingSkeletons";
import { FeedbackToast } from "../components/FeedbackToast";
import { MapPinIcon, SearchIcon } from "../components/Icons";
import { SERVICE_CATEGORIES } from "../config/categories";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDebounce } from "../hooks/useDebounce";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { getTodayIST } from "../utils/formatters";

const CITY_COORDS = {
  bangalore: { lat: 12.9716, lon: 77.5946 },
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  mysore: { lat: 12.2958, lon: 76.6394 },
  mysuru: { lat: 12.2958, lon: 76.6394 },
  mumbai: { lat: 19.076, lon: 72.8777 },
  delhi: { lat: 28.6139, lon: 77.209 },
  hyderabad: { lat: 17.385, lon: 78.4867 },
  pune: { lat: 18.5204, lon: 73.8567 },
  chennai: { lat: 13.0827, lon: 80.2707 }
};

export default function ServicesPage() {
  useDocumentTitle("Find Local Services");
  const [searchParams, setSearchParams] = useSearchParams();
  const { favouriteIds, toggleFavourite, isAuthenticated, user } = useAuth();

  const [searchInput, setSearchInput] = useState(() => searchParams.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState(() => searchParams.get("category") || "All");
  const [locationFilter, setLocationFilter] = useState(() => searchParams.get("location") || "");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("");
  const [availableDate, setAvailableDate] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState("rating_desc");
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showMap, setShowMap] = useState(false);

  const [providers, setProviders] = useState([]);
  const [categories, setCategories] = useState(SERVICE_CATEGORIES);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });

  const debouncedSearch = useDebounce(searchInput, 280);
  const debouncedLocation = useDebounce(locationFilter, 280);

  useEffect(() => {
    fetch(`${API_URL}/api/categories`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setCategories(data.map((c) => c.name));
        }
      })
      .catch(() => {});
  }, []);

  const userCity = user?.city || "";
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set("paginated", "true");
    params.set("page", String(page));
    params.set("limit", "12");
    params.set("sort", sortBy);

    if (selectedCategory && selectedCategory !== "All") params.set("category", selectedCategory);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (debouncedLocation.trim()) params.set("location", debouncedLocation.trim());
    if (minPrice !== "") params.set("minPrice", minPrice);
    if (maxPrice !== "") params.set("maxPrice", maxPrice);
    if (minRating !== "") params.set("minRating", minRating);
    if (availableDate) params.set("availableDate", availableDate);
    if (availableOnly) params.set("availableOnly", "true");
    if (userCity && !debouncedLocation.trim()) params.set("city", userCity);

    fetch(`${API_URL}/api/providers?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load service providers.");
        const data = await response.json();
        setError("");
        if (Array.isArray(data)) {
          setProviders(data);
          setPagination({ total: data.length, page: 1, totalPages: 1 });
        } else {
          setProviders(Array.isArray(data.providers) ? data.providers : []);
          setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
        }
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err.message || "Failed to fetch providers.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, sortBy, selectedCategory, debouncedSearch, debouncedLocation, minPrice, maxPrice, minRating, availableDate, availableOnly, userCity, reloadTick]);

  function retryFetch() {
    setLoading(true);
    setError("");
    setReloadTick((t) => t + 1);
  }

  function clearAllFilters() {
    setSearchInput("");
    setSelectedCategory("All");
    setLocationFilter("");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("");
    setAvailableDate("");
    setAvailableOnly(false);
    setSortBy("rating_desc");
    setFavouritesOnly(false);
    setPage(1);
    setSearchParams({});
  }

  async function handleToggleFavourite(providerId) {
    try {
      const data = await toggleFavourite(providerId);
      setToast({ message: data.message, type: "success" });
    } catch (err) {
      setToast({ message: err.message || "Please log in as a customer to save favourites.", type: "error" });
    }
  }

  const displayedProviders = useMemo(() => {
    if (!favouritesOnly) return providers;
    return providers.filter((p) => favouriteIds.includes(String(p._id)));
  }, [providers, favouritesOnly, favouriteIds]);

  const mapCoords = useMemo(() => {
    const clean = (locationFilter || user?.city || "bangalore").trim().toLowerCase();
    for (const [city, coords] of Object.entries(CITY_COORDS)) {
      if (clean.includes(city)) return { ...coords, label: city[0].toUpperCase() + city.slice(1) };
    }
    return { ...CITY_COORDS.bangalore, label: "Bangalore" };
  }, [locationFilter, user?.city]);

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="page-header-row">
        <div>
          <h1>Find Local Services</h1>
          <p>Search verified professionals, compare transparent prices, ratings, and live IST slot availability.</p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => setShowMap((prev) => !prev)}
          aria-expanded={showMap}
        >
          <MapPinIcon size={16} /> {showMap ? "Hide Map" : "City Map"}
        </button>
      </div>

      {showMap && (
        <section className="osm-map-panel" aria-label="OpenStreetMap area discovery">
          <div className="osm-map-header">
            <strong>Area Discovery Map ({mapCoords.label})</strong>
            <a
              href={`https://www.openstreetmap.org/?mlat=${mapCoords.lat}&mlon=${mapCoords.lon}#map=12/${mapCoords.lat}/${mapCoords.lon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
            >
              Open in OpenStreetMap ↗
            </a>
          </div>
          <iframe
            title={`OpenStreetMap preview for ${mapCoords.label}`}
            className="osm-map-frame"
            loading="lazy"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapCoords.lon - 0.08},${mapCoords.lat - 0.06},${mapCoords.lon + 0.08},${mapCoords.lat + 0.06}&layer=mapnik`}
          />
        </section>
      )}

      <section className="search-filter-card" aria-label="Search and filter providers">
        <div className="search-main-row">
          <div className="search-input-group">
            <SearchIcon size={17} />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="Search provider name, service (e.g. Tap Repair, Wiring)..."
              aria-label="Search provider or service"
            />
          </div>

          <div className="search-input-group">
            <MapPinIcon size={17} />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by city or area..."
              aria-label="Filter by location"
            />
          </div>

          <select
            aria-label="Sort providers"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
          >
            <option value="rating_desc">Highest Rated</option>
            <option value="reviews_desc">Most Reviewed</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A to Z</option>
            <option value="available_soonest">Available Soonest</option>
            <option value="recommended">Recommended (Best Fit)</option>
          </select>
        </div>

        <div className="filter-secondary-grid">
          <div className="filter-field">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-min-price">Min Rate (₹/hr)</label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 200"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-max-price">Max Rate (₹/hr)</label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 800"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-min-rating">Minimum Rating</label>
            <select
              id="filter-min-rating"
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any Rating</option>
              <option value="4">4.0 ★ &amp; above</option>
              <option value="3">3.0 ★ &amp; above</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-avail-date">Available Date (IST)</label>
            <input
              id="filter-avail-date"
              type="date"
              min={getTodayIST()}
              value={availableDate}
              onChange={(e) => {
                setAvailableDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="filter-footer-actions">
          <div className="filter-status-summary">
            <span>
              Showing <strong>{displayedProviders.length}</strong> of <strong>{pagination.total}</strong> verified providers
            </span>
            <label className="fav-filter-check">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => {
                  setAvailableOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Available Providers Only
            </label>
            {isAuthenticated && (
              <label className="fav-filter-check">
                <input
                  type="checkbox"
                  checked={favouritesOnly}
                  onChange={(e) => setFavouritesOnly(e.target.checked)}
                />
                Saved Favourites Only
              </label>
            )}
          </div>

          <button type="button" className="secondary-button" onClick={clearAllFilters}>
            Clear All Filters
          </button>
        </div>
      </section>

      {error ? (
        <div className="error-state-box">
          <p className="error-text">{error}</p>
          <button type="button" className="secondary-button" onClick={retryFetch}>
            Try Again
          </button>
        </div>
      ) : loading ? (
        <CardGridSkeleton count={6} />
      ) : displayedProviders.length === 0 ? (
        <div className="empty-state-card">
          <h3>No matching service providers found</h3>
          <p>Try widening your price range, clearing the date filter, or searching another locality.</p>
          <button type="button" className="submit-button" onClick={clearAllFilters}>
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="provider-grid">
            {displayedProviders.map((provider) => (
              <ProviderCard
                key={provider._id}
                provider={provider}
                isFavourite={favouriteIds.includes(String(provider._id))}
                onToggleFavourite={handleToggleFavourite}
                highlightReasons={sortBy === "recommended"}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <nav className="pagination-bar" aria-label="Provider pages">
              <button
                type="button"
                className="secondary-button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Previous
              </button>
              <span className="pagination-info">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="secondary-button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                Next →
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
