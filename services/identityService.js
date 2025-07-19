// src/services/identityService.js
const { prismaClient: prisma } = require('db');

class IdentityService {
  constructor(contractService) {
    this.contractService = contractService;
  }

  async createIdentity(walletAddress) {
    try {
      // Create OnchainID
      const gateway = this.contractService.contracts.gateway;
      const tx = await gateway.deployIdentityForWallet(walletAddress);
      await tx.wait();
      
      const identityAddress = await gateway.getIdentity(walletAddress);

      // Store in database
      const user = await prisma.user.create({
        data: {
          walletAddress,
          onchainId: identityAddress,
          kycStatus: 'PENDING'
        }
      });

      return user;
    } catch (error) {
      throw new Error(`Failed to create identity: ${error.message}`);
    }
  }

  async verifyKYC(walletAddress) {
    try {
      const user = await prisma.user.findUnique({
        where: { walletAddress }
      });

      if (!user) {
        throw new Error('User not found');
      }

      const claimIssuer = this.contractService.contracts.claimIssuer;
      const hasValidClaim = await claimIssuer.hasValidClaim(user.onchainId);

      if (hasValidClaim) {
        await prisma.user.update({
          where: { walletAddress },
          data: { kycStatus: 'VERIFIED' }
        });
      }

      return hasValidClaim;
    } catch (error) {
      throw new Error(`KYC verification failed: ${error.message}`);
    }
  }
}

module.exports = IdentityService;