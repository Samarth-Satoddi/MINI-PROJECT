import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import "./App.css";
import MainLayout from "./layouts/MainLayout";
import ProtectedRoute from "./components/ProtectedRoute";

const HomePage = lazy(() => import("./pages/HomePage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const ProviderDetailsPage = lazy(() => import("./pages/ProviderDetailsPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const HelpFaqPage = lazy(() => import("./pages/HelpFaqPage"));
const BookingsPage = lazy(() => import("./pages/BookingsPage"));
const CustomerProfilePage = lazy(() => import("./pages/CustomerProfilePage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const CustomerLogin = lazy(() => import("./pages/CustomerLogin"));
const CustomerRegister = lazy(() => import("./pages/CustomerRegister"));
const ProviderLogin = lazy(() => import("./pages/ProviderLogin"));
const ProviderRegister = lazy(() => import("./pages/ProviderRegister"));
const ProviderJoinPage = lazy(() => import("./pages/ProviderJoinPage"));
const ProviderDashboard = lazy(() => import("./pages/ProviderDashboard"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function PageLoader() {
  return (
    <div className="page-container">
      <div className="loading-banner">Loading view...</div>
    </div>
  );
}

export default function App() {
  return (
    <MainLayout>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/provider/:providerId" element={<ProviderDetailsPage />} />
          <Route path="/providers/:providerId" element={<ProviderDetailsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/help" element={<HelpFaqPage />} />

          <Route
            path="/bookings"
            element={
              <ProtectedRoute allowedRoles={["customer"]}>
                <BookingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={["customer", "provider", "admin"]}>
                <CustomerProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/customer/login" element={<CustomerLogin />} />
          <Route path="/login" element={<CustomerLogin />} />
          <Route path="/customer/register" element={<CustomerRegister />} />
          <Route path="/register" element={<CustomerRegister />} />

          <Route path="/provider/login" element={<ProviderLogin />} />
          <Route path="/provider/register" element={<ProviderRegister />} />
          <Route path="/provider-join" element={<ProviderJoinPage />} />

          <Route
            path="/provider-dashboard"
            element={
              <ProtectedRoute allowedRoles={["provider"]}>
                <ProviderDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </MainLayout>
  );
}
