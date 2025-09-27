const express = require('express');
const router = express.Router();
const investmentController = require('../controllers/investmentController');

// Enhanced Order Management Routes

// Create new investment order (enhanced)
router.post('/orders', investmentController.createOrder);

// Get order details
router.get('/orders/:orderId', investmentController.getOrderDetails);

// Update order status
router.patch('/orders/:orderId/status', investmentController.updateOrderStatus);

// Cancel order
router.patch('/orders/:orderId/cancel', investmentController.cancelOrder);

// Get orders by investor wallet
router.get('/investor/:investorWallet/orders', investmentController.getOrdersByInvestor);

// Get orders by SPV (issuer)
router.get('/spv/:spvId/orders', investmentController.getOrdersBySPV);

// Compliance and Reporting Routes

// Get compliance dashboard (for regulators/admins)
router.get('/compliance/dashboard', investmentController.getComplianceDashboard);

// Legacy Routes (for backward compatibility)

// Create new investment transaction (legacy)
router.post('/create', investmentController.createInvestment);

// Get investments by token issuer (legacy)
router.get('/issuer/:ownerAddress', investmentController.getInvestmentsByIssuer);

// Get investments by investor (legacy)
router.get('/investor/:investorAddress', investmentController.getInvestmentsByInvestor);

// Update investment status (legacy)
router.put('/:investmentId/status', investmentController.updateInvestmentStatus);

// Get all pending investments (legacy)
router.get('/pending', investmentController.getPendingInvestments);

module.exports = router; 