import { Product } from '../models/Product.js';
import { notifyUsersByRoles } from '../services/pushNotificationService.js';
import { paginated, success } from '../utils/apiResponse.js';
import {
  createProduct as createProductService,
  deleteProduct as deleteProductService,
  getCategories as getCategoriesService,
  getFrequentlyBoughtTogether as getFrequentlyBoughtTogetherService,
  getPersonalizedRecommendations as getPersonalizedRecommendationsService,
  getProductById as getProductByIdService,
  getProducts as getProductsService,
  getSellerProducts as getSellerProductsService,
  updateProduct as updateProductService
} from '../services/productService.js';

export const createProduct = async (req, res) => {
  const product = await createProductService({ sellerId: req.user._id, file: req.file, payload: req.body });

  const hasOffer = Number(product.discount || 0) > 0 || Boolean(product.isFeatured) || String(req.body.notifyBuyers).toLowerCase() === 'true';
  if (product.isActive && hasOffer) {
    const title =
      Number(product.discount || 0) > 0
        ? `Special Offer: ${product.discount}% OFF on ${product.name}`
        : `New Wholesale Arrival: ${product.name}`;
    const message = `${product.name} is now live at ₹${Number(product.price || 0).toLocaleString('en-IN')}/${product.unit || 'unit'}. Tap to view wholesale tiers!`;

    notifyUsersByRoles({
      roles: ['buyer'],
      title,
      message,
      type: 'offer',
      channelId: 'offers',
      metadata: {
        productId: String(product._id),
        category: product.category || null,
        screen: 'ProductDetails'
      }
    }).catch((err) => console.error('[Create Product Offer Push Error]:', err.message));
  }

  return success(res, product, 'Product created', 201);
};

export const getProducts = async (req, res) => {
  const { items, pagination } = await getProductsService(req.query);

  // Cache catalog listings on Vercel Edge CDN for 60s to shield MongoDB Free Tier
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=180');

  return paginated(
    res,
    items,
    pagination,
    'Products fetched'
  );
};

export const getCategories = async (req, res) => {
  const categories = await getCategoriesService();

  // Cache categories on Vercel Edge CDN for 5 minutes
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

  return success(res, categories, 'Categories fetched');
};

export const getProductById = async (req, res) => {
  const product = await getProductByIdService(req.params.id);
  if (!product) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  // Cache individual product details on Edge CDN for 2 minutes
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');

  return success(res, product);
};

export const updateProduct = async (req, res) => {
  const previous = await Product.findById(req.params.id)
    .select('price discount stock availabilityStatus isActive')
    .lean();

  const updated = await updateProductService({
    id: req.params.id,
    sellerId: req.user._id,
    role: req.user.role,
    payload: req.body,
    file: req.file
  });

  if (!updated) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  if (previous && updated.isActive && updated.availabilityStatus !== 'unavailable') {
    const wasOutOfStock = previous.stock <= 0 || previous.availabilityStatus === 'out_of_stock';
    const isNowInStock = updated.stock > 0 && updated.availabilityStatus === 'active';
    const hasBetterDiscount = Number(updated.discount || 0) > Number(previous.discount || 0);
    const hasPriceDrop = Number(updated.price || 0) < Number(previous.price || 0);

    if (hasBetterDiscount || hasPriceDrop) {
      const offerTitle = hasBetterDiscount
        ? `Price Offer: ${updated.discount}% OFF on ${updated.name}!`
        : `Price Drop Alert: ${updated.name}`;
      const offerMsg = `Now at ₹${Number(updated.price || 0).toLocaleString('en-IN')}/${updated.unit || 'unit'}. Order now before stock runs out!`;

      notifyUsersByRoles({
        roles: ['buyer'],
        title: offerTitle,
        message: offerMsg,
        type: 'offer',
        channelId: 'offers',
        metadata: {
          productId: String(updated._id),
          category: updated.category || null,
          screen: 'ProductDetails'
        }
      }).catch((err) => console.error('[Offer Update Push Error]:', err.message));
    } else if (wasOutOfStock && isNowInStock) {
      notifyUsersByRoles({
        roles: ['buyer'],
        title: `Back in Stock: ${updated.name}`,
        message: `${updated.name} is back in stock (${updated.stock} ${updated.unit || 'unit'}s available) at ₹${Number(updated.price || 0).toLocaleString('en-IN')}.`,
        type: 'stock',
        channelId: 'offers',
        metadata: {
          productId: String(updated._id),
          category: updated.category || null,
          screen: 'ProductDetails'
        }
      }).catch((err) => console.error('[Restock Push Error]:', err.message));
    }
  }

  return success(res, updated, 'Product updated');
};

export const deleteProduct = async (req, res) => {
  const deleted = await deleteProductService({ id: req.params.id, sellerId: req.user._id, role: req.user.role });

  if (!deleted) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  return success(res, null, 'Product deleted');
};

export const getSellerProducts = async (req, res) => {
  const products = await getSellerProductsService(req.user._id);
  return success(res, products, 'Seller products fetched');
};

export const getPersonalizedRecommendations = async (req, res) => {
  const data = await getPersonalizedRecommendationsService({ userId: req.user?._id });
  return success(res, data, 'Personalized recommendations fetched');
};

export const getFrequentlyBoughtTogether = async (req, res) => {
  const products = await getFrequentlyBoughtTogetherService(req.params.id);
  return success(res, products, 'Frequently bought together products fetched');
};
