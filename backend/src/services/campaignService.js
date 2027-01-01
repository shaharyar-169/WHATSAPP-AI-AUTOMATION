import {
  normalizePhoneNumber,
  validatePhoneNumber,
} from '../whatsapp/messageSender.js';
import { startMessageBatch } from '../queue/messageQueue.js';

const PK_TODAY = "(NOW() AT TIME ZONE 'Asia/Karachi')::date";

// Server-side structured context store keyed by `${businessId}:${sessionId}`
const lastCustomerContextStore = new Map();
// In-memory campaign tracking store keyed by `campaignId`
const campaignStore = new Map();

function getContextKey(businessId, sessionId = 'default') {
  return `${businessId}:${sessionId || 'default'}`;
}

export function normalizeCampaignPhone(raw) {
  let cleaned = normalizePhoneNumber(String(raw || ''));
  if (!cleaned) return '';
  if (/^03\d{9}$/.test(cleaned)) {
    cleaned = `+92${cleaned.slice(1)}`;
  } else if (/^923\d{9}$/.test(cleaned)) {
    cleaned = `+${cleaned}`;
  }
  return cleaned;
}

/**
 * Extracts structured customer records from authorized AI tool results.
 * Never parses AI-generated Markdown text.
 */
export function extractCustomersFromToolResult(toolName, result) {
  if (!result || result.success === false) return [];

  let rows = [];
  if (toolName === 'get_overdue_installments_by_aging' && Array.isArray(result.data)) {
    for (const bucket of result.data) {
      if (Array.isArray(bucket.customers)) {
        for (const c of bucket.customers) {
          rows.push({ ...c, aging_bucket: bucket.aging_bucket });
        }
      }
    }
  } else if (Array.isArray(result.data)) {
    rows = result.data;
  } else if (Array.isArray(result.customers)) {
    rows = result.customers;
  }

  const byKey = new Map();
  for (const row of rows) {
    const code = row.customer_code || row.customerCode || null;
    const name = row.full_name || row.fullName || row.customer_name || null;
    const phone = row.phone || null;
    if (!code && !phone) continue;

    const dedupeKey = code || normalizeCampaignPhone(phone);
    const amountVal =
      row.total_overdue_amount ??
      row.outstanding_amount ??
      row.remaining_amount ??
      row.overdue_balance ??
      null;
    const dueDate = row.oldest_overdue_date || row.due_date || row.next_due_date || null;

    if (!byKey.has(dedupeKey)) {
      byKey.set(dedupeKey, {
        customerCode: code,
        customerName: name || code || 'Customer',
        mobile: phone,
        city: row.city || null,
        context: {
          overdueAmount: Number.isFinite(Number(amountVal)) ? Number(amountVal) : null,
          dueDate,
          contractNumber: row.contract_number || null,
        },
      });
    } else {
      const existing = byKey.get(dedupeKey);
      if (Number.isFinite(Number(amountVal))) {
        existing.context.overdueAmount = Number(
          ((existing.context.overdueAmount || 0) + Number(amountVal)).toFixed(2)
        );
      }
      if (!existing.context.dueDate && dueDate) {
        existing.context.dueDate = dueDate;
      }
    }
  }

  return Array.from(byKey.values());
}

export function saveToolCustomers(businessId, sessionId, customers) {
  if (!businessId || !Array.isArray(customers) || customers.length === 0) return;
  lastCustomerContextStore.set(getContextKey(businessId, sessionId), {
    updatedAt: Date.now(),
    customers,
  });
}

export function getLastToolCustomers(businessId, sessionId = 'default') {
  const entry = lastCustomerContextStore.get(getContextKey(businessId, sessionId));
  return entry?.customers || [];
}

