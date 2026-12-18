import { useState, useEffect, useCallback } from "react";
import { Routes, Route, Link } from "react-router";

import "./App.css";

import Navbar from "./components/Navbar";
import Footer from "./components/Footer";

import HomePage from "./pages/HomePage";
import EventsPage from "./pages/EventsPage";
import EventDetailsPage from "./pages/EventDetailsPage";
import AboutPage from "./pages/AboutPage";
import BookingsPage from "./pages/BookingsPage";
import ProviderJoinPage from "./pages/ProviderJoinPage";

import CustomerRegister from "./pages/CustomerRegister";
import CustomerLogin from "./pages/CustomerLogin";
import ProviderRegister from "./pages/ProviderRegister";
import ProviderLogin from "./pages/ProviderLogin";
import ProviderDashboard from "./pages/ProviderDashboard";
import AdminPage from "./pages/AdminPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useAuth } from "./context/AuthContext";

import { API_URL, handleAuthResponseStatus } from "./config/api";

async function apiRequest(path, options = {}) {
    const token = localStorage.getItem("token");
    const headers = {
        "Content-Type": "application/json",
        ...options.headers,
    };

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });
    handleAuthResponseStatus(response, Boolean(token));
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "The request could not be completed.");
    }

    return data;
}

function App() {
    const { token } = useAuth();
    const [providers, setProviders] = useState([]);
    const [providersLoaded, setProvidersLoaded] = useState(false);
    const [bookings, setBookings] = useState([]);
    const [loadError, setLoadError] = useState("");

    const loadProviders = useCallback(async () => {
        try {
            const data = await apiRequest("/api/providers");
            setProviders(data);
            setLoadError("");
        } catch (error) {
            setLoadError(error.message);
        } finally {
            setProvidersLoaded(true);
        }
    }, []);

    const loadBookings = useCallback(async () => {
        const currentToken = localStorage.getItem("token");
        if (!currentToken) {
            setBookings([]);
            return;
        }
        try {
            const data = await apiRequest("/api/bookings");
            setBookings(data);
        } catch {
            setBookings([]);
        }
    }, []);

    useEffect(() => {
        let isCurrent = true;

        apiRequest("/api/providers")
            .then(data => {
                if (!isCurrent) return;
                setProviders(data);
                setLoadError("");
            })
            .catch(error => {
                if (isCurrent) setLoadError(error.message);
            })
            .finally(() => {
                if (isCurrent) setProvidersLoaded(true);
            });

        return () => {
            isCurrent = false;
        };
    }, []);

    useEffect(() => {
        if (!token) {
            return;
        }
        let isCurrent = true;

        apiRequest("/api/bookings")
            .then(data => {
                if (isCurrent) setBookings(data);
            })
            .catch(() => {
                if (isCurrent) setBookings([]);
            });

        return () => {
            isCurrent = false;
        };
    }, [token]);

    const visibleBookings = token ? bookings : [];

    async function handleAddProvider(provider) {
        const result = await apiRequest("/api/providers", {
            method: "POST",
            body: JSON.stringify(provider),
        });
        await loadProviders();
        return result;
    }

    async function handleUpdateProvider(providerId, updatedData) {
        const result = await apiRequest(`/api/providers/${providerId}`, {
            method: "PUT",
            body: JSON.stringify(updatedData),
        });
        await loadProviders();
        return result;
    }

    async function handleDeleteProvider(providerId) {
        const result = await apiRequest(`/api/providers/${providerId}`, {
            method: "DELETE",
        });
        await loadProviders();
        return result;
    }

    async function handleCreateBooking(booking) {
        const result = await apiRequest("/api/bookings", {
            method: "POST",
            body: JSON.stringify(booking),
        });
        await loadBookings();
        return result;
    }

    async function handleUpdateBookingStatus(bookingId, status) {
        const result = await apiRequest(`/api/bookings/${bookingId}/status`, {
            method: "PUT",
            body: JSON.stringify({ status }),
        });
        await loadBookings();
        return result;
    }

    async function handleUpdateBooking(bookingId, updateData) {
        const result = await apiRequest(`/api/bookings/${bookingId}`, {
            method: "PUT",
            body: JSON.stringify(updateData),
        });
        await loadBookings();
        return result;
    }

    async function handleDeleteBooking(bookingId) {
        const result = await apiRequest(`/api/bookings/${bookingId}`, {
            method: "DELETE",
        });
        await loadBookings();
        return result;
    }

    return (
        <div>
            <Navbar />
            {loadError && <p className="api-error">Service data is unavailable: {loadError}. Check the backend and MongoDB configuration.</p>}

            <Routes>
                <Route
                    path="/"
                    element={
                        <HomePage
                            providers={providers}
                            providersLoaded={providersLoaded}
                        />
                    }
                />

                <Route
                    path="/services"
                    element={
                        <EventsPage
                            providers={providers}
                            providersLoaded={providersLoaded}
                        />
                    }
                />

                <Route
                    path="/providers/:providerId"
                    element={
                        <EventDetailsPage
                            providers={providers}
                            providersLoaded={providersLoaded}
                            bookings={visibleBookings}
                            onCreateBooking={handleCreateBooking}
                            onRefreshProviders={loadProviders}
                        />
                    }
                />

                {/* Customer Routes */}
                <Route path="/customer/register" element={<CustomerRegister />} />
                <Route path="/customer/login" element={<CustomerLogin />} />

                {/* Protected Customer Bookings */}
                <Route
                    path="/bookings"
                    element={
                        <ProtectedRoute allowedRole="customer">
                            <BookingsPage
                                bookings={visibleBookings}
                                onUpdateBooking={handleUpdateBooking}
                                onUpdateBookingStatus={handleUpdateBookingStatus}
                                onDeleteBooking={handleDeleteBooking}
                                onRefreshBookings={loadBookings}
                            />
                        </ProtectedRoute>
                    }
                />

                {/* Provider Routes */}
                <Route path="/provider/register" element={<ProviderRegister />} />
                <Route path="/provider/login" element={<ProviderLogin />} />

                {/* Protected Provider Dashboard */}
                <Route
                    path="/provider/dashboard"
                    element={
                        <ProtectedRoute allowedRole="provider">
                            <ProviderDashboard />
                        </ProtectedRoute>
                    }
                />

                {/* Provider join/management tab */}
                <Route
                    path="/join"
                    element={
                        <ProviderJoinPage
                            providers={providers}
                            onAddProvider={handleAddProvider}
                            onUpdateProvider={handleUpdateProvider}
                            onDeleteProvider={handleDeleteProvider}
                        />
                    }
                />

                <Route
                    path="/about"
                    element={<AboutPage />}
                />

                <Route
                    path="/admin"
                    element={<AdminPage onProvidersChanged={loadProviders} />}
                />

                <Route
                    path="*"
                    element={
                        <main className="page-shell page-enter">
                            <section className="page-heading">
                                <p className="section-label">404</p>
                                <h1>Page not found</h1>
                                <p>The page you requested does not exist.</p>
                                <Link className="details-button" style={{ marginTop: "16px" }} to="/">Back to home</Link>
                            </section>
                        </main>
                    }
                />
            </Routes>

            <Footer />
        </div>
    );
}

export default App;