import { useEffect, useState } from "react";
import { Link } from "react-router";
import ProviderCard from "../components/ProviderCard";
import { FeedbackToast } from "../components/FeedbackToast";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function CustomerProfilePage() {
  useDocumentTitle("My Profile & Favourites");
  const { user, token, updateUser, favouriteIds, toggleFavourite } = useAuth();
  const { theme, setTheme } = useTheme();

  const [name, setName] = useState(null);
  const [phone, setPhone] = useState(null);
  const [city, setCity] = useState(null);
  const [profileSaving, setProfileSaving] = useState(false);

  const effectiveName = name ?? (user?.name || "");
  const effectivePhone = phone ?? (user?.phone || "");
  const effectiveCity = city ?? (user?.city || "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  const [favourites, setFavourites] = useState([]);
  const [favLoading, setFavLoading] = useState(true);
  const [toast, setToast] = useState({ message: "", type: "success" });

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`${API_URL}/api/auth/favourites`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (res) => {
        handleAuthResponseStatus(res.status);
        if (res.ok && active) {
          const data = await res.json();
          setFavourites(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (active) setFavourites([]);
      })
      .finally(() => {
        if (active) setFavLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!effectiveName.trim()) {
      setToast({ message: "Full name cannot be empty.", type: "error" });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: effectiveName.trim(), phone: effectivePhone.trim(), city: effectiveCity.trim() })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to update profile.");
      updateUser(data.user);
      setToast({ message: "Account profile saved successfully.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (newPassword.length < 6) {
      setToast({ message: "New password must be at least 6 characters.", type: "error" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setToast({ message: "New password and confirmation do not match.", type: "error" });
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to change password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast({ message: "Password updated cleanly.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setPwSaving(false);
    }
  }

  async function handleRemoveFav(providerId) {
    try {
      const res = await toggleFavourite(providerId);
      setFavourites((prev) => prev.filter((p) => String(p._id) !== String(providerId)));
      setToast({ message: res.message, type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    }
  }

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="page-header-row">
        <div>
          <h1>Account Profile &amp; Preferences</h1>
          <p>Keep your contact details, city preferences, password, and saved professionals organized.</p>
        </div>
        <Link
          to={user?.role === "provider" ? "/provider-dashboard" : user?.role === "admin" ? "/admin" : "/bookings"}
          className="secondary-button"
        >
          {user?.role === "provider" ? "Back to Dashboard" : user?.role === "admin" ? "Back to Admin Console" : "Back to My Bookings"}
        </Link>
      </div>

      <div className="profile-two-col">
        <section className="profile-card">
          <h2>Personal Information</h2>
          <form onSubmit={handleSaveProfile} className="auth-form">
            <div className="form-group">
              <label htmlFor="prof-email">Email Address</label>
              <input id="prof-email" type="email" value={user?.email || ""} disabled />
            </div>
            <div className="form-group">
              <label htmlFor="prof-name">Full Name</label>
              <input id="prof-name" type="text" value={effectiveName} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label htmlFor="prof-phone">Phone Number</label>
              <input id="prof-phone" type="tel" value={effectivePhone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 9876543210" />
            </div>
            <div className="form-group">
              <label htmlFor="prof-city">Default City / Locality</label>
              <input id="prof-city" type="text" value={effectiveCity} onChange={(e) => setCity(e.target.value)} placeholder="Used to rank local pros nearby" />
            </div>
            <button type="submit" className="submit-button" disabled={profileSaving}>
              {profileSaving ? "Saving..." : "Save Profile"}
            </button>
          </form>

          <hr className="profile-divider" />

          <h3>Appearance Theme</h3>
          <div className="theme-selector-row">
            <button
              type="button"
              className={theme === "light" ? "submit-button" : "secondary-button"}
              onClick={() => setTheme("light")}
            >
              Light Mode
            </button>
            <button
              type="button"
              className={theme === "dark" ? "submit-button" : "secondary-button"}
              onClick={() => setTheme("dark")}
            >
              Dark Mode
            </button>
          </div>
        </section>

        <section className="profile-card">
          <h2>Change Password</h2>
          <form onSubmit={handleChangePassword} className="auth-form">
            <div className="form-group">
              <label htmlFor="pw-current">Current Password</label>
              <input
                id="pw-current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="pw-new">New Password (min 6 chars)</label>
              <input
                id="pw-new"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="pw-confirm">Confirm New Password</label>
              <input
                id="pw-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="submit-button" disabled={pwSaving}>
              {pwSaving ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        </section>
      </div>

      {user?.role === "customer" && (
        <section className="saved-favs-section">
          <h2>Saved Favourite Providers ({favourites.length})</h2>
          {favLoading ? (
            <p className="empty-state">Loading your saved providers...</p>
          ) : favourites.length === 0 ? (
            <div className="empty-state-card">
              <p>You have not saved any favourite providers yet.</p>
              <Link to="/services" className="submit-button">Explore Providers</Link>
            </div>
          ) : (
            <div className="provider-grid">
              {favourites.map((prov) => (
                <ProviderCard
                  key={prov._id}
                  provider={prov}
                  isFavourite={favouriteIds.includes(String(prov._id))}
                  onToggleFavourite={handleRemoveFav}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
