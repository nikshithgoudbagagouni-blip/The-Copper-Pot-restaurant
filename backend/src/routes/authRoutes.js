const express = require('express');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/security');
const { validate } = require('../middleware/validate');
const {
  registerCustomerSchema,
  loginSchema,
  changePasswordSchema
} = require('../validators/schemas');

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 25,
  message: 'Too many failed login attempts. Please wait a few minutes and try again.',
  keyFn: (req) => `login:${req.ip}:${(req.body && req.body.role) || 'any'}`
});

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many registration attempts. Please try again later.'
});

router.post('/register', registerLimiter, validate(registerCustomerSchema), authController.register);
router.post(
  '/login',
  loginLimiter,
  validate(loginSchema),
  (req, res, next) => {
    req.loginLimiter = loginLimiter;
    next();
  },
  authController.login
);
router.get('/me', authenticateToken, authController.me);
router.post('/logout', authenticateToken, authController.logout);
router.put('/change-password', authenticateToken, validate(changePasswordSchema), authController.changePassword);

module.exports = router;
