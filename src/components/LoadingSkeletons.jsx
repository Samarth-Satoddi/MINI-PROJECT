export function ProviderGridSkeleton({ count = 6 }) {
  return (
    <div aria-label="Loading providers">
      <p className="visually-hidden" role="status">
        Loading verified providers
      </p>
      <div className="provider-grid provider-grid--skeleton" aria-busy="true" aria-hidden="true">
        {Array.from({ length: count }).map((_, index) => (
          <article className="provider-card skeleton-card" key={index}>
            <div className="skeleton-bone skeleton-line skeleton-line--xs" />
            <div className="skeleton-bone skeleton-line skeleton-line--lg" />
            <div className="skeleton-bone skeleton-line skeleton-line--full" />
            <div className="skeleton-bone skeleton-line skeleton-line--md" />
            <div className="skeleton-meta-group">
              <div className="skeleton-bone skeleton-line skeleton-line--sm" />
              <div className="skeleton-bone skeleton-line skeleton-line--sm" />
            </div>
            <div className="skeleton-bone skeleton-btn" />
          </article>
        ))}
      </div>
    </div>
  );
}

export function ProviderDetailsSkeleton() {
  return (
    <main className="provider-details-page page-enter" aria-busy="true">
      <p className="visually-hidden" role="status">
        Loading provider profile
      </p>
      <div aria-hidden="true" className="skeleton-stack">
        <div className="skeleton-bone skeleton-line skeleton-line--xs" />
        <div className="skeleton-bone skeleton-line skeleton-line--title" />
        <div className="skeleton-bone skeleton-line skeleton-line--full" />
        <div className="skeleton-bone skeleton-line skeleton-line--lg" />
        <div className="details-box skeleton-box">
          <div className="skeleton-bone skeleton-line skeleton-line--md" />
          <div className="skeleton-bone skeleton-line skeleton-line--sm" />
          <div className="skeleton-bone skeleton-line skeleton-line--md" />
        </div>
        <div className="skeleton-slots-grid">
          <div className="skeleton-bone skeleton-slot" />
          <div className="skeleton-bone skeleton-slot" />
          <div className="skeleton-bone skeleton-slot" />
        </div>
      </div>
    </main>
  );
}

export function DashboardSkeleton() {
  return (
    <main className="db-shell page-enter" aria-busy="true">
      <p className="visually-hidden" role="status">
        Loading your dashboard
      </p>
      <div aria-hidden="true">
        <div className="db-header">
          <div className="skeleton-stack" style={{ flex: 1, maxWidth: "460px" }}>
            <div className="skeleton-bone skeleton-line skeleton-line--xs" />
            <div className="skeleton-bone skeleton-line skeleton-line--title" />
            <div className="skeleton-bone skeleton-line skeleton-line--lg" />
          </div>
          <div className="skeleton-bone skeleton-pill" />
        </div>
        <div className="db-stats-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="db-stat-card skeleton-stat-card" key={index}>
              <div className="skeleton-bone skeleton-icon" />
              <div className="skeleton-stack" style={{ flex: 1 }}>
                <div className="skeleton-bone skeleton-line skeleton-line--sm" />
                <div className="skeleton-bone skeleton-line skeleton-line--md" />
              </div>
            </div>
          ))}
        </div>
        <div className="db-tabs skeleton-tabs">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="skeleton-bone skeleton-tab-item" key={index} />
          ))}
        </div>
        <div className="db-grid-2">
          <div className="db-card skeleton-stack">
            <div className="skeleton-bone skeleton-line skeleton-line--md" />
            <div className="skeleton-bone skeleton-line skeleton-line--full" />
            <div className="skeleton-bone skeleton-line skeleton-line--lg" />
            <div className="skeleton-bone skeleton-line skeleton-line--full" />
          </div>
          <div className="db-card skeleton-stack">
            <div className="skeleton-bone skeleton-line skeleton-line--md" />
            <div className="skeleton-bone skeleton-line skeleton-line--full" />
            <div className="skeleton-bone skeleton-line skeleton-line--lg" />
          </div>
        </div>
      </div>
    </main>
  );
}

export function AdminListSkeleton({ count = 3 }) {
  return (
    <div className="admin-provider-list" aria-busy="true">
      <p className="visually-hidden" role="status">
        Loading provider records
      </p>
      {Array.from({ length: count }).map((_, index) => (
        <article className="admin-card skeleton-stack" key={index} aria-hidden="true">
          <div className="skeleton-bone skeleton-line skeleton-line--md" />
          <div className="skeleton-bone skeleton-line skeleton-line--sm" />
          <div className="skeleton-bone skeleton-box-sm" />
        </article>
      ))}
    </div>
  );
}

export function PageShellSkeleton() {
  return (
    <main className="page-shell page-enter" aria-busy="true">
      <p className="visually-hidden" role="status">
        Loading page
      </p>
      <section className="page-heading skeleton-stack" aria-hidden="true">
        <div className="skeleton-bone skeleton-line skeleton-line--xs" />
        <div className="skeleton-bone skeleton-line skeleton-line--title" />
        <div className="skeleton-bone skeleton-line skeleton-line--lg" />
      </section>
    </main>
  );
}

export const CardGridSkeleton = ProviderGridSkeleton;
export const BookingsListSkeleton = AdminListSkeleton;
