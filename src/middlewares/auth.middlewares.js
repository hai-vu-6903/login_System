const { verifyAccessToken } = require("../utils/jwt");
const { updateLastActive } = require("../controllers/device.controller");
const { client: redisClient } = require('../config/redis');

const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            console.log('[Auth] No token provided or invalid format');
            return res.status(401).json({ message: 'No token provided'});
        }

        const token = authHeader.split(' ')[1];
        console.log('[Auth] Token received:', token.substring(0, 20) + '...');

        try {
            const decoded = verifyAccessToken(token);
            console.log('[Auth] Token verified, userId:', decoded.userId);
            req.userId = decoded.userId;
        } catch (jwtError) {
            console.log('[Auth] JWT verification failed:', jwtError.message);
            return res.status(401).json({ message: 'Invalid or expired token', error: jwtError.message });
        }

        // Check if token is blacklisted (revoked)
        try {
            const blacklisted = await redisClient.get(`blacklist:${token}`);
            if (blacklisted) {
                console.log('[Auth] Token is blacklisted (revoked)');
                return res.status(401).json({ message: 'Token has been revoked. Please login again.' });
            }
        } catch (redisError) {
            console.error('[Auth] Redis blacklist check failed:', redisError.message);
            // Continue anyway - don't block request due to Redis error
        }
        
        // Extract deviceId from custom header (optional)
        const deviceId = req.headers['x-device-id'];
        if (deviceId) {
            req.deviceId = deviceId;
            // Update last active async (don't block request)
            updateLastActive(deviceId).catch(console.error);
        }

        next();
    } catch (error) {
        console.log('[Auth] Unexpected error:', error.message);
        return res.status(401).json({ message: 'Authentication error', error: error.message });
    }
}

module.exports = {
    authenticate
}
