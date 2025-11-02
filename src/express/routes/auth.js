const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const User = require('../../shared/models/User');

// Validation middleware
const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    next();
};

// POST /api/v1/auth/register
router.post('/register', [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('name').isLength({ min: 2 }).trim()
], validate, async (req, res, next) => {
    try {
        const { email, password, name } = req.body;
        
        // Check if user exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                error: 'Email already registered'
            });
        }
        
        // Create new user
        const user = new User({ email, password, name });
        await user.save();
        
        // Generate token
        const token = jwt.sign(
            { id: user._id, email: user.email },
            process.env.JWT_SECRET || 'secret',
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );
        
        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            token,
            user
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/v1/auth/login
router.post('/login', [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty()
], validate, async (req, res, next) => {
    try {
        const { email, password } = req.body;
        
        // Find user and verify password
        const user = await User.findByCredentials(email, password);
        
        // Generate tokens
        const token = jwt.sign(
            { id: user._id, email: user.email, role: user.role },
            process.env.JWT_SECRET || 'secret',
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );
        
        const refreshToken = jwt.sign(
            { id: user._id },
            process.env.REFRESH_TOKEN_SECRET || 'refresh-secret',
            { expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '30d' }
        );
        
        // Save refresh token
        user.refreshTokens.push({ token: refreshToken });
        await user.save();
        
        res.json({
            success: true,
            message: 'Login successful',
            token,
            refreshToken,
            user
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;