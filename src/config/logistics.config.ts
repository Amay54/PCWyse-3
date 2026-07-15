export const logisticsConfig = {
  DEFAULT_PROVIDER: 'internal',
  AUTO_SELECTION_STRATEGY: 'nearest_courier', // 'internal_only' | 'cheapest' | 'fastest' | 'nearest_courier' | 'customer_preference' | 'admin_override' | 'repair_category' | 'distance_threshold'
  ENABLE_INTERNAL: true,
  ENABLE_SHIPROCKET: false,
  ENABLE_PORTER: false,
  ENABLE_BORZO: false,
  ENABLE_SHADOWFAX: false,
  ENABLE_DELHIVERY: false,
  ENABLE_BLUEDART: false,
  ENABLE_DTDC: false,
};

export default logisticsConfig;
