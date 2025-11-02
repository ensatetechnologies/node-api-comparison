async function userRoutes(fastify, options) {
    const User = fastify.db.User;

    // GET /api/v1/users - Get all users with pagination
    fastify.get('/', {
        schema: {
            querystring: {
                type: 'object',
                properties: {
                    page: { type: 'integer', minimum: 1, default: 1 },
                    limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
                    sort: { type: 'string', default: '-createdAt' },
                    role: { type: 'string', enum: ['user', 'admin'] },
                    search: { type: 'string' }
                }
            },
            response: {
                200: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        data: {
                            type: 'array',
                            items: { $ref: 'user#' }
                        },
                        pagination: { $ref: 'pagination#' }
                    }
                }
            },
            tags: ['users'],
            summary: 'Get all users with pagination'
        }
    }, async (request, reply) => {
        const { page = 1, limit = 10, sort = '-createdAt', role, search } = request.query;
        const skip = (page - 1) * limit;

        const filter = {};
        if (role) filter.role = role;
        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        const [users, total] = await Promise.all([
            User.find(filter).skip(skip).limit(limit).sort(sort),
            User.countDocuments(filter)
        ]);

        return {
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
        };
    });

    // GET /api/v1/users/:id - Get single user
    fastify.get('/:id', {
        schema: {
            params: {
                type: 'object',
                properties: {
                    id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }
                }
            },
            response: {
                200: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        data: { $ref: 'user#' }
                    }
                },
                404: { $ref: 'error#' }
            },
            tags: ['users'],
            summary: 'Get user by ID'
        }
    }, async (request, reply) => {
        const user = await User.findById(request.params.id);
        
        if (!user) {
            reply.code(404);
            return {
                success: false,
                error: 'User not found'
            };
        }
        
        return {
            success: true,
            data: user
        };
    });

    // POST /api/v1/users - Create new user
    fastify.post('/', {
        schema: {
            body: {
                type: 'object',
                required: ['email', 'name', 'password'],
                properties: {
                    email: { type: 'string', format: 'email' },
                    name: { type: 'string', minLength: 2 },
                    password: { type: 'string', minLength: 6 },
                    age: { type: 'integer', minimum: 18, maximum: 120 },
                    role: { type: 'string', enum: ['user', 'admin'] }
                },
                additionalProperties: false
            },
            response: {
                201: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        message: { type: 'string' },
                        data: { $ref: 'user#' }
                    }
                },
                400: { $ref: 'error#' }
            },
            tags: ['users'],
            summary: 'Create a new user'
        }
    }, async (request, reply) => {
        const userExists = await User.findOne({ email: request.body.email });
        
        if (userExists) {
            reply.code(400);
            return {
                success: false,
                error: 'Email already exists'
            };
        }

        const user = new User(request.body);
        await user.save();

        reply.code(201);
        return {
            success: true,
            message: 'User created successfully',
            data: user
        };
    });

    // PUT /api/v1/users/:id - Update user
    fastify.put('/:id', {
        schema: {
            params: {
                type: 'object',
                properties: {
                    id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }
                }
            },
            body: {
                type: 'object',
                properties: {
                    email: { type: 'string', format: 'email' },
                    name: { type: 'string', minLength: 2 },
                    age: { type: 'integer', minimum: 18, maximum: 120 },
                    role: { type: 'string', enum: ['user', 'admin'] }
                },
                additionalProperties: false
            },
            response: {
                200: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        message: { type: 'string' },
                        data: { $ref: 'user#' }
                    }
                },
                404: { $ref: 'error#' }
            },
            tags: ['users'],
            summary: 'Update user'
        }
    }, async (request, reply) => {
        const user = await User.findById(request.params.id);
        
        if (!user) {
            reply.code(404);
            return {
                success: false,
                error: 'User not found'
            };
        }

        // Don't allow password updates through this route
        delete request.body.password;
        
        // Check email uniqueness if email is being updated
        if (request.body.email && request.body.email !== user.email) {
            const emailExists = await User.findOne({ email: request.body.email });
            if (emailExists) {
                reply.code(400);
                return {
                    success: false,
                    error: 'Email already exists'
                };
            }
        }

        Object.assign(user, request.body);
        await user.save();

        return {
            success: true,
            message: 'User updated successfully',
            data: user
        };
    });

    // DELETE /api/v1/users/:id - Delete user
    fastify.delete('/:id', {
        schema: {
            params: {
                type: 'object',
                properties: {
                    id: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }
                }
            },
            response: {
                200: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        message: { type: 'string' }
                    }
                },
                404: { $ref: 'error#' }
            },
            tags: ['users'],
            summary: 'Delete user'
        }
    }, async (request, reply) => {
        const user = await User.findById(request.params.id);
        
        if (!user) {
            reply.code(404);
            return {
                success: false,
                error: 'User not found'
            };
        }

        await user.deleteOne();

        return {
            success: true,
            message: 'User deleted successfully'
        };
    });
}

module.exports = userRoutes;