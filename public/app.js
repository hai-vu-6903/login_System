// Auth System Frontend JavaScript
const API_BASE = 'http://localhost:3000';

// Global state
let currentToken = localStorage.getItem('accessToken') || '';
let currentDeviceId = localStorage.getItem('deviceId') || '';
let tempToken = ''; // For 2FA
let currentQRSession = '';

// Utility: Log API calls
function logAPI(method, url, data, response) {
    const logDiv = document.getElementById('api-log');
    const entry = document.createElement('div');
    entry.style.borderBottom = '1px solid #ccc';
    entry.style.marginBottom = '5px';
    entry.innerHTML = `
        <strong>${method} ${url}</strong><br>
        ${data ? 'Body: ' + JSON.stringify(data) : ''}<br>
        Response: ${JSON.stringify(response).substring(0, 200)}...
        <hr>
    `;
    logDiv.insertBefore(entry, logDiv.firstChild);
}

function clearLog() {
    document.getElementById('api-log').innerHTML = '';
}

// Utility: API call
async function apiCall(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const config = {
        method: options.method || 'GET',
        body: options.body,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        }
    };

    if (currentToken && !endpoint.includes('/sso/')) {
        config.headers['Authorization'] = `Bearer ${currentToken}`;
    }
    if (currentDeviceId) {
        config.headers['X-Device-Id'] = currentDeviceId;
    }

    try {
        const response = await fetch(url, config);
        const data = await response.json();
        logAPI(options.method || 'GET', endpoint, options.body ? JSON.parse(config.body) : null, data);
        return { success: response.ok, data, status: response.status };
    } catch (error) {
        logAPI(options.method || 'GET', endpoint, options.body ? JSON.parse(config.body) : null, { error: error.message });
        return { success: false, error: error.message };
    }
}

// ==================== AUTH ====================

// Register
document.getElementById('register-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const result = await apiCall('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: document.getElementById('reg-name').value,
            email: document.getElementById('reg-email').value,
            password: document.getElementById('reg-password').value
        })
    });
    
    document.getElementById('register-result').innerHTML = result.success 
        ? `<p style="color: green;">Đăng ký thành công! User ID: ${result.data._id}</p>`
        : `<p style="color: red;">Lỗi: ${result.data?.message || result.error}</p>`;
});

// Login
document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const result = await apiCall('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
            email: document.getElementById('login-email').value,
            password: document.getElementById('login-password').value
        })
    });

    if (result.success) {
        if (result.data.require2FA || result.data.requires2FA) {
            // Need 2FA
            tempToken = result.data.tempToken || result.data.tempToken;
            document.getElementById('2fa-login').style.display = 'block';
            document.getElementById('login-result').innerHTML = '<p style="color: orange;">Cần nhập mã 2FA</p>';
        } else {
            // Login success
            saveAuth(result.data);
            showUserInfo(result.data);
        }
    } else {
        document.getElementById('login-result').innerHTML = `<p style="color: red;">Lỗi: ${result.data?.message || result.error}</p>`;
    }
});

function saveAuth(data) {
    currentToken = data.accessToken;
    currentDeviceId = data.deviceId || '';
    localStorage.setItem('accessToken', currentToken);
    localStorage.setItem('deviceId', currentDeviceId);
    localStorage.setItem('userId', data.userId);
    localStorage.setItem('email', data.email);
}

function showUserInfo(data) {
    document.getElementById('auth-forms').style.display = 'none';
    document.getElementById('user-info').style.display = 'block';
    document.getElementById('2fa-setup').style.display = 'block';
    
    document.getElementById('info-userid').textContent = data.userId || localStorage.getItem('userId');
    document.getElementById('info-email').textContent = data.email || localStorage.getItem('email');
    document.getElementById('info-deviceid').textContent = data.deviceId || currentDeviceId;
    document.getElementById('info-token').value = data.accessToken || currentToken;
}

