import { useState } from "react";
import { Link } from "react-router";
import EventForm from "../components/EventForm";
import { FeedbackToast } from "../components/FeedbackToast";
import { useAuth } from "../context/AuthContext";

function ProviderJoinPage({
    providers = [],
    onAddProvider,
    onUpdateProvider,
    onDeleteProvider,
}) {
    const { isProvider, user } = useAuth();
    const [editingProvider, setEditingProvider] = useState(null);
    const [actionMessage, setActionMessage] = useState("");
    const [actionError, setActionError] = useState("");

    function canManageProvider(provider) {
        return Boolean(isProvider && user?._id && provider.userId && provider.userId === user._id);
    }

    function handleStartEdit(provider) {
        setEditingProvider(provider);
        setActionMessage(`Editing provider: ${provider.name}`);
        setActionError("");
        const formElement = document.getElementById("provider-form");
        if (formElement) {
            formElement.scrollIntoView({ behavior: "smooth" });
        }
    }

    function handleCancelEdit() {
        setEditingProvider(null);
        setActionMessage("");
        setActionError("");
    }

    async function handleDelete(provider) {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${provider.name}"? This will also remove their bookings and reviews.`
        );
        if (!confirmed) return;

        setActionMessage("");
        setActionError("");

        try {
            if (onDeleteProvider) {
                await onDeleteProvider(provider._id);
                setActionMessage(`Provider "${provider.name}" has been deleted.`);
                if (editingProvider && editingProvider._id === provider._id) {
                    setEditingProvider(null);
                }
            }
        } catch (error) {
            setActionError(error.message || "Failed to delete provider.");
        }
    }

    return (
        <main className="page-shell page-enter">
            <section className="page-heading join-heading">
                <p className="section-label">For local professionals</p>
                <h1>Offer your services nearby</h1>
                <p>
                    Submit a service provider profile for admin verification, or{" "}
                    <Link to={isProvider ? "/provider/dashboard" : "/provider/register"}>
                        {isProvider ? "open your Provider Dashboard" : "register a full Provider Account"}
                    </Link>{" "}
                    to manage bookings, availability, and notifications.
                </p>
            </section>

            {actionMessage && <p className="form-success banner-message" key={actionMessage}>{actionMessage}</p>}
            {actionError && <p className="form-error banner-message" key={actionError}>{actionError}</p>}
            <FeedbackToast message={actionMessage} />

            <EventForm
                key={editingProvider?._id || "new"}
                onAddProvider={onAddProvider}
                onUpdateProvider={onUpdateProvider}
                editingProvider={editingProvider}
                onCancelEdit={handleCancelEdit}
            />

            <section className="profile-section manage-providers-section">
                <p className="section-label">Manage listings</p>
                <h2>Current approved providers ({providers.length})</h2>

                {providers.length === 0 ? (
                    <p className="empty-message">No approved providers currently registered.</p>
                ) : (
                    <div className="manage-provider-grid">
                        {providers.map(provider => {
                            const isOwner = canManageProvider(provider);
                            return (
                                <article className="manage-provider-card" key={provider._id}>
                                    <div className="manage-provider-header">
                                        <span className="provider-category">{provider.category}</span>
                                        <span className="provider-rate">₹{provider.hourlyRate}/hr</span>
                                    </div>

                                    <h3>{provider.name}</h3>
                                    <p className="manage-location">📍 {provider.location}</p>

                                    {provider.phone && <p className="manage-meta">📞 {provider.phone}</p>}
                                    {provider.email && <p className="manage-meta">✉️ {provider.email}</p>}

                                    {provider.services?.length > 0 && (
                                        <p className="manage-services">
                                            <strong>Services:</strong> {provider.services.join(", ")}
                                        </p>
                                    )}

                                    <div className="manage-card-actions">
                                        {isOwner ? (
                                            <>
                                                <button
                                                    type="button"
                                                    className="edit-provider-btn"
                                                    onClick={() => handleStartEdit(provider)}
                                                >
                                                    ✏️ Update Provider
                                                </button>
                                                <button
                                                    type="button"
                                                    className="delete-provider-btn"
                                                    onClick={() => handleDelete(provider)}
                                                >
                                                    🗑️ Delete
                                                </button>
                                            </>
                                        ) : (
                                            <Link className="details-button" style={{ width: "100%" }} to={`/providers/${provider._id}`}>
                                                View Listing & Availability
                                            </Link>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </main>
    );
}

export default ProviderJoinPage;