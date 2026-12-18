import { useMemo, useState } from "react";
import { Link } from "react-router";
import { HelpCircleIcon, SearchIcon } from "../components/Icons";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const FAQ_ITEMS = [
  {
    category: "Bookings",
    q: "How does Local Services Marketplace prevent double booking the same time slot?",
    a: "Every appointment request performs an atomic server-side reservation using MongoDB conditional slot updates and an activeSlotLocks overlap guard, ensuring two customers booking at the exact same moment never reserve the same slot."
  },
  {
    category: "Bookings",
    q: "What timezone are appointment dates and time slots shown in?",
    a: "All availability slots, past-slot validations, booking history timestamps, and confirmation receipts default to Asia/Kolkata (IST)."
  },
  {
    category: "Bookings",
    q: "Can I reschedule or cancel a confirmed booking?",
    a: "Yes. Customers can reschedule any Pending or Confirmed booking into another available open slot or cancel with an optional reason from My Bookings. Cancelling immediately releases the provider's time slot. Completed bookings cannot be altered."
  },
  {
    category: "Pricing",
    q: "Is the estimated service cost shown before booking an exact final charge?",
    a: "The marketplace displays an indicative estimated cost based on the provider's configured flat service price or hourly rate multiplied by slot duration. Payments are settled directly with the provider after work confirmation; estimated earnings and costs are clearly labelled as estimates."
  },
  {
    category: "Providers",
    q: "Why does a newly registered provider not appear immediately in Find Services?",
    a: "Every new provider starts in 'pending' verification status. An administrator must review and approve the application before the provider profile becomes searchable and bookable publicly."
  },
  {
    category: "Providers",
    q: "Can a provider remove an availability slot that a customer has already booked?",
    a: "No. While providers can add single slots or apply weekly recurring availability schedules, the backend protects all Pending and Confirmed bookings so an actively reserved slot cannot be deleted by mistake."
  },
  {
    category: "Reviews",
    q: "Who can submit ratings and reviews?",
    a: "Only the authenticated customer whose booking status is marked 'completed' can submit one verified review per booking. Customers can also edit their review, providers can post an official reply, and inappropriate reviews can be flagged for admin moderation."
  },
  {
    category: "Security",
    q: "How are accounts and admin actions secured?",
    a: "Passwords are hashed with bcryptjs, sessions use expiring JWT tokens verified against active user records, role-based access control enforces strict ownership across customers, providers, and individual administrator accounts, and all admin moderation actions are recorded in audit logs."
  }
];

export default function HelpFaqPage() {
  useDocumentTitle("Help & Frequently Asked Questions");
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("All");

  const filteredFaqs = useMemo(() => {
    const clean = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (topic !== "All" && item.category !== topic) return false;
      if (!clean) return true;
      return item.q.toLowerCase().includes(clean) || item.a.toLowerCase().includes(clean);
    });
  }, [query, topic]);

  return (
    <div className="page-container page-enter">
      <div className="page-header-row">
        <div>
          <h1><HelpCircleIcon size={26} /> Help &amp; Frequently Asked Questions</h1>
          <p>Answers on booking protection, verification, scheduling in IST, and account workflows.</p>
        </div>
        <Link to="/services" className="submit-button">Find Services</Link>
      </div>

      <section className="faq-controls-card">
        <div className="search-input-group">
          <SearchIcon size={17} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help topics (e.g. double booking, reschedule, verification)..."
            aria-label="Search FAQs"
          />
        </div>
        <div className="status-filter-pills">
          {["All", "Bookings", "Pricing", "Providers", "Reviews", "Security"].map((t) => (
            <button
              key={t}
              type="button"
              className={`filter-pill ${topic === t ? "active" : ""}`}
              onClick={() => setTopic(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      <section className="faq-accordion-list" aria-label="Questions and answers">
        {filteredFaqs.length === 0 ? (
          <div className="empty-state-card">
            <p>No FAQ matched your query.</p>
            <button type="button" className="secondary-button" onClick={() => { setQuery(""); setTopic("All"); }}>
              Show All Questions
            </button>
          </div>
        ) : (
          filteredFaqs.map((item) => (
            <details key={item.q} className="faq-item">
              <summary>
                <span className="faq-cat-badge">{item.category}</span>
                <span>{item.q}</span>
              </summary>
              <p className="faq-answer">{item.a}</p>
            </details>
          ))
        )}
      </section>

      <section className="support-contact-card">
        <h2>Need Additional Assistance?</h2>
        <p>
          If you experienced a scheduling issue, please quote your Booking Reference (e.g. <code>LSM-YYYYMMDD-XXXXXX</code>) from your downloadable receipt.
        </p>
        <div className="cta-banner-actions">
          <Link to="/bookings" className="secondary-button">Open My Bookings</Link>
          <Link to="/forgot-password" className="secondary-button">Reset Account Password</Link>
        </div>
      </section>
    </div>
  );
}
