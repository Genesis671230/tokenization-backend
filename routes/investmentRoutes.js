const express = require('express');
const router = express.Router();
const investmentController = require('../controllers/investmentController');

// Create new investment transaction
router.post('/create', investmentController.createInvestment);

// Get investments by token issuer
router.get('/issuer/:ownerAddress', investmentController.getInvestmentsByIssuer);

// Get investments by investor
router.get('/investor/:investorAddress', investmentController.getInvestmentsByInvestor);

// Update investment status (for minting)
router.put('/:investmentId/status', investmentController.updateInvestmentStatus);

// Get all pending investments
router.get('/pending', investmentController.getPendingInvestments);

module.exports = router; 