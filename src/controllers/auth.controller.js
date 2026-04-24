const bcrypt = require('bcrypt');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const crypto = require('crypto');

const User = require('../models/user.model');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');

const RefreshToken = require('../models/refreshToken.model');
const { trackDevice, generateDeviceId } = require('./device.controller');
const Device = require('../models/device.model');
const { client: redisClient } = require('../config/redis');

exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await User.create({ 
            name, 
            email, 
            password: hashedPassword 
        });
        res.status(201).json(user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        // const isMatch = await bcrypt.compare(password, user.password);
        // if (!isMatch) {
        //     return res.status(401).json({ message: 'Invalid password' });
        // }
        
        // const accessToken = generateAccessToken(user._id);
        // const refreshToken = generateRefreshToken(user._id);
        
        // await RefreshToken.create({
        //     userId: user._id,
        //     email: user.email,
        //     token: refreshToken,
        //     expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
        // });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({
                message: 'Invalid password'
            })
        }

        if (user.twoFactorEnabled) {
            const tempToken = generateAccessToken(user._id);

            return res.status(200).json({
                require2FA: true,
                tempToken,
                message: 'Please enter your 2FA code'
            })
        }

        const accessToken = generateAccessToken(user._id);
        const refreshToken = generateRefreshToken(user._id);

        await RefreshToken.create({
            userId: user._id,
            email: user.email,
            token: refreshToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
        })
        
        // Track device
        const deviceId = await trackDevice(user._id, refreshToken, req);
        
        res.status(200).json({ accessToken, refreshToken, userId: user._id, email: user.email, deviceId });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.refresh = async (req, res) => {
    try {
        const { refreshToken } = req.body;

        const decoded = verifyRefreshToken(refreshToken);
        
        const tokenDoc = await RefreshToken.findOne({ token: refreshToken});
        
        if (!tokenDoc) {
            return res.status(401).json({ message: 'Invalid refresh token' });
        }
        
        const accessToken = generateAccessToken(tokenDoc.userId);
        
        res.status(200).json({ accessToken });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

exports.setup2FA = async (req, res) => {
    try {
        const userId = req.userId;

        const secret = speakeasy.generateSecret({
            name: `AuthSystem: ${userId}`
        });

        const qrcodeUrl = await QRCode.toDataURL(secret.otpauth_url);

        await User.findByIdAndUpdate(userId, {
            twoFactorSecret: secret.base32,
            twoFactorEnabled: false
        });

        res.json({
            message: 'Scan this QR code with your Authenticator',
            secret: secret.base32,
            qrCode: qrcodeUrl
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

exports.verify2FA = async (req, res) => {
    try { 
        const { code } = req.body;
        const userId = req.userId;

        const user = await User.findById(userId);

        if (!user.twoFactorSecret) {
            return res.status(400).json({
                message: '2FA not setup'
            });
        }

        const verified = speakeasy.totp.verify({
            secret: user.twoFactorSecret,
            encoding: 'base32',
            token: code,
            window: 2
        });

        if (!verified) {
            return res.status(400).json({
                message: 'Invalid code'
            });
        }

        await User.findByIdAndUpdate(userId, { twoFactorEnabled: true });

        res.json({
            message: '2FA setup complete'
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

exports.verifyLogin2FA = async (req, res) => {
    try {
        if (!req.body || !req.body.code) {
            return res.status(400).json({ message: 'Code is required' });
        }
        const { code } = req.body;
        const userId = req.userId;

        const user = await User.findById(userId);

        if (!user || !user.twoFactorSecret) {
            return res.status(400).json({
                message: '2FA not setup'
            });
        }

        const verified = speakeasy.totp.verify({
            secret: user.twoFactorSecret,
            encoding: 'base32',
            token: code,
            window: 2
        });

        if (!verified) {
            return res.status(400).json({
                message: 'Invalid code'
            });
        }

        const accessToken = await generateAccessToken(user._id);
        const refreshToken = await generateRefreshToken(user._id);

        await RefreshToken.create({
            userId: user._id,
            email: user.email,
            token: refreshToken,
            expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000
        });

        // Track device
        const deviceId = await trackDevice(user._id, refreshToken, req);

        res.status(200).json({
            message: 'Login successful',
            accessToken,
            refreshToken,
            userId: user._id,
            email: user.email,
            deviceId
        });

        
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

// QR Login Functions
exports.generateQRSession = async (req, res) => {
    try {
        const sessionId = crypto.randomUUID();
        const qrData = JSON.stringify({
            type: 'qr_login',
            sessionId,
            timestamp: Date.now()
        });

        // Store in Redis: expires in 5 minutes
        await redisClient.setEx(`qr:${sessionId}`, 300, JSON.stringify({
            status: 'pending',
            createdAt: Date.now()
        }));

        // Generate QR code
        const qrImage = await QRCode.toDataURL(qrData);

        res.json({
            sessionId,
            qrImage,
            expiresIn: 300 // 5 minutes
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.verifyQRCode = async (req, res) => {
    try {
        const { sessionId } = req.body;
        const userId = req.userId;

        const sessionData = await redisClient.get(`qr:${sessionId}`);
        if (!sessionData) {
            return res.status(400).json({ message: 'QR expired or invalid' });
        }

        const session = JSON.parse(sessionData);
        if (session.status !== 'pending') {
            return res.status(400).json({ message: 'QR already used' });
        }

        const user = await User.findById(userId);

        // Generate tokens
        const accessToken = generateAccessToken(user._id);
        const refreshToken = generateRefreshToken(user._id);

        await RefreshToken.create({
            userId: user._id,
            email: user.email,
            token: refreshToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        });

        // Update Redis with tokens
        await redisClient.setEx(`qr:${sessionId}`, 60, JSON.stringify({
            status: 'confirmed',
            userId: user._id,
            email: user.email,
            accessToken,
            refreshToken
        }));

        res.json({ message: 'QR login confirmed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getQRStatus = async (req, res) => {
    try {
        const { sessionId } = req.params;

        const sessionData = await redisClient.get(`qr:${sessionId}`);
        if (!sessionData) {
            return res.status(404).json({ message: 'QR expired' });
        }

        const session = JSON.parse(sessionData);

        if (session.status === 'confirmed') {
            // Delete after retrieval (one-time use)
            await redisClient.del(`qr:${sessionId}`);
        }

        res.json(session);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

/**
 * Logout - Blacklist access token and cleanup
 * POST /auth/logout
 */
exports.logout = async (req, res) => {
    try {
        const userId = req.userId;
        const deviceId = req.deviceId;
        const authHeader = req.headers.authorization;
        const accessToken = authHeader.split(' ')[1];

        // Blacklist access token in Redis (expire same as JWT - 15 mins)
        await redisClient.setEx(`blacklist:${accessToken}`, 15 * 60, 'revoked');

        // Find and cleanup device
        if (deviceId) {
            const device = await Device.findOne({ deviceId, userId });
            if (device && device.refreshToken) {
                // Blacklist refresh token
                await redisClient.setEx(`blacklist:${device.refreshToken}`, 7 * 24 * 60 * 60, 'revoked');
                // Delete refresh token from DB
                await RefreshToken.deleteOne({ token: device.refreshToken });
            }
            // Mark device inactive
            await Device.findOneAndUpdate(
                { deviceId, userId },
                { isActive: false, refreshToken: null }
            );
        }

        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports;
