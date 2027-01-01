import { Type } from '@google/genai';

const dateRangeProps = {
  date_from: { type: Type.STRING, description: 'Start date (YYYY-MM-DD).' },
  date_to: { type: Type.STRING, description: 'End date (YYYY-MM-DD).' },
};

const paginationProps = {
  limit: { type: Type.INTEGER, description: 'Maximum rows to return.' },
  offset: { type: Type.INTEGER, description: 'Number of rows to skip for pagination.' },
};

export const customerToolDeclarations = [
  {
    name: 'get_all_customers',
    description:
      'Retrieve the complete customer list with details (customer code, full name, phone, email, address, city, status, notes, registration date) for the active business. Use whenever the user asks for all customers, complete customer list/details, customer records, or requests like "sabhi customers ki detail", "tamam customers dikhao", "sare customers", "all active customers", or city-filtered customer lists. Supports optional status, city, search, and pagination (limit, offset).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description: 'Optional customer status filter: active, inactive, blocked, or all.',
        },
        city: {
          type: Type.STRING,
          description: 'Optional city filter (e.g. Lahore, Karachi, Multan).',
        },
        search: {
          type: Type.STRING,
          description: 'Optional search term matching customer code, name, phone, or email.',
        },
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_customer_count',
    description:
      'Get total, active, inactive, and blocked customer counts for the selected business.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_top_customers',
    description:
      'Get up to 5 top customers ranked by highest total completed sales amount (PKR).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER, description: 'Max customers to return (1-5, default 5).' },
      },
    },
  },
  {
    name: 'search_customer',
    description:
      'Search customers by partial name, exact customer code (e.g. CUST-001), or mobile number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        searchTerm: { type: Type.STRING, description: 'Customer name, code, or mobile number.' },
      },
      required: ['searchTerm'],
    },
  },
];

