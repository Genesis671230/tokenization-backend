const express = require('express');
const router = express.Router();
const {
  createClaimRequest,
  addIssuerKeyToIdentity,
  signClaimForRequest,
  addClaimToIdentity,
  listIssuerRequests,
} = require('../controllers/claims/claimController');
const claimIssuerController = require('../controllers/claims/issuerController');

// Create claim request
router.post('/requests', createClaimRequest);

// Add issuer key into investor identity (demo flow)
router.post('/requests/:requestId/add-issuer-key', addIssuerKeyToIdentity);

// Issuer signing
router.post('/requests/:requestId/sign', signClaimForRequest);

// Add signed claim on-chain
router.post('/requests/:requestId/add-claim', addClaimToIdentity);

// Issuer dashboard: list requests
router.get('/requests', listIssuerRequests);

// Deploy a ClaimIssuer contract for an issuer
router.post('/issuer/deploy', claimIssuerController.deploy);

// List claim issuers mapping (EOA -> ClaimIssuer contract)
router.get('/issuer/list', claimIssuerController.list);

module.exports = router; 