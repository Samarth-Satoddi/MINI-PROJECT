import { Link } from "react-router";
import { CalendarIcon, ChartIcon, ShieldCheckIcon } from "../components/Icons";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ProviderJoinPage() {
  useDocumentTitle("Become a Verified Service Provider");

  return (
    <div className="page-container page-enter">
      <section className="about-hero-card">
        <span className="hero-eyebrow">For Skilled Professionals</span>
        <h1>Grow Your Local Service Business With Verified Bookings</h1>
        <p>
          Join Local Services Marketplace to publish service pricing, automate weekly recurring slots in IST, accept or decline appointments cleanly, and build verified customer trust.
        </p>
        <div className="cta-banner-actions">
          <Link to="/provider/register" className="hero-button">Apply as Provider</Link>
          <Link to="/provider/login" className="secondary-button">Existing Provider Sign In</Link>
        </div>
      </section>

      <div className="steps-grid">
        <article className="step-card">
          <ShieldCheckIcon size={24} className="about-card-icon" />
          <h3>Verified Trust Badge</h3>
          <p>Once reviewed and approved by the platform admin, your verified badge helps local customers book confidently.</p>
        </article>
        <article className="step-card">
          <CalendarIcon size={24} className="about-card-icon" />
          <h3>Zero Slot Conflicts</h3>
          <p>Manage single and weekly recurring time slots with built-in protection against removing booked windows.</p>
        </article>
        <article className="step-card">
          <ChartIcon size={24} className="about-card-icon" />
          <h3>Analytics &amp; Replies</h3>
          <p>Monitor monthly completed jobs, estimated service revenue, and reply directly to verified reviews.</p>
        </article>
      </div>
    </div>
  );
}
