import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

const EXPONENT_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const normalizeTokens = (tokens = []) => [...new Set(tokens.filter(Boolean))];
const normalizeIds = (ids = []) => [...new Set(ids.map((id) => String(id || '')).filter(Boolean))];

const chunk = (items, size) => {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

export const resolveChannelId = (type, explicitChannelId) => {
  if (explicitChannelId) return explicitChannelId;
  switch (type) {
    case 'delivery':
      return 'delivery';
    case 'order':
      return 'orders';
    case 'offer':
    case 'stock':
    case 'reorder':
      return 'offers';
    case 'payment':
      return 'payments';
    case 'chat':
      return 'chat';
    default:
      return 'default';
  }
};

const cleanupInvalidTokens = async (invalidTokens) => {
  if (!invalidTokens.length) return;
  try {
    await User.updateMany(
      { expoPushTokens: { $in: invalidTokens } },
      { $pull: { expoPushTokens: { $in: invalidTokens } } }
    );
  } catch (err) {
    console.error('[Push Token Cleanup Error]:', err.message);
  }
};

const sendExpoPushMessages = async (messages) => {
  if (!messages.length) return;

  const invalidTokens = [];

  for (const batch of chunk(messages, 100)) {
    try {
      const response = await fetch(EXPONENT_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(batch)
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        console.error('[Expo Push API Error]:', response.status, text);
        continue;
      }

      const result = await response.json().catch(() => null);
      const tickets = Array.isArray(result?.data) ? result.data : [];
      tickets.forEach((ticket, index) => {
        if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered') {
          const deadToken = batch[index]?.to;
          if (deadToken) invalidTokens.push(deadToken);
        }
      });
    } catch (err) {
      console.error('[Expo Push Network Error]:', err.message);
    }
  }

  if (invalidTokens.length > 0) {
    await cleanupInvalidTokens(normalizeTokens(invalidTokens));
  }
};

export const registerUserPushToken = async (userId, token) => {
  if (!token) return null;

  const user = await User.findById(userId);
  if (!user) return null;

  const tokens = normalizeTokens([...(user.expoPushTokens || []), token]);
  user.expoPushTokens = tokens;
  await user.save();
  return user;
};

export const sendPushToUsers = async (userIds, title, body, data = {}, options = {}) => {
  const uniqueIds = normalizeIds(userIds);
  if (!uniqueIds.length) return;

  const users = await User.find({
    _id: { $in: uniqueIds },
    isActive: { $ne: false }
  })
    .select('expoPushTokens')
    .lean();

  const tokens = normalizeTokens(users.flatMap((user) => user.expoPushTokens || []));
  if (!tokens.length) return;

  const channelId = resolveChannelId(data?.type, options.channelId);

  const messages = tokens.map((to) => ({
    to,
    sound: 'default',
    priority: 'high',
    channelId,
    ttl: 86400,
    title,
    body,
    data
  }));

  await sendExpoPushMessages(messages);
};

export const notifyUsersAndSave = async ({
  recipients = [],
  title,
  message,
  type = 'system',
  metadata = {},
  channelId
}) => {
  const uniqueIds = normalizeIds(recipients);
  if (!uniqueIds.length || !title || !message) return { recipientCount: 0 };

  const cleanMeta = metadata && typeof metadata === 'object' ? metadata : {};

  try {
    const docs = uniqueIds.map((recipient) => ({
      recipient,
      title,
      message,
      type,
      metadata: cleanMeta,
      isRead: false
    }));
    await Notification.insertMany(docs, { ordered: false });
  } catch (err) {
    console.error('[Bulk InApp Notification Error]:', err.message);
  }

  await sendPushToUsers(
    uniqueIds,
    title,
    message,
    { ...cleanMeta, type },
    { channelId: resolveChannelId(type, channelId) }
  );

  return { recipientCount: uniqueIds.length };
};

export const notifyUsersByRoles = async ({
  roles = ['buyer'],
  title,
  message,
  type = 'offer',
  metadata = {},
  channelId,
  excludeUserIds = []
}) => {
  const excludeSet = new Set(normalizeIds(excludeUserIds));
  const users = await User.find({
    role: { $in: roles },
    isActive: { $ne: false }
  })
    .select('_id')
    .lean();

  const recipientIds = users
    .map((u) => String(u._id))
    .filter((id) => id && !excludeSet.has(id));

  if (!recipientIds.length) return { recipientCount: 0 };

  return notifyUsersAndSave({
    recipients: recipientIds,
    title,
    message,
    type,
    metadata,
    channelId
  });
};
