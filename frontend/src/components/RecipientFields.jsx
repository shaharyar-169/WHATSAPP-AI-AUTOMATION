import { Users, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * Normalize a phone number by stripping spaces, dashes, and parentheses.
 * Converts local Pakistani 03xx format if entered with +92, and preserves leading '+'.
 */
export function normalizePhoneNumber(raw) {
  if (!raw) return '';
  return raw.trim().replace(/[\s\-().]/g, '');
}

/**
 * Validate international phone number format (supports +92 Pakistan and E.164 international).
 */
export function validateSinglePhone(raw, isRequired = false) {
  const cleaned = normalizePhoneNumber(raw);
  if (!cleaned) {
    return isRequired ? 'Recipient 1 is required.' : '';
  }

  if (!cleaned.startsWith('+')) {
    return 'Include country code starting with + (e.g., +923001234567).';
  }

  // Pakistan (+92) specific check: +92 followed by 10 digits (e.g., +923001234567)
  if (cleaned.startsWith('+92')) {
    if (!/^\+92\d{10}$/.test(cleaned)) {
      return 'Pakistan numbers must be +92 followed by 10 digits (e.g., +923001234567).';
    }
    return '';
  }

  // General international E.164: + followed by 8 to 15 digits, first digit 1-9
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return 'Enter a valid international number (8–15 digits with country code).';
  }

  return '';
}

/**
 * Validate all 4 recipient fields, checking required, format, and duplicates.
 * Returns { errors: string[4], validRecipients: string[], isValid: boolean }.
 */
export function validateRecipients(recipients) {
  const errors = ['', '', '', ''];
  const seen = new Map();
  const validRecipients = [];

  recipients.forEach((raw, idx) => {
    const cleaned = normalizePhoneNumber(raw);
    const isRequired = idx === 0;

    if (!cleaned) {
      if (isRequired) {
        errors[idx] = 'Recipient 1 is required.';
      }
      return;
    }

    const formatError = validateSinglePhone(cleaned, isRequired);
    if (formatError) {
      errors[idx] = formatError;
      return;
    }

    if (seen.has(cleaned)) {
      errors[idx] = `Duplicate of Recipient ${seen.get(cleaned) + 1}.`;
      return;
    }

    seen.set(cleaned, idx);
    validRecipients.push(cleaned);
  });

  const isValid = errors.every((err) => err === '') && validRecipients.length >= 1;
  return { errors, validRecipients, isValid };
}

export default function RecipientFields({ recipients, onChange, disabled }) {
  const { errors } = validateRecipients(recipients);

  const handleFieldChange = (index, value) => {
    const next = [...recipients];
    next[index] = value;
    onChange(next);
  };

  return (
    <section className="card" aria-labelledby="recipients-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Users size={18} />
          </div>
          <div>
            <h2 id="recipients-title" className="card-title">
              Recipients
            </h2>
            <p className="card-subtitle">Enter up to 4 WhatsApp numbers in international format</p>
          </div>
        </div>
      </div>

      <div className="card-body">
        <div className="recipients-grid">
          {recipients.map((value, idx) => {
            const isRequired = idx === 0;
            const trimmed = normalizePhoneNumber(value);
            const error = errors[idx];
            const showValid = trimmed.length > 0 && !error;

            return (
              <div className="field-group" key={idx}>
                <div className="field-label-row">
                  <label htmlFor={`recipient-${idx}`} className="field-label">
                    Recipient {idx + 1}
                  </label>
                  {isRequired ? (
                    <span className="required-tag">Required</span>
                  ) : (
                    <span className="optional-tag">Optional</span>
                  )}
                </div>

                <div className="input-wrapper">
                  <input
                    id={`recipient-${idx}`}
                    type="tel"
                    className={`text-input ${error && (trimmed || isRequired) ? 'input-error' : ''} ${
                      showValid ? 'input-valid' : ''
                    }`}
                    placeholder="+923001234567"
                    value={value}
                    disabled={disabled}
                    onChange={(e) => handleFieldChange(idx, e.target.value)}
                    autoComplete="off"
                  />
                  {showValid && (
                    <span className="input-status-icon" style={{ color: 'var(--wa-green)' }}>
                      <CheckCircle2 size={16} />
                    </span>
                  )}
                  {error && trimmed && (
                    <span className="input-status-icon" style={{ color: 'var(--danger)' }}>
                      <AlertCircle size={16} />
                    </span>
                  )}
                </div>

                {error && (trimmed || isRequired) && (
                  <span className="field-error">{error}</span>
                )}
              </div>
            );
          })}
        </div>

        <p className="field-helper">
          Supports Pakistan numbers (<code>+923XXXXXXXXX</code>) and standard international numbers.
          Empty optional fields are automatically ignored.
        </p>
      </div>
    </section>
  );
}
