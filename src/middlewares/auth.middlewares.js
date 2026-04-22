const { verifyAccessToken } = require("../utils/jwt");
const { updateLastActive } = require("../controllers/device.controller");

const authenticate = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ message: 'No token provided'});
        }

        const token = authHeader.split(' ')[1];
        
        const decoded = verifyAccessToken(token);
        
        req.userId = decoded.userId;
        
        // Extract deviceId from custom header (optional)
        const deviceId = req.headers['x-device-id'];
        if (deviceId) {
            req.deviceId = deviceId;
            // Update last active async (don't block request)
            updateLastActive(deviceId).catch(console.error);
        }

        next();
    } catch (error) {
        return res.status(401).json({ message: 'Invalid token'});
    }
}

module.exports = {
    authenticate
}
