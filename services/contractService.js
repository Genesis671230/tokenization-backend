// src/services/contractService.js
const { ethers } = require('ethers');
const contractRegistry = require('../config/contractRegistry');

class ContractService {
  constructor(provider, networkId) {
    this.provider = provider;
    this.networkId = networkId;
    this.contracts = this.initializeContracts();
  }

  initializeContracts() {
    const networkConfig = contractRegistry.networks[this.networkId];
    return {
      gateway: new ethers.Contract(
        networkConfig.contracts.Gateway.address,
        networkConfig.contracts.Gateway.abi,
        this.provider
      ),
      trexFactory: new ethers.Contract(
        networkConfig.contracts.TREXFactory.address,
        networkConfig.contracts.TREXFactory.abi,
        this.provider
      ),
      // ... other contracts
    };
  }
}

module.exports = ContractService;