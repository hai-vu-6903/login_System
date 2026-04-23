const { verifyAccessToken } = require("../utils/jwt");
const { updateLastActive } = require("../controllers/device.controller");

const authenticate = (req, res, next) => {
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
