// Auth System Frontend JavaScript
// Auto-detect API base URL (works with localhost and ngrok)
const API_BASE = window.location.origin.includes('localhost') 
    ? 'http://localhost:3000' 
    : window.location.origin;

// Global state
let currentToken = localStorage.getItem('accessToken') || '';
let currentDeviceId = localStorage.getItem('deviceId') || '';
let tempToken = ''; // For 2FA
let currentQRSession = '';
let currentUser = null; // Store user info

// ==================== VIEW MANAGEMENT ====================

function showView(viewId) {
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    // Show target view
    const targetView = document.getElementById(viewId);
    if (targetView) {
        targetView.classList.add('active');
    }
}

function showQRLogin() {
    showView('qr-login-view');
}

// Utility: Log API calls
function logAPI(method, url, data, response) {
    const logDiv = document.getElementById('api-log');
    if (!logDiv) return;
    const entry = document.createElement('div');
    entry.style.borderBottom = '1px solid #444';
    entry.style.marginBottom = '5px';
    entry.style.paddingBottom = '5px';
    const timestamp = new Date().toLocaleTimeString();
    entry.innerHTML = `
        <span style="color: #569cd6;">[${timestamp}]</span> <strong style="color: #ce9178;">${method}</strong> <span style="color: #dcdcaa;">${url}</span><br>
        ${data ? '<span style="color: #9cdcfe;">Body:</span> ' + JSON.stringify(data) + '<br>' : ''}
        <span style="color: #9cdcfe;">Response:</span> ${JSON.stringify(response).substring(0, 300)}...
    `;
    logDiv.insertBefore(entry, logDiv.firstChild);
}

function clearLog() {
    const logDiv = document.getElementById('api-log');
    if (logDiv) logDiv.innerHTML = '';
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

    if (currentToken && (!endpoint.includes('/sso/') || endpoint.includes('/sso/userinfo'))) {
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

    const resultDiv = document.getElementById('register-result');
    if (result.success) {
        resultDiv.innerHTML = `<p class="success">✅ Đăng ký thành công! User ID: ${result.data._id}</p>`;
        setTimeout(() => {
            showView('login-view');
        }, 1500);
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message || result.error}</p>`;
    }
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

    const resultDiv = document.getElementById('login-result');
    if (result.success) {
        if (result.data.require2FA || result.data.requires2FA) {
            // Need 2FA verification
            tempToken = result.data.tempToken;
            showView('2fa-verify-view');
        } else {
            // Login success without 2FA
            saveAuth(result.data);
            currentUser = result.data;
            checkAndHandle2FAStatus();
        }
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message || result.error}</p>`;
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
    document.getElementById('info-userid').textContent = data.userId || localStorage.getItem('userId');
    document.getElementById('info-email').textContent = data.email || localStorage.getItem('email');
    document.getElementById('info-deviceid').textContent = data.deviceId || currentDeviceId;
    document.getElementById('info-token').value = data.accessToken || currentToken;
}

// Check 2FA status after login
async function checkAndHandle2FAStatus() {
    // Check user info to see if 2FA is enabled
    const result = await apiCall('/sso/userinfo', { method: 'GET' });
    if (result.success && result.data) {
        const has2FA = result.data.twoFactorEnabled;
        if (has2FA) {
            // Has 2FA, go to dashboard
            showDashboard(result.data);
        } else {
            // No 2FA, show setup view (optional, can skip)
            showView('2fa-setup-view');
        }
    } else {
        // Fallback: go to dashboard
        showDashboard({});
    }
}

function showDashboard(userData) {
    showView('dashboard-view');
    showUserInfo(userData);
    check2FAStatus();
}

function logout() {
    currentToken = '';
    currentDeviceId = '';
    tempToken = '';
    currentUser = null;
    localStorage.clear();

    // Clear all result divs
    document.getElementById('login-result').innerHTML = '';
    document.getElementById('register-result').innerHTML = '';

    showView('login-view');
}

function skip2FASetup() {
    showDashboard({});
}

// Google Login/Register
function loginWithGoogle() {
    window.location.href = `${API_BASE}/auth/google`;
}

// ==================== 2FA ====================

async function setup2FA() {
    const result = await apiCall('/auth/setup-2fa', { method: 'POST' });

    const resultDiv = document.getElementById('setup-2fa-qr-result') || document.getElementById('2fa-regenerate-result');
    if (result.success && result.data.qrCode) {
        resultDiv.innerHTML = `
            <p>Quét QR code này bằng Google Authenticator:</p>
            <img src="${result.data.qrCode}" width="200" style="border: 1px solid #ddd; padding: 10px;">
            <p style="font-family: monospace; background: #f0f0f0; padding: 10px;">Secret: ${result.data.secret}</p>
        `;
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
    }
}

// Setup 2FA for the first time
async function verify2FASetup() {
    const code = document.getElementById('setup-2fa-code').value;
    const result = await apiCall('/auth/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ code })
    });

    const resultDiv = document.getElementById('setup-2fa-result');
    if (result.success) {
        resultDiv.innerHTML = `<p class="success">✅ 2FA đã được kích hoạt thành công!</p>`;
        setTimeout(() => {
            showDashboard({});
        }, 1500);
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
    }
}

