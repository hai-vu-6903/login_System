const Device = require('../models/device.model');
const RefreshToken = require('../models/refreshToken.model');
const { client: redisClient } = require('../config/redis');

// Helper: Parse User Agent
const parseUserAgent = (userAgent) => {
    if (!userAgent) return { name: 'Unknown', type: 'unknown' };
    
    const isMobile = /Mobile|Android|iPhone|iPad|iPod/i.test(userAgent);
    const isTablet = /iPad|Tablet/i.test(userAgent);
    
    let deviceName = 'Desktop';
    if (isTablet) deviceName = 'Tablet';
    else if (isMobile) deviceName = 'Mobile';
    
    // Extract browser
    const browserMatch = userAgent.match(/(Chrome|Firefox|Safari|Edge|Opera)\/[\d.]+/);
    if (browserMatch) {
        deviceName += ` - ${browserMatch[1]}`;
    }
    
    return {
        name: deviceName,
        type: isTablet ? 'tablet' : (isMobile ? 'mobile' : 'desktop')
    };
};

// Helper: Generate deviceId
const generateDeviceId = () => {
    return `dev_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Track device on login
exports.trackDevice = async (userId, refreshToken, req) => {
    try {
        const userAgent = req.headers['user-agent'];
        const ipAddress = req.ip || req.connection.remoteAddress;

        const deviceInfo = parseUserAgent(userAgent);

        // Kiểm tra device đã tồn tại chưa (dựa trên userAgent + IP)
        const existingDevice = await Device.findOne({
            userId,
            userAgent,
            ipAddress
        });

        if (existingDevice) {
            // Cập nhật device cũ
            existingDevice.refreshToken = refreshToken;
            existingDevice.isActive = true;
            existingDevice.lastActive = new Date();
            await existingDevice.save();
            return existingDevice.deviceId;
        }

        // Tạo device mới
        const deviceId = generateDeviceId();

        const device = await Device.create({
            userId,
            deviceId,
            deviceName: deviceInfo.name,
            deviceType: deviceInfo.type,
            userAgent,
            ipAddress,
            refreshToken,
            lastActive: new Date(),
            isActive: true
        });

        return deviceId;
    } catch (error) {
        console.error('Track device error:', error);
        return null;
    }
};

// Update last active
exports.updateLastActive = async (deviceId) => {
    try {
        await Device.findOneAndUpdate(
            { deviceId },
            { lastActive: new Date() },
            { new: true }
        );
    } catch (error) {
        console.error('Update last active error:', error);
    }
};

// Get all active devices for user
exports.getDevices = async (req, res) => {
    try {
        const userId = req.userId;

        const devices = await Device.find({ userId, isActive: true })
            .sort({ lastActive: -1 })
            .select('-refreshToken -userAgent'); // Hide sensitive data
        
        res.json({
            count: devices.length,
            devices: devices.map(d => ({
                deviceId: d.deviceId,
                deviceName: d.deviceName,
                deviceType: d.deviceType,
                ipAddress: d.ipAddress,
                location: d.location,
                lastActive: d.lastActive,
                firstLogin: d.firstLogin,
                isActive: d.isActive,
                isCurrent: d.deviceId === req.deviceId
            }))
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Logout from specific device
exports.logoutDevice = async (req, res) => {
    try {
        const { deviceId } = req.params;
        const userId = req.userId;
        
        // Find device
        const device = await Device.findOne({ deviceId, userId });
        if (!device) {
            return res.status(404).json({ message: 'Device not found' });
        }
        
        // Delete refresh token from DB
        await RefreshToken.deleteOne({ token: device.refreshToken });
        
        // Blacklist in Redis
        await redisClient.setEx(`blacklist:${device.refreshToken}`, 7 * 24 * 60 * 60, 'revoked');
        
        // Mark device as inactive
        device.isActive = false;
        device.refreshToken = null;
        await device.save();
        
        res.json({ message: 'Device logged out successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Logout all other devices
exports.logoutAllOtherDevices = async (req, res) => {
    try {
        const userId = req.userId;
        const currentDeviceId = req.deviceId;
        
        // Get all other active devices
        const devices = await Device.find({ 
            userId, 
            deviceId: { $ne: currentDeviceId },
            isActive: true 
        });
        
        // Revoke all tokens
        for (const device of devices) {
            await RefreshToken.deleteOne({ token: device.refreshToken });
            await redisClient.setEx(`blacklist:${device.refreshToken}`, 7 * 24 * 60 * 60, 'revoked');
            
            device.isActive = false;
            device.refreshToken = null;
            await device.save();
        }
        
        res.json({ 
            message: 'All other devices logged out',
            loggedOutCount: devices.length
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports.generateDeviceId = generateDeviceId;
