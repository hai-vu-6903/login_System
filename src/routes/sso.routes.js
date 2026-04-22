const express = require('express');
const router = express.Router();
const ssoController = require('../controllers/sso.controller');

// Token introspection (OAuth2 style) - for other services to verify tokens
router.post('/introspect', ssoController.introspectToken);

// Get user info - for other services to get user details
router.get('/userinfo', ssoController.getUserInfo);

// Service-to-service authentication
router.post('/service-token', ssoController.issueServiceToken);

// Token exchange for cross-service calls
router.post('/exchange', ssoController.exchangeToken);

module.exports = router;
