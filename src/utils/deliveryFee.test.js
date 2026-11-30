import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_DELIVERY_THRESHOLD,
  STANDARD_DELIVERY_FEE,
  isEggCategory,
  isEggItem,
  calculateDeliveryFee,
  recalculateDeliveryFeeAfterCancellation
} from './deliveryFee.js';

test('isEggCategory identifies egg categories accurately', () => {
  assert.equal(isEggCategory('Eggs'), true);
  assert.equal(isEggCategory('eggs'), true);
  assert.equal(isEggCategory('Farm Fresh Eggs'), true);
  assert.equal(isEggCategory('Beverages'), false);
  assert.equal(isEggCategory('Soft Drinks'), false);
  assert.equal(isEggCategory('Existing Products'), false);
  assert.equal(isEggCategory(''), false);
});

test('isEggItem reads category from item or populated product', () => {
  assert.equal(isEggItem({ category: 'Eggs' }), true);
  assert.equal(isEggItem({ product: { category: 'Eggs' } }), true);
  assert.equal(isEggItem({ category: 'Beverages' }), false);
  assert.equal(isEggItem({ product: { category: 'Soft Drinks' } }), false);
  assert.equal(isEggItem(null), false);
});

test('calculateDeliveryFee returns 0 for empty active items', () => {
  assert.equal(calculateDeliveryFee([], 0), 0);
  assert.equal(calculateDeliveryFee([{ category: 'Beverages', status: 'cancelled' }], 5000), 0);
});

test('calculateDeliveryFee gives free delivery for egg-only orders regardless of amount', () => {
  assert.equal(calculateDeliveryFee([{ category: 'Eggs' }], 500), 0);
  assert.equal(calculateDeliveryFee([{ category: 'Eggs' }, { category: 'Farm Fresh Eggs' }], 14999), 0);
  assert.equal(calculateDeliveryFee([{ category: 'Eggs' }], 25000), 0);
});

test('calculateDeliveryFee charges 150 below 15000 and 0 at or above 15000 for non-egg orders', () => {
  assert.equal(calculateDeliveryFee([{ category: 'Beverages' }], 1000), STANDARD_DELIVERY_FEE);
  assert.equal(calculateDeliveryFee([{ category: 'Beverages' }], 14999.99), STANDARD_DELIVERY_FEE);
  assert.equal(calculateDeliveryFee([{ category: 'Beverages' }], FREE_DELIVERY_THRESHOLD), 0);
  assert.equal(calculateDeliveryFee([{ category: 'Soft Drinks' }], 22000), 0);
});

test('calculateDeliveryFee handles mixed carts (eggs + non-egg items) using total subtotal', () => {
  const mixedItems = [{ category: 'Eggs' }, { category: 'Beverages' }];
  assert.equal(calculateDeliveryFee(mixedItems, 14999), STANDARD_DELIVERY_FEE);
  assert.equal(calculateDeliveryFee(mixedItems, 15000), 0);
  assert.equal(calculateDeliveryFee(mixedItems, 18500), 0);
});

test('recalculateDeliveryFeeAfterCancellation updates fee fairly on cancellation', () => {
  assert.equal(recalculateDeliveryFeeAfterCancellation({ deliveryFee: 150 }, [], 0), 0);
  assert.equal(
    recalculateDeliveryFeeAfterCancellation({ deliveryFee: 150 }, [{ category: 'Eggs' }], 4000),
    0
  );
  assert.equal(
    recalculateDeliveryFeeAfterCancellation({ deliveryFee: 150 }, [{ category: 'Beverages' }], 3000),
    150
  );
  assert.equal(
    recalculateDeliveryFeeAfterCancellation({ deliveryFee: 0 }, [{ category: 'Beverages' }], 8000),
    0
  );
});
