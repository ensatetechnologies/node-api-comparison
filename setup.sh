#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# Banner
echo -e "${CYAN}${BOLD}"
echo "╔══════════════════════════════════════════╗"
echo "║   Node.js API Comparison Setup Script    ║"
echo "║        Express vs Fastify                ║"
echo "╚══════════════════════════════════════════╝"
echo -e "${NC}"

# Function to check command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to print step
print_step() {
    echo -e "\n${BLUE}▶ $1${NC}"
}

# Function to print success
print_success() {
    echo -e "${GREEN}✔ $1${NC}"
}

# Function to print error
print_error() {
    echo -e "${RED}✖ $1${NC}"
}

# Function to print warning
print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Check prerequisites
print_step "Checking prerequisites..."

# Check Node.js
if command_exists node; then
    NODE_VERSION=$(node -v)
    print_success "Node.js installed: $NODE_VERSION"
    
    # Check version is 16+
    NODE_MAJOR_VERSION=$(node -v | cut -d'.' -f1 | cut -d'v' -f2)
    if [ "$NODE_MAJOR_VERSION" -lt 16 ]; then
        print_warning "Node.js version 16+ recommended (you have $NODE_VERSION)"
    fi
else
    print_error "Node.js is not installed"
    echo "Please install Node.js 16+ from https://nodejs.org"
    exit 1
fi

# Check npm
if command_exists npm; then
    NPM_VERSION=$(npm -v)
    print_success "npm installed: v$NPM_VERSION"
else
    print_error "npm is not installed"
    exit 1
fi

# Check Docker (optional)
if command_exists docker; then
    DOCKER_VERSION=$(docker --version | cut -d' ' -f3 | cut -d',' -f1)
    print_success "Docker installed: $DOCKER_VERSION"
    DOCKER_AVAILABLE=true
else
    print_warning "Docker not found (optional)"
    DOCKER_AVAILABLE=false
fi

# Check MongoDB
if command_exists mongod; then
    print_success "MongoDB is installed locally"
    MONGODB_LOCAL=true
elif [ "$DOCKER_AVAILABLE" = true ]; then
    print_warning "MongoDB not found locally, will use Docker"
    MONGODB_LOCAL=false
else
    print_error "MongoDB not found and Docker not available"
    echo "Please install MongoDB or Docker"
    exit 1
fi

# Check Redis
if command_exists redis-server; then
    print_success "Redis is installed locally"
    REDIS_LOCAL=true
elif [ "$DOCKER_AVAILABLE" = true ]; then
    print_warning "Redis not found locally, will use Docker"
    REDIS_LOCAL=false
else
    print_warning "Redis not found (optional for caching)"
    REDIS_LOCAL=false
fi

# Install dependencies
print_step "Installing npm dependencies..."
npm install
if [ $? -eq 0 ]; then
    print_success "Dependencies installed successfully"
else
    print_error "Failed to install dependencies"
    exit 1
fi

# Setup environment file
print_step "Setting up environment configuration..."
if [ ! -f .env ]; then
    cp .env.example .env
    print_success "Created .env file from .env.example"
    
    # Generate secure JWT secret
    if command_exists openssl; then
        JWT_SECRET=$(openssl rand -hex 32)
        REFRESH_SECRET=$(openssl rand -hex 32)
        
        # Update .env file based on OS
        if [[ "$OSTYPE" == "darwin"* ]]; then
            # macOS
            sed -i '' "s/JWT_SECRET=.*/JWT_SECRET=$JWT_SECRET/" .env
            sed -i '' "s/REFRESH_TOKEN_SECRET=.*/REFRESH_TOKEN_SECRET=$REFRESH_SECRET/" .env
        else
            # Linux
            sed -i "s/JWT_SECRET=.*/JWT_SECRET=$JWT_SECRET/" .env
            sed -i "s/REFRESH_TOKEN_SECRET=.*/REFRESH_TOKEN_SECRET=$REFRESH_SECRET/" .env
        fi
        
        print_success "Generated secure JWT secrets"
    else
        print_warning "OpenSSL not found - using default JWT secret"
        print_warning "⚠ IMPORTANT: Change JWT_SECRET in .env for production!"
    fi
else
    print_success ".env file already exists"
fi

# Start MongoDB and Redis with Docker if needed
if [ "$DOCKER_AVAILABLE" = true ] && [ "$MONGODB_LOCAL" = false ]; then
    print_step "Starting MongoDB with Docker..."
    docker run -d -p 27017:27017 --name mongodb-api \
        -e MONGO_INITDB_ROOT_USERNAME=admin \
        -e MONGO_INITDB_ROOT_PASSWORD=password \
        mongo:6.0 >/dev/null 2>&1
    
    if [ $? -eq 0 ]; then
        print_success "MongoDB container started"
    else
        print_warning "MongoDB container might already be running"
    fi
fi

if [ "$DOCKER_AVAILABLE" = true ] && [ "$REDIS_LOCAL" = false ]; then
    print_step "Starting Redis with Docker..."
    docker run -d -p 6379:6379 --name redis-api redis:7-alpine >/dev/null 2>&1
    
    if [ $? -eq 0 ]; then
        print_success "Redis container started"
    else
        print_warning "Redis container might already be running"
    fi
fi

# Create necessary directories
print_step "Creating necessary directories..."
mkdir -p logs tests/fixtures src/uploads
print_success "Directories created"

# Final instructions
echo ""
echo -e "${GREEN}${BOLD}════════════════════════════════════════════${NC}"
echo -e "${GREEN}${BOLD}     Setup completed successfully! 🎉${NC}"
echo -e "${GREEN}${BOLD}════════════════════════════════════════════${NC}"
echo ""
echo -e "${CYAN}${BOLD}Available commands:${NC}"
echo -e "  ${YELLOW}npm run dev:express${NC}  - Start Express server (dev mode)"
echo -e "  ${YELLOW}npm run dev:fastify${NC}  - Start Fastify server (dev mode)"
echo -e "  ${YELLOW}npm run benchmark${NC}    - Run performance benchmarks"
echo -e "  ${YELLOW}npm test${NC}            - Run tests"
echo ""
echo -e "${CYAN}${BOLD}API Endpoints:${NC}"
echo -e "  Express: ${BLUE}http://localhost:3000${NC}"
echo -e "  Fastify: ${BLUE}http://localhost:3001${NC}"
echo -e "  Fastify Docs: ${BLUE}http://localhost:3001/documentation${NC}"
echo ""

if [ "$DOCKER_AVAILABLE" = true ]; then
    echo -e "${CYAN}${BOLD}Docker commands:${NC}"
    echo -e "  ${YELLOW}docker-compose up${NC}    - Start all services"
    echo -e "  ${YELLOW}docker-compose down${NC}  - Stop all services"
    echo ""
fi

echo -e "${MAGENTA}${BOLD}Next steps:${NC}"
echo "1. Edit .env file if needed"
echo "2. Start either Express or Fastify server"
echo "3. Run benchmarks to see performance comparison"
echo "4. Check API documentation"
echo ""
echo -e "${GREEN}Happy coding! 🚀${NC}"