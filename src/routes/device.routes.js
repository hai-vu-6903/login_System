const express = require('express');
const router = express.Router();
const { authenticate } = require('../middlewares/auth.middlewares');
const deviceController = require('../controllers/device.controller');

// Get all devices for current user
router.get('/', authenticate, deviceController.getDevices);

// Logout from a specific device
router.post('/logout/:deviceId', authenticate, deviceController.logoutDevice);

// Logout from all other devices except current
router.post('/logout-others', authenticate, deviceController.logoutAllOtherDevices);

module.exports = router;
