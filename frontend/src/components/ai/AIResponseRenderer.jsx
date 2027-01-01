import AIReportTable from './AIReportTable';
import AIReportSummary from './AIReportSummary';
import AIStatusBadge, { isKnownStatusValue } from './AIStatusBadge';

const SUMMARY_METRIC_RE =
  /^(?:total|net|gross|average|avg|active|completed|overdue|outstanding|remaining|collected|invoice|invoices|sold|purchased|profit|margin|customers|contracts|paid)/i;

function renderInline(text) {
  if (!text) return null;
  const tokens = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={idx}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code key={idx} className="ai-code-chip">
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim().replace(/\*\*/g, '').replace(/`/g, ''));
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed);
}

function parseKeyValueMetric(lineText) {
  const cleaned = lineText.trim().replace(/\*\*/g, '');
  const match = cleaned.match(/^([^:]{2,48}):\s*(.+)$/);
  if (!match) return null;
  const label = match[1].trim();
  const value = match[2].trim();
  if (!SUMMARY_METRIC_RE.test(label) || value.length > 42) return null;

  let tone = '';
  if (/overdue|outstanding|remaining/i.test(label)) tone = 'warning';
  else if (/profit|collected|paid|active|completed/i.test(label)) tone = 'success';

  return { label, value, tone };
}

function parseMarkdownBlocks(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].replace(/\*\*/g, ''),
      });
      i += 1;
      continue;
    }

    // Markdown pipe table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const rows = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        if (!isTableSeparator(rowLine)) {
          rows.push(splitTableRow(rowLine));
        }
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Bullet or numbered list
    const isBullet = /^[-*•]\s+/.test(trimmed);
    const isNumbered = /^\d+\.\s+/.test(trimmed);
    if (isBullet || isNumbered) {
      const ordered = isNumbered;
      const items = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (ordered && /^\d+\.\s+/.test(cur)) {
          items.push(cur.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (!ordered && /^[-*•]\s+/.test(cur)) {
          items.push(cur.replace(/^[-*•]\s+/, ''));
          i += 1;
        } else {
          break;
        }
      }

      // Convert pure metric lists (>= 2 aggregate KPI lines) into compact summary cards
      const metrics = items.map(parseKeyValueMetric);
      if (metrics.length >= 2 && metrics.every(Boolean)) {
        blocks.push({ type: 'summary', items: metrics });
      } else {
        blocks.push({ type: 'list', ordered, items });
      }
      continue;
    }

    // Paragraph (collect contiguous non-empty, non-block lines)
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        /^#{1,4}\s+/.test(cur) ||
        /^[-*_]{3,}$/.test(cur) ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
    }
  }

  return blocks;
}

export default function AIResponseRenderer({ text }) {
  const blocks = parseMarkdownBlocks(text);

  if (blocks.length === 0) {
    return <span>{text}</span>;
  }

  return (
    <div className="ai-response-content">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const Tag = block.level <= 2 ? 'h3' : 'h4';
          return (
            <Tag key={idx} className={`ai-md-heading level-${block.level}`}>
              {block.text}
            </Tag>
          );
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="ai-md-hr" />;
        }

        if (block.type === 'code') {
          return (
            <pre key={idx} className="ai-md-codeblock">
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'table') {
          return <AIReportTable key={idx} headers={block.headers} rows={block.rows} />;
        }

        if (block.type === 'summary') {
          return <AIReportSummary key={idx} items={block.items} />;
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={idx} className="ai-md-list">
              {block.items.map((item, itemIdx) => {
                const kvMatch = item.replace(/\*\*/g, '').match(/^([^:]{2,40}):\s*(.+)$/);
                if (kvMatch && isKnownStatusValue(kvMatch[2])) {
                  return (
                    <li key={itemIdx}>
                      <strong>{kvMatch[1]}:</strong>{' '}
                      <AIStatusBadge value={kvMatch[2]} />
                    </li>
                  );
                }
                return <li key={itemIdx}>{renderInline(item)}</li>;
              })}
            </ListTag>
          );
        }

        return (
          <p key={idx} className="ai-md-paragraph">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}
