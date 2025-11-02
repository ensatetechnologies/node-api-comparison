// Fastify Auth Routes
async function authRoutes(fastify, options) {
    const User = fastify.db.User;
    const jwt = require('jsonwebtoken');

    fastify.post('/register', {
        schema: {
            body: {
                type: 'object',
                required: ['email', 'password', 'name'],
                properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 6 },
                    name: { type: 'string', minLength: 2 }
                }
            },
            tags: ['auth']
        }
    }, async (request, reply) => {
        const { email, password, name } = request.body;
        
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            reply.code(400);
            return { success: false, error: 'Email already registered' };
        }
        
        const user = new User({ email, password, name });
        await user.save();
        
        const token = jwt.sign(
            { id: user._id, email: user.email },
            process.env.JWT_SECRET || 'secret',
            { expiresIn: '7d' }
        );
        
        reply.code(201);
        return { success: true, token, user };
    });

    fastify.post('/login', {
        schema: {
            body: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string' }
                }
            },
            tags: ['auth']
        }
    }, async (request, reply) => {
        const { email, password } = request.body;
        const user = await User.findByCredentials(email, password);
        
        const token = jwt.sign(
            { id: user._id, email: user.email },
            process.env.JWT_SECRET || 'secret',
            { expiresIn: '7d' }
        );
        
        return { success: true, token, user };
    });
}

module.exports = authRoutes;