import AIStatusBadge, { isKnownStatusValue } from './AIStatusBadge';

const CURRENCY_HEADER_RE =
  /(amount|sales|purchase|total|paid|remaining|outstanding|price|cost|balance|profit|discount|advance|financed|due_amount|collected)/i;
const NUMERIC_HEADER_RE =
  /(count|qty|quantity|invoices|installment_number|days|%|percent|rank|#)/i;
const STATUS_HEADER_RE = /(status|sale_type|sale type|payment_method|payment method)/i;
const CODE_VALUE_RE = /^(CUST|PROD|SUP|INV|PUR|CONT|PLAN|INST-RCPT|PAY)-[A-Z0-9-]+$/i;
const PHONE_VALUE_RE = /^\+?\d[\d\s-]{8,16}$/;

function isNumericOrCurrencyCell(header, cell) {
  const trimmed = String(cell ?? '').trim();
  if (!trimmed) return false;
  if (CURRENCY_HEADER_RE.test(header) || NUMERIC_HEADER_RE.test(header)) {
    return true;
  }
  return /^(?:PKR\s*)?[\d,]+(?:\.\d+)?(?:\s*(?:PKR|%))?$/i.test(trimmed);
}

function formatCellContent(header, rawCell) {
  const text = String(rawCell ?? '').trim();
  if (!text) return '—';

  if (STATUS_HEADER_RE.test(header) && isKnownStatusValue(text)) {
    return <AIStatusBadge value={text} />;
  }

  if (CODE_VALUE_RE.test(text)) {
    return <code className="ai-code-chip">{text}</code>;
  }

  if (PHONE_VALUE_RE.test(text)) {
    return <span className="ai-nowrap">{text}</span>;
  }

  // Normalize currency formatting to "PKR X,XXX" when value is a plain number in a currency column or "X,XXX PKR"
  if (CURRENCY_HEADER_RE.test(header)) {
    const pkrSuffixMatch = text.match(/^([\d,]+(?:\.\d+)?)\s*PKR$/i);
    if (pkrSuffixMatch) {
      return <span className="ai-currency-val">PKR {pkrSuffixMatch[1]}</span>;
    }
    const pkrPrefixMatch = text.match(/^PKR\s*([\d,]+(?:\.\d+)?)$/i);
    if (pkrPrefixMatch) {
      return <span className="ai-currency-val">PKR {pkrPrefixMatch[1]}</span>;
    }
    if (/^\d[\d,]*(?:\.\d+)?$/.test(text)) {
      const num = Number(text.replace(/,/g, ''));
      if (Number.isFinite(num)) {
        return <span className="ai-currency-val">PKR {num.toLocaleString('en-US')}</span>;
      }
    }
  }

  return text;
}

export default function AIReportTable({ headers, rows }) {
  if (!headers?.length || !rows?.length) return null;

  return (
    <div className="ai-report-table-card">
      <div className="ai-report-table-scroll">
        <table className="ai-report-table">
          <thead>
            <tr>
              {headers.map((header, idx) => {
                const sampleCell = rows[0]?.[idx] ?? '';
                const rightAlign = isNumericOrCurrencyCell(header, sampleCell);
                return (
                  <th
                    key={idx}
                    className={rightAlign ? 'align-right' : 'align-left'}
                  >
                    {header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {headers.map((header, cIdx) => {
                  const cell = row[cIdx] ?? '';
                  const rightAlign = isNumericOrCurrencyCell(header, cell);
                  return (
                    <td
                      key={cIdx}
                      className={rightAlign ? 'align-right' : 'align-left'}
                    >
                      {formatCellContent(header, cell)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length >= 3 && (
        <div className="ai-report-table-footer">
          Showing {rows.length} {rows.length === 1 ? 'record' : 'records'}
        </div>
      )}
    </div>
  );
}
