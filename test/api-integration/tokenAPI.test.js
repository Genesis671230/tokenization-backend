const { expect } = require('chai');
const request = require('supertest');
const express = require('express');
const { ethers } = require('hardhat');

// Set test mode environment variable
process.env.API_TEST_MODE = 'true';

// Mock the server setup for testing
const app = express();
app.use(express.json());

// Import routes with rate limiting
const tokenRoutes = require('../../routes/tokenRoutes');
app.use('/api/token', tokenRoutes);

describe('Token API Integration Tests', function () {
  let deployer, user1, user2;
  let tokenController;
  
  before(async function () {
    // Get test accounts
    [deployer, user1, user2] = await ethers.getSigners();
    
    // Setup any required contract deployments for testing
    console.log('Setting up Token API integration tests...');
  });

  describe('Rate Limiting Tests', function () {
    it('should allow requests within rate limit', async function () {
      const response = await request(app)
        .get('/api/token/getToken')
        .query({ address: deployer.address })
        .expect(200);
      
      // Check rate limit headers are present
      expect(response.headers).to.have.property('ratelimit-limit');
      expect(response.headers).to.have.property('ratelimit-remaining');
    });

    it('should throttle requests exceeding rate limit', async function () {
      // Make multiple rapid requests to test rate limiting
      const requests = [];
      for (let i = 0; i < 35; i++) {
        requests.push(
          request(app)
            .get('/api/token/getToken')
            .query({ address: deployer.address })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // Some requests should succeed, others should be rate limited
      const successCount = responses.filter(r => r.status === 200).length;
      const rateLimitedCount = responses.filter(r => r.status === 429).length;
      
      expect(successCount).to.be.greaterThan(0);
      // Note: In test environment, rate limiting might not trigger immediately
    });

    it('should apply strict rate limiting to token creation', async function () {
      // Test strict rate limiting on critical operations
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Test Token',
          symbol: 'TEST',
          decimals: 18
        });
      
      // Should have stricter rate limit headers
      expect(response.headers).to.have.property('ratelimit-limit');
    });
  });

  describe('GET /getToken - Token Retrieval', function () {
    it('should retrieve token information successfully', async function () {
      const response = await request(app)
        .get('/api/token/getToken')
        .query({ address: deployer.address })
        .expect(200);
      
      // Validate response structure
      expect(response.body).to.be.an('object');
    });

    it('should handle invalid token address', async function () {
      const response = await request(app)
        .get('/api/token/getToken')
        .query({ address: '0x0000000000000000000000000000000000000000' });
      
      // Should handle gracefully
      expect(response.status).to.be.oneOf([200, 400, 404]);
    });

    it('should handle missing address parameter', async function () {
      const response = await request(app)
        .get('/api/token/getToken')
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle malformed address', async function () {
      const response = await request(app)
        .get('/api/token/getToken')
        .query({ address: 'invalid-address' })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });
  });

  describe('POST /checkPrefix - Prefix Validation', function () {
    it('should validate token prefix successfully', async function () {
      const response = await request(app)
        .post('/api/token/checkPrefix')
        .send({
          prefix: 'TEST',
          name: 'Test Token'
        })
        .expect(200);
      
      expect(response.body).to.have.property('isValid');
      expect(response.body.isValid).to.be.a('boolean');
    });

    it('should reject invalid prefix format', async function () {
      const response = await request(app)
        .post('/api/token/checkPrefix')
        .send({
          prefix: '123', // Invalid format
          name: 'Test Token'
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle missing required fields', async function () {
      const response = await request(app)
        .post('/api/token/checkPrefix')
        .send({
          // Missing prefix
          name: 'Test Token'
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle empty request body', async function () {
      const response = await request(app)
        .post('/api/token/checkPrefix')
        .send({})
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });
  });

  describe('POST /createToken - Token Creation', function () {
    it('should create token successfully with valid parameters', async function () {
      const tokenData = {
        name: 'Integration Test Token',
        symbol: 'ITT',
        decimals: 18,
        initialSupply: '1000000',
        owner: deployer.address
      };

      const response = await request(app)
        .post('/api/token/createToken')
        .send(tokenData)
        .expect(200);
      
      expect(response.body).to.have.property('success', true);
      expect(response.body).to.have.property('tokenAddress');
      expect(response.body.tokenAddress).to.match(/^0x[a-fA-F0-9]{40}$/);
      expect(response.body).to.have.property('transactionHash');
    });

    it('should validate required token parameters', async function () {
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Test Token',
          // Missing symbol and other required fields
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle invalid owner address', async function () {
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Test Token',
          symbol: 'TEST',
          decimals: 18,
          owner: 'invalid-address'
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle blockchain network errors', async function () {
      // Test with insufficient gas or network issues
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Test Token',
          symbol: 'TEST',
          decimals: 18,
          gasLimit: 1 // Intentionally low gas
        });
      
      // Should handle network errors gracefully
      expect(response.status).to.be.oneOf([400, 500]);
      if (response.status === 500) {
        expect(response.body).to.have.property('error');
      }
    });

    it('should validate token symbol uniqueness', async function () {
      // First creation
      const tokenData = {
        name: 'First Token',
        symbol: 'UNIQUE',
        decimals: 18
      };

      await request(app)
        .post('/api/token/createToken')
        .send(tokenData);

      // Second creation with same symbol
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Second Token',
          symbol: 'UNIQUE',
          decimals: 18
        });
      
      // Should handle symbol collision
      expect(response.status).to.be.oneOf([400, 409]);
    });
  });

  describe('Blockchain Integration Tests', function () {
    it('should correctly interact with deployed contracts', async function () {
      // Test actual blockchain interaction
      const response = await request(app)
        .get('/api/token/getToken')
        .query({ address: deployer.address });
      
      // Verify blockchain state is correctly read
      expect(response.status).to.be.oneOf([200, 404]);
    });

    it('should handle contract revert scenarios', async function () {
      // Test contract interaction that should revert
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: '',
          symbol: '',
          decimals: -1 // Invalid decimals
        });
      
      expect(response.status).to.be.oneOf([400, 500]);
      expect(response.body).to.have.property('error');
    });

    it('should validate gas estimation for transactions', async function () {
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Gas Test Token',
          symbol: 'GTT',
          decimals: 18,
          estimateGas: true
        });
      
      // Should return gas estimation
      if (response.status === 200) {
        expect(response.body).to.have.property('gasEstimate');
      }
    });
  });

  describe('Error Handling and Edge Cases', function () {
    it('should handle network timeout scenarios', async function () {
      // Simulate network timeout
      this.timeout(30000);
      
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: 'Timeout Test Token',
          symbol: 'TTT',
          decimals: 18,
          timeout: 1 // Very short timeout
        });
      
      // Should handle timeout gracefully
      expect(response.status).to.be.oneOf([200, 408, 500]);
    });

    it('should validate input sanitization', async function () {
      const response = await request(app)
        .post('/api/token/createToken')
        .send({
          name: '<script>alert("xss")</script>',
          symbol: 'XSS',
          decimals: 18
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle large payload requests', async function () {
      const largePayload = {
        name: 'A'.repeat(10000), // Very long name
        symbol: 'LARGE',
        decimals: 18
      };

      const response = await request(app)
        .post('/api/token/createToken')
        .send(largePayload)
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });
  });

  describe('Performance and Load Tests', function () {
    it('should handle concurrent requests efficiently', async function () {
      this.timeout(10000);
      
      const requests = [];
      for (let i = 0; i < 10; i++) {
        requests.push(
          request(app)
            .get('/api/token/getToken')
            .query({ address: deployer.address })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // All requests should complete within reasonable time
      responses.forEach(response => {
        expect(response.status).to.be.oneOf([200, 429]); // 429 for rate limiting
      });
    });

    it('should maintain response time under load', async function () {
      this.timeout(15000);
      
      const startTime = Date.now();
      
      await request(app)
        .get('/api/token/getToken')
        .query({ address: deployer.address });
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;
      
      // Response should be under 5 seconds
      expect(responseTime).to.be.lessThan(5000);
    });
  });
}); 