// Verify 2FA during login
async function verify2FALogin() {
    const code = document.getElementById('verify-2fa-code').value;
    const result = await apiCall('/auth/verify-login-2fa', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tempToken}` },
        body: JSON.stringify({ code })
    });

    const resultDiv = document.getElementById('verify-2fa-result');
    if (result.success) {
        saveAuth(result.data);
        resultDiv.innerHTML = `<p class="success">✅ Xác thực thành công!</p>`;
        setTimeout(() => {
            showDashboard(result.data);
        }, 500);
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
    }
}

// Check 2FA status for dashboard
async function check2FAStatus() {
    const result = await apiCall('/sso/userinfo', { method: 'GET' });
    const statusText = document.getElementById('2fa-status-text');
    if (result.success && result.data) {
        const has2FA = result.data.twoFactorEnabled;
        statusText.innerHTML = has2FA
            ? '<span class="success">✅ Đã bật 2FA</span>'
            : '<span class="warning">⚠️ Chưa bật 2FA</span>';
    } else {
        statusText.innerHTML = '<span class="error">❌ Không thể kiểm tra</span>';
    }
}

// Regenerate 2FA QR (for lost/recovery)
async function regenerate2FA() {
    const result = await apiCall('/auth/setup-2fa', { method: 'POST' });

    const resultDiv = document.getElementById('2fa-regenerate-result');
    if (result.success && result.data.qrCode) {
        resultDiv.innerHTML = `
            <div class="card" style="margin-top: 15px;">
                <p><strong>QR Code mới (2FA sẽ bị vô hiệu hóa cũ):</strong></p>
                <img src="${result.data.qrCode}" width="200" style="border: 1px solid #ddd; padding: 10px;">
                <p style="font-family: monospace; background: #f0f0f0; padding: 10px;">Secret: ${result.data.secret}</p>
                <p class="warning">⚠️ Quét mã này và nhập mã xác nhận để kích hoạt lại 2FA</p>
                <input type="text" id="regen-2fa-code" placeholder="Mã 6 số" maxlength="6" style="width: 150px;">
                <button onclick="verifyRegen2FA()" class="btn-secondary">Xác nhận mới</button>
            </div>
        `;
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
    }
}

async function verifyRegen2FA() {
    const code = document.getElementById('regen-2fa-code').value;
    const result = await apiCall('/auth/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ code })
    });

    const resultDiv = document.getElementById('2fa-regenerate-result');
    if (result.success) {
        resultDiv.innerHTML = `<p class="success">✅ 2FA đã được tạo lại thành công!</p>`;
        check2FAStatus();
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
    }
}

// ==================== QR LOGIN ====================

async function generateQR() {
    const result = await apiCall('/auth/qr/generate', { method: 'GET' });

    if (result.success) {
        currentQRSession = result.data.sessionId;
        document.getElementById('qr-display').innerHTML = `
            <div style="margin-top: 15px;">
                <p>QR Code (hết hạn sau ${result.data.expiresIn}s):</p>
                <img src="${result.data.qrImage}" width="250" style="border: 1px solid #ddd; padding: 10px;">
                <p style="font-family: monospace; font-size: 12px;">Session ID: ${result.data.sessionId}</p>
                <p style="color: #666; font-size: 12px;">Đang chờ quét...</p>
            </div>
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
        currentUser = result.data;
        document.getElementById('qr-status').innerHTML = '<p class="success">✅ Đăng nhập thành công qua QR!</p>';
        setTimeout(() => {
            checkAndHandle2FAStatus();
        }, 1000);
    } else {
        document.getElementById('qr-status').innerHTML = `<p style="color: #666;">Trạng thái: ${result.data?.status || 'pending'}</p>`;
    }
}

