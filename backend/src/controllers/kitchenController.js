const db = require('../database/mysqlDb');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

async function getOrders(req, res) {
  try {
    const queue = await db.getKitchenQueue();
    const result = queue.map((item) => ({
      id: item.id,
      order_id: item.order_id,
      menu_item_name: item.menu_item_name || 'Unknown Item',
      variant_id: item.variant_id || null,
      variant_label: item.variant_label || null,
      addons: Array.isArray(item.addons) ? item.addons : [],
      addon_total: item.addon_total || 0,
      quantity: item.quantity,
      special_instructions: item.special_instructions,
      status: item.status,
      is_veg: item.is_veg,
      table_number: item.table_number || null,
      table_name: item.table_name || 'Table',
      floor_name: item.floor_name || '',
      origin: item.table_name ? `${item.table_name} (${item.floor_name || ''})` : 'Dine In',
      order_type: 'dine_in',
      created_at: item.created_at
    }));

    return res.json(result);
  } catch (err) {
    return serverError(res, err, 'GET /kitchen/orders');
  }
}

async function prepareItem(req, res) {
  const itemId = parsePositiveInt(req.params.order_item_id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid order item ID' });

  try {
    const existing = await db.getOrderItemContext(itemId);
    if (!existing) return res.status(404).json({ success: false, error: 'Order item not found' });
    if (existing.status !== 'pending') {
      return res.status(409).json({ success: false, error: `Item is already in "${existing.status}" status` });
    }

    const updated = await db.updateOrderItemStatus(itemId, 'preparing', ['pending']);
    return res.json({ success: true, item: updated });
  } catch (err) {
    return serverError(res, err, 'POST /kitchen/prepare/:order_item_id');
  }
}

async function completeItem(req, res) {
  const itemId = parsePositiveInt(req.params.order_item_id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid order item ID' });

  try {
    const existing = await db.getOrderItemContext(itemId);
    if (!existing) return res.status(404).json({ success: false, error: 'Order item not found' });
    if (existing.status !== 'pending' && existing.status !== 'preparing') {
      return res.status(409).json({ success: false, error: `Item cannot be marked ready from "${existing.status}" status` });
    }

    const updated = await db.updateOrderItemStatus(itemId, 'ready_to_serve', ['pending', 'preparing']);

    if (updated && updated.table_id) {
      const variantSuffix = updated.variant_label && updated.variant_label !== 'Regular'
        ? ` (${updated.variant_label})`
        : '';
      const addonSuffix = Array.isArray(updated.addons) && updated.addons.length > 0
        ? ` + ${updated.addons.map((a) => a.name).join(', ')}`
        : '';
      await db.createNotification(
        updated.table_id,
        'order_ready',
        updated.id,
        `${updated.menu_item_name || 'Dish'}${variantSuffix}${addonSuffix} is ready to serve for ${updated.table_name || 'Table'}`
      );
    }

    return res.json({ success: true, item: updated });
  } catch (err) {
    return serverError(res, err, 'POST /kitchen/complete/:order_item_id');
  }
}

module.exports = {
  getOrders,
  prepareItem,
  completeItem
};
