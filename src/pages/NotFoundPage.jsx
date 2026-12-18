import { Link } from "react-router";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function NotFoundPage() {
  useDocumentTitle("Page Not Found");

  return (
    <div className="page-container page-enter">
      <div className="empty-state-card not-found-card">
        <span className="not-found-code">404</span>
        <h1>Page Not Found</h1>
        <p>The page or service profile you requested does not exist or may have moved.</p>
        <div className="cta-banner-actions">
          <Link to="/" className="submit-button">Go to Homepage</Link>
          <Link to="/services" className="secondary-button">Find Services</Link>
        </div>
      </div>
    </div>
  );
}
