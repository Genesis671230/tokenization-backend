// src/services/tokenService.js
const { prismaClient: prisma } = require('db');

class TokenService {
  constructor(contractService) {
    this.contractService = contractService;
  }

  async createToken(tokenDetails, claimDetails, ownerWalletAddress) {
    try {
      // Validate required parameters
      if (!tokenDetails) {
        throw new Error('tokenDetails is required');
      }
      if (!claimDetails) {
        throw new Error('claimDetails is required');
      }
      if (!ownerWalletAddress) {
        throw new Error('ownerWalletAddress is required');
      }

      const user = await prisma.user.findUnique({
        where: { walletAddress: ownerWalletAddress }
      });

      if (!user || user.kycStatus !== 'VERIFIED') {
        throw new Error('User must be KYC verified to create tokens');
      }

      const trexFactory = this.contractService.contracts.trexFactory;
      const tx = await trexFactory.deployTREXSuite(
        tokenDetails.salt,
        tokenDetails,
        claimDetails
      );
      const receipt = await tx.wait();

      // Store token in database
      const token = await prisma.token.create({
        data: {
          name: tokenDetails.name,
          symbol: tokenDetails.symbol,
          address: receipt.events[0].args.token,
          decimals: tokenDetails.decimals,
          ownerId: user.id
        }
      });

      return token;
    } catch (error) {
      throw new Error(`Token creation failed: ${error.message}`);
    }
  }
}

module.exports = TokenService;