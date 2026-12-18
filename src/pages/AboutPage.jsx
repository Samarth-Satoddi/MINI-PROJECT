import { Link } from "react-router";
import { ShieldCheckIcon, CalendarIcon, StarIcon } from "../components/Icons";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AboutPage() {
  useDocumentTitle("About Local Services Marketplace");

  return (
    <div className="page-container page-enter">
      <section className="about-hero-card">
        <span className="hero-eyebrow">About Our Platform</span>
        <h1>Transparent, Conflict-Free Local Service Bookings</h1>
        <p>
          Local Services Marketplace is a full-stack MERN platform designed to replace unverified listings and manual phone scheduling with admin-reviewed professionals, atomic time-slot reservation, and verified completion-only customer reviews.
        </p>
      </section>

      <div className="steps-grid">
        <article className="step-card">
          <ShieldCheckIcon size={24} className="about-card-icon" />
          <h3>Verified Supply Quality</h3>
          <p>
            New providers enter a pending verification queue and only become publicly discoverable after explicit administrator review and approval.
          </p>
        </article>
        <article className="step-card">
          <CalendarIcon size={24} className="about-card-icon" />
          <h3>Concurrency-Safe Scheduling</h3>
          <p>
            Booking creation and rescheduling check IST boundaries, reject overlapping requests atomically, and preserve existing slots on failed edits.
          </p>
        </article>
        <article className="step-card">
          <StarIcon size={24} filled className="about-card-icon" />
          <h3>Authentic Reviews &amp; Audit Trails</h3>
          <p>
            Reviews require a completed appointment belonging to the customer, with one review per booking, provider replies, and moderated reporting.
          </p>
        </article>
      </div>

      <section className="about-cta-box">
        <h2>Ready to Explore or Contribute?</h2>
        <div className="cta-banner-actions">
          <Link to="/services" className="submit-button">Browse Verified Services</Link>
          <Link to="/provider-join" className="secondary-button">Register as a Provider</Link>
          <Link to="/help" className="secondary-button">View FAQ</Link>
        </div>
      </section>
    </div>
  );
}
