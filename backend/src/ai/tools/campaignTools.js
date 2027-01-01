import {
  createPreparedCampaign,
  filterAndSelectCustomers,
  getLastToolCustomers,
} from '../../services/campaignService.js';
import { getOverdueCustomers } from '../../services/installmentService.js';
import { getTopCustomers } from '../../services/customerService.js';

export const campaignToolHandlers = {
  async prepare_whatsapp_campaign(args, { db, business, sessionId = 'default', supportsInstallments }) {
    const campaignType = args?.campaign_type || 'general_reminder';

    if (campaignType === 'installment_reminder' && !supportsInstallments) {
      return {
        success: false,
        supported: false,
        error: `Installment reminder campaigns are not enabled for ${business.business_name}.`,
      };
    }

    let sourceCustomers = getLastToolCustomers(business.id, sessionId);

    // If no prior customer list is in session context, fetch fresh authorized records
    if (sourceCustomers.length === 0) {
      if (campaignType === 'installment_reminder' && supportsInstallments) {
        const overdueRes = await getOverdueCustomers(db, { limit: 50, offset: 0 });
        sourceCustomers = (overdueRes.data || []).map((row) => ({
          customerCode: row.customer_code,
          customerName: row.full_name,
          mobile: row.phone,
          city: row.city,
          context: {
            overdueAmount: row.total_overdue_amount,
            dueDate: row.oldest_overdue_date,
            contractNumber: null,
          },
        }));
      } else {
        const topRes = await getTopCustomers(db, 5);
        sourceCustomers = (topRes.customers || []).map((row) => ({
          customerCode: row.customerCode,
          customerName: row.fullName,
          mobile: row.phone,
          city: row.city,
          context: {
            overdueAmount: null,
            dueDate: null,
            contractNumber: null,
          },
        }));
      }
    }

    const selected = filterAndSelectCustomers(sourceCustomers, {
      selection_mode: args?.selection_mode || 'all',
      limit: args?.limit,
      include_names: args?.include_names,
      exclude_names: args?.exclude_names,
      city: args?.city,
    });

    if (selected.length === 0) {
      return {
        success: false,
        error: 'No matching customers were found for the requested WhatsApp campaign criteria.',
      };
    }

    const campaign = await createPreparedCampaign({
      db,
      business,
      campaignType,
      customers: selected,
      language: args?.language || 'roman_urdu',
      customTopic: args?.custom_topic || '',
    });

    return {
      success: true,
      type: 'whatsapp_campaign_prepared',
      campaignId: campaign.campaignId,
      businessId: campaign.businessId,
      businessName: campaign.businessName,
      campaignType: campaign.campaignType,
      recipientCount: campaign.recipients.length,
      skippedInvalidCount: campaign.skippedInvalid.length,
      requiresUserConfirmation: true,
      message:
        'Campaign prepared and transferred to WhatsApp Sender for user review and explicit confirmation. No messages have been sent yet.',
      actionPayload: {
        action: 'prepare_whatsapp_campaign',
        campaignId: campaign.campaignId,
        businessId: campaign.businessId,
        businessName: campaign.businessName,
        source: 'ai_assistant',
        campaignType: campaign.campaignType,
        createdAt: campaign.createdAt,
        recipients: campaign.recipients,
        skippedInvalid: campaign.skippedInvalid,
      },
    };
  },
};
