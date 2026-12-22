const db = require('../database/mysqlDb');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

async function listTables(req, res) {
  try {
    const tables = await db.getTables();
    // Only admin receives raw qr_code_key values
    if (req.user && req.user.role === 'admin') {
      return res.json(tables);
    }
    const redacted = tables.map(({ qr_code_key, ...rest }) => rest);
    return res.json(redacted);
  } catch (err) {
    return serverError(res, err, 'GET /tables');
  }
}

async function createTable(req, res) {
  const { floor_id, table_number, name } = req.body;
  try {
    const floor = await db.getFloorById(floor_id);
    if (!floor) return res.status(404).json({ success: false, error: 'Floor not found' });

    const newTable = await db.addTable(floor_id, table_number, name);
    return res.status(201).json(newTable);
  } catch (err) {
    return serverError(res, err, 'POST /tables');
  }
}

async function updateTable(req, res) {
  const tableId = parsePositiveInt(req.params.id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Invalid table ID' });

  const { floor_id, table_number, name, status } = req.body;
  try {
    const existing = await db.getTableById(tableId);
    if (!existing) return res.status(404).json({ success: false, error: 'Table not found' });

    const nextFloorId = floor_id !== undefined ? floor_id : existing.floor_id;
    const floor = await db.getFloorById(nextFloorId);
    if (!floor) return res.status(404).json({ success: false, error: 'Target floor not found' });

    const nextNumber = table_number !== undefined ? table_number : existing.table_number;
    const nextName = name !== undefined ? name : existing.name;
    const nextStatus = status === 'active' || status === 'disabled' ? status : existing.status;

    const updated = await db.updateTable(tableId, nextFloorId, nextNumber, nextName, nextStatus);
    return res.json(updated);
  } catch (err) {
    return serverError(res, err, 'PUT /tables/:id');
  }
}

async function deleteTable(req, res) {
  const tableId = parsePositiveInt(req.params.id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Invalid table ID' });

  try {
    const deleted = await db.deleteTable(tableId);
    if (!deleted) return res.status(404).json({ success: false, error: 'Table not found' });
    return res.json({ success: true, message: 'Table deleted successfully' });
  } catch (err) {
    return serverError(res, err, 'DELETE /tables/:id');
  }
}

async function listAllTableCategories(req, res) {
  try {
    const rows = await db.getAllTableCategories();
    return res.json(rows);
  } catch (err) {
    return serverError(res, err, 'GET /table-categories');
  }
}

async function getTableCategories(req, res) {
  const tableId = parsePositiveInt(req.params.id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Invalid table ID' });

  try {
    const table = await db.getTableById(tableId);
    if (!table) return res.status(404).json({ success: false, error: 'Table not found' });

    const [assignedIds, allCategories] = await Promise.all([
      db.getTableCategoryIds(tableId),
      db.getCategories()
    ]);
    const assignedCategories = allCategories.filter((c) => assignedIds.includes(c.id));

    return res.json({
      table_id: tableId,
      category_ids: assignedIds,
      categories: assignedCategories
    });
  } catch (err) {
    return serverError(res, err, 'GET /tables/:id/categories');
  }
}

async function updateTableCategories(req, res) {
  const tableId = parsePositiveInt(req.params.id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Invalid table ID' });

  const uniqueIds = [...new Set(req.body.category_ids)];
  try {
    const table = await db.getTableById(tableId);
    if (!table) return res.status(404).json({ success: false, error: 'Table not found' });

    const allCategories = await db.getCategories();
    const validIds = new Set(allCategories.map((c) => c.id));
    const missingIds = uniqueIds.filter((id) => !validIds.has(id));
    if (missingIds.length > 0) {
      return res.status(400).json({ success: false, error: `Unknown category ID(s): ${missingIds.join(', ')}` });
    }

    await db.setTableCategories(tableId, uniqueIds);
    const assignedCategories = allCategories.filter((c) => uniqueIds.includes(c.id));

    return res.json({
      success: true,
      table_id: tableId,
      category_ids: uniqueIds,
      categories: assignedCategories
    });
  } catch (err) {
    return serverError(res, err, 'PUT /tables/:id/categories');
  }
}

module.exports = {
  listTables,
  createTable,
  updateTable,
  deleteTable,
  listAllTableCategories,
  getTableCategories,
  updateTableCategories
};
