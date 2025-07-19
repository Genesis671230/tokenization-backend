// routes/complianceRoutes.js
const express = require('express');
const router = express.Router();
const complianceController = require('../controllers/complianceController');
const { 
  generalLimiter, 
  complianceLimiter, 
  blockchainLimiter, 
  speedLimiter 
} = require('../middleware/rateLimiter');

// Apply general limiters to all compliance routes
router.use(generalLimiter);
router.use(speedLimiter);
router.use(complianceLimiter);

// Compliance module deployment - blockchain operation
router.post('/deploy-modules', blockchainLimiter, complianceController.deployModules);

module.exports = router;