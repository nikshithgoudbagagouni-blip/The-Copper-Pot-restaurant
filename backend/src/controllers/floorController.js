const db = require('../database/mysqlDb');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

async function listFloors(req, res) {
  try {
    const floors = await db.getFloors();
    return res.json(floors);
  } catch (err) {
    return serverError(res, err, 'GET /floors');
  }
}

async function createFloor(req, res) {
  const { name, table_count } = req.body;
  try {
    const newFloor = await db.addFloorWithTables(name, Number(table_count) || 0);
    return res.status(201).json(newFloor);
  } catch (err) {
    return serverError(res, err, 'POST /floors');
  }
}

async function updateFloor(req, res) {
  const floorId = parsePositiveInt(req.params.id);
  if (!floorId) return res.status(400).json({ success: false, error: 'Invalid floor ID' });

  const { name, status, table_count } = req.body;
  try {
    const existing = await db.getFloorById(floorId);
    if (!existing) return res.status(404).json({ success: false, error: 'Floor not found' });

    const nextName = name !== undefined && String(name).trim() ? String(name).trim() : existing.name;
    const nextStatus = status === 'active' || status === 'disabled' ? status : existing.status;

    let targetCount = null;
    if (table_count !== undefined && table_count !== null && table_count !== '') {
      const parsed = parseInt(table_count, 10);
      if (!Number.isNaN(parsed) && parsed >= 0) targetCount = parsed;
    }

    const updated = await db.updateFloorWithTables(floorId, nextName, nextStatus, targetCount);
    return res.json(updated);
  } catch (err) {
    return serverError(res, err, 'PUT /floors/:id');
  }
}

async function deleteFloor(req, res) {
  const floorId = parsePositiveInt(req.params.id);
  if (!floorId) return res.status(400).json({ success: false, error: 'Invalid floor ID' });

  try {
    const deleted = await db.deleteFloor(floorId);
    if (!deleted) return res.status(404).json({ success: false, error: 'Floor not found' });
    return res.json({ success: true, message: 'Floor deleted successfully' });
  } catch (err) {
    return serverError(res, err, 'DELETE /floors/:id');
  }
}

module.exports = {
  listFloors,
  createFloor,
  updateFloor,
  deleteFloor
};