export const salesToolDeclarations = [
  {
    name: 'get_sales_summary',
    description:
      'Get overall sales summary: total sales, invoice count, sold quantity, average invoice value, discounts, returns, and net sales.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_sales_by_date_range',
    description:
      'Get sales between date_from and date_to, optionally grouped by day, week, month, or year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ...dateRangeProps,
        group_by: { type: Type.STRING, description: 'Optional: day, week, month, or year.' },
      },
    },
  },
  {
    name: 'get_daily_sales_summary',
    description: 'Get sales summary and payment breakdown for a specific date (YYYY-MM-DD).',
    parameters: {
      type: Type.OBJECT,
      properties: { date: { type: Type.STRING, description: 'Target date (YYYY-MM-DD).' } },
    },
  },
  {
    name: 'get_monthly_sales_summary',
    description: 'Get sales summary for a specific month (1-12) and year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.INTEGER, description: 'Month number 1-12.' },
        year: { type: Type.INTEGER, description: '4-digit year (e.g. 2026).' },
      },
    },
  },
  {
    name: 'get_yearly_sales_summary',
    description: 'Get yearly sales summary with optional monthly breakdown.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: { type: Type.INTEGER, description: '4-digit year (e.g. 2026).' },
        include_monthly_breakdown: { type: Type.BOOLEAN, description: 'Include monthly breakdown.' },
      },
    },
  },
  {
    name: 'compare_sales_periods',
    description: 'Compare sales amount, percentage change, and invoice count between two date ranges.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period1_from: { type: Type.STRING, description: 'Period 1 start date (YYYY-MM-DD).' },
        period1_to: { type: Type.STRING, description: 'Period 1 end date (YYYY-MM-DD).' },
        period2_from: { type: Type.STRING, description: 'Period 2 start date (YYYY-MM-DD).' },
        period2_to: { type: Type.STRING, description: 'Period 2 end date (YYYY-MM-DD).' },
      },
      required: ['period1_from', 'period1_to', 'period2_from', 'period2_to'],
    },
  },
  {
    name: 'get_sales_trend',
    description: 'Get date-wise sales trend grouped by day, week, month, or year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        group_by: { type: Type.STRING, description: 'day, week, month, or year.' },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_customer_sales_summary',
    description: 'Get a customer sales summary (total sales, invoice count, paid, outstanding) by code or name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING, description: 'Customer code (e.g. CUST-001).' },
        customer_name: { type: Type.STRING, description: 'Customer full or partial name.' },
      },
    },
  },
  {
    name: 'get_customer_sales_history',
    description: 'Get a customer invoice-wise sales history with paid and outstanding amounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING, description: 'Customer code.' },
        customer_name: { type: Type.STRING, description: 'Customer name.' },
        ...dateRangeProps,
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_customer_sale_details',
    description: 'Get detailed product items for a specific customer invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
        invoice_number: { type: Type.STRING, description: 'Optional specific invoice number.' },
      },
    },
  },
  {
    name: 'get_top_customers_by_sales',
    description: 'Get top customers ranked by total sales with optional limit and date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER, description: 'Max customers (default 5).' },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_customer_sales_by_date_range',
    description: 'Get customer sales invoices within a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'search_sales_invoice',
    description: 'Search sales invoices by invoice number, customer name/code, or date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Invoice number, customer name, or code.' },
        ...dateRangeProps,
        limit: { type: Type.INTEGER },
      },
    },
  },
  {
    name: 'get_sales_invoice_details',
    description: 'Get full sales invoice header, customer info, items, discounts, and total.',
    parameters: {
      type: Type.OBJECT,
      properties: { invoice_number: { type: Type.STRING, description: 'Invoice number (e.g. INV-2026-0001).' } },
      required: ['invoice_number'],
    },
  },
  {
    name: 'get_sales_invoice_items',
    description: 'Get product line items for a sales invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: { invoice_number: { type: Type.STRING } },
      required: ['invoice_number'],
    },
  },
  {
    name: 'get_sales_invoice_payment_status',
    description: 'Get total, paid, outstanding amount, and payment status for a sales invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: { invoice_number: { type: Type.STRING } },
      required: ['invoice_number'],
    },
  },
  {
    name: 'get_recent_sales_invoices',
    description: 'Get latest sales invoices with optional limit, customer_code, and date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER },
        customer_code: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_product_sales_summary',
    description: 'Get total sold quantity, sales amount, and invoice count for a product.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_top_selling_products',
    description: 'Get top selling products ranked by sales_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING, description: 'sales_amount or quantity.' },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_lowest_selling_products',
    description: 'Get lowest selling products (including zero-sale products) over a period.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING, description: 'quantity or sales_amount.' },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_product_sales_history',
    description: 'Get invoice-by-invoice sales history for a product.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_sales_breakdown',
    description:
      'Flexible sales breakdown grouped by category, brand, model, product, or payment_method, with percentage contribution.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        group_by: {
          type: Type.STRING,
          description: 'Allowed: category, brand, model, product, payment_method.',
        },
        ...dateRangeProps,
        sort_by: { type: Type.STRING, description: 'sales_amount, quantity, or invoice_count.' },
        limit: { type: Type.INTEGER },
        category: { type: Type.STRING },
        brand: { type: Type.STRING },
        model: { type: Type.STRING },
        product: { type: Type.STRING },
      },
      required: ['group_by'],
    },
  },
  {
    name: 'get_category_sales_details',
    description: 'Get product-wise sales breakdown for a specific category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'Category name or slug.' },
        ...dateRangeProps,
      },
      required: ['category'],
    },
  },
  {
    name: 'get_top_selling_categories',
    description: 'Rank categories by sales_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'compare_category_sales',
    description: 'Compare sales across selected categories over a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        categories: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of category names/slugs to compare.',
        },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_model_sales_summary',
    description: 'Get model-wise sales amount, sold quantity, and invoice count.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        model_number: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_model_sales_history',
    description: 'Get invoice and customer sales history for a product model.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        model_number: { type: Type.STRING },
        ...dateRangeProps,
        ...paginationProps,
      },
      required: ['model_number'],
    },
  },
  {
    name: 'get_top_selling_models',
    description: 'Get top selling models by sales_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_lowest_selling_models',
    description: 'Get lowest selling models over a period.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'compare_model_sales',
    description: 'Compare sales across multiple product models.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        models: { type: Type.ARRAY, items: { type: Type.STRING } },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_brand_sales_summary',
    description: 'Get brand-wise sales amount and sold quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        brand: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_sales_by_payment_method',
    description: 'Get inbound sales payments grouped by payment method (cash, bank_transfer, etc.).',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_sales_profit_summary',
    description:
      'Calculate sales amount, historical cost amount (unit_cost_at_sale), gross profit, and margin percentage.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_sales_discount_summary',
    description: 'Get header and line-item sales discounts summary.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_sales_return_summary',
    description: 'Get returned sales invoice count, returned quantity, and returned amount.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
];

