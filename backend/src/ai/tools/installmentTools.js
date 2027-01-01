import * as installmentService from '../../services/installmentService.js';

export const installmentToolHandlers = {
  get_installment_summary: (_args, { db }) => installmentService.getInstallmentSummary(db),
  get_installment_customer_count: (_args, { db }) =>
    installmentService.getInstallmentCustomerCount(db),
  get_installment_collection_summary: (args, { db }) =>
    installmentService.getInstallmentCollectionSummary(db, args),
  get_installment_overdue_summary: (_args, { db }) =>
    installmentService.getInstallmentOverdueSummary(db),

  get_customer_installment_summary: (args, { db }) =>
    installmentService.getCustomerInstallmentSummary(db, args),
  get_customer_installment_history: (args, { db }) =>
    installmentService.getCustomerInstallmentHistory(db, args),
  get_customer_installment_schedule: (args, { db }) =>
    installmentService.getCustomerInstallmentSchedule(db, args),
  get_customer_overdue_installments: (args, { db }) =>
    installmentService.getCustomerOverdueInstallments(db, args),

  get_overdue_customers: (args, { db }) => installmentService.getOverdueCustomers(db, args),
  get_overdue_installments_by_aging: (_args, { db }) =>
    installmentService.getOverdueInstallmentsByAging(db),
  get_customers_overdue_last_month: (_args, { db }) =>
    installmentService.getCustomersOverdueLastMonth(db),
  get_installment_due_dates: (args, { db }) =>
    installmentService.getInstallmentDueDates(db, args),
  get_installment_default_summary: (_args, { db }) =>
    installmentService.getInstallmentDefaultSummary(db),

  get_installment_payment_history: (args, { db }) =>
    installmentService.getInstallmentPaymentHistory(db, args),
  get_installment_payment_details: (args, { db }) =>
    installmentService.getInstallmentPaymentDetails(db, args),
  get_installment_collection_by_date_range: (args, { db }) =>
    installmentService.getInstallmentCollectionByDateRange(db, args),
  get_pending_installment_payments: (args, { db }) =>
    installmentService.getPendingInstallmentPayments(db, args),

  search_installment_contract: (args, { db }) =>
    installmentService.searchInstallmentContract(db, args),
  get_installment_contract_details: (args, { db }) =>
    installmentService.getInstallmentContractDetails(db, args),
  get_installment_contract_schedule: (args, { db }) =>
    installmentService.getInstallmentContractSchedule(db, args),
  get_upcoming_installment_dues: (args, { db }) =>
    installmentService.getUpcomingInstallmentDues(db, args),
  get_installment_completion_summary: (_args, { db }) =>
    installmentService.getInstallmentCompletionSummary(db),
};
