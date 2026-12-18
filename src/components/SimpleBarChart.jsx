/**
 * Responsive horizontal/vertical bar chart powered by pure CSS for analytics views.
 */
export default function SimpleBarChart({ title, data = [], emptyMessage = "No chart activity yet." }) {
  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div className="analytics-chart-card">
        {title && <h4>{title}</h4>}
        <p className="empty-state">{emptyMessage}</p>
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0));

  return (
    <div className="analytics-chart-card">
      {title && <h4>{title}</h4>}
      <div className="bar-chart-list" role="list">
        {data.map((item) => {
          const val = Number(item.value) || 0;
          const widthPct = Math.max(4, Math.round((val / maxVal) * 100));
          return (
            <div key={item.label} className="bar-chart-row" role="listitem">
              <div className="bar-chart-meta">
                <span className="bar-chart-label">{item.label}</span>
                <span className="bar-chart-value">
                  {item.displayValue ?? val}
                </span>
              </div>
              <div className="bar-chart-track">
                <div
                  className="bar-chart-fill"
                  style={{ width: `${val === 0 ? 0 : widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
