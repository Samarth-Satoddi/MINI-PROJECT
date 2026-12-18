import ProviderCard from "./ProviderCard";

export default function ProviderSection({
  title,
  subtitle,
  providers,
  events,
  favouriteIds = [],
  onToggleFavourite,
  highlightReasons = false,
  emptyMessage = "No providers match your current selection."
}) {
  const list = Array.isArray(providers) ? providers : Array.isArray(events) ? events : [];

  return (
    <section className="provider-section">
      {(title || subtitle) && (
        <div className="section-header">
          {title && <h2>{title}</h2>}
          {subtitle && <p>{subtitle}</p>}
        </div>
      )}

      {list.length === 0 ? (
        <p className="empty-state">{emptyMessage}</p>
      ) : (
        <div className="provider-grid">
          {list.map((provider) => (
            <ProviderCard
              key={provider._id}
              provider={provider}
              isFavourite={favouriteIds.includes(String(provider._id))}
              onToggleFavourite={onToggleFavourite}
              highlightReasons={highlightReasons}
            />
          ))}
        </div>
      )}
    </section>
  );
}
