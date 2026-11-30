import { Notification } from '../models/Notification.js';
import { notifyUsersByRoles } from '../services/pushNotificationService.js';
import { success } from '../utils/apiResponse.js';

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export const getNotifications = async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;
  const twelveHoursAgo = new Date(Date.now() - TWELVE_HOURS_MS);

  // Proactively clean up read notifications older than 12 hours from MongoDB
  Notification.deleteMany({
    recipient: req.user._id,
    isRead: true,
    readAt: { $ne: null, $lt: twelveHoursAgo }
  }).catch((err) => console.error('[Notification Cleanup Error]', err.message));

  // Query: all unread notifications + read notifications within the 12h retention window
  const query = {
    recipient: req.user._id,
    $or: [
      { isRead: false },
      { readAt: null },
      { readAt: { $gte: twelveHoursAgo } }
    ]
  };

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({ recipient: req.user._id, isRead: false })
  ]);

  return success(
    res,
    {
      notifications,
      unreadCount,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    },
    'Notifications fetched'
  );
};

export const getUnreadCount = async (req, res) => {
  const unreadCount = await Notification.countDocuments({ recipient: req.user._id, isRead: false });
  return success(res, { unreadCount }, 'Unread count fetched');
};

export const markAsRead = async (req, res) => {
  const notification = await Notification.findOne({
    _id: req.params.id,
    recipient: req.user._id
  });

  if (!notification) {
    return res.status(404).json({ success: false, message: 'Notification not found' });
  }

  notification.isRead = true;
  notification.readAt = new Date();
  await notification.save();

  const unreadCount = await Notification.countDocuments({ recipient: req.user._id, isRead: false });

  return success(res, { notification, unreadCount }, 'Notification marked as read');
};

export const markAllAsRead = async (req, res) => {
  const now = new Date();
  await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );
  return success(res, { unreadCount: 0 }, 'All notifications marked as read');
};

export const createInAppNotification = async ({ recipient, title, message, type, metadata }) => {
  try {
    return await Notification.create({
      recipient,
      title,
      message,
      type: type || 'system',
      metadata: metadata || {},
      isRead: false
    });
  } catch (err) {
    console.error('[InApp Notification Error]:', err.message);
    return null;
  }
};

const VALID_BROADCAST_TYPES = ['offer', 'delivery', 'order', 'payment', 'stock', 'system'];

export const broadcastNotification = async (req, res) => {
  const {
    title,
    message,
    type = 'offer',
    category = null,
    productId = null,
    targetRole = 'buyer'
  } = req.body;

  const cleanTitle = String(title || '').trim();
  const cleanMessage = String(message || '').trim();
  const cleanType = VALID_BROADCAST_TYPES.includes(type) ? type : 'offer';

  if (!cleanTitle || !cleanMessage) {
    return res.status(400).json({
      success: false,
      message: 'Notification title and message are required.'
    });
  }

  const roles =
    targetRole === 'all'
      ? ['buyer', 'seller', 'admin']
      : targetRole === 'seller'
      ? ['seller']
      : ['buyer'];

  const screen = productId ? 'ProductDetails' : category ? 'Catalog' : 'Home';
  const result = await notifyUsersByRoles({
    roles,
    title: cleanTitle,
    message: cleanMessage,
    type: cleanType,
    metadata: {
      productId: productId ? String(productId) : null,
      category: category ? String(category).trim() : null,
      screen
    }
  });

  return success(res, result, 'Notification broadcast sent successfully');
};
