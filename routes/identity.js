// src/routes/identity.js
const express = require('express');
const router = express.Router();
const IdentityController = require('../controllers/Controller');
const auth = require('../middleware/auth');

module.exports = (contractService) => {
  const identityController = new IdentityController(contractService);

  router.post('/create', auth, identityController.createIdentity.bind(identityController));
  router.get('/verify/:walletAddress', auth, identityController.verifyKYC.bind(identityController));

  return router;
};