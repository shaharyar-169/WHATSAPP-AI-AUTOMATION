export default function AIReportSummary({ items }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className="ai-report-summary-grid" role="region" aria-label="Report summary metrics">
      {items.map((item, idx) => (
        <div className="ai-summary-card" key={`${item.label}-${idx}`}>
          <span className="ai-summary-label">{item.label}</span>
          <span
            className={`ai-summary-value ${
              item.tone ? `tone-${item.tone}` : ''
            }`}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
