const os = require('os');
const db = require('../database/mysqlDb');
const { parsePositiveInt } = require('../utils/response');

function detectLanCandidates() {
  const ifaces = os.networkInterfaces();
  const candidates = [];

  for (const [ifaceName, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      const family = typeof entry.family === 'string' ? entry.family : String(entry.family);
      if (family !== 'IPv4' || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue;

      const lower = ifaceName.toLowerCase();
      const isVirtual = /vethernet|wsl|docker|vmware|virtualbox|vbox|hyper-v|tailscale|zerotier|loopback/.test(lower);
      const isWifi = /wi-?fi|wlan|wireless|airport/.test(lower);
      const isEthernet = /ethernet|eth\d|en\d/.test(lower);
      const isPrivate = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address);

      let priority = 0;
      if (isPrivate) priority += 100;
      if (isWifi) priority += 40;
      else if (isEthernet) priority += 20;
      if (isVirtual) priority -= 80;

      candidates.push({ interface: ifaceName, address: entry.address, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates.map(({ interface: iface, address }) => ({ interface: iface, address }));
}

function isUnpublishedPendingConfirmation(item) {
  return item && item.is_veg === null && !item.is_available;
}

function parseVariantsInput(rawVariants) {
  if (rawVariants === undefined || rawVariants === null) return { variants: undefined };
  if (!Array.isArray(rawVariants)) return { error: 'variants must be an array' };
  const cleaned = [];
  const seen = new Set();
  for (let i = 0; i < rawVariants.length; i++) {
    const v = rawVariants[i] || {};
    const label = String(v.label || '').trim();
    const numPrice = Number(v.price);
    if (!label) return { error: `Variant #${i + 1} requires a portion label` };
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      return { error: `Variant "${label}" requires a positive price` };
    }
    const key = label.toLowerCase();
    if (seen.has(key)) return { error: `Duplicate variant label "${label}"` };
    seen.add(key);
    cleaned.push({
      label: label.slice(0, 100),
      price: db.round2(numPrice),
      is_available: v.is_available !== undefined ? Boolean(v.is_available) : true,
      sort_order: i
    });
  }
  return { variants: cleaned };
}

function parseAddonsInput(rawAddons) {
  if (rawAddons === undefined || rawAddons === null) return { addons: undefined };
  if (!Array.isArray(rawAddons)) return { error: 'addons must be an array' };
  const cleaned = [];
  const seen = new Set();
  for (let i = 0; i < rawAddons.length; i++) {
    const a = rawAddons[i] || {};
    const name = String(a.name || '').trim();
    const numPrice = Number(a.price);
    if (!name) return { error: `Add-on #${i + 1} requires a name` };
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      return { error: `Add-on "${name}" requires a valid non-negative price` };
    }
    const key = name.toLowerCase();
    if (seen.has(key)) return { error: `Duplicate add-on name "${name}"` };
    seen.add(key);
    cleaned.push({
      name: name.slice(0, 100),
      price: db.round2(numPrice),
      is_available: a.is_available !== undefined ? Boolean(a.is_available) : true,
      sort_order: i
    });
  }
  return { addons: cleaned };
}

async function resolveActiveTableByQrKey(rawKey) {
  const qrKey = String(rawKey || '').toLowerCase().trim();
  if (!qrKey) return { errorStatus: 404, error: 'Invalid QR code. Table not found.' };

  let table = await db.getTableByQrKey(qrKey);
  if (!table) {
    const tables = await db.getTables();
    table = tables.find((t) => {
      if (t.qr_code_key && t.qr_code_key.toLowerCase() === qrKey) return true;
      if (`table-${t.floor_id}-${t.table_number}`.toLowerCase() === qrKey) return true;
      if (`table-${t.table_number}`.toLowerCase() === qrKey) return true;
      if (t.floor_id === 1 && `gf-${t.table_number}`.toLowerCase() === qrKey) return true;
      if (t.floor_id === 2 && `f1-${t.table_number}`.toLowerCase() === qrKey) return true;
      if (t.floor_id === 3 && `rt-${t.table_number}`.toLowerCase() === qrKey) return true;
      return false;
    });
  }

  if (!table) return { errorStatus: 404, error: 'Invalid QR code. Table not found.' };
  if (table.status !== 'active') return { errorStatus: 403, error: 'This table is currently disabled.' };

  const floor = await db.getFloorById(table.floor_id);
  if (floor && floor.status !== 'active') {
    return { errorStatus: 403, error: 'This dining section is currently closed.' };
  }

  return { table, floor };
}

async function validateOrderForTable(tableId, items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { errorStatus: 400, error: 'No items in order' };
  }

  const tableObj = await db.getTableById(tableId);
  if (!tableObj) return { errorStatus: 404, error: 'Table not found' };
  if (tableObj.status !== 'active') return { errorStatus: 403, error: 'This table is currently disabled.' };

  const floor = await db.getFloorById(tableObj.floor_id);
  if (floor && floor.status !== 'active') {
    return { errorStatus: 403, error: 'This dining section is currently closed.' };
  }

  const requestedIds = [...new Set(items.map((it) => parsePositiveInt(it.menu_item_id)).filter(Boolean))];
  if (requestedIds.length === 0) {
    return { errorStatus: 400, error: 'Order contains invalid menu item IDs' };
  }

  const [dbMenu, assignedCategoryIds] = await Promise.all([
    db.getMenuItemsByIds(requestedIds),
    db.getTableCategoryIds(tableObj.id)
  ]);
  const menuById = new Map(dbMenu.map((m) => [m.id, m]));
  const hasCategoryRestriction = assignedCategoryIds.length > 0;
  const allowedCategories = new Set(assignedCategoryIds);

  const validatedLines = [];
  for (const it of items) {
    const menuId = parsePositiveInt(it.menu_item_id);
    const qty = parsePositiveInt(it.quantity);
    if (!menuId || !qty || qty > 99) {
      return { errorStatus: 400, error: 'Each item must have a valid menu_item_id and quantity between 1 and 99' };
    }
    const dish = menuById.get(menuId);
    if (!dish) {
      return { errorStatus: 400, error: `Menu item #${menuId} not found` };
    }
    if (isUnpublishedPendingConfirmation(dish) || !dish.is_available) {
      return { errorStatus: 400, error: `"${dish.name}" is currently unavailable` };
    }
    if (hasCategoryRestriction && (dish.category_id === null || !allowedCategories.has(dish.category_id))) {
      return { errorStatus: 403, error: `"${dish.name}" is not available in this table's assigned menu categories` };
    }

    const dishVariants = Array.isArray(dish.variants) ? dish.variants : [];
    let resolvedVariantId = null;
    let resolvedVariantLabel = null;
    let baseUnitPrice = db.round2(dish.price);

    if (it.variant_id !== undefined && it.variant_id !== null && it.variant_id !== '') {
      const reqVarId = parsePositiveInt(it.variant_id);
      if (!reqVarId) {
        return { errorStatus: 400, error: `Invalid portion/variant ID for "${dish.name}"` };
      }
      const matchedVariant = dishVariants.find((v) => v.id === reqVarId);
      if (!matchedVariant) {
        return { errorStatus: 400, error: `Selected portion does not belong to "${dish.name}"` };
      }
      if (!matchedVariant.is_available) {
        return { errorStatus: 400, error: `"${dish.name} (${matchedVariant.label})" is currently unavailable` };
      }
      resolvedVariantId = matchedVariant.id;
      resolvedVariantLabel = matchedVariant.label;
      baseUnitPrice = db.round2(matchedVariant.price);
    } else if (dishVariants.length === 1) {
      const soleVariant = dishVariants[0];
      if (!soleVariant.is_available) {
        return { errorStatus: 400, error: `"${dish.name}" is currently unavailable` };
      }
      resolvedVariantId = soleVariant.id;
      resolvedVariantLabel = soleVariant.label;
      baseUnitPrice = db.round2(soleVariant.price);
    } else if (dishVariants.length > 1) {
      return { errorStatus: 400, error: `Please select a portion size for "${dish.name}"` };
    }

    const dishAddons = Array.isArray(dish.addons) ? dish.addons : [];
    const selectedAddons = [];
    let addonTotal = 0;

    if (it.addon_ids !== undefined && it.addon_ids !== null) {
      if (!Array.isArray(it.addon_ids)) {
        return { errorStatus: 400, error: `Invalid add-ons format for "${dish.name}"` };
      }
      const seenAddonIds = new Set();
      for (const rawAddonId of it.addon_ids) {
        const addonId = parsePositiveInt(rawAddonId);
        if (!addonId) {
          return { errorStatus: 400, error: `Invalid add-on ID for "${dish.name}"` };
        }
        if (seenAddonIds.has(addonId)) continue;
        seenAddonIds.add(addonId);
        const matchedAddon = dishAddons.find((a) => a.id === addonId);
        if (!matchedAddon) {
          return { errorStatus: 400, error: `Selected add-on is not valid for "${dish.name}"` };
        }
        if (!matchedAddon.is_available) {
          return { errorStatus: 400, error: `Add-on "${matchedAddon.name}" for "${dish.name}" is currently unavailable` };
        }
        const addonPrice = db.round2(matchedAddon.price);
        selectedAddons.push({ id: matchedAddon.id, name: matchedAddon.name, price: addonPrice });
        addonTotal = db.round2(addonTotal + addonPrice);
      }
    }

    const effectiveUnitPrice = db.round2(baseUnitPrice + addonTotal);

    validatedLines.push({
      menu_item_id: dish.id,
      variant_id: resolvedVariantId,
      variant_label: resolvedVariantLabel,
      addons_json: selectedAddons.length > 0 ? JSON.stringify(selectedAddons) : null,
      addons: selectedAddons,
      addon_total: addonTotal,
      quantity: qty,
      price_at_order: effectiveUnitPrice,
      special_instructions: it.special_instructions ? String(it.special_instructions).trim().slice(0, 500) : ''
    });
  }

  return { tableObj, floor, validatedLines };
}

async function requestBillForTable(tableId, requestedBy = null) {
  const openBill = await db.getOpenBillForTable(tableId);
  if (!openBill) {
    return { errorStatus: 400, error: 'No running bill for this table.' };
  }

  if (openBill.status === 'bill_requested') {
    return { alreadyRequested: true, bill: openBill };
  }

  const updatedBill = await db.requestBill(openBill.id);
  const table = await db.getTableById(tableId);
  const floor = table ? await db.getFloorById(table.floor_id) : null;

  const actorTag = requestedBy ? `by ${requestedBy} ` : '';
  const notif = await db.createNotification(
    tableId,
    'request_bill',
    openBill.id,
    `Bill requested ${actorTag}for ${floor ? floor.name : ''} - ${table ? table.name : 'Table'} (Amt: ₹${updatedBill.grand_total})`
  );

  return { alreadyRequested: false, bill: updatedBill, notification: notif };
}

module.exports = {
  detectLanCandidates,
  isUnpublishedPendingConfirmation,
  parseVariantsInput,
  parseAddonsInput,
  resolveActiveTableByQrKey,
  validateOrderForTable,
  requestBillForTable
};
