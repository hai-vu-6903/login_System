/**
 * SSO Client Example
 * 
 * Đây là ví dụ mô phỏng cách một service khác (HR Service, CRM Service, v.v.)
 * sử dụng Auth Server để verify token và lấy user info.
 */

const AUTH_SERVER_URL = 'http://localhost:3000';

/**
 * Example 1: Token Introspection
 * Service verify token với Auth Server
 */
async function introspectToken(token) {
    try {
        const response = await fetch(`${AUTH_SERVER_URL}/sso/introspect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                token,
                token_type_hint: 'access_token' 
            })
        });
        
        const result = await response.json();
        
        if (result.active) {
            console.log('✅ Token valid:', {
                userId: result.userId,
                email: result.email,
                exp: new Date(result.exp * 1000)
            });
            return result;
        } else {
            console.log('❌ Token invalid or expired');
            return null;
        }
    } catch (error) {
        console.error('Introspection error:', error);
        return null;
    }
}

/**
 * Example 2: Get User Info
 * Service lấy thông tin user từ token
 */
async function getUserInfo(token) {
    try {
        const response = await fetch(`${AUTH_SERVER_URL}/sso/userinfo`, {
            headers: { 
                'Authorization': `Bearer ${token}` 
            }
        });
        
        if (response.ok) {
            const user = await response.json();
            console.log('👤 User info:', user);
            return user;
        } else {
            console.log('❌ Failed to get user info');
            return null;
        }
    } catch (error) {
        console.error('Get user info error:', error);
        return null;
    }
}

/**
 * Example 3: Service-to-Service Auth
 * Service lấy token để gọi API service khác
 */
async function getServiceToken(serviceId, serviceSecret) {
    try {
        const response = await fetch(`${AUTH_SERVER_URL}/sso/service-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                service_id: serviceId,
                service_secret: serviceSecret 
            })
        });
        
        const result = await response.json();
        
        if (result.access_token) {
            console.log('🔑 Service token obtained:', {
                expires_in: result.expires_in
            });
            return result.access_token;
        } else {
            console.log('❌ Failed to get service token:', result.error);
            return null;
        }
    } catch (error) {
        console.error('Service token error:', error);
        return null;
    }
}

/**
 * Example 4: Token Exchange
 * Service đổi user token thành service-specific token
 */
async function exchangeToken(userToken, targetService) {
    try {
        const response = await fetch(`${AUTH_SERVER_URL}/sso/exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                user_token: userToken,
                target_service: targetService
            })
        });
        
        const result = await response.json();
        
        if (result.access_token) {
            console.log('🔄 Token exchanged for:', targetService);
            return result.access_token;
        } else {
            console.log('❌ Token exchange failed:', result.error);
            return null;
        }
    } catch (error) {
        console.error('Token exchange error:', error);
        return null;
    }
}

// Demo middleware cho Express service
function ssoAuthMiddleware() {
    return async (req, res, next) => {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        
        const token = authHeader.split(' ')[1];
        
        // Verify token với Auth Server
        const tokenInfo = await introspectToken(token);
        
        if (!tokenInfo || !tokenInfo.active) {
            return res.status(401).json({ error: 'Invalid token' });
        }
        
        // Attach user info to request
        req.user = {
            userId: tokenInfo.userId,
            email: tokenInfo.email
        };
        
        next();
    };
}

module.exports = {
    introspectToken,
    getUserInfo,
    getServiceToken,
    exchangeToken,
    ssoAuthMiddleware
};

// Usage example comments:
/*
// Trong HR Service:
const { ssoAuthMiddleware } = require('./sso-client-example');
app.use('/api/employees', ssoAuthMiddleware(), employeeRoutes);

// Trong CRM Service:
const { getUserInfo } = require('./sso-client-example');
app.get('/api/customers', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    const user = await getUserInfo(token);
    // ... xử lý với user info
});
*/
