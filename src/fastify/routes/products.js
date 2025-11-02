async function productRoutes(fastify, options) {
    const Product = fastify.db.Product;

    // GET /api/v1/products
    fastify.get('/', {
        schema: {
            querystring: {
                type: 'object',
                properties: {
                    page: { type: 'integer', minimum: 1, default: 1 },
                    limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 }
                }
            },
            tags: ['products']
        }
    }, async (request, reply) => {
        const { page = 1, limit = 10 } = request.query;
        const skip = (page - 1) * limit;

        const [products, total] = await Promise.all([
            Product.find().skip(skip).limit(limit),
            Product.countDocuments()
        ]);

        return {
            success: true,
            data: products,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        };
    });

    // GET /api/v1/products/:id
    fastify.get('/:id', {
        schema: {
            params: {
                type: 'object',
                properties: {
                    id: { type: 'string' }
                }
            },
            tags: ['products']
        }
    }, async (request, reply) => {
        const product = await Product.findById(request.params.id);
        
        if (!product) {
            reply.code(404);
            return { success: false, error: 'Product not found' };
        }
        
        return { success: true, data: product };
    });

    // POST /api/v1/products
    fastify.post('/', {
        schema: {
            body: {
                type: 'object',
                required: ['name', 'description', 'price', 'category'],
                properties: {
                    name: { type: 'string', minLength: 2 },
                    description: { type: 'string', minLength: 10 },
                    price: { type: 'number', minimum: 0 },
                    stock: { type: 'integer', minimum: 0 },
                    category: { type: 'string' }
                }
            },
            tags: ['products']
        }
    }, async (request, reply) => {
        const product = new Product(request.body);
        await product.save();
        
        reply.code(201);
        return {
            success: true,
            message: 'Product created successfully',
            data: product
        };
    });

    // PUT /api/v1/products/:id
    fastify.put('/:id', async (request, reply) => {
        const product = await Product.findByIdAndUpdate(
            request.params.id,
            request.body,
            { new: true, runValidators: true }
        );
        
        if (!product) {
            reply.code(404);
            return { success: false, error: 'Product not found' };
        }
        
        return {
            success: true,
            message: 'Product updated successfully',
            data: product
        };
    });

    // DELETE /api/v1/products/:id
    fastify.delete('/:id', async (request, reply) => {
        const product = await Product.findByIdAndDelete(request.params.id);
        
        if (!product) {
            reply.code(404);
            return { success: false, error: 'Product not found' };
        }
        
        return {
            success: true,
            message: 'Product deleted successfully'
        };
    });
}

module.exports = productRoutes;