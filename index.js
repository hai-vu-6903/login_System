require('dotenv').config();

const express = require('express');
const app = express();

// CORS - allow all origins for ngrok/mobile access
app.use(require('cors')({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id']
}));

// Body parser FIRST - before any other middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const env = require('./src/config/env');
const connectDB = require('./src/config/database');

const { connectRedis } = require('./src/config/redis');

const User = require('./src/models/user.model');
console.log(User);


app.use(require('express-session')({
    secret: env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
}));

const passport = require('./src/config/passport');
app.use(passport.initialize());
app.use(passport.session());

app.use(express.static('public'));

const authRouter = require('./src/routes/auth.routers');
app.use('/auth', authRouter);
app.use('/user', require('./src/routes/user.routes'));
app.use('/devices', require('./src/routes/device.routes'));
app.use('/sso', require('./src/routes/sso.routes'));

const startServer = async () => {
    try {
        await connectDB(); // ✅ chỉ gọi 1 lần
        await connectRedis(); // ✅ connect Redis

        app.listen(env.PORT, () => {
            console.log(`✅ Server is running on http://localhost:${env.PORT}`);
        });
    } catch (error) {
        console.log(error);
    }
};

startServer();