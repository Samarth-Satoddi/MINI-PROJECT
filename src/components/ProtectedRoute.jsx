import { Navigate, useLocation } from "react-router";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-container">
        <div className="loading-banner">Verifying session...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const isProviderRoute = location.pathname.startsWith("/provider");
    const isAdminRoute = location.pathname.startsWith("/admin");
    const loginPath = isAdminRoute ? "/admin" : isProviderRoute ? "/provider/login" : "/customer/login";
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user?.role)) {
    const fallbackRoute =
      user?.role === "provider"
        ? "/provider-dashboard"
        : user?.role === "admin"
          ? "/admin"
          : "/bookings";
    return <Navigate to={fallbackRoute} replace />;
  }

  return children;
}
