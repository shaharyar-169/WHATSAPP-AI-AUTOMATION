import {
  campaignToolDeclarations,
  customerToolDeclarations,
  installmentToolDeclarations,
  purchaseToolDeclarations,
  salesToolDeclarations,
} from './toolDefinitions.js';
import { customerToolHandlers } from './customerTools.js';
import { salesToolHandlers } from './salesTools.js';
import { purchaseToolHandlers } from './purchaseTools.js';
import { installmentToolHandlers } from './installmentTools.js';
import { campaignToolHandlers } from './campaignTools.js';

const BASE_DECLARATIONS = [
  ...customerToolDeclarations,
  ...salesToolDeclarations,
  ...purchaseToolDeclarations,
  ...campaignToolDeclarations,
];

const INSTALLMENT_TOOL_NAMES = new Set(installmentToolDeclarations.map((d) => d.name));

const ALL_HANDLERS = {
  ...customerToolHandlers,
  ...salesToolHandlers,
  ...purchaseToolHandlers,
  ...installmentToolHandlers,
  ...campaignToolHandlers,
};

const ALL_DECLARATIONS = [...BASE_DECLARATIONS, ...installmentToolDeclarations];

const TOOL_MAP = new Map(
  ALL_DECLARATIONS.map((declaration) => [
    declaration.name,
    {
      declaration,
      execute: ALL_HANDLERS[declaration.name],
    },
  ])
);

/**
 * Server-side business capability check for installment module availability.
 * Only businesses with installment capability (e.g. RAOSONS) receive installment tools.
 */
export function isInstallmentEnabledForBusiness(business) {
  if (!business) return false;
  return (
    business.business_slug === 'raosons' ||
    /installment/i.test(business.business_type || '')
  );
}

export function getToolDeclarations({ business = null } = {}) {
  if (isInstallmentEnabledForBusiness(business)) {
    return ALL_DECLARATIONS;
  }
  return BASE_DECLARATIONS;
}

export async function executeToolCall(name, args, context) {
  const entry = TOOL_MAP.get(name);
  if (!entry || typeof entry.execute !== 'function') {
    throw new Error(`Unsupported or unregistered AI tool: "${name}".`);
  }

  if (INSTALLMENT_TOOL_NAMES.has(name) && !isInstallmentEnabledForBusiness(context?.business)) {
    throw new Error(
      `Installment tool "${name}" is not enabled for "${context?.business?.business_name || 'this business'}".`
    );
  }

  return entry.execute(args || {}, context);
}
