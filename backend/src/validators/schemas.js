const { z } = require('zod');

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
const STRONG_PASSWORD_MSG =
  'Password must be 8–72 characters and include at least 1 uppercase letter, 1 lowercase letter, and 1 number.';

const positiveIntId = z.coerce.number().int().positive('Must be a positive integer ID');

function isSafeImageUrl(val) {
  if (val === null || val === undefined || val === '') return true;
  const s = String(val).trim();
  if (!s) return true;
  if (s.startsWith('/uploads/') && !s.includes('..')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const safeImageUrlSchema = z
  .string()
  .max(2048, 'Image URL is too long')
  .refine(isSafeImageUrl, 'Image URL must use http://, https://, or /uploads/ path')
  .nullable()
  .optional();

const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address is required').max(255),
  phone: z.string().trim().regex(/^[+\d\s()-]{7,20}$/, 'Invalid phone number').nullable().optional(),
  password: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MSG)
});

const loginSchema = z.object({
  role: z.enum(['admin', 'waiter', 'kitchen', 'customer'], {
    error: 'Invalid login role. Allowed: admin, waiter, kitchen, customer'
  }),
  username: z.string().trim().max(255).optional(),
  email: z.string().trim().max(255).optional(),
  password: z.string().max(255).optional(),
  pin: z.union([z.string(), z.number()]).optional()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MSG)
});

const floorCreateSchema = z.object({
  name: z.string().trim().min(1, 'Floor name required').max(120),
  table_count: z.coerce.number().int().min(0).max(200).optional().default(0)
});

const floorUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  table_count: z.union([z.coerce.number().int().min(0).max(200), z.literal(''), z.null()]).optional()
});

const tableCreateSchema = z.object({
  floor_id: positiveIntId,
  table_number: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).refine((v) => v.length > 0 && v.length <= 50, 'Valid table_number required'),
  name: z.string().trim().min(1, 'Table name required').max(100)
});

const tableUpdateSchema = z.object({
  floor_id: positiveIntId.optional(),
  table_number: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).refine((v) => v.length > 0 && v.length <= 50).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['active', 'disabled']).optional()
});

const tableCategoriesSchema = z.object({
  category_ids: z.array(positiveIntId, { error: 'category_ids must be an array of category IDs' })
});

const staffCreateSchema = z.object({
  name: z.string().trim().min(1, 'Valid name is required').max(120),
  role: z.enum(['admin', 'waiter', 'kitchen']),
  username: z.string().trim().min(3).max(100).optional(),
  password: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MSG).optional(),
  pin: z.union([z.string(), z.number()]).optional(),
  status: z.enum(['active', 'inactive']).optional()
});

const staffUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['admin', 'waiter', 'kitchen']).optional(),
  username: z.string().trim().min(3).max(100).nullable().optional(),
  password: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MSG).optional(),
  pin: z.union([z.string(), z.number(), z.null()]).optional(),
  status: z.enum(['active', 'inactive']).optional()
});

const resetPinSchema = z.object({
  pin: z.union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d{4}$/.test(v), 'New PIN must be exactly 4 numeric digits')
});

const waiterTablePairSchema = z.object({
  waiter_id: positiveIntId,
  table_id: positiveIntId
});

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(100)
});

const variantInputSchema = z.object({
  label: z.string().trim().min(1, 'Variant label is required').max(100),
  price: z.coerce.number().positive('Variant price must be positive'),
  is_available: z.boolean().optional().default(true),
  sort_order: z.coerce.number().int().min(0).optional()
});

const addonInputSchema = z.object({
  name: z.string().trim().min(1, 'Add-on name is required').max(100),
  price: z.coerce.number().min(0, 'Add-on price cannot be negative'),
  is_available: z.boolean().optional().default(true),
  sort_order: z.coerce.number().int().min(0).optional()
});

const menuCreateSchema = z.object({
  name: z.string().trim().min(1, 'Valid dish name is required').max(255),
  description: z.string().max(2000).optional().default(''),
  category_id: positiveIntId.nullable().optional(),
  price: z.coerce.number().positive('Price must be positive').optional(),
  image_url: safeImageUrlSchema,
  is_available: z.boolean().optional().default(true),
  is_veg: z.boolean().nullable().optional().default(true),
  variants: z.array(variantInputSchema).optional(),
  addons: z.array(addonInputSchema).optional()
});

const menuUpdateSchema = menuCreateSchema.partial();

const orderItemInputSchema = z.object({
  menu_item_id: positiveIntId,
  variant_id: positiveIntId.nullable().optional(),
  addon_ids: z.array(positiveIntId).optional(),
  quantity: z.coerce.number().int().min(1).max(99),
  special_instructions: z.string().max(500).optional().default('')
});

const customerOrderSchema = z.object({
  table_id: positiveIntId,
  qr_code_key: z.string().trim().min(1).max(100).optional(),
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item')
});

const customerTableActionSchema = z.object({
  table_id: positiveIntId,
  qr_code_key: z.string().trim().min(1).max(100).optional()
});

const waiterOrderSchema = z.object({
  table_id: positiveIntId,
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item')
});

const closeBillSchema = z.object({
  payment_method: z.enum(['cash', 'card', 'upi'], {
    error: 'payment_method must be cash, card, or upi'
  }).optional().default('cash')
});

