import {
  getAllCustomers,
  getCustomerCount,
  getTopCustomers,
  searchCustomer,
} from '../../services/customerService.js';

export const customerToolHandlers = {
  async get_all_customers(args, { db }) {
    return getAllCustomers(db, {
      status: args?.status ?? null,
      city: args?.city ?? null,
      search: args?.search ?? null,
      limit: args?.limit ?? 50,
      offset: args?.offset ?? 0,
    });
  },

  async get_customer_count(_args, { db }) {
    return getCustomerCount(db);
  },

  async get_top_customers(args, { db }) {
    return getTopCustomers(db, args?.limit ?? 5);
  },

  async search_customer(args, { db }) {
    return searchCustomer(db, args?.searchTerm ?? '');
  },
};
