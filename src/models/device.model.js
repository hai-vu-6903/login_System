const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    deviceId: {
        type: String,
        required: true,
        unique: true
    },
    deviceName: {
        type: String,
        default: 'Unknown Device'
    },
    deviceType: {
        type: String,
        enum: ['desktop', 'mobile', 'tablet', 'unknown'],
        default: 'unknown'
    },
    userAgent: {
        type: String
    },
    ipAddress: {
        type: String
    },
    location: {
        country: String,
        city: String,
        region: String
    },
    refreshToken: {
        type: String,
        default: null
    },
    lastActive: {
        type: Date,
        default: Date.now
    },
    isActive: {
        type: Boolean,
        default: true
    },
    firstLogin: {
        type: Date,
        default: Date.now
    }
});

// TTL index: tự động xóa document sau 7 ngày nếu isActive = false
// Hoặc dùng cron job để cleanup periodically

deviceSchema.index({ userId: 1, isActive: 1 });
deviceSchema.index({ deviceId: 1 });

module.exports = mongoose.model('Device', deviceSchema);
