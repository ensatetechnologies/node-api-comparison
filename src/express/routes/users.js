const router = require('express').Router();
const { body, param, query, validationResult } = require('express-validator');
const User = require('../../shared/models/User');
const authMiddleware = require('../middleware/auth');

// Validation middleware
const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    next();
};

// Validation rules
const userValidationRules = {
    create: [
        body('email').isEmail().normalizeEmail(),
        body('name').isLength({ min: 2 }).trim(),
        body('password').isLength({ min: 6 }),
        body('age').optional().isInt({ min: 18, max: 120 }),
        body('role').optional().isIn(['user', 'admin'])
    ],
    update: [
        param('id').isMongoId(),
        body('email').optional().isEmail().normalizeEmail(),
        body('name').optional().isLength({ min: 2 }).trim(),
        body('age').optional().isInt({ min: 18, max: 120 }),
        body('role').optional().isIn(['user', 'admin'])
    ],
    getById: [
        param('id').isMongoId()
    ],
    list: [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('sort').optional().isIn(['name', '-name', 'email', '-email', 'createdAt', '-createdAt']),
        query('role').optional().isIn(['user', 'admin'])
    ]
};

// GET /api/v1/users - Get all users with pagination
router.get('/', userValidationRules.list, validate, async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        const sort = req.query.sort || '-createdAt';
        
        const filter = {};
        if (req.query.role) filter.role = req.query.role;
        if (req.query.search) {
            filter.$or = [
                { name: { $regex: req.query.search, $options: 'i' } },
                { email: { $regex: req.query.search, $options: 'i' } }
            ];
        }

        const [users, total] = await Promise.all([
            User.find(filter).skip(skip).limit(limit).sort(sort),
            User.countDocuments(filter)
        ]);

        res.json({
            success: true,
            data: users,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit),
                hasNext: page < Math.ceil(total / limit),
                hasPrev: page > 1
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/v1/users/:id - Get single user
router.get('/:id', userValidationRules.getById, validate, async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                error: 'User not found'
            });
        }
        
        res.json({
            success: true,
            data: user
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/v1/users - Create new user
router.post('/', userValidationRules.create, validate, async (req, res, next) => {
    try {
        const userExists = await User.findOne({ email: req.body.email });
        
        if (userExists) {
            return res.status(400).json({
                success: false,
                error: 'Email already exists'
            });
        }
        
        const user = new User(req.body);
        await user.save();
        
        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: user
        });
    } catch (error) {
        next(error);
    }
});

// PUT /api/v1/users/:id - Update user
router.put('/:id', authMiddleware, userValidationRules.update, validate, async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                error: 'User not found'
            });
        }
        
        // Check if user can update (own profile or admin)
        if (req.user.id !== user.id && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                error: 'Forbidden'
            });
        }
        
        // Don't allow password updates through this route
        delete req.body.password;
        
        // Check email uniqueness if email is being updated
        if (req.body.email && req.body.email !== user.email) {
            const emailExists = await User.findOne({ email: req.body.email });
            if (emailExists) {
                return res.status(400).json({
                    success: false,
                    error: 'Email already exists'
                });
            }
        }
        
        Object.assign(user, req.body);
        await user.save();
        
        res.json({
            success: true,
            message: 'User updated successfully',
            data: user
        });
    } catch (error) {
        next(error);
    }
});

// DELETE /api/v1/users/:id - Delete user
router.delete('/:id', authMiddleware, userValidationRules.getById, validate, async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                error: 'User not found'
            });
        }
        
        // Only admin can delete users
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                error: 'Forbidden'
            });
        }
        
        await user.deleteOne();
        
        res.json({
            success: true,
            message: 'User deleted successfully'
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/v1/users/profile - Get current user profile
router.get('/profile/me', authMiddleware, async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id);
        
        res.json({
            success: true,
            data: user
        });
    } catch (error) {
        next(error);
    }
});

// PUT /api/v1/users/profile - Update current user profile
router.put('/profile/me', authMiddleware, [
    body('email').optional().isEmail().normalizeEmail(),
    body('name').optional().isLength({ min: 2 }).trim(),
    body('age').optional().isInt({ min: 18, max: 120 })
], validate, async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id);
        
        // Don't allow role or password updates through this route
        delete req.body.role;
        delete req.body.password;
        
        // Check email uniqueness
        if (req.body.email && req.body.email !== user.email) {
            const emailExists = await User.findOne({ email: req.body.email });
            if (emailExists) {
                return res.status(400).json({
                    success: false,
                    error: 'Email already exists'
                });
            }
        }
        
        Object.assign(user, req.body);
        await user.save();
        
        res.json({
            success: true,
            message: 'Profile updated successfully',
            data: user
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;