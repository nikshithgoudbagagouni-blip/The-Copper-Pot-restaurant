const db = require('../database/mysqlDb');
const orderService = require('../services/orderService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt, applyListQuery, sendPaginated } = require('../utils/response');

async function listCategories(req, res) {
  try {
    const cats = await db.getCategories();
    return res.json(cats);
  } catch (err) {
    return serverError(res, err, 'GET /categories');
  }
}

async function createCategory(req, res) {
  try {
    const newCat = await db.addCategory(req.body.name);
    return res.status(201).json(newCat);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, error: 'Category name already exists' });
    }
    return serverError(res, err, 'POST /categories');
  }
}

async function updateCategory(req, res) {
  const catId = parsePositiveInt(req.params.id);
  if (!catId) return res.status(400).json({ success: false, error: 'Invalid category ID' });

  try {
    const updated = await db.updateCategory(catId, req.body.name);
    if (!updated) return res.status(404).json({ success: false, error: 'Category not found' });
    return res.json(updated);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, error: 'Category name already exists' });
    }
    return serverError(res, err, 'PUT /categories/:id');
  }
}

async function deleteCategory(req, res) {
  const catId = parsePositiveInt(req.params.id);
  if (!catId) return res.status(400).json({ success: false, error: 'Invalid category ID' });

  try {
    const existing = await db.getCategoryById(catId);
    if (!existing) return res.status(404).json({ success: false, error: 'Category not found' });

    const [menuItems, tableCats] = await Promise.all([
      db.getMenuItems(),
      db.getAllTableCategories()
    ]);
    const linkedMenuCount = menuItems.filter((m) => m.category_id === catId).length;
    const linkedTableCount = tableCats.filter((tc) => tc.category_id === catId).length;

    if (linkedMenuCount > 0 || linkedTableCount > 0) {
      const reasons = [];
      if (linkedMenuCount > 0) reasons.push(`${linkedMenuCount} menu item(s)`);
      if (linkedTableCount > 0) reasons.push(`${linkedTableCount} table assignment(s)`);
      return res.status(409).json({
        success: false,
        error: `Cannot delete "${existing.name}": still used by ${reasons.join(' and ')}. Reassign or remove them first.`
      });
    }

    await db.deleteCategory(catId);
    return res.json({ success: true, message: 'Category deleted successfully' });
  } catch (err) {
    return serverError(res, err, 'DELETE /categories/:id');
  }
}

async function listMenu(req, res) {
  try {
    let items = await db.getMenuItems();

    // Hide unpublished items from non-admin callers
    if (!req.user || req.user.role !== 'admin') {
      items = items.filter((m) => !orderService.isUnpublishedPendingConfirmation(m));
    }

    const { category_id, is_veg, available, search, sort, order, page, limit } = req.query || {};
    if (category_id !== undefined && category_id !== '') {
      const cid = parsePositiveInt(category_id);
      if (!cid) return res.status(400).json({ success: false, error: 'Invalid category_id filter' });
      items = items.filter((m) => m.category_id === cid);
    }
    if (is_veg === 'true' || is_veg === 'false') {
      const wantVeg = is_veg === 'true';
      items = items.filter((m) => m.is_veg === wantVeg);
    }
    if (available === 'true' || available === 'false') {
      const wantAvail = available === 'true';
      items = items.filter((m) => m.is_available === wantAvail);
    }

    const processed = applyListQuery(items, {
      search,
      searchFields: ['name', 'description'],
      sort,
      order,
      allowedSortFields: ['name', 'price', 'category_id', 'id'],
      page,
      limit
    });

    if (processed.paginated) {
      return sendPaginated(res, processed.items, processed.meta);
    }
    return res.json(processed.items);
  } catch (err) {
    return serverError(res, err, 'GET /menu');
  }
}

async function createMenu(req, res) {
  const { name, description, category_id, price, image_url, is_available, is_veg, variants, addons } = req.body;
  const parsedVariants = orderService.parseVariantsInput(variants);
  if (parsedVariants.error) return res.status(400).json({ success: false, error: parsedVariants.error });
  const parsedAddons = orderService.parseAddonsInput(addons);
  if (parsedAddons.error) return res.status(400).json({ success: false, error: parsedAddons.error });

  const variantList = parsedVariants.variants;
  let numericPrice = Number(price);
  if (Array.isArray(variantList) && variantList.length > 0) {
    const activePrices = variantList.filter((v) => v.is_available).map((v) => v.price);
    const poolPrices = activePrices.length ? activePrices : variantList.map((v) => v.price);
    numericPrice = Math.min(...poolPrices);
  }

  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ success: false, error: 'Valid dish name and positive price are required' });
  }

  const nextIsVeg = is_veg === null ? null : (is_veg !== undefined ? Boolean(is_veg) : true);
  const nextAvailable = is_available !== undefined ? Boolean(is_available) : true;
  if (nextIsVeg === null && nextAvailable) {
    return res.status(400).json({
      success: false,
      error: 'Please confirm Veg or Non-Veg classification before publishing this dish.'
    });
  }

  try {
    if (category_id) {
      const cat = await db.getCategoryById(category_id);
      if (!cat) return res.status(404).json({ success: false, error: 'Category not found' });
    }

    const newItem = await db.addMenuItem({
      name,
      description: description || '',
      category_id: category_id || null,
      price: db.round2(numericPrice),
      image_url: image_url || null,
      is_available: nextAvailable,
      is_veg: nextIsVeg,
      variants: variantList && variantList.length > 0
        ? variantList
        : [{ label: 'Regular', price: db.round2(numericPrice), is_available: true, sort_order: 0 }],
      addons: parsedAddons.addons || []
    });
    return res.status(201).json(newItem);
  } catch (err) {
    return serverError(res, err, 'POST /menu');
  }
}