export const purchaseToolDeclarations = [
  {
    name: 'get_purchase_summary',
    description:
      'Get overall purchase summary: total purchase amount, invoice count, purchased quantity, average value, and discounts.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_purchases_by_date_range',
    description: 'Get purchases between date_from and date_to, optionally grouped by day, week, month, or year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ...dateRangeProps,
        group_by: { type: Type.STRING, description: 'day, week, month, or year.' },
      },
    },
  },
  {
    name: 'get_daily_purchase_summary',
    description: 'Get purchase summary for a specific date (YYYY-MM-DD).',
    parameters: {
      type: Type.OBJECT,
      properties: { date: { type: Type.STRING } },
    },
  },
  {
    name: 'get_monthly_purchase_summary',
    description: 'Get purchase summary for a specific month (1-12) and year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.INTEGER },
        year: { type: Type.INTEGER },
      },
    },
  },
  {
    name: 'get_yearly_purchase_summary',
    description: 'Get yearly purchase summary with optional monthly breakdown.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: { type: Type.INTEGER },
        include_monthly_breakdown: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'compare_purchase_periods',
    description: 'Compare purchase amounts, percentage change, and invoice counts between two date ranges.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period1_from: { type: Type.STRING },
        period1_to: { type: Type.STRING },
        period2_from: { type: Type.STRING },
        period2_to: { type: Type.STRING },
      },
      required: ['period1_from', 'period1_to', 'period2_from', 'period2_to'],
    },
  },
  {
    name: 'get_purchase_trend',
    description: 'Get date-wise purchase trend grouped by day, week, month, or year.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        group_by: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_supplier_purchase_summary',
    description: 'Get supplier purchase summary (total purchases, invoice count, paid, outstanding).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplier_code: { type: Type.STRING },
        supplier_name: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_supplier_purchase_history',
    description: 'Get supplier purchase invoice history with paid and outstanding amounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplier_code: { type: Type.STRING },
        supplier_name: { type: Type.STRING },
        ...dateRangeProps,
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_supplier_purchase_details',
    description: 'Get detailed product lines for a supplier purchase invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplier_code: { type: Type.STRING },
        supplier_name: { type: Type.STRING },
        purchase_number: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_top_suppliers_by_purchase',
    description: 'Get top suppliers ranked by total purchase amount.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_supplier_purchases_by_date_range',
    description: 'Get supplier purchases within a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplier_code: { type: Type.STRING },
        supplier_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'search_purchase_invoice',
    description: 'Search purchase invoices by purchase_number, supplier name/code, or date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
        ...dateRangeProps,
        limit: { type: Type.INTEGER },
      },
    },
  },
  {
    name: 'get_purchase_invoice_details',
    description: 'Get complete purchase invoice header, supplier info, items, discounts, and total.',
    parameters: {
      type: Type.OBJECT,
      properties: { purchase_number: { type: Type.STRING } },
      required: ['purchase_number'],
    },
  },
  {
    name: 'get_purchase_invoice_items',
    description: 'Get product line items for a purchase invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: { purchase_number: { type: Type.STRING } },
      required: ['purchase_number'],
    },
  },
  {
    name: 'get_purchase_invoice_payment_status',
    description: 'Get purchase total, paid amount, outstanding amount, and payment status.',
    parameters: {
      type: Type.OBJECT,
      properties: { purchase_number: { type: Type.STRING } },
      required: ['purchase_number'],
    },
  },
  {
    name: 'get_recent_purchase_invoices',
    description: 'Get latest purchase invoices with optional limit, supplier_code, and date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER },
        supplier_code: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_product_purchase_summary',
    description: 'Get total purchased quantity, purchase amount, and average unit cost for a product.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_top_purchased_products',
    description: 'Get top purchased products ranked by purchase_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING, description: 'purchase_amount or quantity.' },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_product_purchase_history',
    description: 'Get supplier and invoice purchase history for a product.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_product_purchase_price_history',
    description: 'Get historical purchase unit costs for a product across suppliers and dates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_purchase_breakdown',
    description: 'Flexible purchase breakdown grouped by category, brand, model, product, or supplier.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        group_by: {
          type: Type.STRING,
          description: 'Allowed: category, brand, model, product, supplier.',
        },
        ...dateRangeProps,
        sort_by: { type: Type.STRING, description: 'purchase_amount, quantity, or invoice_count.' },
        limit: { type: Type.INTEGER },
        category: { type: Type.STRING },
        brand: { type: Type.STRING },
        model: { type: Type.STRING },
        product: { type: Type.STRING },
        supplier: { type: Type.STRING },
      },
      required: ['group_by'],
    },
  },
  {
    name: 'get_category_purchase_summary',
    description: 'Get category-wise purchase amount and quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_brand_purchase_summary',
    description: 'Get brand-wise purchase amount and quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        brand: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_model_purchase_summary',
    description: 'Get model-wise purchase quantity and amount.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        model_number: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_top_purchased_categories',
    description: 'Get top purchased categories by purchase_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_top_purchased_models',
    description: 'Get top purchased models by purchase_amount or quantity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sort_by: { type: Type.STRING },
        limit: { type: Type.INTEGER },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'compare_purchase_categories',
    description: 'Compare purchases across selected categories over a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        categories: { type: Type.ARRAY, items: { type: Type.STRING } },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'compare_purchase_models',
    description: 'Compare purchases across selected product models over a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        models: { type: Type.ARRAY, items: { type: Type.STRING } },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_purchase_by_payment_method',
    description: 'Get outbound purchase payments grouped by payment method.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_purchase_discount_summary',
    description: 'Get purchase discounts grouped by supplier.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_purchase_cost_comparison',
    description: 'Compare historical purchase unit costs of a product across suppliers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_code: { type: Type.STRING },
        product_name: { type: Type.STRING },
        ...dateRangeProps,
      },
    },
  },
];

