import { Router } from 'express';
import {
  cancelOrder,
  cancelOrderItem,
  getAllOrders,
  getBuyAgainProducts,
  getBuyerOrders,
  getCustomerStats,
  getSellerOrders,
  placeOrder,
  updateOrderStatus,
  updateOrderTracking
} from '../controllers/orderController.js';
import { protect, restrictTo } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', protect, restrictTo('buyer'), placeOrder);
router.get('/buyer', protect, restrictTo('buyer'), getBuyerOrders);
router.get('/buyer/buy-again', protect, restrictTo('buyer'), getBuyAgainProducts);
router.get('/buyer/stats', protect, restrictTo('buyer'), getCustomerStats);
router.get('/seller', protect, restrictTo('seller'), getSellerOrders);
router.get('/admin', protect, restrictTo('admin'), getAllOrders);
router.patch('/:id/status', protect, restrictTo('seller', 'admin'), updateOrderStatus);
router.patch('/:id/tracking', protect, restrictTo('seller', 'admin'), updateOrderTracking);
router.patch('/:id/cancel', protect, restrictTo('admin'), cancelOrder);
router.patch('/:id/cancel-item', protect, restrictTo('admin'), cancelOrderItem);

export default router;
