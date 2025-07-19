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
const complianceRoutes = require('../../routes/complianceRoutes');
app.use('/api/compliance', complianceRoutes);

describe('Compliance API Integration Tests', function () {
  let deployer, user1, user2, user3;
  let modularCompliance, complianceModules;
  let deployedModules = {};
  
  before(async function () {
    // Get test accounts
    [deployer, user1, user2, user3] = await ethers.getSigners();
    
    // Setup compliance infrastructure for testing
    console.log('Setting up Compliance API integration tests...');
    
    // Deploy modular compliance for testing
    modularCompliance = await ethers.deployContract(
      'ModularCompliance',
      deployer
    );
    
    complianceModules = {
      MaxBalanceModule: await ethers.deployContract('MaxBalanceModule', deployer),
      SupplyLimitModule: await ethers.deployContract('SupplyLimitModule', deployer),
      TransferRestrictModule: await ethers.deployContract('TransferRestrictModule', deployer),
      TimeTransfersLimitsModule: await ethers.deployContract('TimeTransfersLimitsModule', deployer)
    };
  });

  describe('Rate Limiting Tests', function () {
    it('should apply compliance-specific rate limiting', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address
        });
      
      // Check compliance-specific rate limit headers
      expect(response.headers).to.have.property('ratelimit-limit');
      expect(response.headers).to.have.property('ratelimit-remaining');
    });

    it('should throttle compliance deployment requests', async function () {
      // Test compliance-specific rate limiting
      const requests = [];
      for (let i = 0; i < 55; i++) {
        requests.push(
          request(app)
            .post('/api/compliance/deploy-modules')
            .send({
              modules: ['MaxBalanceModule'],
              token: ethers.Wallet.createRandom().address
            })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // Some requests should be rate limited
      const successCount = responses.filter(r => r.status === 200).length;
      const rateLimitedCount = responses.filter(r => r.status === 429).length;
      
      expect(successCount + rateLimitedCount).to.equal(55);
      expect(rateLimitedCount).to.be.greaterThan(0);
    });

    it('should apply blockchain-specific rate limiting', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['SupplyLimitModule'],
          token: ethers.Wallet.createRandom().address,
          estimateGas: true
        });
      
      // Should have blockchain rate limit headers
      expect(response.headers).to.have.property('ratelimit-limit');
    });
  });

  describe('POST /deploy-modules - Compliance Module Deployment', function () {
    it('should deploy single compliance module successfully', async function () {
      const deploymentData = {
        modules: ['MaxBalanceModule'],
        token: ethers.Wallet.createRandom().address,
        parameters: {
          MaxBalanceModule: {
            maxBalance: ethers.parseEther('1000')
          }
        }
      };

      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send(deploymentData)
        .expect(200);
      
      expect(response.body).to.have.property('success', true);
      expect(response.body).to.have.property('deployedModules');
      expect(response.body.deployedModules).to.be.an('array');
      expect(response.body.deployedModules.length).to.equal(1);
      expect(response.body.deployedModules[0]).to.have.property('name', 'MaxBalanceModule');
      expect(response.body.deployedModules[0]).to.have.property('address');
      expect(response.body.deployedModules[0].address).to.match(/^0x[a-fA-F0-9]{40}$/);
      
      // Store for later tests
      deployedModules.MaxBalanceModule = response.body.deployedModules[0].address;
    });

    it('should deploy multiple compliance modules successfully', async function () {
      const deploymentData = {
        modules: ['SupplyLimitModule', 'TransferRestrictModule'],
        token: ethers.Wallet.createRandom().address,
        parameters: {
          SupplyLimitModule: {
            supplyLimit: ethers.parseEther('1000000')
          },
          TransferRestrictModule: {
            restrictedAddresses: [user1.address, user2.address]
          }
        }
      };

      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send(deploymentData)
        .expect(200);
      
      expect(response.body).to.have.property('success', true);
      expect(response.body.deployedModules).to.be.an('array');
      expect(response.body.deployedModules.length).to.equal(2);
      
      // Verify both modules are deployed
      const moduleNames = response.body.deployedModules.map(m => m.name);
      expect(moduleNames).to.include.members(['SupplyLimitModule', 'TransferRestrictModule']);
      
      // Store addresses
      response.body.deployedModules.forEach(module => {
        deployedModules[module.name] = module.address;
      });
    });

    it('should validate required deployment parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          // Missing modules array
          token: ethers.Wallet.createRandom().address
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('modules');
    });

    it('should handle invalid module names', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['InvalidModule', 'AnotherInvalidModule'],
          token: ethers.Wallet.createRandom().address
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('Invalid module');
    });

    it('should handle invalid token address', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: 'invalid-token-address'
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('token address');
    });

    it('should validate module-specific parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: -1 // Invalid negative balance
            }
          }
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle missing module parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['TimeTransfersLimitsModule'],
          token: ethers.Wallet.createRandom().address
          // Missing required parameters for TimeTransfersLimitsModule
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('parameters required');
    });

    it('should return gas estimation when requested', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('500')
            }
          },
          estimateGas: true
        });
      
      if (response.status === 200) {
        expect(response.body).to.have.property('gasEstimates');
        expect(response.body.gasEstimates).to.be.an('object');
        expect(response.body.gasEstimates).to.have.property('MaxBalanceModule');
      }
    });

    it('should handle complex module configurations', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['TimeTransfersLimitsModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            TimeTransfersLimitsModule: {
              transferLimits: {
                daily: ethers.parseEther('100'),
                monthly: ethers.parseEther('3000'),
                yearly: ethers.parseEther('36000')
              },
              exemptAddresses: [deployer.address]
            }
          }
        })
        .expect(200);
      
      expect(response.body).to.have.property('success', true);
      expect(response.body.deployedModules[0]).to.have.property('configuration');
    });
  });

  describe('Blockchain Integration Tests', function () {
    it('should correctly interact with compliance contracts', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000')
            }
          },
          verifyDeployment: true
        });
      
      expect(response.status).to.be.oneOf([200, 400]);
      
      if (response.status === 200) {
        // Verify blockchain state
        expect(response.body.deployedModules[0].address).to.match(/^0x[a-fA-F0-9]{40}$/);
        expect(response.body).to.have.property('verificationResults');
      }
    });

    it('should handle contract deployment failures gracefully', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000')
            }
          },
          gasLimit: 1 // Intentionally insufficient gas
        });
      
      expect(response.status).to.be.oneOf([400, 500]);
      expect(response.body).to.have.property('error');
    });

    it('should validate transaction confirmations', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['SupplyLimitModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            SupplyLimitModule: {
              supplyLimit: ethers.parseEther('500000')
            }
          },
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
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['TransferRestrictModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            TransferRestrictModule: {
              restrictedAddresses: [user1.address]
            }
          },
          gasPrice: '1' // Very low gas price
        });
      
      // Should either succeed with low gas or fail gracefully
      expect(response.status).to.be.oneOf([200, 400, 408]);
    });

    it('should validate module interaction with token contracts', async function () {
      const tokenAddress = ethers.Wallet.createRandom().address;
      
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: tokenAddress,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000')
            }
          },
          validateTokenIntegration: true
        });
      
      if (response.status === 200) {
        expect(response.body).to.have.property('integrationStatus');
        expect(response.body.integrationStatus).to.have.property('compatible');
      }
    });
  });

  describe('Error Handling and Edge Cases', function () {
    it('should handle malformed request bodies', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send('invalid-json')
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should validate input sanitization', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['<script>alert("xss")</script>'],
          token: ethers.Wallet.createRandom().address
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });

    it('should handle large parameter configurations', async function () {
      const largeConfig = {
        modules: ['TransferRestrictModule'],
        token: ethers.Wallet.createRandom().address,
        parameters: {
          TransferRestrictModule: {
            restrictedAddresses: new Array(1000).fill(0).map(() => ethers.Wallet.createRandom().address)
          }
        }
      };

      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send(largeConfig)
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('too large');
    });

    it('should handle concurrent deployment requests', async function () {
      const tokenAddress = ethers.Wallet.createRandom().address;
      
      const requests = [
        request(app)
          .post('/api/compliance/deploy-modules')
          .send({
            modules: ['MaxBalanceModule'],
            token: tokenAddress,
            parameters: {
              MaxBalanceModule: { maxBalance: ethers.parseEther('1000') }
            }
          }),
        request(app)
          .post('/api/compliance/deploy-modules')
          .send({
            modules: ['SupplyLimitModule'],
            token: tokenAddress,
            parameters: {
              SupplyLimitModule: { supplyLimit: ethers.parseEther('1000000') }
            }
          })
      ];
      
      const responses = await Promise.all(requests);
      
      // Both should complete successfully
      responses.forEach(response => {
        expect(response.status).to.be.oneOf([200, 429]); // 429 for rate limiting
      });
    });

    it('should handle empty module arrays', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: [],
          token: ethers.Wallet.createRandom().address
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
      expect(response.body.error).to.include('at least one module');
    });

    it('should handle null parameters gracefully', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: null
        })
        .expect(400);
      
      expect(response.body).to.have.property('error');
    });
  });

  describe('Module-Specific Validation Tests', function () {
    it('should validate MaxBalanceModule parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000'),
              exemptAddresses: [deployer.address, user1.address]
            }
          }
        })
        .expect(200);
      
      expect(response.body.deployedModules[0]).to.have.property('moduleType', 'MaxBalanceModule');
    });

    it('should validate SupplyLimitModule parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['SupplyLimitModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            SupplyLimitModule: {
              supplyLimit: ethers.parseEther('5000000'),
              canModifySupplyLimit: true
            }
          }
        })
        .expect(200);
      
      expect(response.body.deployedModules[0]).to.have.property('moduleType', 'SupplyLimitModule');
    });

    it('should validate TransferRestrictModule parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['TransferRestrictModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            TransferRestrictModule: {
              restrictedAddresses: [user1.address, user2.address],
              restrictionType: 'blacklist',
              bypassAddresses: [deployer.address]
            }
          }
        })
        .expect(200);
      
      expect(response.body.deployedModules[0]).to.have.property('moduleType', 'TransferRestrictModule');
    });

    it('should validate TimeTransfersLimitsModule parameters', async function () {
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['TimeTransfersLimitsModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            TimeTransfersLimitsModule: {
              transferLimits: {
                daily: ethers.parseEther('100'),
                monthly: ethers.parseEther('3000'),
                yearly: ethers.parseEther('36000')
              },
              exemptAddresses: [deployer.address],
              enableTimeRestrictions: true
            }
          }
        })
        .expect(200);
      
      expect(response.body.deployedModules[0]).to.have.property('moduleType', 'TimeTransfersLimitsModule');
    });
  });

  describe('Performance and Load Tests', function () {
    it('should handle multiple concurrent deployments', async function () {
      this.timeout(30000);
      
      const requests = [];
      for (let i = 0; i < 5; i++) {
        requests.push(
          request(app)
            .post('/api/compliance/deploy-modules')
            .send({
              modules: ['MaxBalanceModule'],
              token: ethers.Wallet.createRandom().address,
              parameters: {
                MaxBalanceModule: {
                  maxBalance: ethers.parseEther(`${1000 + i}`)
                }
              }
            })
        );
      }
      
      const responses = await Promise.all(requests);
      
      // Track successful deployments
      const successCount = responses.filter(r => r.status === 200).length;
      expect(successCount).to.be.greaterThan(0);
    });

    it('should maintain response time under load', async function () {
      this.timeout(15000);
      
      const startTime = Date.now();
      
      await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: ['MaxBalanceModule'],
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000')
            }
          }
        });
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;
      
      // Response should be under 10 seconds
      expect(responseTime).to.be.lessThan(10000);
    });

    it('should handle batch module deployments efficiently', async function () {
      this.timeout(25000);
      
      const allModules = ['MaxBalanceModule', 'SupplyLimitModule', 'TransferRestrictModule', 'TimeTransfersLimitsModule'];
      
      const response = await request(app)
        .post('/api/compliance/deploy-modules')
        .send({
          modules: allModules,
          token: ethers.Wallet.createRandom().address,
          parameters: {
            MaxBalanceModule: {
              maxBalance: ethers.parseEther('1000')
            },
            SupplyLimitModule: {
              supplyLimit: ethers.parseEther('1000000')
            },
            TransferRestrictModule: {
              restrictedAddresses: [user1.address]
            },
            TimeTransfersLimitsModule: {
              transferLimits: {
                daily: ethers.parseEther('100'),
                monthly: ethers.parseEther('3000'),
                yearly: ethers.parseEther('36000')
              }
            }
          }
        });
      
      if (response.status === 200) {
        expect(response.body.deployedModules.length).to.equal(4);
        expect(response.body).to.have.property('batchDeploymentTime');
      }
    });
  });
}); 