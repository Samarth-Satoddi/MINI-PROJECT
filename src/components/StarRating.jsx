import { StarIcon } from "./Icons";

export function StarRatingDisplay({ rating = 0, size = 15, showNumeric = true, count = null }) {
  const numeric = Number(rating) || 0;
  const hasReviews = count !== null ? Number(count) > 0 : numeric > 0;
  const rounded = hasReviews ? Math.round(numeric) : 0;

  return (
    <span className="star-display" aria-label={hasReviews ? `Rated ${numeric.toFixed(1)} out of 5` : "No reviews yet"}>
      <span className="star-icons-row">
        {[1, 2, 3, 4, 5].map((star) => (
          <StarIcon
            key={star}
            size={size}
            filled={star <= rounded}
            className={star <= rounded ? "star-icon-active" : "star-icon-empty"}
          />
        ))}
      </span>
      {showNumeric && (
        <span className="star-numeric">
          {hasReviews ? numeric.toFixed(1) : "No reviews yet"}
        </span>
      )}
      {count !== null && hasReviews && (
        <span className="star-count">({count} {Number(count) === 1 ? "review" : "reviews"})</span>
      )}
    </span>
  );
}

export function StarRatingInput({ value = 5, onChange, disabled = false }) {
  return (
    <div className="star-input-group" role="radiogroup" aria-label="Select star rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= Number(value);
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={Number(value) === star}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            className={`star-input-btn ${active ? "is-active" : ""}`}
            onClick={() => onChange?.(star)}
            disabled={disabled}
          >
            <StarIcon size={22} filled={active} />
          </button>
        );
      })}
      <span className="star-input-caption">{value} / 5</span>
    </div>
  );
}