export function buildPersonalizedMessage({
  customerName,
  businessName,
  campaignType,
  overdueAmount,
  dueDate,
  language = 'roman_urdu',
  customTopic = '',
}) {
  const safeName = customerName || 'Customer';
  const hasAmount = Number.isFinite(Number(overdueAmount)) && Number(overdueAmount) > 0;
  const formattedAmount = hasAmount
    ? `PKR ${Number(overdueAmount).toLocaleString('en-US')}`
    : null;

  if (campaignType === 'installment_reminder') {
    if (language === 'english') {
      const amountLine = formattedAmount
        ? `Your pending overdue installment balance is ${formattedAmount}${
            dueDate ? ` (due date: ${dueDate})` : ''
          }.`
        : 'Your installment payment is currently overdue.';
      return [
        `Assalam-o-Alaikum ${safeName},`,
        '',
        `This is a reminder from ${businessName}. ${amountLine}`,
        'Please arrange your installment payment at your earliest convenience.',
        '',
        'Thank you.',
      ].join('\n');
    }

    const amountLine = formattedAmount
      ? `Aapki pending installment ${formattedAmount} hai${
          dueDate ? ` (due date: ${dueDate})` : ''
        }.`
      : 'Aapki installment ki due date guzar chuki hai.';
    return [
      `Assalam-o-Alaikum ${safeName},`,
      '',
      `${businessName} ki taraf se yaad-dihani hai ke ${amountLine}`,
      'Barah-e-karam apni installment jald jama karwa dein.',
      '',
      'Shukriya.',
    ].join('\n');
  }

  if (language === 'english') {
    const topicLine = customTopic
      ? customTopic
      : `Thank you for being a valued customer of ${businessName}.`;
    return [`Assalam-o-Alaikum ${safeName},`, '', topicLine, '', `Regards,\n${businessName}`].join(
      '\n'
    );
  }

  const topicLine = customTopic
    ? customTopic
    : `${businessName} ki taraf se aapko salam. Agar aapko kisi product ya service ki maloomat chahiye to rabta karein.`;
  return [`Assalam-o-Alaikum ${safeName},`, '', topicLine, '', `Shukriya,\n${businessName}`].join(
    '\n'
  );
}

export function filterAndSelectCustomers(
  sourceCustomers,
  {
    selection_mode = 'all',
    limit = null,
    include_names = [],
    exclude_names = [],
    city = null,
  } = {}
) {
  let list = [...sourceCustomers];

  if (city && String(city).trim()) {
    const cityNeedle = String(city).trim().toLowerCase();
    list = list.filter((c) => String(c.city || '').toLowerCase().includes(cityNeedle));
  }

  if (Array.isArray(include_names) && include_names.length > 0) {
    const needles = include_names.map((n) => String(n).trim().toLowerCase()).filter(Boolean);
    list = list.filter((c) =>
      needles.some(
        (n) =>
          String(c.customerName || '').toLowerCase().includes(n) ||
          String(c.customerCode || '').toLowerCase() === n
      )
    );
  }

  if (Array.isArray(exclude_names) && exclude_names.length > 0) {
    const needles = exclude_names.map((n) => String(n).trim().toLowerCase()).filter(Boolean);
    list = list.filter(
      (c) =>
        !needles.some(
          (n) =>
            String(c.customerName || '').toLowerCase().includes(n) ||
            String(c.customerCode || '').toLowerCase() === n
        )
    );
  }

  if (selection_mode === 'first_n' || (Number.isFinite(Number(limit)) && Number(limit) > 0)) {
    const n = Math.min(Math.max(Number.parseInt(limit, 10) || 5, 1), 50);
    list = list.slice(0, n);
  }

  return list;
}

