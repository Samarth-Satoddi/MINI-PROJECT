import { Link } from "react-router";
import { ClockIcon, ShieldCheckIcon } from "./Icons";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-container">
        <div className="footer-col footer-brand-col">
          <h3>Local Services Marketplace</h3>
          <p>
            Connecting households cleanly with verified electricians, plumbers, cleaners, carpenters, and local specialists.
          </p>
          <div className="footer-meta-chips">
            <span><ShieldCheckIcon size={14} /> Verified Professionals</span>
            <span><ClockIcon size={14} /> Timezone: Asia/Kolkata (IST)</span>
          </div>
        </div>

        <div className="footer-col">
          <h4>Explore</h4>
          <ul className="footer-links-list">
            <li><Link to="/">Home Directory</Link></li>
            <li><Link to="/services">Find Services</Link></li>
            <li><Link to="/provider-join">Become a Provider</Link></li>
            <li><Link to="/help">Help &amp; FAQ</Link></li>
            <li><Link to="/about">About Us</Link></li>
          </ul>
        </div>

        <div className="footer-col">
          <h4>Accounts &amp; Portal</h4>
          <ul className="footer-links-list">
            <li><Link to="/customer/login">Customer Sign In</Link></li>
            <li><Link to="/customer/register">Customer Registration</Link></li>
            <li><Link to="/provider/login">Provider Sign In</Link></li>
            <li><Link to="/forgot-password">Reset Password</Link></li>
            <li><Link to="/admin">Admin Portal</Link></li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <p>© {new Date().getFullYear()} Local Services Marketplace. Built for transparent local bookings.</p>
      </div>
    </footer>
  );
}