async function updateMenu(req, res) {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid menu item ID' });

  const { name, description, category_id, price, image_url, is_available, is_veg, variants, addons } = req.body;
  const parsedVariants = orderService.parseVariantsInput(variants);
  if (parsedVariants.error) return res.status(400).json({ success: false, error: parsedVariants.error });
  const parsedAddons = orderService.parseAddonsInput(addons);
  if (parsedAddons.error) return res.status(400).json({ success: false, error: parsedAddons.error });

  try {
    const existing = await db.getMenuItemById(itemId);
    if (!existing || existing.is_deleted) return res.status(404).json({ success: false, error: 'Menu item not found' });

    if (category_id !== undefined && category_id !== null) {
      const cat = await db.getCategoryById(category_id);
      if (!cat) return res.status(404).json({ success: false, error: 'Category not found' });
    }

    const variantList = parsedVariants.variants;
    let nextPrice = price !== undefined ? Number(price) : existing.price;
    if (Array.isArray(variantList) && variantList.length > 0) {
      const activePrices = variantList.filter((v) => v.is_available).map((v) => v.price);
      const poolPrices = activePrices.length ? activePrices : variantList.map((v) => v.price);
      nextPrice = Math.min(...poolPrices);
    }
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      return res.status(400).json({ success: false, error: 'Price must be a positive number' });
    }

    const nextIsVeg = is_veg !== undefined ? (is_veg === null ? null : Boolean(is_veg)) : existing.is_veg;
    const nextAvailable = is_available !== undefined ? Boolean(is_available) : existing.is_available;
    if (nextIsVeg === null && nextAvailable) {
      return res.status(400).json({
        success: false,
        error: 'Please confirm Veg or Non-Veg classification before publishing this dish.'
      });
    }

    let variantsToSync = variantList;
    if (variantsToSync === undefined && price !== undefined && Array.isArray(existing.variants) && existing.variants.length === 1) {
      variantsToSync = [{ ...existing.variants[0], price: db.round2(nextPrice) }];
    }

    const updated = await db.updateMenuItem(itemId, {
      name: name !== undefined ? name : existing.name,
      description: description !== undefined ? description : existing.description,
      category_id: category_id !== undefined ? category_id : existing.category_id,
      price: db.round2(nextPrice),
      image_url: image_url !== undefined ? (image_url || null) : existing.image_url,
      is_available: nextAvailable,
      is_veg: nextIsVeg,
      variants: variantsToSync,
      addons: parsedAddons.addons
    });
    return res.json(updated);
  } catch (err) {
    return serverError(res, err, 'PUT /menu/:id');
  }
}

async function patchMenu(req, res) {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid menu item ID' });

  try {
    const existing = await db.getMenuItemById(itemId);
    if (!existing || existing.is_deleted) return res.status(404).json({ success: false, error: 'Menu item not found' });

    const nextIsVeg = req.body.is_veg !== undefined ? req.body.is_veg : existing.is_veg;
    const nextAvailable = req.body.is_available !== undefined ? req.body.is_available : existing.is_available;
    if (nextIsVeg === null && nextAvailable) {
      return res.status(400).json({
        success: false,
        error: 'Please confirm Veg or Non-Veg classification before publishing this dish.'
      });
    }
    if (req.body.category_id) {
      const cat = await db.getCategoryById(req.body.category_id);
      if (!cat) return res.status(404).json({ success: false, error: 'Category not found' });
    }

    const updated = await db.patchMenuItemFields(itemId, req.body);
    return res.json(updated);
  } catch (err) {
    return serverError(res, err, 'PATCH /menu/:id');
  }
}

async function deleteMenu(req, res) {
  const itemId = parsePositiveInt(req.params.id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid menu item ID' });

  try {
    const result = await db.deleteMenuItem(itemId);
    if (!result.deleted) return res.status(404).json({ success: false, error: 'Menu item not found' });
    return res.json({
      success: true,
      archived: result.archived,
      message: result.archived
        ? 'Menu item archived (preserved on past invoices)'
        : 'Menu item deleted successfully'
    });
  } catch (err) {
    return serverError(res, err, 'DELETE /menu/:id');
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listMenu,
  createMenu,
  updateMenu,
  patchMenu,
  deleteMenu
};
