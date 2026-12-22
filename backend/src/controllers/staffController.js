const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt, sanitizeStaff } = require('../utils/response');

async function isPinInUse(cleanPin, role, excludeStaffId = null) {
  const staffList = await db.getStaff();
  for (const s of staffList) {
    if (excludeStaffId && s.id === excludeStaffId) continue;
    if (s.role !== role || !s.pin) continue;
    if (await authService.verifySecret(cleanPin, s.pin)) {
      return true;
    }
  }
  return false;
}

async function listStaff(req, res) {
  try {
    const staff = await db.getStaff();
    return res.json(staff.map(sanitizeStaff));
  } catch (err) {
    return serverError(res, err, 'GET /staff');
  }
}

async function createStaff(req, res) {
  const { name, username, password, pin, role } = req.body;

  try {
    const existingStaff = await db.getStaff();
    let passwordHash = null;
    let pinHash = null;
    let cleanUsername = null;

    if (role === 'admin') {
      if (!username || !password) {
        return res.status(400).json({ success: false, error: 'Admin requires username & strong password' });
      }
      cleanUsername = String(username).trim();
      if (existingStaff.some((s) => s.role === 'admin' && s.username === cleanUsername)) {
        return res.status(409).json({ success: false, error: 'An admin with that username already exists' });
      }
      passwordHash = await authService.hashSecret(password);
    } else {
      const cleanPin = pin !== undefined && pin !== null ? String(pin).trim() : '';
      if (!/^\d{4}$/.test(cleanPin)) {
        return res.status(400).json({ success: false, error: 'Staff requires a 4-digit numeric Login PIN' });
      }
      if (await isPinInUse(cleanPin, role)) {
        return res.status(409).json({ success: false, error: `That PIN is already assigned to another ${role} staff member` });
      }
      pinHash = await authService.hashSecret(cleanPin);
    }

    const newStaff = await db.addStaff(name, cleanUsername, passwordHash, pinHash, role);
    return res.status(201).json(sanitizeStaff(newStaff));
  } catch (err) {
    return serverError(res, err, 'POST /staff');
  }
}

async function updateStaff(req, res) {
  const staffId = parsePositiveInt(req.params.id);
  if (!staffId) return res.status(400).json({ success: false, error: 'Invalid staff ID' });

  const { name, username, password, pin, role, status } = req.body;
  try {
    const existing = await db.getStaffById(staffId);
    if (!existing) return res.status(404).json({ success: false, error: 'Staff not found' });

    const nextRole = role || existing.role;
    const nextName = name !== undefined ? name : existing.name;
    const nextStatus = status || existing.status;
    const nextUsername = nextRole === 'admin'
      ? (username !== undefined && username !== null ? String(username).trim() : existing.username)
      : null;

    if (nextRole === 'admin' && nextUsername) {
      const allStaff = await db.getStaff();
      if (allStaff.some((s) => s.id !== staffId && s.role === 'admin' && s.username === nextUsername)) {
        return res.status(409).json({ success: false, error: 'An admin with that username already exists' });
      }
    }

    let passwordHash = null;
    let pinHash = null;

    if (nextRole === 'admin' && password) {
      passwordHash = await authService.hashSecret(password);
    } else if (nextRole !== 'admin' && pin !== undefined && pin !== null && String(pin).trim() !== '') {
      const cleanPin = String(pin).trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        return res.status(400).json({ success: false, error: 'Login PIN must be 4 numeric digits' });
      }
      if (await isPinInUse(cleanPin, nextRole, staffId)) {
        return res.status(409).json({ success: false, error: `That PIN is already assigned to another ${nextRole} staff member` });
      }
      pinHash = await authService.hashSecret(cleanPin);
    }

    const updated = await db.updateStaff(staffId, {
      name: nextName,
      username: nextUsername,
      password_hash: passwordHash,
      pin_hash: pinHash,
      role: nextRole,
      status: nextStatus
    });
    return res.json(sanitizeStaff(updated));
  } catch (err) {
    return serverError(res, err, 'PUT /staff/:id');
  }
}