async function verifyQR() {
    // This is for mobile to confirm QR login (requires auth token)
    const sessionId = document.getElementById('scan-session-id').value;

    // Note: QR verify requires the mobile user to be logged in
    // For demo purposes, we'll show a message
    if (!currentToken) {
        document.getElementById('qr-verify-result').innerHTML = `<p class="warning">⚠️ Bạn cần đăng nhập trước để xác nhận QR cho thiết bị khác</p>`;
        return;
    }

    const result = await apiCall('/auth/qr/verify', {
        method: 'POST',
        body: JSON.stringify({ sessionId })
    });

    document.getElementById('qr-verify-result').innerHTML = result.success
        ? `<p class="success">✅ Đã xác nhận đăng nhập cho thiết bị khác!</p>`
        : `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
}

// QR Scan from Dashboard (for logged-in user to confirm another device login)
async function scanQRFromDashboard() {
    const sessionId = document.getElementById('dashboard-scan-session-id').value;
    const resultDiv = document.getElementById('dashboard-qr-result');

    if (!sessionId) {
        resultDiv.innerHTML = `<p class="error">❌ Vui lòng nhập Session ID</p>`;
        return;
    }

    // Kiểm tra token trước khi gọi API
    if (!currentToken) {
        resultDiv.innerHTML = `
            <p class="error">❌ Bạn chưa đăng nhập hoặc token đã hết hạn</p>
            <p style="color: #666; font-size: 12px;">Vui lòng đăng nhập lại để sử dụng tính năng này</p>
            <button onclick="logout()" class="btn-secondary">Đăng nhập lại</button>
        `;
        return;
    }

    console.log('Sending QR verify with token:', currentToken.substring(0, 20) + '...');

    const result = await apiCall('/auth/qr/verify', {
        method: 'POST',
        body: JSON.stringify({ sessionId })
    });

    console.log('QR verify result:', result);

    if (result.success) {
        resultDiv.innerHTML = `
            <p class="success">✅ Đã xác nhận đăng nhập cho thiết bị khác thành công!</p>
            <p style="color: #666; font-size: 12px;">Thiết bị kia sẽ được đăng nhập trong vài giây...</p>
        `;
        // Clear input
        document.getElementById('dashboard-scan-session-id').value = '';
    } else if (result.status === 401) {
        resultDiv.innerHTML = `
            <p class="error">❌ Lỗi xác thực (401)</p>
            <p style="color: #666; font-size: 12px;">Token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.</p>
            <button onclick="logout()" class="btn-secondary">Đăng nhập lại</button>
        `;
    } else {
        resultDiv.innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message || 'Session ID không hợp lệ hoặc đã hết hạn'}</p>`;
    }
}

// ==================== DEVICE MANAGEMENT ====================

async function getDevices() {
    const result = await apiCall('/devices', { method: 'GET' });

    if (result.success) {
        let html = `<p><strong>Tổng số thiết bị: ${result.data.count}</strong></p>`;
        html += '<div>';
        result.data.devices.forEach(device => {
            html += `
                <div class="device-item ${device.isCurrent ? 'current' : ''}">
                    <strong>${device.deviceName}</strong> (${device.deviceType})<br>
                    IP: ${device.ipAddress}<br>
                    Last Active: ${new Date(device.lastActive).toLocaleString()}<br>
                    ${device.isCurrent ? '<em>✅ Thiết bị hiện tại</em>' : ''}
                    ${!device.isCurrent ? `<button onclick="logoutDevice('${device.deviceId}')" class="btn-danger" style="margin-top: 5px;">Đăng xuất</button>` : ''}
                </div>
            `;
        });
        html += '</div>';
        html += '<button onclick="logoutAllOthers()" class="btn-secondary" style="margin-top: 10px;">Đăng xuất tất cả thiết bị khác</button>';
        document.getElementById('devices-list').innerHTML = html;
    } else {
        document.getElementById('devices-list').innerHTML = `<p class="error">❌ Lỗi: ${result.data?.message}</p>`;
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

    document.getElementById('introspect-result').innerHTML = `<pre style="background: #f5f5f5; padding: 10px; overflow-x: auto;">${JSON.stringify(result.data, null, 2)}</pre>`;
}

async function getUserInfo() {
    const result = await apiCall('/sso/userinfo', { method: 'GET' });

    document.getElementById('userinfo-result').innerHTML = result.success
        ? `<pre style="background: #f5f5f5; padding: 10px; overflow-x: auto;">${JSON.stringify(result.data, null, 2)}</pre>`
        : `<p class="error">❌ Lỗi: ${result.data?.error}</p>`;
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
        const resultDiv = document.getElementById('login-result');
        if (resultDiv) resultDiv.innerHTML = `<p class="error">❌ Đăng nhập Google thất bại!</p>`;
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
        currentUser = data;

        // Xóa hash khỏi URL
        history.replaceState(null, null, ' ');

        // Check 2FA status and route accordingly
        checkAndHandle2FAStatus();
    }
}

// ==================== INIT ====================

// Xử lý Google callback nếu có
handleGoogleCallback();

// Check if already logged in
if (currentToken) {
    checkAndHandle2FAStatus();
}
