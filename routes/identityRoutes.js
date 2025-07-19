const express = require('express');
const router = express.Router();
const identityController = require('../controllers/identityController');
const {
  generalLimiter,
  identityLimiter,
  blockchainLimiter,
  speedLimiter
} = require('../middleware/rateLimiter');

// Apply general limiters to all identity routes
router.use(generalLimiter);
router.use(speedLimiter);
router.use(identityLimiter);

// Identity creation - critical operation
router.post('/createIdentity', blockchainLimiter, identityController.createIdentity);

// Identity retrieval operations
router.get('/getIdentity', blockchainLimiter, identityController.getIdentity);
router.get('/idFactoryAddress', blockchainLimiter, identityController.idFactoryAddress);
router.get('/getKeyData', blockchainLimiter, identityController.getKeyData);

module.exports = router;