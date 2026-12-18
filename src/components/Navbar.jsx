import { useState, useEffect } from "react";
import { NavLink, useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

function Navbar() {
  const { isAuthenticated, isCustomer, isProvider, user, token, logout } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let isCurrent = true;
    const fetchUnreadCount = () => {
      if (isAuthenticated && isProvider && token) {
        fetch(`${API_URL}/api/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then(res => res.json())
          .then(data => {
            if (isCurrent && typeof data.unreadCount === "number") {
              setUnreadCount(data.unreadCount);
            }
          })
          .catch(() => {});
      }
    };

    fetchUnreadCount();
    window.addEventListener("notifications-updated", fetchUnreadCount);

    return () => {
      isCurrent = false;
      window.removeEventListener("notifications-updated", fetchUnreadCount);
    };
  }, [isAuthenticated, isProvider, token]);

  const displayedUnreadCount = isAuthenticated && isProvider ? unreadCount : 0;

  function getNavLinkClass({ isActive }) {
    return isActive ? "nav-link active-link" : "nav-link";
  }

  function handleLogout() {
    setMobileMenuOpen(false);
    logout();
    navigate("/");
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <nav className="navbar">
      <div className="nav-top-row">
        <NavLink className="brand-name" to="/" onClick={closeMobileMenu}>
          Local Services
        </NavLink>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-nav-links"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMobileMenuOpen(prev => !prev)}
        >
          <span className="nav-toggle-bar" />
          <span className="nav-toggle-bar" />
          <span className="nav-toggle-bar" />
        </button>
      </div>

      <div id="primary-nav-links" className={`nav-links${mobileMenuOpen ? " nav-links--open" : ""}`}>
        <NavLink className={getNavLinkClass} to="/" onClick={closeMobileMenu}>
          Home
        </NavLink>

        <NavLink className={getNavLinkClass} to="/services" onClick={closeMobileMenu}>
          Find services
        </NavLink>

        {/* Customer bookings link */}
        {isAuthenticated && isCustomer && (
          <NavLink className={getNavLinkClass} to="/bookings" onClick={closeMobileMenu}>
            My Bookings
          </NavLink>
        )}

        {/* Not logged in: show customer & provider access */}
        {!isAuthenticated && (
          <>
            <NavLink className={getNavLinkClass} to="/bookings" onClick={closeMobileMenu}>
              Bookings
            </NavLink>
            <NavLink className={getNavLinkClass} to="/provider/login" onClick={closeMobileMenu}>
              For providers
            </NavLink>
            <NavLink className={getNavLinkClass} to="/customer/login" onClick={closeMobileMenu}>
              Customer Login
            </NavLink>
          </>
        )}

        {/* Logged in as Provider: show Dashboard & Notification Badge */}
        {isAuthenticated && isProvider && (
          <NavLink className={getNavLinkClass} to="/provider/dashboard" onClick={closeMobileMenu}>
            Provider Dashboard {displayedUnreadCount > 0 && <span className="nav-notif-badge">🔔 {displayedUnreadCount}</span>}
          </NavLink>
        )}

        <NavLink className={getNavLinkClass} to="/about" onClick={closeMobileMenu}>
          About
        </NavLink>

        <NavLink className={getNavLinkClass} to="/admin" onClick={closeMobileMenu}>
          Admin
        </NavLink>

        {/* User badge and Logout button */}
        {isAuthenticated && (
          <div className="nav-auth-group">
            <span className="nav-user-greeting">
              👤 {user?.name} ({user?.role})
            </span>
            <button
              type="button"
              className="secondary-button nav-logout-btn"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}

export default Navbar;