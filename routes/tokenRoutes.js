// routes/tokenRoutes.js
const express = require('express');
const router = express.Router();
const tokenController = require('../controllers/tokenController');
const { 
  generalLimiter, 
  strictLimiter, 
  blockchainLimiter, 
  speedLimiter 
} = require('../middleware/rateLimiter');

// Apply general API limiter and speed limiter to all routes
router.use(generalLimiter);
router.use(speedLimiter);

// GET operations with blockchain limiter
router.get('/getToken', blockchainLimiter, tokenController.getToken);
router.get('/getTokenDetails/:tokenAddress', blockchainLimiter, tokenController.getTokenDetails);
router.get('/getAllTokens', tokenController.getAllTokens);
router.get('/getTokenById/:id', blockchainLimiter, tokenController.getTokenById);
router.get('/getTokensByOwner/:ownerAddress', blockchainLimiter, tokenController.getTokensByOwner);
router.get('/getTokenAnalytics/:id', blockchainLimiter, tokenController.getTokenAnalytics);
router.post('/mintTokens', blockchainLimiter, tokenController.mintTokens);

// POST operations with varying strictness
router.post('/checkPrefix', blockchainLimiter, tokenController.checkPrefix);
router.post('/addCompliance', blockchainLimiter, tokenController.addCompliance);

// PUT operations for updates
router.put('/updateTokenStatus/:id', blockchainLimiter, tokenController.updateTokenStatus);
router.put('/updateTokenMetadata/:id', blockchainLimiter, tokenController.updateTokenMetadata);

// DELETE operations
router.delete('/deleteToken/:id', strictLimiter, tokenController.deleteToken);

// Critical operation with strict limiter
router.post('/createToken', tokenController.createToken);

module.exports = router;