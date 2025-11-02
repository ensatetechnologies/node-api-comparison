const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Product name is required'],
        trim: true,
        minlength: [2, 'Product name must be at least 2 characters'],
        maxlength: [100, 'Product name cannot exceed 100 characters']
    },
    description: {
        type: String,
        required: [true, 'Product description is required'],
        minlength: [10, 'Description must be at least 10 characters'],
        maxlength: [1000, 'Description cannot exceed 1000 characters']
    },
    price: {
        type: Number,
        required: [true, 'Price is required'],
        min: [0, 'Price cannot be negative']
    },
    comparePrice: {
        type: Number,
        min: [0, 'Compare price cannot be negative']
    },
    cost: {
        type: Number,
        min: [0, 'Cost cannot be negative'],
        select: false
    },
    stock: {
        type: Number,
        required: [true, 'Stock quantity is required'],
        min: [0, 'Stock cannot be negative'],
        default: 0
    },
    sku: {
        type: String,
        unique: true,
        sparse: true,
        uppercase: true,
        trim: true
    },
    barcode: {
        type: String,
        unique: true,
        sparse: true
    },
    category: {
        type: String,
        required: [true, 'Category is required'],
        enum: ['electronics', 'clothing', 'food', 'books', 'toys', 'sports', 'home', 'other']
    },
    subcategory: {
        type: String
    },
    tags: [{
        type: String,
        lowercase: true,
        trim: true
    }],
    images: [{
        url: {
            type: String,
            required: true
        },
        alt: String,
        isPrimary: {
            type: Boolean,
            default: false
        }
    }],
    brand: {
        type: String,
        trim: true
    },
    vendor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    weight: {
        value: Number,
        unit: {
            type: String,
            enum: ['kg', 'g', 'lb', 'oz'],
            default: 'kg'
        }
    },
    dimensions: {
        length: Number,
        width: Number,
        height: Number,
        unit: {
            type: String,
            enum: ['cm', 'm', 'in', 'ft'],
            default: 'cm'
        }
    },
    status: {
        type: String,
        enum: ['active', 'inactive', 'draft', 'archived'],
        default: 'active'
    },
    featured: {
        type: Boolean,
        default: false
    },
    rating: {
        average: {
            type: Number,
            min: 0,
            max: 5,
            default: 0
        },
        count: {
            type: Number,
            default: 0
        }
    },
    salesCount: {
        type: Number,
        default: 0
    },
    viewCount: {
        type: Number,
        default: 0
    },
    variants: [{
        name: String,
        options: [{
            value: String,
            priceModifier: Number,
            stockQuantity: Number,
            sku: String
        }]
    }],
    metaTitle: {
        type: String,
        maxlength: 60
    },
    metaDescription: {
        type: String,
        maxlength: 160
    },
    metaKeywords: [String],
    publishedAt: Date,
    discountPercentage: {
        type: Number,
        min: 0,
        max: 100
    }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: function(doc, ret) {
            delete ret.__v;
            return ret;
        }
    }
});

// Indexes
productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ category: 1 });
productSchema.index({ status: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ 'rating.average': -1 });
productSchema.index({ salesCount: -1 });
productSchema.index({ tags: 1 });
productSchema.index({ sku: 1 });

// Virtual for discount amount
productSchema.virtual('discountAmount').get(function() {
    if (this.comparePrice && this.comparePrice > this.price) {
        return this.comparePrice - this.price;
    }
    return 0;
});

// Virtual for profit margin
productSchema.virtual('profitMargin').get(function() {
    if (this.cost && this.price) {
        return ((this.price - this.cost) / this.price) * 100;
    }
    return null;
});

// Virtual for availability
productSchema.virtual('isAvailable').get(function() {
    return this.status === 'active' && this.stock > 0;
});

// Pre-save middleware
productSchema.pre('save', function(next) {
    // Auto-generate SKU if not provided
    if (!this.sku) {
        this.sku = `PRD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    }
    
    // Calculate discount percentage
    if (this.comparePrice && this.comparePrice > this.price) {
        this.discountPercentage = ((this.comparePrice - this.price) / this.comparePrice) * 100;
    }
    
    // Set primary image if none exists
    if (this.images.length > 0 && !this.images.some(img => img.isPrimary)) {
        this.images[0].isPrimary = true;
    }
    
    next();
});

// Method to update stock
productSchema.methods.updateStock = async function(quantity, operation = 'decrease') {
    if (operation === 'decrease') {
        if (this.stock < quantity) {
            throw new Error('Insufficient stock');
        }
        this.stock -= quantity;
    } else {
        this.stock += quantity;
    }
    
    return await this.save();
};

// Method to update rating
productSchema.methods.updateRating = async function(newRating) {
    const currentTotal = this.rating.average * this.rating.count;
    this.rating.count += 1;
    this.rating.average = (currentTotal + newRating) / this.rating.count;
    
    return await this.save();
};

// Static method to find featured products
productSchema.statics.findFeatured = function(limit = 10) {
    return this.find({ featured: true, status: 'active' })
        .limit(limit)
        .sort('-createdAt');
};

// Static method to find best sellers
productSchema.statics.findBestSellers = function(limit = 10) {
    return this.find({ status: 'active' })
        .sort('-salesCount')
        .limit(limit);
};

// Static method to find by category
productSchema.statics.findByCategory = function(category, options = {}) {
    const query = { category, status: 'active' };
    
    return this.find(query)
        .limit(options.limit || 20)
        .skip(options.skip || 0)
        .sort(options.sort || '-createdAt');
};

const Product = mongoose.model('Product', productSchema);

module.exports = Product;