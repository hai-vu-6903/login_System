const express = require("express");
const router = express.Router();
const authController = require("../controllers/auth.controller");
const passport = require("passport");

const {authenticate} = require('../middlewares/auth.middlewares');

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh", authController.refresh);

router.get(
    "/google",
    passport.authenticate("google", {
        scope: ["profile", "email"],
    }),
);

router.get(
    "/google/callback",
    passport.authenticate("google", {
        failureRedirect: "/login",
    }),
    async (req, res) => {
        try {
            const { generateAccessToken, generateRefreshToken } = require('../utils/jwt');
            const RefreshToken = require('../models/refreshToken.model');

            const user = req.user;
            const accessToken = generateAccessToken(user._id);
            const refreshToken = generateRefreshToken(user._id);

            await RefreshToken.create({
                userId: user._id,
                email: user.email,
                token: refreshToken,
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
            });

            res.json({ accessToken, refreshToken, userId: user._id, email: user.email });
        } catch (error) {
            res.status(500).json({ message: error.message});
        }
    },
);

router.post("/setup-2fa", authenticate, authController.setup2FA);
router.post("/verify-2fa", authenticate, authController.verify2FA);
router.post("/verify-login-2fa", authenticate, authController.verifyLogin2FA);

// QR Login routes
router.get("/qr/generate", authController.generateQRSession);
router.post("/qr/verify", authenticate, authController.verifyQRCode);
router.get("/qr/status/:sessionId", authController.getQRStatus);

module.exports = router;