function logout() {
    currentToken = '';
    currentDeviceId = '';
    tempToken = '';
    localStorage.clear();

    document.getElementById('auth-forms').style.display = 'block';
    document.getElementById('user-info').style.display = 'none';
    document.getElementById('2fa-setup').style.display = 'none';
    document.getElementById('2fa-login').style.display = 'none';
    document.getElementById('login-result').innerHTML = '';
}

// Google Login
function loginWithGoogle() {
    window.location.href = `${API_BASE}/auth/google`;
}

// ==================== 2FA ====================

async function setup2FA() {
    const result = await apiCall('/auth/setup-2fa', { method: 'POST' });
    
    if (result.success && result.data.qrCode) {
        document.getElementById('2fa-qr-result').innerHTML = `
            <p>Quét QR code này bằng Google Authenticator:</p>
            <img src="${result.data.qrCode}" width="200">
            <p>Secret: ${result.data.secret}</p>
        `;
    } else {
        document.getElementById('2fa-qr-result').innerHTML = `<p style="color: red;">Lỗi: ${result.data?.message}</p>`;
    }
}

async function verify2FA() {
    const code = document.getElementById('verify-2fa-code').value;
    const result = await apiCall('/auth/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ code })
    });
    
    document.getElementById('verify-2fa-result').innerHTML = result.success 
        ? `<p style="color: green;">2FA đã được bật!</p>`
        : `<p style="color: red;">Lỗi: ${result.data?.message}</p>`;
}

