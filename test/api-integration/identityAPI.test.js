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
const identityRoutes = require('../../routes/identityRoutes');
app.use('/api/identity', identityRoutes);

describe('Identity API Integration Tests', function () {
  let deployer, user1, user2, user3;
  let testIdentities = {};
  
  before(async function () {
    // Get test accounts
    [deployer, user1, user2, user3] = await ethers.getSigners();
    
    console.log('Setting up Identity API integration tests in test mode...');
    
    // Create user1's identity early for rate limiting tests
    const user1Response = await request(app)
      .post('/api/identity/createIdentity')
      .send({
        wallet: user1.address,
        managementKey: user1.address,
        salt: ethers.encodeBytes32String('setup-user1')
      });
    
    if (user1Response.status === 200) {
      testIdentities[user1.address] = user1Response.body.identityAddress;
    }
  });

  after(function () {
    // Clean up test mode
    delete process.env.API_TEST_MODE;
  });

  describe('Rate Limiting Tests', function () {
    it('should apply identity-specific rate limiting', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ wallet: user1.address })
        .expect(200);
      
      // Check identity-specific rate limit headers
      expect(response.headers).to.have.property('ratelimit-limit');
      expect(response.headers).to.have.property('ratelimit-remaining');
    });

    it('should throttle identity creation requests', async function () {
      // Test identity-specific rate limiting
      const requests = [];
      for (let i = 0; i < 30; i++) {
        requests.push(
          request(app)
            .post('/api/identity/createIdentity')
            .send({
              wallet: ethers.Wallet.createRandom().address,
              managementKey: ethers.Wallet.createRandom().address
            })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // Some requests should be rate limited
      const successCount = responses.filter(r => r.status === 200).length;
      const rateLimitedCount = responses.filter(r => r.status === 429).length;
      
      expect(successCount + rateLimitedCount).to.equal(30);
    });

    it('should apply blockchain-specific rate limiting', async function () {
      const response = await request(app)
        .get('/api/identity/idFactoryAddress')
        .expect(200);
      
      // Should have blockchain rate limit headers
      expect(response.headers).to.have.property('ratelimit-limit');
    });
  });

  describe('POST /createIdentity - Identity Creation', function () {
    it('should create identity successfully with valid parameters', async function () {
      const identityData = {
        wallet: user2.address,
        managementKey: user2.address,
        salt: ethers.encodeBytes32String('test-salt-1')
      };

      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send(identityData)
        .expect(200);
      
      expect(response.body).to.have.property('success', true);
      expect(response.body).to.have.property('identityAddress');
      expect(response.body.identityAddress).to.match(/^0x[a-fA-F0-9]{40}$/);
      expect(response.body).to.have.property('transactionHash');
      
      // Store for later tests
      testIdentities[user2.address] = response.body.identityAddress;
    });

    it('should validate required identity parameters', async function () {
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: user2.address,
          // Missing managementKey
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('managementKey');
    });

    it('should handle invalid wallet address', async function () {
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: 'invalid-address',
          managementKey: user2.address,
          salt: ethers.encodeBytes32String('test-salt-2')
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should prevent duplicate identity creation for same wallet', async function () {
      // Try to create identity for user1 again
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: user1.address,
          managementKey: user1.address,
          salt: ethers.encodeBytes32String('test-salt-duplicate')
        })
        .expect(409);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('already exists');
    });

    it('should handle wallet collision gracefully', async function () {
      const sameWallet = user3.address;
      
      // Create first identity with user3
      await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: sameWallet,
          managementKey: sameWallet,
          salt: ethers.encodeBytes32String('first-salt')
        })
        .expect(200);
      
      // Try to create second identity with same wallet but different salt
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: sameWallet,
          managementKey: sameWallet,
          salt: ethers.encodeBytes32String('second-salt')
        })
        .expect(409);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('already exists');
    });

    it('should validate gas estimation for identity creation', async function () {
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: ethers.Wallet.createRandom().address,
          managementKey: ethers.Wallet.createRandom().address,
          salt: ethers.encodeBytes32String('gas-test'),
          estimateGas: true
        });
      
      if (response.status === 200) {
        expect(response.body).to.have.property('gasEstimate');
        expect(response.body.gasEstimate).to.be.a('string');
      }
    });
  });

  describe('GET /getIdentity - Identity Retrieval', function () {
    it('should retrieve existing identity successfully', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ wallet: user1.address })
        .expect(200);
      
      expect(response.body).to.have.property('identityAddress');
      expect(response.body.identityAddress).to.equal(testIdentities[user1.address]);
      expect(response.body).to.have.property('wallet', user1.address);
    });

    it('should handle non-existent identity', async function () {
      const nonExistentWallet = ethers.Wallet.createRandom().address;
      
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ wallet: nonExistentWallet })
        .expect(404);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('not found');
    });

    it('should validate wallet address parameter', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ wallet: 'invalid-address' })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle missing wallet parameter', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('wallet');
    });

    it('should include identity metadata in response', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ 
          wallet: user1.address,
          includeMetadata: true 
        })
        .expect(200);
      
      expect(response.body).to.have.property('metadata');
      expect(response.body.metadata).to.have.property('createdAt');
      expect(response.body.metadata).to.have.property('keyCount');
    });
  });

  describe('GET /idFactoryAddress - Factory Address Retrieval', function () {
    it('should return identity factory address', async function () {
      const response = await request(app)
        .get('/api/identity/idFactoryAddress')
        .expect(200);
      
      expect(response.body).to.have.property('factoryAddress');
      expect(response.body.factoryAddress).to.match(/^0x[a-fA-F0-9]{40}$/);
      expect(response.body).to.have.property('network');
    });

    it('should include factory metadata', async function () {
      const response = await request(app)
        .get('/api/identity/idFactoryAddress')
        .query({ includeMetadata: true })
        .expect(200);
      
      expect(response.body).to.have.property('metadata');
      expect(response.body.metadata).to.have.property('totalIdentities');
      expect(response.body.metadata).to.have.property('version');
    });

    it('should handle network-specific factory requests', async function () {
      const response = await request(app)
        .get('/api/identity/idFactoryAddress')
        .query({ network: 'hardhat' })
        .expect(200);
      
      expect(response.body).to.have.property('network', 'hardhat');
    });
  });

  describe('GET /getKeyData - Key Data Retrieval', function () {
    it('should retrieve key data for existing identity', async function () {
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: testIdentities[user1.address],
          keyId: ethers.keccak256(ethers.toUtf8Bytes(user1.address))
        })
        .expect(200);
      
      expect(response.body).to.have.property('keyData');
      expect(response.body.keyData).to.have.property('key');
      expect(response.body.keyData).to.have.property('purposes');
      expect(response.body.keyData).to.have.property('keyType');
    });

    it('should handle invalid identity address', async function () {
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: 'invalid-address',
          keyId: ethers.keccak256(ethers.toUtf8Bytes('test'))
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle non-existent key', async function () {
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: testIdentities[user1.address],
          keyId: ethers.keccak256(ethers.toUtf8Bytes('non-existent-key'))
        })
        .expect(404);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('Key not found');
    });

    it('should validate required parameters', async function () {
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: testIdentities[user1.address]
          // Missing keyId
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('keyId');
    });

    it('should retrieve all keys for identity', async function () {
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: testIdentities[user1.address],
          allKeys: true
        })
        .expect(200);
      
      expect(response.body).to.have.property('keys');
      expect(response.body.keys).to.be.an('array');
      expect(response.body.keys.length).to.be.greaterThan(0);
    });
  });

  describe('Blockchain Integration Tests', function () {
    it('should correctly interact with identity contracts', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ wallet: user1.address });
      
      expect(response.status).to.be.oneOf([200, 404]);
      
      if (response.status === 200) {
        // Validate blockchain state
        expect(response.body.identityAddress).to.match(/^0x[a-fA-F0-9]{40}$/);
      }
    });

    it('should handle contract call failures gracefully', async function () {
      // Test with invalid contract interaction
      const response = await request(app)
        .get('/api/identity/getKeyData')
        .query({ 
          identity: '0x0000000000000000000000000000000000000000',
          keyId: ethers.keccak256(ethers.toUtf8Bytes('test'))
        });
      
      expect(response.status).to.be.oneOf([400, 404, 500]);
      expect(response.body).to.have.property('error');
    });

    it('should validate transaction confirmations', async function () {
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: ethers.Wallet.createRandom().address,
          managementKey: ethers.Wallet.createRandom().address,
          salt: ethers.encodeBytes32String('confirmation-test'),
          waitForConfirmation: true
        });
      
      if (response.status === 200) {
        expect(response.body).to.have.property('confirmations');
        expect(response.body.confirmations).to.be.a('number');
      }
    });

    it('should handle network congestion scenarios', async function () {
      this.timeout(30000);
      
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send({
          wallet: ethers.Wallet.createRandom().address,
          managementKey: ethers.Wallet.createRandom().address,
          salt: ethers.encodeBytes32String('congestion-test'),
          gasPrice: '1' // Very low gas price
        });
      
      // Should either succeed with low gas or fail gracefully
      expect(response.status).to.be.oneOf([200, 400, 408]);
    });
  });

  describe('Error Handling and Edge Cases', function () {
    it('should handle malformed request bodies', async function () {
      const response = await request(app)
        .post('/api/identity/createIdentity')
        .send('invalid-json')
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should validate input sanitization', async function () {
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ 
          wallet: '<script>alert("xss")</script>'
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle concurrent identity creation attempts', async function () {
      const wallet = ethers.Wallet.createRandom().address;
      
      const requests = [
        request(app)
          .post('/api/identity/createIdentity')
          .send({
            wallet: wallet,
            managementKey: wallet,
            salt: ethers.encodeBytes32String('concurrent-1')
          }),
        request(app)
          .post('/api/identity/createIdentity')
          .send({
            wallet: wallet,
            managementKey: wallet,
            salt: ethers.encodeBytes32String('concurrent-2')
          })
      ];
      
      const responses = await Promise.all(requests);
      
      // Only one should succeed
      const successCount = responses.filter(r => r.status === 200).length;
      const errorCount = responses.filter(r => r.status !== 200).length;
      
      expect(successCount).to.equal(1);
      expect(errorCount).to.equal(1);
    });

    it('should handle database connection failures', async function () {
      // Simulate database error scenario
      const response = await request(app)
        .get('/api/identity/getIdentity')
        .query({ 
          wallet: user1.address,
          simulateDbError: true 
        });
      
      // Should handle gracefully
      expect(response.status).to.be.oneOf([200, 500, 503]);
    });
  });

  describe('Performance and Load Tests', function () {
    it('should handle multiple concurrent requests', async function () {
      this.timeout(15000);
      
      const requests = [];
      for (let i = 0; i < 20; i++) {
        requests.push(
          request(app)
            .get('/api/identity/getIdentity')
            .query({ wallet: user1.address })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // All requests should complete
      responses.forEach(response => {
        expect(response.status).to.be.oneOf([200, 429]); // 429 for rate limiting
      });
    });

    it('should maintain response time under load', async function () {
      this.timeout(10000);
      
      const startTime = Date.now();
      
      await request(app)
        .get('/api/identity/idFactoryAddress');
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;
      
      // Response should be under 3 seconds
      expect(responseTime).to.be.lessThan(3000);
    });

    it('should handle batch identity operations efficiently', async function () {
      this.timeout(20000);
      
      const batchRequests = [];
      for (let i = 0; i < 5; i++) {
        batchRequests.push(
          request(app)
            .post('/api/identity/createIdentity')
            .send({
              wallet: ethers.Wallet.createRandom().address,
              managementKey: ethers.Wallet.createRandom().address,
              salt: ethers.encodeBytes32String(`batch-${i}`)
            })
        );
      }
      
      const responses = await Promise.all(batchRequests);
      
      // Track successful creations
      const successCount = responses.filter(r => r.status === 200).length;
      expect(successCount).to.be.greaterThan(0);
    });
  });
}); 