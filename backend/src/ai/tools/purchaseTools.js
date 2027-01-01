import * as purchaseService from '../../services/purchaseService.js';

export const purchaseToolHandlers = {
  get_purchase_summary: (args, { db }) => purchaseService.getPurchaseSummary(db, args),
  get_purchases_by_date_range: (args, { db }) => purchaseService.getPurchasesByDateRange(db, args),
  get_daily_purchase_summary: (args, { db }) => purchaseService.getDailyPurchaseSummary(db, args),
  get_monthly_purchase_summary: (args, { db }) =>
    purchaseService.getMonthlyPurchaseSummary(db, args),
  get_yearly_purchase_summary: (args, { db }) => purchaseService.getYearlyPurchaseSummary(db, args),
  compare_purchase_periods: (args, { db }) => purchaseService.comparePurchasePeriods(db, args),
  get_purchase_trend: (args, { db }) => purchaseService.getPurchaseTrend(db, args),

  get_supplier_purchase_summary: (args, { db }) =>
    purchaseService.getSupplierPurchaseSummary(db, args),
  get_supplier_purchase_history: (args, { db }) =>
    purchaseService.getSupplierPurchaseHistory(db, args),
  get_supplier_purchase_details: (args, { db }) =>
    purchaseService.getSupplierPurchaseDetails(db, args),
  get_top_suppliers_by_purchase: (args, { db }) =>
    purchaseService.getTopSuppliersByPurchase(db, args),
  get_supplier_purchases_by_date_range: (args, { db }) =>
    purchaseService.getSupplierPurchasesByDateRange(db, args),

  search_purchase_invoice: (args, { db }) => purchaseService.searchPurchaseInvoice(db, args),
  get_purchase_invoice_details: (args, { db }) =>
    purchaseService.getPurchaseInvoiceDetails(db, args),
  get_purchase_invoice_items: (args, { db }) => purchaseService.getPurchaseInvoiceItems(db, args),
  get_purchase_invoice_payment_status: (args, { db }) =>
    purchaseService.getPurchaseInvoicePaymentStatus(db, args),
  get_recent_purchase_invoices: (args, { db }) =>
    purchaseService.getRecentPurchaseInvoices(db, args),

  get_product_purchase_summary: (args, { db }) =>
    purchaseService.getProductPurchaseSummary(db, args),
  get_top_purchased_products: (args, { db }) => purchaseService.getTopPurchasedProducts(db, args),
  get_product_purchase_history: (args, { db }) =>
    purchaseService.getProductPurchaseHistory(db, args),
  get_product_purchase_price_history: (args, { db }) =>
    purchaseService.getProductPurchasePriceHistory(db, args),

  get_purchase_breakdown: (args, { db }) => purchaseService.getPurchaseBreakdown(db, args),
  get_category_purchase_summary: (args, { db }) =>
    purchaseService.getCategoryPurchaseSummary(db, args),
  get_brand_purchase_summary: (args, { db }) => purchaseService.getBrandPurchaseSummary(db, args),
  get_model_purchase_summary: (args, { db }) => purchaseService.getModelPurchaseSummary(db, args),
  get_top_purchased_categories: (args, { db }) =>
    purchaseService.getTopPurchasedCategories(db, args),
  get_top_purchased_models: (args, { db }) => purchaseService.getTopPurchasedModels(db, args),
  compare_purchase_categories: (args, { db }) =>
    purchaseService.comparePurchaseCategories(db, args),
  compare_purchase_models: (args, { db }) => purchaseService.comparePurchaseModels(db, args),

  get_purchase_by_payment_method: (args, { db }) =>
    purchaseService.getPurchaseByPaymentMethod(db, args),
  get_purchase_discount_summary: (args, { db }) =>
    purchaseService.getPurchaseDiscountSummary(db, args),
  get_purchase_cost_comparison: (args, { db }) =>
    purchaseService.getPurchaseCostComparison(db, args),
};
