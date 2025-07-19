const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');

// Check if we're in test environment
const isTestEnv = process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'testing' || 
                  process.argv.some(arg => arg.includes('test')) || 
                  process.argv.some(arg => arg.includes('mocha')) ||
                  process.argv.some(arg => arg.includes('hardhat'));

// Base multiplier for test environment
const testMultiplier = isTestEnv ? 10 : 1; // 10x higher limits during testing

// General API Rate Limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 * testMultiplier, // Limit each IP to 100 requests per windowMs (1000 in test)
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Strict Rate Limiter for critical operations
const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes  
  max: 10 * testMultiplier, // Very limited for critical operations (100 in test)
  message: {
    error: 'Rate limit exceeded for critical operations. Please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Blockchain-specific Rate Limiter
const blockchainLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30 * testMultiplier, // 30 blockchain operations per 5 minutes (300 in test)
  message: {
    error: 'Blockchain rate limit exceeded. Please wait before making more blockchain calls.',
    retryAfter: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Identity-specific Rate Limiter
const identityLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 25 * testMultiplier, // 25 identity operations per 10 minutes (250 in test)
  message: {
    error: 'Identity operations rate limit exceeded.',
    retryAfter: '10 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Compliance-specific Rate Limiter
const complianceLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 50 * testMultiplier, // 50 compliance checks per 5 minutes (500 in test)
  message: {
    error: 'Compliance rate limit exceeded.',
    retryAfter: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Speed Limiter - Progressive slowdown
const speedLimiter = slowDown({
  windowMs: 1 * 60 * 1000, // 1 minute
  delayAfter: 10 * testMultiplier, // Allow 10 requests per minute at full speed (100 in test)
  delayMs: () => 500, // Add 500ms delay for subsequent requests
  maxDelayMs: isTestEnv ? 100 : 5000, // Maximum delay (much lower in test environment)
  validate: { delayMs: false } // Suppress the warning about delayMs behavior
});

module.exports = {
  generalLimiter,
  strictLimiter,
  blockchainLimiter,
  identityLimiter,
  complianceLimiter,
  speedLimiter
}; 