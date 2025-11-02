const autocannon = require('autocannon');
const { spawn } = require('child_process');
const path = require('path');

// Configuration
const config = {
    connections: 100,
    duration: 10,
    pipelining: 10,
    headers: {
        'content-type': 'application/json'
    }
};

const servers = {
    express: {
        name: 'Express',
        port: 3000,
        script: path.join(__dirname, '../src/express/server.js')
    },
    fastify: {
        name: 'Fastify',
        port: 3001,
        script: path.join(__dirname, '../src/fastify/server.js')
    }
};

// Color codes for terminal output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m'
};

// Start server
function startServer(server) {
    return new Promise((resolve, reject) => {
        const child = spawn('node', [server.script], {
            env: { ...process.env, NODE_ENV: 'production' },
            detached: false
        });

        child.stdout.on('data', (data) => {
            if (data.toString().includes('running on port')) {
                setTimeout(() => resolve(child), 1000); // Give server time to fully start
            }
        });

        child.stderr.on('data', (data) => {
            console.error(`${server.name} Error: ${data}`);
        });

        child.on('error', reject);
        
        setTimeout(() => {
            reject(new Error(`${server.name} server failed to start in time`));
        }, 10000);
    });
}

// Run benchmark
async function runBenchmark(url, title) {
    console.log(`\n${colors.cyan}Benchmarking ${title}...${colors.reset}`);
    
    return new Promise((resolve, reject) => {
        const instance = autocannon({
            ...config,
            url
        }, (err, result) => {
            if (err) {
                reject(err);
            } else {
                resolve(result);
            }
        });

        autocannon.track(instance, {
            renderProgressBar: true,
            renderResultsTable: false
        });
    });
}

// Format number with commas
function formatNumber(num) {
    return Math.round(num).toLocaleString();
}

// Print results
function printResults(results) {
    console.log(`\n${colors.bright}${colors.green}======================================`);
    console.log(`         BENCHMARK RESULTS`);
    console.log(`======================================${colors.reset}\n`);

    const comparison = [];
    
    for (const [name, result] of Object.entries(results)) {
        comparison.push({
            name,
            requests: result.requests.average,
            latency: result.latency.average,
            throughput: result.throughput.average,
            errors: result.errors,
            timeouts: result.timeouts
        });
    }

    // Sort by requests per second
    comparison.sort((a, b) => b.requests - a.requests);

    // Print detailed results
    comparison.forEach((server, index) => {
        const isWinner = index === 0;
        const prefix = isWinner ? `${colors.green}🏆` : '  ';
        
        console.log(`${prefix} ${colors.bright}${server.name}${colors.reset}`);
        console.log(`   Requests/sec:  ${colors.yellow}${formatNumber(server.requests)}${colors.reset}`);
        console.log(`   Latency (ms):  ${colors.blue}${server.latency.toFixed(2)}${colors.reset}`);
        console.log(`   Throughput:    ${colors.cyan}${(server.throughput / 1024 / 1024).toFixed(2)} MB/s${colors.reset}`);
        console.log(`   Errors:        ${server.errors > 0 ? colors.bright + colors.yellow : colors.green}${server.errors}${colors.reset}`);
        console.log(`   Timeouts:      ${server.timeouts > 0 ? colors.bright + colors.yellow : colors.green}${server.timeouts}${colors.reset}`);
        console.log();
    });

    // Performance comparison
    if (comparison.length === 2) {
        const express = comparison.find(s => s.name === 'Express');
        const fastify = comparison.find(s => s.name === 'Fastify');
        
        const speedup = ((fastify.requests / express.requests - 1) * 100).toFixed(1);
        const latencyReduction = ((1 - fastify.latency / express.latency) * 100).toFixed(1);
        
        console.log(`${colors.bright}${colors.cyan}Performance Comparison:${colors.reset}`);
        console.log(`${colors.green}✓${colors.reset} Fastify is ${colors.yellow}${speedup}%${colors.reset} faster in requests/sec`);
        console.log(`${colors.green}✓${colors.reset} Fastify has ${colors.yellow}${latencyReduction}%${colors.reset} lower latency`);
    }
}

// Run tests on different endpoints
async function runEndpointTests(port, name) {
    const endpoints = [
        { path: '/health', method: 'GET', name: 'Health Check' },
        { path: '/api/v1/users', method: 'GET', name: 'List Users' },
        { 
            path: '/api/v1/users', 
            method: 'POST', 
            name: 'Create User',
            body: JSON.stringify({
                email: `test${Date.now()}@example.com`,
                name: 'Test User',
                password: 'password123',
                age: 25
            })
        }
    ];

    console.log(`\n${colors.bright}${name} Endpoint Tests:${colors.reset}`);
    
    for (const endpoint of endpoints) {
        const options = {
            ...config,
            duration: 5,
            url: `http://localhost:${port}${endpoint.path}`,
            method: endpoint.method
        };

        if (endpoint.body) {
            options.body = endpoint.body;
        }

        try {
            const result = await new Promise((resolve, reject) => {
                autocannon(options, (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                });
            });

            console.log(`  ${endpoint.name}: ${colors.green}${formatNumber(result.requests.average)} req/s${colors.reset}`);
        } catch (error) {
            console.log(`  ${endpoint.name}: ${colors.yellow}Failed${colors.reset}`);
        }
    }
}

// Main execution
async function main() {
    console.log(`${colors.bright}${colors.cyan}Node.js Framework Benchmark`);
    console.log(`Express vs Fastify${colors.reset}\n`);
    
    const results = {};
    const processes = [];

    try {
        // Start servers
        console.log('Starting servers...');
        for (const [key, server] of Object.entries(servers)) {
            try {
                const process = await startServer(server);
                processes.push(process);
                console.log(`${colors.green}✓${colors.reset} ${server.name} server started on port ${server.port}`);
            } catch (error) {
                console.error(`${colors.yellow}✗${colors.reset} Failed to start ${server.name}: ${error.message}`);
            }
        }

        // Wait a bit for servers to stabilize
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Run benchmarks
        for (const [key, server] of Object.entries(servers)) {
            try {
                const result = await runBenchmark(
                    `http://localhost:${server.port}/health`,
                    `${server.name} (port ${server.port})`
                );
                results[server.name] = result;
            } catch (error) {
                console.error(`Failed to benchmark ${server.name}: ${error.message}`);
            }
        }

        // Print comparison results
        if (Object.keys(results).length > 0) {
            printResults(results);
        }

        // Run endpoint-specific tests
        console.log(`\n${colors.bright}${colors.cyan}Endpoint-Specific Performance:${colors.reset}`);
        for (const [key, server] of Object.entries(servers)) {
            await runEndpointTests(server.port, server.name);
        }

    } catch (error) {
        console.error(`${colors.bright}${colors.yellow}Error: ${error.message}${colors.reset}`);
    } finally {
        // Clean up processes
        console.log(`\n${colors.cyan}Cleaning up...${colors.reset}`);
        processes.forEach(child => {
            try {
                process.kill(-child.pid);
            } catch (e) {
                child.kill('SIGTERM');
            }
        });
        
        setTimeout(() => {
            console.log(`${colors.green}✓ Benchmark complete${colors.reset}`);
            process.exit(0);
        }, 1000);
    }
}

// Run if executed directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = { runBenchmark, startServer };