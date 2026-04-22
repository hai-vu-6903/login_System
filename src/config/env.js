require('dotenv').config();

const env = {
    PORT: process.env.PORT,
    NODE_ENV: process.env.NODE_ENV,
    MONGODB_URI: process.env.MONGODB_URI,

    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,

    REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET,
    REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN,

    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL,

    REDIS_URL: process.env.REDIS_URL,

    // Service Secrets for SSO
    HR_SERVICE_SECRET: process.env.HR_SERVICE_SECRET,
    CRM_SERVICE_SECRET: process.env.CRM_SERVICE_SECRET,
    ERP_SERVICE_SECRET: process.env.ERP_SERVICE_SECRET
}

module.exports = env;