async function verifyLogin2FA() {
    const code = document.getElementById('login-2fa-code').value;
    const result = await apiCall('/auth/verify-login-2fa', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tempToken}` },
        body: JSON.stringify({ code })
    });
    
    if (result.success) {
        saveAuth(result.data);
        showUserInfo(result.data);
        document.getElementById('2fa-login').style.display = 'none';
        document.getElementById('login-result').innerHTML = '<p style="color: green;">Đăng nhập thành công!</p>';
    } else {
        document.getElementById('login-2fa-result').innerHTML = `<p style="color: red;">Lỗi: ${result.data?.message}</p>`;
    }
}

// ==================== QR LOGIN ====================

async function generateQR() {
    const result = await apiCall('/auth/qr/generate', { method: 'GET' });
    
    if (result.success) {
        currentQRSession = result.data.sessionId;
        document.getElementById('qr-display').innerHTML = `
            <p>QR Code (expires in ${result.data.expiresIn}s):</p>
            <img src="${result.data.qrImage}" width="250">
            <p>Session ID: ${result.data.sessionId}</p>
            <button onclick="checkQRStatus()">Kiểm tra trạng thái</button>
        `;
        // Auto check status every 3 seconds
        setInterval(checkQRStatus, 3000);
    }
}

async function checkQRStatus() {
    if (!currentQRSession) return;
    
    const result = await apiCall(`/auth/qr/status/${currentQRSession}`);
    
    if (result.success && result.data.status === 'confirmed') {
        saveAuth(result.data);
        showUserInfo(result.data);
        document.getElementById('qr-status').innerHTML = '<p style="color: green;">Đăng nhập thành công qua QR!</p>';
    } else {
        document.getElementById('qr-status').innerHTML = `<p>Trạng thái: ${result.data?.status || 'pending'}</p>`;
    }
}

async function verifyQR() {
    const sessionId = document.getElementById('scan-session-id').value;
    const result = await apiCall('/auth/qr/verify', {
        method: 'POST',
        body: JSON.stringify({ sessionId })
    });
    
    document.getElementById('qr-verify-result').innerHTML = result.success 
        ? `<p style="color: green;">Đã xác nhận đăng nhập!</p>`
        : `<p style="color: red;">Lỗi: ${result.data?.message}</p>`;
}

// ==================== DEVICE MANAGEMENT ====================

async function getDevices() {
    const result = await apiCall('/devices', { method: 'GET' });
    
    if (result.success) {
        let html = `<p><strong>Tổng số thiết bị: ${result.data.count}</strong></p>`;
        html += '<ul>';
        result.data.devices.forEach(device => {
            html += `
                <li style="margin-bottom: 10px; ${device.isCurrent ? 'background: #e3f2fd;' : ''}">
                    <strong>${device.deviceName}</strong> (${device.deviceType})<br>
                    IP: ${device.ipAddress}<br>
                    Last Active: ${new Date(device.lastActive).toLocaleString()}<br>
                    ${device.isCurrent ? '<em>(Thiết bị hiện tại)</em>' : ''}
                    ${!device.isCurrent ? `<button onclick="logoutDevice('${device.deviceId}')">Đăng xuất thiết bị này</button>` : ''}
                </li>
            `;
        });
        html += '</ul>';
        html += '<button onclick="logoutAllOthers()">Đăng xuất tất cả thiết bị khác</button>';
        document.getElementById('devices-list').innerHTML = html;
    } else {
        document.getElementById('devices-list').innerHTML = `<p style="color: red;">Lỗi: ${result.data?.message}</p>`;
    }
}

async function logoutDevice(deviceId) {
    const result = await apiCall(`/devices/logout/${deviceId}`, { method: 'POST' });
    alert(result.success ? 'Đã đăng xuất thiết bị!' : `Lỗi: ${result.data?.message}`);
    getDevices();
}

async function logoutAllOthers() {
    const result = await apiCall('/devices/logout-others', { method: 'POST' });
    alert(result.success ? `Đã đăng xuất ${result.data.loggedOutCount} thiết bị!` : `Lỗi: ${result.data?.message}`);
    getDevices();
}

// ==================== SSO ====================

async function introspectToken() {
    const result = await apiCall('/sso/introspect', {
        method: 'POST',
        body: JSON.stringify({ 
            token: currentToken,
            token_type_hint: 'access_token'
        })
    });
    
    document.getElementById('introspect-result').innerHTML = `<pre>${JSON.stringify(result.data, null, 2)}</pre>`;
}

async function getUserInfo() {
    const result = await apiCall('/sso/userinfo', { method: 'GET' });
    
    document.getElementById('userinfo-result').innerHTML = result.success 
        ? `<pre>${JSON.stringify(result.data, null, 2)}</pre>`
        : `<p style="color: red;">Lỗi: ${result.data?.error}</p>`;
}

async function getServiceToken() {
    const serviceId = document.getElementById('service-select').value;
    const secrets = {
        'hr-service': 'hr-secret-key-2024',
        'crm-service': 'crm-secret-key-2024',
        'erp-service': 'erp-secret-key-2024'
    };
    
    const result = await apiCall('/sso/service-token', {
        method: 'POST',
        body: JSON.stringify({
            service_id: serviceId,
            service_secret: secrets[serviceId]
        })
    });
    
    document.getElementById('service-token-result').innerHTML = result.success 
        ? `<pre>${JSON.stringify(result.data, null, 2)}</pre>`
        : `<p style="color: red;">Lỗi: ${result.data?.error}</p>`;
}

// ==================== GOOGLE CALLBACK HANDLER ====================

// Xử lý khi redirect từ Google OAuth về
function handleGoogleCallback() {
    const hash = window.location.hash.substring(1);
    if (!hash) return;

    const params = new URLSearchParams(hash);
    const token = params.get('token');
    const refresh = params.get('refresh');
    const userId = params.get('userId');
    const email = params.get('email');
    const deviceId = params.get('deviceId');
    const error = params.get('error');

    if (error) {
        document.getElementById('login-result').innerHTML = `<p style="color: red;">Đăng nhập Google thất bại!</p>`;
        return;
    }

    if (token && userId) {
        const data = {
            accessToken: token,
            refreshToken: refresh,
            userId: userId,
            email: decodeURIComponent(email),
            deviceId: deviceId
        };
        saveAuth(data);
        showUserInfo(data);
        document.getElementById('login-result').innerHTML = '<p style="color: green;">Đăng nhập Google thành công!</p>';

        // Xóa hash khỏi URL
        history.replaceState(null, null, ' ');
    }
}

// ==================== INIT ====================

// Xử lý Google callback nếu có
handleGoogleCallback();

// Check if already logged in
if (currentToken) {
    showUserInfo({});
}
