export const FREE_DELIVERY_THRESHOLD = 15000;
export const STANDARD_DELIVERY_FEE = 150;

/**
 * Checks whether a category string represents an egg product vertical.
 */
export const isEggCategory = (category) => {
  const normalized = String(category || '').trim();
  if (!normalized) return false;
  return /\beggs?\b/i.test(normalized);
};

/**
 * Checks whether an order or cart item belongs to the egg category.
 */
export const isEggItem = (item) => {
  if (!item || typeof item !== 'object') return false;
  const category = item.category || item.product?.category;
  return isEggCategory(category);
};

/**
 * Computes delivery fee for an order:
 * - Empty active items -> 0
 * - Egg-only active items -> 0 (always free)
 * - Non-egg / mixed items with subtotal >= 15000 -> 0
 * - Non-egg / mixed items with subtotal < 15000 -> 150
 */
export const calculateDeliveryFee = (items = [], subtotal = 0) => {
  const activeItems = (Array.isArray(items) ? items : []).filter(
    (item) => item && item.status !== 'cancelled'
  );

  if (activeItems.length === 0) {
    return 0;
  }

  if (activeItems.every(isEggItem)) {
    return 0;
  }

  if (Number(subtotal || 0) >= FREE_DELIVERY_THRESHOLD) {
    return 0;
  }

  return STANDARD_DELIVERY_FEE;
};

/**
 * Recomputes delivery fee after a partial or full item cancellation.
 * Preserves free delivery if the order originally qualified for free delivery,
 * waives any existing fee if all remaining items are eggs or all items are cancelled.
 */
export const recalculateDeliveryFeeAfterCancellation = (order, activeItems, newSubtotal) => {
  if (!activeItems || activeItems.length === 0) {
    return 0;
  }

  const existingFee = Number(order?.deliveryFee) || 0;
  if (existingFee === 0) {
    return 0;
  }

  if (activeItems.every(isEggItem)) {
    return 0;
  }

  return existingFee;
};
