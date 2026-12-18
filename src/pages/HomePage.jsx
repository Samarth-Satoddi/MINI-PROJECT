import { useEffect, useState } from "react";
import { Link } from "react-router";
import Hero from "../components/Hero";
import ProviderSection from "../components/ProviderSection";
import { CardGridSkeleton } from "../components/LoadingSkeletons";
import { FeedbackToast } from "../components/FeedbackToast";
import AskAiFinder from "../components/AskAiFinder";
import { SERVICE_CATEGORIES } from "../config/categories";
import { API_URL } from "../config/api";
import { cachedFetchJson } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRecentlyViewed } from "../hooks/useRecentlyViewed";

export default function HomePage() {
  useDocumentTitle("Verified Local Professionals");
  const { user, favouriteIds, toggleFavourite, isAuthenticated } = useAuth();
  const { recentProviders } = useRecentlyViewed();

  const [providers, setProviders] = useState([]);
  const [categories, setCategories] = useState(SERVICE_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });

  const userCity = user?.city || "";
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const cityParam = userCity ? `&city=${encodeURIComponent(userCity)}` : "";
    Promise.all([
      cachedFetchJson(`${API_URL}/api/providers?sort=rating_desc&paginated=true&limit=6${cityParam}`, { ttlMs: 45000 }),
      cachedFetchJson(`${API_URL}/api/categories`, { ttlMs: 120000 })
    ])
      .then(([provData, catData]) => {
        if (!active) return;
        const list = Array.isArray(provData) ? provData : (Array.isArray(provData?.providers) ? provData.providers : []);
        setProviders(list);
        setError("");
        if (Array.isArray(catData) && catData.length > 0) {
          setCategories(catData.map((c) => c.name));
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to connect to marketplace service.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userCity, reloadTick]);

  function loadHomeData() {
    setLoading(true);
    setError("");
    setReloadTick((t) => t + 1);
  }

  async function handleToggleFavourite(providerId) {
    try {
      const data = await toggleFavourite(providerId);
      setToast({ message: data.message, type: "success" });
    } catch (err) {
      setToast({ message: err.message || "Sign in to save favourites.", type: "error" });
    }
  }

  const favouriteProviders = providers.filter((p) => favouriteIds.includes(String(p._id)));

  return (
    <div className="page-enter">
      <Hero />

      <div className="page-container">
        {toast.message && (
          <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
        )}

        <AskAiFinder
          favouriteIds={isAuthenticated ? favouriteIds : []}
          onToggleFavourite={handleToggleFavourite}
        />

        <section className="category-strip-section" aria-label="Browse by category">
          <div className="section-header-inline">
            <h2>Browse Service Categories</h2>
            <Link to="/services" className="text-link">View full directory →</Link>
          </div>
          <div className="category-pill-grid">
            {categories.map((cat) => (
              <Link key={cat} to={`/services?category=${encodeURIComponent(cat)}`} className="category-quick-pill">
                {cat}
              </Link>
            ))}
          </div>
        </section>

        {error ? (
          <div className="error-state-box">
            <p className="error-text">{error}</p>
            <button type="button" className="secondary-button" onClick={loadHomeData}>
              Retry Connection
            </button>
          </div>
        ) : loading ? (
          <CardGridSkeleton count={6} />
        ) : (
          <ProviderSection
            title={userCity ? `Top Rated Providers in ${userCity}` : "Top Rated Providers"}
            subtitle={userCity
              ? `Showing verified professionals in ${userCity}, ranked highest-rated first.`
              : "Dynamically ranked highest-rated verified professionals first based on real customer reviews."}
            providers={providers.slice(0, 6)}
            favouriteIds={isAuthenticated ? favouriteIds : []}
            onToggleFavourite={handleToggleFavourite}
            emptyMessage={userCity ? `No verified providers found in ${userCity} yet.` : "No verified providers are listed yet."}
          />
        )}

        {isAuthenticated && favouriteProviders.length > 0 && (
          <ProviderSection
            title="Your Saved Favourites"
            subtitle="Quick access to professionals you bookmarked."
            providers={favouriteProviders.slice(0, 3)}
            favouriteIds={favouriteIds}
            onToggleFavourite={handleToggleFavourite}
          />
        )}

        {recentProviders.length > 0 && (
          <section className="recent-strip-section">
            <div className="section-header">
              <h2>Recently Viewed</h2>
              <p>Jump back to profiles you recently inspected.</p>
            </div>
            <div className="recent-chips-row">
              {recentProviders.map((item) => (
                <Link key={item._id} to={`/provider/${item._id}`} className="recent-provider-chip">
                  <strong>{item.name}</strong>
                  <span>{item.category} • {item.location}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="how-it-works-section">
          <div className="section-header">
            <h2>How It Works</h2>
            <p>A transparent, conflict-free appointment workflow in 3 steps.</p>
          </div>
          <div className="steps-grid">
            <div className="step-card">
              <span className="step-number">1</span>
              <h3>Compare Verified Pros</h3>
              <p>Filter professionals by category, location, price range, star ratings, and open dates.</p>
            </div>
            <div className="step-card">
              <span className="step-number">2</span>
              <h3>Lock an Available Slot</h3>
              <p>Review estimated costs upfront and atomically reserve an IST appointment window with zero double-booking.</p>
            </div>
            <div className="step-card">
              <span className="step-number">3</span>
              <h3>Track &amp; Review</h3>
              <p>Follow booking status notifications, download your receipt, and share verified reviews after completion.</p>
            </div>
          </div>
        </section>

        <section className="cta-banner">
          <div>
            <h2>Are You a Skilled Local Service Provider?</h2>
            <p>Register your profile, manage recurring weekly availability, track analytics, and get verified to receive bookings.</p>
          </div>
          <div className="cta-banner-actions">
            <Link to="/provider-join" className="hero-button">Join as Provider</Link>
            <Link to="/help" className="secondary-button">Read Provider FAQ</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
