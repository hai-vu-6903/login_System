const express = require('express');
const router = express.Router();
const { authenticate } = require('../middlewares/auth.middlewares');

router.get('/profile', authenticate, (req, res) => {
    res.json({ message: 'Profile', user: req.userId });
});

module.exports = router;