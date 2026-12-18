import { Link } from "react-router";
import { CalendarIcon, HeartIcon, MapPinIcon, ShieldCheckIcon, SparklesIcon } from "./Icons";
import { StarRatingDisplay } from "./StarRating";
import { formatCurrency, isSlotPastIST } from "../utils/formatters";

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function ProviderCard({
  provider,
  event,
  isFavourite = false,
  onToggleFavourite,
  highlightReasons = false
}) {
  const item = provider || event;
  if (!item) return null;

  const openSlotsCount = Number.isFinite(Number(item.openSlotsCount))
    ? Number(item.openSlotsCount)
    : Array.isArray(item.availability)
      ? item.availability.filter((s) => s.isAvailable && !isSlotPastIST(s.date, s.startTime)).length
      : 0;

  return (
    <article className="provider-card">
      <div className="provider-card-top">
        <div className="provider-card-identity">
          {item.profileImage ? (
            <img
              src={item.profileImage}
              alt={`${item.name} profile`}
              className="provider-avatar-img"
              loading="lazy"
            />
          ) : (
            <div className="provider-avatar-fallback" aria-hidden="true">
              {getInitials(item.name)}
            </div>
          )}
          <div className="provider-card-badges">
            <span className="provider-badge">{item.category}</span>
            {item.verified && (
              <span className="verified-chip" title="Approved by platform administrator">
                <ShieldCheckIcon size={13} /> Verified
              </span>
            )}
            {(item.isTopRated || (Number(item.averageRating) >= 4.5 && Number(item.reviewCount) >= 3)) && (
              <span className="top-rated-badge" title="Rated 4.5+ stars with at least 3 verified reviews">
                ★ Top Rated
              </span>
            )}
          </div>
        </div>

        {typeof onToggleFavourite === "function" && (
          <button
            type="button"
            className={`fav-icon-btn ${isFavourite ? "is-fav" : ""}`}
            aria-label={isFavourite ? `Remove ${item.name} from favourites` : `Save ${item.name} to favourites`}
            aria-pressed={isFavourite}
            onClick={(e) => {
              e.preventDefault();
              onToggleFavourite(item._id);
            }}
          >
            <HeartIcon size={17} filled={isFavourite} />
          </button>
        )}
      </div>

      <h3>{item.name}</h3>

      <div className="provider-rating-line">
        <StarRatingDisplay
          rating={item.averageRating || 0}
          count={item.reviewCount || 0}
        />
        <span className="provider-slot-pill">
          <CalendarIcon size={13} />
          {openSlotsCount > 0 ? `${openSlotsCount} open slot${openSlotsCount > 1 ? "s" : ""}` : "Check schedule"}
        </span>
      </div>

      <p className="provider-description">
        {item.description || `Experienced ${item.category?.toLowerCase() || "service"} specialist available for local appointments.`}
      </p>

      {highlightReasons && Array.isArray(item.recommendationReasons) && item.recommendationReasons.length > 0 && (
        <div className="rec-reason-pill" title="Rule-based recommendation match">
          <SparklesIcon size={13} />
          <span>Suggested: {item.recommendationReasons.slice(0, 2).join(" • ")}</span>
        </div>
      )}

      <div className="provider-meta">
        <span>
          <MapPinIcon size={14} /> {item.location || "Local"}
        </span>
        <strong>{formatCurrency(item.hourlyRate || 0)}/hr</strong>
      </div>

      <Link to={`/provider/${item._id}`} className="details-button">
        View Profile &amp; Book
      </Link>
    </article>
  );
}
