const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/services/services');
const auth = require('../middelwares/auth');

// Service routes
router.get('/', serviceController.getServices);
router.get('/:serviceId', serviceController.getService);

// Entry routes
router.get('/entries', serviceController.getServiceEntries);
router.get('/:serviceId/entries', serviceController.getServiceEntries);
router.get('/:customerId/userEntries', serviceController.getUserEntries);
router.post('/:serviceId/entries', serviceController.createServiceEntry);
router.get('/entries/stats', serviceController.getEntryStats);
router.get('/stats/:customerId', serviceController.getUserTotalEntries);

router.get('/stats', serviceController.getEntryStats);

// Analytics routes
router.get('/analytics/weekly', serviceController.getWeeklyReport);
router.get('/analytics/monthly', serviceController.getMonthlyReport);
// router.get('/analytics/top-services', serviceController.getTopServices);
router.get('/analytics/most-used', serviceController.getMostUsedService);

// Filtering and sorting
router.get('/entries/search', serviceController.searchEntries);
// router.get('/entries/date-range', serviceController.getDateRangeEntries);

// Service distribution and trends
// router.get('/analytics/service-distribution', serviceController.getServiceDistribution);
// router.get('/analytics/trends', serviceController.getTrends);

module.exports = router; 