async function resetPin(req, res) {
  const staffId = parsePositiveInt(req.params.id);
  if (!staffId) return res.status(400).json({ success: false, error: 'Invalid staff ID' });

  const cleanPin = req.body.pin;
  try {
    const existing = await db.getStaffById(staffId);
    if (!existing) return res.status(404).json({ success: false, error: 'Staff not found' });
    if (existing.role !== 'waiter' && existing.role !== 'kitchen') {
      return res.status(400).json({ success: false, error: 'PIN reset is only applicable to Waiter and Kitchen staff accounts' });
    }

    if (await isPinInUse(cleanPin, existing.role, staffId)) {
      return res.status(409).json({ success: false, error: `That PIN is already assigned to another ${existing.role} staff member` });
    }

    const pinHash = await authService.hashSecret(cleanPin);
    const updated = await db.updateStaff(staffId, {
      name: existing.name,
      username: null,
      password_hash: null,
      pin_hash: pinHash,
      role: existing.role,
      status: existing.status
    });

    return res.json({
      success: true,
      message: `PIN reset successfully for ${existing.name}`,
      staff: sanitizeStaff(updated)
    });
  } catch (err) {
    return serverError(res, err, 'POST /staff/:id/reset-pin');
  }
}

async function deleteStaff(req, res) {
  const staffId = parsePositiveInt(req.params.id);
  if (!staffId) return res.status(400).json({ success: false, error: 'Invalid staff ID' });

  try {
    const existing = await db.getStaffById(staffId);
    if (!existing) return res.status(404).json({ success: false, error: 'Staff not found' });
    if (existing.role === 'admin' && existing.username === 'admin') {
      return res.status(400).json({ success: false, error: 'Primary admin account cannot be deleted' });
    }
    await db.deleteStaff(staffId);
    return res.json({ success: true, message: 'Staff deleted successfully' });
  } catch (err) {
    return serverError(res, err, 'DELETE /staff/:id');
  }
}

async function listWaiterTables(req, res) {
  try {
    const list = await db.getWaiterTables();
    return res.json(list);
  } catch (err) {
    return serverError(res, err, 'GET /waiter-tables');
  }
}

async function assignWaiter(req, res) {
  const { waiter_id, table_id } = req.body;
  try {
    const [waiter, table] = await Promise.all([
      db.getStaffById(waiter_id),
      db.getTableById(table_id)
    ]);
    if (!waiter || waiter.role !== 'waiter') {
      return res.status(404).json({ success: false, error: 'Waiter staff member not found' });
    }
    if (!table) {
      return res.status(404).json({ success: false, error: 'Table not found' });
    }
    await db.assignWaiter(waiter_id, table_id);
    return res.json({ success: true, message: 'Waiter assigned to table' });
  } catch (err) {
    return serverError(res, err, 'POST /waiter-tables/assign');
  }
}

async function unassignWaiter(req, res) {
  const { waiter_id, table_id } = req.body;
  try {
    await db.removeWaiterAssignment(waiter_id, table_id);
    return res.json({ success: true, message: 'Waiter unassigned from table' });
  } catch (err) {
    return serverError(res, err, 'POST /waiter-tables/unassign');
  }
}

async function clearWaiter(req, res) {
  const waiterId = parsePositiveInt(req.body && req.body.waiter_id);
  if (!waiterId) return res.status(400).json({ success: false, error: 'Valid waiter_id required' });
  try {
    await db.clearWaiterAssignments(waiterId);
    return res.json({ success: true, message: 'Waiter assignments cleared' });
  } catch (err) {
    return serverError(res, err, 'POST /waiter-tables/clear');
  }
}

module.exports = {
  listStaff,
  createStaff,
  updateStaff,
  resetPin,
  deleteStaff,
  listWaiterTables,
  assignWaiter,
  unassignWaiter,
  clearWaiter
};