export async function createPreparedCampaign({
  db,
  business,
  campaignType = 'installment_reminder',
  customers,
  language = 'roman_urdu',
  customTopic = '',
}) {
  // Enrich missing customer IDs / phones from the active tenant DB only
  const codes = customers.map((c) => c.customerCode).filter(Boolean);
  const dbCustomerMap = new Map();

  if (codes.length > 0) {
    const dbRes = await db.query(
      `SELECT id, customer_code, full_name, phone, city, status
       FROM customers
       WHERE customer_code = ANY($1::text[])`,
      [codes]
    );
    for (const row of dbRes.rows) {
      dbCustomerMap.set(row.customer_code, row);
    }
  }

  const seenPhones = new Set();
  const recipients = [];
  const skippedInvalid = [];

  for (const c of customers) {
    const dbRow = c.customerCode ? dbCustomerMap.get(c.customerCode) : null;
    const customerId = dbRow?.id || null;
    const customerName = dbRow?.full_name || c.customerName;
    const city = dbRow?.city || c.city || null;
    const rawPhone = dbRow?.phone || c.mobile || '';
    const normalizedPhone = normalizeCampaignPhone(rawPhone);
    const phoneCheck = validatePhoneNumber(normalizedPhone);

    if (!phoneCheck.valid) {
      skippedInvalid.push({
        customerCode: c.customerCode,
        customerName,
        reason: phoneCheck.error || 'Invalid or missing mobile number.',
      });
      continue;
    }

    if (seenPhones.has(phoneCheck.normalized)) {
      continue;
    }
    seenPhones.add(phoneCheck.normalized);

    const message = buildPersonalizedMessage({
      customerName,
      businessName: business.business_name,
      campaignType,
      overdueAmount: c.context?.overdueAmount,
      dueDate: c.context?.dueDate,
      language,
      customTopic,
    });

    recipients.push({
      customerId,
      customerCode: c.customerCode || null,
      customerName,
      mobile: phoneCheck.normalized,
      city,
      context: {
        overdueAmount: c.context?.overdueAmount ?? null,
        dueDate: c.context?.dueDate ?? null,
        contractNumber: c.context?.contractNumber ?? null,
      },
      message,
      revalidationStatus: 'pending_check',
      skip: false,
      skipReason: null,
    });
  }

  const campaignId = `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const campaign = {
    campaignId,
    businessId: business.id,
    businessName: business.business_name,
    source: 'ai_assistant',
    campaignType,
    createdAt: new Date().toISOString(),
    status: 'prepared',
    recipients,
    skippedInvalid,
    batchProgress: null,
  };

  campaignStore.set(campaignId, campaign);
  return campaign;
}

export function getCampaignForBusiness(campaignId, businessId) {
  const campaign = campaignStore.get(campaignId);
  if (!campaign) return null;
  if (campaign.businessId !== businessId) {
    const err = new Error('Campaign does not belong to the currently selected business workspace.');
    err.statusCode = 403;
    throw err;
  }
  return campaign;
}

/**
 * Revalidates campaign recipients against the live active tenant database before sending.
 */
export async function revalidateCampaign({ db, business, campaignId, editedRecipients = null }) {
  const campaign = getCampaignForBusiness(campaignId, business.id);
  if (!campaign) {
    const err = new Error('Prepared campaign not found or expired.');
    err.statusCode = 404;
    throw err;
  }

  const sourceList = Array.isArray(editedRecipients) ? editedRecipients : campaign.recipients;
  const warnings = [];
  const revalidated = [];
  const seenPhones = new Set();

  const isInstallmentCampaign = campaign.campaignType === 'installment_reminder';
  const hasContractsTable = isInstallmentCampaign
    ? Boolean(
        (await db.query("SELECT to_regclass('public.installment_contracts') AS ref")).rows[0]?.ref
      )
    : false;

  for (const item of sourceList) {
    const normalizedPhone = normalizeCampaignPhone(item.mobile);
    const phoneCheck = validatePhoneNumber(normalizedPhone);
    if (!phoneCheck.valid) {
      warnings.push(`${item.customerName || 'Recipient'}: ${phoneCheck.error}`);
      revalidated.push({
        ...item,
        mobile: normalizedPhone || item.mobile,
        revalidationStatus: 'invalid_phone',
        skip: true,
        skipReason: phoneCheck.error,
      });
      continue;
    }

    if (seenPhones.has(phoneCheck.normalized)) {
      warnings.push(`Duplicate mobile number removed: ${phoneCheck.normalized}`);
      continue;
    }
    seenPhones.add(phoneCheck.normalized);

    if (item.customerCode) {
      const custRes = await db.query(
        `SELECT id, full_name, phone, status FROM customers WHERE customer_code = $1 LIMIT 1`,
        [item.customerCode]
      );
      const custRow = custRes.rows[0];
      if (!custRow) {
        warnings.push(`${item.customerName} (${item.customerCode}) was not found in ${business.business_name}.`);
        revalidated.push({
          ...item,
          revalidationStatus: 'customer_not_found',
          skip: true,
          skipReason: 'Customer not found in active workspace.',
        });
        continue;
      }
      if (custRow.status !== 'active') {
        warnings.push(`${custRow.full_name} is currently ${custRow.status}.`);
      }

      if (isInstallmentCampaign && hasContractsTable) {
        const overdueRes = await db.query(
          `
          WITH paid_per_sched AS (
            SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
            FROM installment_payments
            GROUP BY schedule_id
          )
          SELECT
            ROUND(COALESCE(SUM(sch.due_amount - COALESCE(ps.paid_amount, 0)), 0), 2)::float8 AS live_overdue_amount,
            TO_CHAR(MIN(sch.due_date), 'YYYY-MM-DD') AS oldest_due_date
          FROM installment_schedule sch
          JOIN installment_contracts ic ON ic.id = sch.contract_id
          LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
          WHERE ic.customer_id = $1
            AND sch.due_date < ${PK_TODAY}
            AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
          `,
          [custRow.id]
        );

        const liveOverdue = overdueRes.rows[0]?.live_overdue_amount ?? 0;
        if (liveOverdue <= 0) {
          warnings.push(
            `${custRow.full_name} (${item.customerCode}) has no overdue installments remaining (paid/settled) and will be skipped.`
          );
          revalidated.push({
            ...item,
            mobile: phoneCheck.normalized,
            context: { ...item.context, overdueAmount: 0 },
            revalidationStatus: 'paid_no_longer_overdue',
            skip: true,
            skipReason: 'Installment already paid — no longer overdue.',
          });
          continue;
        }

        revalidated.push({
          ...item,
          customerId: custRow.id,
          customerName: custRow.full_name,
          mobile: phoneCheck.normalized,
          context: {
            ...item.context,
            overdueAmount: liveOverdue,
            dueDate: overdueRes.rows[0]?.oldest_due_date || item.context?.dueDate || null,
          },
          revalidationStatus: 'verified_overdue',
          skip: false,
          skipReason: null,
        });
        continue;
      }
    }

    revalidated.push({
      ...item,
      mobile: phoneCheck.normalized,
      revalidationStatus: 'verified',
      skip: false,
      skipReason: null,
    });
  }

  campaign.recipients = revalidated;
  return {
    campaignId: campaign.campaignId,
    businessId: campaign.businessId,
    businessName: campaign.businessName,
    campaignType: campaign.campaignType,
    recipients: revalidated,
    warnings,
    activeCount: revalidated.filter((r) => !r.skip).length,
    skippedCount: revalidated.filter((r) => r.skip).length,
  };
}

export async function executePreparedCampaign({ db, business, campaignId, editedRecipients }) {
  const campaign = getCampaignForBusiness(campaignId, business.id);
  if (!campaign) {
    const err = new Error('Prepared campaign not found.');
    err.statusCode = 404;
    throw err;
  }

  if (campaign.status === 'running') {
    const err = new Error('This campaign is already running.');
    err.statusCode = 409;
    throw err;
  }

  const revalidated = await revalidateCampaign({
    db,
    business,
    campaignId,
    editedRecipients,
  });

  if (revalidated.activeCount === 0) {
    const err = new Error('No eligible recipients remain after validation.');
    err.statusCode = 400;
    throw err;
  }

  for (const r of revalidated.recipients) {
    if (!r.skip && (!r.message || !String(r.message).trim())) {
      const err = new Error(`Message for ${r.customerName || r.mobile} cannot be empty.`);
      err.statusCode = 400;
      throw err;
    }
  }

  campaign.status = 'running';
  campaign.startedAt = new Date().toISOString();

  const progress = startMessageBatch({
    campaignId: campaign.campaignId,
    businessId: campaign.businessId,
    items: revalidated.recipients.map((r) => ({
      recipient: r.mobile,
      message: String(r.message || '').trim(),
      customerId: r.customerId,
      customerCode: r.customerCode,
      customerName: r.customerName,
      skip: r.skip,
      skipReason: r.skipReason,
    })),
    onBatchComplete: (finalSnap) => {
      campaign.status = finalSnap.status;
      campaign.completedAt = new Date().toISOString();
      campaign.batchProgress = finalSnap;
    },
  });

  campaign.batchProgress = progress;
  return {
    campaign,
    revalidationWarnings: revalidated.warnings,
    progress,
  };
}

export function listCampaignsForBusiness(businessId) {
  return Array.from(campaignStore.values()).filter((c) => c.businessId === businessId);
}
