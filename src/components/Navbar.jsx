import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { BellIcon, MoonIcon, SunIcon } from "./Icons";

export default function Navbar() {
  const { isAuthenticated, isCustomer, isProvider, isAdmin, user, token, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!token || (!isCustomer && !isProvider)) {
      return;
    }

    let cancelled = false;
    async function loadUnread() {
      try {
        const res = await fetch(`${API_URL}/api/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setUnreadCount(Number(data.unreadCount) || 0);
        }
      } catch {
        // Ignore silent badge refresh error
      }
    }

    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, isCustomer, isProvider, location.pathname]);

  const badgeCount = token && (isCustomer || isProvider) ? unreadCount : 0;

  function handleLogout() {
    logout();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <header className="navbar-wrapper">
      <div className="navbar">
        <Link to="/" className="navbar-brand" aria-label="Local Services Marketplace Home" onClick={() => setMenuOpen(false)}>
          <svg
            width="28"
            height="28"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="navbar-logo-icon"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="32" height="32" rx="8" fill="#12443d" />
            <path d="M18 8L7 17H10.5V27H16V20.5H20V27H25.5V17H29L18 8Z" fill="#ef7858" />
          </svg>
          <span>Local Services</span>
        </Link>

        <div className="navbar-controls">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>

          <button
            type="button"
            className={`nav-toggle ${menuOpen ? "is-open" : ""}`}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            aria-controls="primary-nav-links"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="nav-toggle-bar" />
            <span className="nav-toggle-bar" />
            <span className="nav-toggle-bar" />
          </button>
        </div>

        <nav id="primary-nav-links" className={`nav-links ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          {!isAuthenticated ? (
            <>
              <NavLink to="/" end onClick={() => setMenuOpen(false)}>Home</NavLink>
              <NavLink to="/services" onClick={() => setMenuOpen(false)}>Find Services</NavLink>
              <NavLink to="/help" onClick={() => setMenuOpen(false)}>Help &amp; FAQ</NavLink>
              <NavLink to="/about" onClick={() => setMenuOpen(false)}>About</NavLink>
              <NavLink to="/customer/login" onClick={() => setMenuOpen(false)}>Login</NavLink>
              <NavLink to="/provider-join" className="nav-highlight-link" onClick={() => setMenuOpen(false)}>For Providers</NavLink>
              <NavLink to="/admin" onClick={() => setMenuOpen(false)}>Admin</NavLink>
            </>
          ) : (
            <>
              {isCustomer && (
                <>
                  <NavLink to="/" end onClick={() => setMenuOpen(false)}>Home</NavLink>
                  <NavLink to="/services" onClick={() => setMenuOpen(false)}>Find Services</NavLink>
                  <NavLink to="/bookings" className="nav-notif-link" onClick={() => setMenuOpen(false)}>
                    <span>My Bookings</span>
                    {badgeCount > 0 && <span className="nav-badge">{badgeCount}</span>}
                  </NavLink>
                  <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
                    Profile ({user?.name?.split(" ")[0] || "Account"})
                  </NavLink>
                  <NavLink to="/help" onClick={() => setMenuOpen(false)}>Help &amp; FAQ</NavLink>
                  <NavLink to="/about" onClick={() => setMenuOpen(false)}>About</NavLink>
                </>
              )}

              {isProvider && (
                <>
                  <NavLink to="/provider-dashboard" className="nav-notif-link" onClick={() => setMenuOpen(false)}>
                    <span>Provider Dashboard</span>
                    {badgeCount > 0 && (
                      <span className="nav-badge" title="Unread notifications">
                        <BellIcon size={11} /> {badgeCount}
                      </span>
                    )}
                  </NavLink>
                  <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
                    Profile ({user?.name?.split(" ")[0] || "Account"})
                  </NavLink>
                  <NavLink to="/help" onClick={() => setMenuOpen(false)}>Help &amp; FAQ</NavLink>
                  <NavLink to="/about" onClick={() => setMenuOpen(false)}>About</NavLink>
                </>
              )}

              {isAdmin && (
                <>
                  <NavLink to="/admin" onClick={() => setMenuOpen(false)}>Admin Console</NavLink>
                  <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
                    Profile ({user?.name?.split(" ")[0] || "Admin"})
                  </NavLink>
                </>
              )}

              <button type="button" className="nav-logout-btn" onClick={handleLogout}>
                Logout
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