// SQLite Demo Schemas (Module 2)
const sqliteKitchenNoteSchema = z.object({
  station: z.string().trim().min(2).max(60),
  dish_name: z.string().trim().min(2).max(120),
  note: z.string().trim().min(2).max(500),
  priority: z.enum(['low', 'normal', 'high']).optional().default('normal'),
  prep_minutes: z.coerce.number().int().min(1).max(240).optional().default(15)
});

const sqliteOrderCreateSchema = z.object({
  table_label: z.string().trim().min(1).max(60),
  customer_name: z.string().trim().min(1).max(100).optional().default('Walk-in Guest'),
  items: z.array(z.object({
    item_name: z.string().trim().min(1).max(120),
    quantity: z.coerce.number().int().min(1).max(50),
    unit_price: z.coerce.number().positive()
  })).min(1)
});

// MongoDB Schemas (Modules 8-10)
const mongoFeedbackCreateSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  tableNumber: z.string().trim().max(30).optional().default('General'),
  billId: positiveIntId.nullable().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  category: z.enum(['food', 'service', 'ambiance', 'cleanliness', 'overall']).optional().default('overall'),
  comment: z.string().trim().min(3, 'Feedback comment must be at least 3 characters').max(1000),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});

const mongoFeedbackUpdateSchema = z.object({
  status: z.enum(['new', 'reviewed', 'resolved', 'archived']).optional(),
  staffResponse: z.string().trim().max(1000).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional()
});

const mongoActivityLogCreateSchema = z.object({
  action: z.string().trim().min(2).max(100),
  module: z.enum(['auth', 'menu', 'orders', 'billing', 'tables', 'files', 'streams', 'system']).optional().default('system'),
  actorName: z.string().trim().max(120).optional(),
  actorRole: z.enum(['admin', 'waiter', 'kitchen', 'customer', 'system']).optional().default('system'),
  severity: z.enum(['info', 'warning', 'error']).optional().default('info'),
  details: z.string().trim().max(1000).optional().default(''),
  metadata: z.record(z.string(), z.unknown()).optional().default({})
});

const mongoNotificationCreateSchema = z.object({
  title: z.string().trim().min(2).max(140),
  message: z.string().trim().min(2).max(500),
  channel: z.enum(['kitchen', 'waiter', 'admin', 'customer']).optional().default('admin'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  tableId: positiveIntId.nullable().optional(),
  status: z.enum(['unread', 'read', 'acknowledged']).optional().default('unread')
});

const mongoNotificationUpdateSchema = z.object({
  status: z.enum(['unread', 'read', 'acknowledged']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional()
});

const mongoAuditEventCreateSchema = z.object({
  eventType: z.string().trim().min(2).max(100),
  entityType: z.string().trim().min(2).max(60),
  entityId: z.string().trim().max(64).nullable().optional(),
  outcome: z.enum(['success', 'failure', 'blocked']).optional().default('success'),
  payload: z.record(z.string(), z.unknown()).optional().default({})
});

const nativeEventItemSchema = z.object({
  eventType: z.string().trim().min(2).max(100),
  severity: z.enum(['info', 'warning', 'error']).optional().default('info'),
  tableNumber: z.string().trim().max(30).optional().default('General'),
  message: z.string().trim().min(2).max(500),
  acknowledged: z.boolean().optional().default(false)
});

const nativeMongoEventCreateSchema = z.union([
  nativeEventItemSchema,
  z.object({ events: z.array(nativeEventItemSchema).min(1).max(100) })
]);

const nativeMongoEventUpdateSchema = z.object({
  severity: z.enum(['info', 'warning', 'error']).optional(),
  message: z.string().trim().min(2).max(500).optional(),
  acknowledged: z.boolean().optional()
});

const nativeMongoBulkUpdateSchema = z.object({
  filter: z.object({
    severity: z.enum(['info', 'warning', 'error']).optional(),
    eventType: z.string().trim().optional(),
    acknowledged: z.boolean().optional()
  }),
  update: nativeMongoEventUpdateSchema
});

module.exports = {
  STRONG_PASSWORD_REGEX,
  STRONG_PASSWORD_MSG,
  isSafeImageUrl,
  registerCustomerSchema,
  loginSchema,
  changePasswordSchema,
  floorCreateSchema,
  floorUpdateSchema,
  tableCreateSchema,
  tableUpdateSchema,
  tableCategoriesSchema,
  staffCreateSchema,
  staffUpdateSchema,
  resetPinSchema,
  waiterTablePairSchema,
  categorySchema,
  menuCreateSchema,
  menuUpdateSchema,
  customerOrderSchema,
  customerTableActionSchema,
  waiterOrderSchema,
  closeBillSchema,
  sqliteKitchenNoteSchema,
  sqliteOrderCreateSchema,
  mongoFeedbackCreateSchema,
  mongoFeedbackUpdateSchema,
  mongoActivityLogCreateSchema,
  mongoNotificationCreateSchema,
  mongoNotificationUpdateSchema,
  mongoAuditEventCreateSchema,
  nativeMongoEventCreateSchema,
  nativeMongoEventUpdateSchema,
  nativeMongoBulkUpdateSchema
};