export const installmentToolDeclarations = [
  {
    name: 'get_installment_summary',
    description:
      'Get overall installment overview: total, active, completed contracts, scheduled amount, collected amount, outstanding balance, overdue amount, and overdue contract count.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_installment_customer_count',
    description:
      'Get total installment customers, active installment customers, and count of customers with overdue installments.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_installment_collection_summary',
    description: 'Get total collected installment payments and transaction count with optional date range.',
    parameters: { type: Type.OBJECT, properties: { ...dateRangeProps } },
  },
  {
    name: 'get_installment_overdue_summary',
    description: 'Get total overdue installment amount, overdue installment count, affected customers, and aging breakdown.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_customer_installment_summary',
    description: 'Get a customer installment summary (contracts, total paid, remaining balance, overdue balance, next due date).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_customer_installment_history',
    description: 'Get a customer complete installment contract history with paid and remaining amounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_customer_installment_schedule',
    description: 'Get a customer full installment schedule with due dates, scheduled, paid, and remaining amounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_customer_overdue_installments',
    description: 'Get a customer overdue installment rows with due dates, remaining balances, and days overdue.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_overdue_customers',
    description: 'List customers with overdue installments, overdue amounts, oldest overdue date, and contact details.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        search: { type: Type.STRING, description: 'Optional name, code, or phone filter.' },
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_overdue_installments_by_aging',
    description:
      'Get mutually exclusive overdue aging breakdown: 1_month_overdue (1-30d), 2_months_overdue (31-60d), 3_months_overdue (61-90d), more_than_3_months_overdue (>90d).',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_customers_overdue_last_month',
    description: 'Get customers whose installment due dates fell in the previous calendar month and still have unpaid balance.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_installment_due_dates',
    description: 'Get unpaid installments due today, this_week, this_month, or within a custom date_from/date_to range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: 'today, this_week, or this_month.' },
        ...dateRangeProps,
      },
    },
  },
  {
    name: 'get_installment_default_summary',
    description: 'Get customers with long-overdue installments (> 90 days overdue) and their overdue balances.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_installment_payment_history',
    description: 'Get customer-specific installment payment history with dates, amounts, methods, and receipt numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_code: { type: Type.STRING },
        customer_name: { type: Type.STRING },
        ...paginationProps,
      },
    },
  },
  {
    name: 'get_installment_payment_details',
    description: 'Get details of a specific installment payment by receipt_number.',
    parameters: {
      type: Type.OBJECT,
      properties: { receipt_number: { type: Type.STRING } },
      required: ['receipt_number'],
    },
  },
  {
    name: 'get_installment_collection_by_date_range',
    description: 'Get installment collections between two dates with optional day or month breakdown.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ...dateRangeProps,
        group_by: { type: Type.STRING, description: 'Optional: day or month.' },
      },
    },
  },
  {
    name: 'get_pending_installment_payments',
    description: 'Get all unpaid or partially unpaid scheduled installments ordered by due date.',
    parameters: { type: Type.OBJECT, properties: { ...paginationProps } },
  },
  {
    name: 'search_installment_contract',
    description: 'Search installment contracts by contract_number, customer_code, or customer name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
        limit: { type: Type.INTEGER },
      },
    },
  },
  {
    name: 'get_installment_contract_details',
    description: 'Get complete details for a specific installment contract by contract_number.',
    parameters: {
      type: Type.OBJECT,
      properties: { contract_number: { type: Type.STRING } },
      required: ['contract_number'],
    },
  },
  {
    name: 'get_installment_contract_schedule',
    description: 'Get the full installment schedule for a specific contract_number.',
    parameters: {
      type: Type.OBJECT,
      properties: { contract_number: { type: Type.STRING } },
      required: ['contract_number'],
    },
  },
  {
    name: 'get_upcoming_installment_dues',
    description: 'Get upcoming due installments within the next N days (default 30).',
    parameters: {
      type: Type.OBJECT,
      properties: { days: { type: Type.INTEGER, description: 'Number of upcoming days (1-365).' } },
    },
  },
  {
    name: 'get_installment_completion_summary',
    description: 'Get completed installment contracts count and total installment collections.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

export const campaignToolDeclarations = [
  {
    name: 'prepare_whatsapp_campaign',
    description:
      'Prepare a personalized WhatsApp message campaign from previously retrieved customers (or fresh overdue/top customers) and hand it off to WhatsApp Sender for user review and confirmation. Never sends messages automatically.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_type: {
          type: Type.STRING,
          description:
            'Campaign type: installment_reminder (RAOSONS only), payment_reminder, or general_reminder.',
        },
        selection_mode: {
          type: Type.STRING,
          description: 'all, first_n, filter_by_names, exclude_names, or filter_by_city.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Number of customers when selection_mode is first_n.',
        },
        include_names: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Customer names or codes to include.',
        },
        exclude_names: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Customer names or codes to exclude.',
        },
        city: {
          type: Type.STRING,
          description: 'Optional city filter (e.g. Lahore).',
        },
        language: {
          type: Type.STRING,
          description: 'Message language: roman_urdu (default) or english.',
        },
        custom_topic: {
          type: Type.STRING,
          description: 'Optional custom message topic for general_reminder campaigns.',
        },
      },
      required: ['campaign_type'],
    },
  },
];
