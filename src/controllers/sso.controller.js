const { verifyAccessToken, verifyRefreshToken } = require('../utils/jwt');
const { client: redisClient } = require('../config/redis');
const User = require('../models/user.model');
const RefreshToken = require('../models/refreshToken.model');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * SSO Token Introspection (OAuth2 style)
 * Other services call this to verify if token is valid
 * POST /sso/introspect
 */
exports.introspectToken = async (req, res) => {
    try {
        const { token, token_type_hint = 'access_token' } = req.body;

        if (!token) {
            return res.status(400).json({ 
                active: false,
                error: 'Token required' 
            });
        }

        // Check Redis blacklist first
        const blacklisted = await redisClient.get(`blacklist:${token}`);
        if (blacklisted) {
            return res.json({ active: false });
        }

        let decoded;
        try {
            if (token_type_hint === 'refresh_token') {
                // For refresh token, check DB
                const tokenDoc = await RefreshToken.findOne({ token });
                if (!tokenDoc) {
                    return res.json({ active: false });
                }
                
                decoded = verifyRefreshToken(token);
                return res.json({
                    active: true,
                    token_type: 'refresh_token',
                    userId: tokenDoc.userId,
                    exp: decoded.exp
                });
            } else {
                // Access token
                decoded = verifyAccessToken(token);
                
                const user = await User.findById(decoded.userId).select('-password -twoFactorSecret');
                
                return res.json({
                    active: true,
                    token_type: 'access_token',
                    userId: decoded.userId,
                    email: user?.email,
                    name: user?.name,
                    iat: decoded.iat,
                    exp: decoded.exp
                });
            }
        } catch (jwtError) {
            return res.json({ active: false });
        }
    } catch (error) {
        res.status(500).json({ active: false, error: error.message });
    }
};

/**
 * Get user info by token
 * Other services call this to get current user details
 * GET /sso/userinfo
 */
exports.getUserInfo = async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.split(' ')[1];

        // Check blacklist
        const blacklisted = await redisClient.get(`blacklist:${token}`);
        if (blacklisted) {
            return res.status(401).json({ error: 'Token revoked' });
        }

        const decoded = verifyAccessToken(token);
        const user = await User.findById(decoded.userId).select('-password -twoFactorSecret');

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            sub: user._id,
            email: user.email,
            name: user.name,
            twoFactorEnabled: user.twoFactorEnabled
        });
    } catch (error) {
        res.status(401).json({ error: 'Invalid token' });
    }
};

/**
 * Service-to-Service Authentication
 * For microservices to authenticate with each other
 * POST /sso/service-token
 */
exports.issueServiceToken = async (req, res) => {
    try {
        const { service_id, service_secret } = req.body;

        // Validate service credentials (should be in env/config)
        const validServices = {
            'hr-service': env.HR_SERVICE_SECRET,
            'crm-service': env.CRM_SERVICE_SECRET,
            'erp-service': env.ERP_SERVICE_SECRET
        };

        if (!validServices[service_id] || validServices[service_id] !== service_secret) {
            return res.status(401).json({ error: 'Invalid service credentials' });
        }

        // Issue short-lived service token (5 minutes)
        const serviceToken = jwt.sign(
            { 
                service_id,
                type: 'service',
                iat: Math.floor(Date.now() / 1000)
            },
            env.JWT_SECRET,
            { expiresIn: '5m' }
        );

        res.json({
            access_token: serviceToken,
            token_type: 'Bearer',
            expires_in: 300
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

/**
 * Cross-service token exchange
 * Exchange user token for service-specific token
 * POST /sso/exchange
 */
exports.exchangeToken = async (req, res) => {
    try {
        const { target_service, user_token } = req.body;

        // Verify user token
        const decoded = verifyAccessToken(user_token);
        
        // Check blacklist
        const blacklisted = await redisClient.get(`blacklist:${user_token}`);
        if (blacklisted) {
            return res.status(401).json({ error: 'Token revoked' });
        }

        // Issue service-specific token with user context
        const serviceToken = jwt.sign(
            {
                userId: decoded.userId,
                target_service,
                type: 'exchanged',
                iat: Math.floor(Date.now() / 1000)
            },
            env.JWT_SECRET,
            { expiresIn: '15m' }
        );

        res.json({
            access_token: serviceToken,
            token_type: 'Bearer',
            expires_in: 900,
            target_service
        });
    } catch (error) {
        res.status(401).json({ error: 'Invalid token' });
    }
};

module.exports;
