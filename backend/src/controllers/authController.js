const authService = require('../services/authService');
const { serverError } = require('../middleware/security');

async function register(req, res) {
  try {
    const result = await authService.registerCustomer(req.body);
    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    return serverError(res, err, 'POST /auth/register');
  }
}

async function login(req, res) {
  try {
    const result = await authService.loginUser(req.body);
    if (req.loginLimiter && typeof req.loginLimiter.reset === 'function') {
      req.loginLimiter.reset(req);
    }
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return serverError(res, err, 'POST /auth/login');
  }
}

function me(req, res) {
  return res.json({ success: true, user: req.user });
}

async function logout(req, res) {
  try {
    await authService.revokeUserToken(req.tokenDecoded);
    return res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    return serverError(res, err, 'POST /auth/logout');
  }
}

async function changePassword(req, res) {
  try {
    await authService.changePassword(req.user, req.body.currentPassword, req.body.newPassword);
    return res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    return serverError(res, err, 'PUT /auth/change-password');
  }
}

module.exports = {
  register,
  login,
  me,
  logout,
  changePassword
};
