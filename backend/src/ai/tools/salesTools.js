import * as salesService from '../../services/salesService.js';

export const salesToolHandlers = {
  get_sales_summary: (args, { db }) => salesService.getSalesSummary(db, args),
  get_sales_by_date_range: (args, { db }) => salesService.getSalesByDateRange(db, args),
  get_daily_sales_summary: (args, { db }) => salesService.getDailySalesSummary(db, args),
  get_monthly_sales_summary: (args, { db }) => salesService.getMonthlySalesSummary(db, args),
  get_yearly_sales_summary: (args, { db }) => salesService.getYearlySalesSummary(db, args),
  compare_sales_periods: (args, { db }) => salesService.compareSalesPeriods(db, args),
  get_sales_trend: (args, { db }) => salesService.getSalesTrend(db, args),

  get_customer_sales_summary: (args, { db }) => salesService.getCustomerSalesSummary(db, args),
  get_customer_sales_history: (args, { db, supportsInstallments }) =>
    salesService.getCustomerSalesHistory(db, { ...args, supportsInstallments }),
  get_customer_sale_details: (args, { db, supportsInstallments }) =>
    salesService.getCustomerSaleDetails(db, { ...args, supportsInstallments }),
  get_top_customers_by_sales: (args, { db }) => salesService.getTopCustomersBySales(db, args),
  get_customer_sales_by_date_range: (args, { db, supportsInstallments }) =>
    salesService.getCustomerSalesByDateRange(db, { ...args, supportsInstallments }),

  search_sales_invoice: (args, { db, supportsInstallments }) =>
    salesService.searchSalesInvoice(db, { ...args, supportsInstallments }),
  get_sales_invoice_details: (args, { db, supportsInstallments }) =>
    salesService.getSalesInvoiceDetails(db, { ...args, supportsInstallments }),
  get_sales_invoice_items: (args, { db }) => salesService.getSalesInvoiceItems(db, args),
  get_sales_invoice_payment_status: (args, { db }) =>
    salesService.getSalesInvoicePaymentStatus(db, args),
  get_recent_sales_invoices: (args, { db, supportsInstallments }) =>
    salesService.getRecentSalesInvoices(db, { ...args, supportsInstallments }),

  get_product_sales_summary: (args, { db }) => salesService.getProductSalesSummary(db, args),
  get_top_selling_products: (args, { db }) => salesService.getTopSellingProducts(db, args),
  get_lowest_selling_products: (args, { db }) => salesService.getLowestSellingProducts(db, args),
  get_product_sales_history: (args, { db }) => salesService.getProductSalesHistory(db, args),

  get_sales_breakdown: (args, { db }) => salesService.getSalesBreakdown(db, args),
  get_category_sales_details: (args, { db }) => salesService.getCategorySalesDetails(db, args),
  get_top_selling_categories: (args, { db }) => salesService.getTopSellingCategories(db, args),
  compare_category_sales: (args, { db }) => salesService.compareCategorySales(db, args),
  get_model_sales_summary: (args, { db }) => salesService.getModelSalesSummary(db, args),
  get_model_sales_history: (args, { db }) => salesService.getModelSalesHistory(db, args),
  get_top_selling_models: (args, { db }) => salesService.getTopSellingModels(db, args),
  get_lowest_selling_models: (args, { db }) => salesService.getLowestSellingModels(db, args),
  compare_model_sales: (args, { db }) => salesService.compareModelSales(db, args),
  get_brand_sales_summary: (args, { db }) => salesService.getBrandSalesSummary(db, args),

  get_sales_by_payment_method: (args, { db }) => salesService.getSalesByPaymentMethod(db, args),
  get_sales_profit_summary: (args, { db }) => salesService.getSalesProfitSummary(db, args),
  get_sales_discount_summary: (args, { db }) => salesService.getSalesDiscountSummary(db, args),
  get_sales_return_summary: (args, { db }) => salesService.getSalesReturnSummary(db, args),
};
