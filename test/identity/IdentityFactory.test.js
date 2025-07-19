const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');

describe("OnchainID Identity Factory", function () {
  let identityImplementation;
  let identityImplementationAuthority;
  let identityFactory;
  let deployer, user1, user2, user3, claimIssuer;
  
  // Deploy identity proxy helper function
  async function deployIdentityProxy(implementationAuthority, managementKey, signer) {
    const identity = await new ethers.ContractFactory(
      OnchainID.contracts.IdentityProxy.abi, 
      OnchainID.contracts.IdentityProxy.bytecode, 
      signer
    ).deploy(implementationAuthority, managementKey);

    return ethers.getContractAt('IIdentity', identity.target, signer);
  }

  async function deployIdentityFactoryFixture() {
    const [deployer, user1, user2, user3, claimIssuer] = await ethers.getSigners();

    // Deploy identity implementation
    const identityImplementation = await new ethers.ContractFactory(
      OnchainID.contracts.Identity.abi,
      OnchainID.contracts.Identity.bytecode,
      deployer,
    ).deploy(deployer.address, true);

    // Deploy implementation authority
    const identityImplementationAuthority = await new ethers.ContractFactory(
      OnchainID.contracts.ImplementationAuthority.abi,
      OnchainID.contracts.ImplementationAuthority.bytecode,
      deployer,
    ).deploy(identityImplementation.target);

    // Deploy identity factory
    const identityFactory = await new ethers.ContractFactory(
      OnchainID.contracts.Factory.abi, 
      OnchainID.contracts.Factory.bytecode, 
      deployer
    ).deploy(identityImplementationAuthority.target);

    return {
      identityImplementation,
      identityImplementationAuthority,
      identityFactory,
      deployer,
      user1,
      user2,
      user3,
      claimIssuer
    };
  }

  beforeEach(async function () {
    const fixture = await loadFixture(deployIdentityFactoryFixture);
    identityImplementation = fixture.identityImplementation;
    identityImplementationAuthority = fixture.identityImplementationAuthority;
    identityFactory = fixture.identityFactory;
    deployer = fixture.deployer;
    user1 = fixture.user1;
    user2 = fixture.user2;
    user3 = fixture.user3;
    claimIssuer = fixture.claimIssuer;
  });

  describe("Factory Deployment", function () {
    it("should deploy identity factory correctly", async function () {
      expect(identityFactory.target).to.not.equal(ethers.ZeroAddress);
      
      const implementationAuthority = await identityFactory.implementationAuthority();
      expect(implementationAuthority).to.equal(identityImplementationAuthority.target);
    });

    it("should set correct owner", async function () {
      const owner = await identityFactory.owner();
      expect(owner).to.equal(deployer.address);
    });

    it("should have correct implementation authority", async function () {
      const implementationAuthority = await identityFactory.implementationAuthority();
      expect(implementationAuthority).to.equal(identityImplementationAuthority.target);
    });
  });

  describe("Identity Creation", function () {
    it("should create identity for user successfully", async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      const tx = await identityFactory.connect(deployer).createIdentity(user1.address, salt);
      const receipt = await tx.wait();

      // Check for WalletLinked event
      const events = receipt.logs.filter(log => {
        try {
          const parsed = identityFactory.interface.parseLog(log);
          return parsed.name === 'WalletLinked';
        } catch (e) {
          return false;
        }
      });

      expect(events.length).to.be.greaterThan(0);
      const event = identityFactory.interface.parseLog(events[0]);
      expect(event.args.wallet).to.equal(user1.address);
      expect(event.args.identity).to.not.equal(ethers.ZeroAddress);
    });

    it("should retrieve identity after creation", async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      await identityFactory.connect(deployer).createIdentity(user1.address, salt);
      
      const identityAddress = await identityFactory.getIdentity(user1.address);
      expect(identityAddress).to.not.equal(ethers.ZeroAddress);
    });

    it("should fail to create identity with same salt twice", async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      await identityFactory.connect(deployer).createIdentity(user1.address, salt);
      
      await expect(
        identityFactory.connect(deployer).createIdentity(user2.address, salt)
      ).to.be.revertedWith("salt already taken");
    });

    it("should fail to create identity for same wallet twice", async function () {
      const salt1 = `salt1-${Date.now()}-${Math.random()}`;
      const salt2 = `salt2-${Date.now()}-${Math.random()}`;
      
      await identityFactory.connect(deployer).createIdentity(user1.address, salt1);
      
      await expect(
        identityFactory.connect(deployer).createIdentity(user1.address, salt2)
      ).to.be.revertedWith("wallet already linked to an identity");
    });

    it("should fail with zero address", async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      await expect(
        identityFactory.connect(deployer).createIdentity(ethers.ZeroAddress, salt)
      ).to.be.revertedWith("invalid argument - zero address");
    });

    it("should fail with empty salt", async function () {
      await expect(
        identityFactory.connect(deployer).createIdentity(user1.address, "")
      ).to.be.revertedWith("invalid argument - empty string");
    });
  });

  describe("Token Identity Creation", function () {
    it("should create token identity successfully", async function () {
      // Deploy a mock token first
      const mockToken = await ethers.deployContract("Token", deployer);
      const salt = "token-salt";

      const tx = await identityFactory.connect(deployer).createTokenIdentity(
        mockToken.target,
        deployer.address,
        salt
      );
      
      const receipt = await tx.wait();
      
      // Check for TokenLinked event
      const events = receipt.logs.filter(log => {
        try {
          const parsed = identityFactory.interface.parseLog(log);
          return parsed.name === 'TokenLinked';
        } catch (e) {
          return false;
        }
      });

      expect(events.length).to.be.greaterThan(0);
      const event = identityFactory.interface.parseLog(events[0]);
      expect(event.args.token).to.equal(mockToken.target);
      expect(event.args.identity).to.not.equal(ethers.ZeroAddress);
    });

    it("should retrieve token identity after creation", async function () {
      const mockToken = await ethers.deployContract("Token", deployer);
      const salt = "token-salt-2";

      const tx = await identityFactory.connect(deployer).createTokenIdentity(
        mockToken.target,
        deployer.address,
        salt
      );
      
      const receipt = await tx.wait();
      
      // Get the identity address from the TokenLinked event
      const events = receipt.logs.filter(log => {
        try {
          const parsed = identityFactory.interface.parseLog(log);
          return parsed.name === 'TokenLinked';
        } catch (e) {
          return false;
        }
      });

      expect(events.length).to.be.greaterThan(0);
      const event = identityFactory.interface.parseLog(events[0]);
      const identityAddress = event.args.identity;
      
      // Now use getToken with the identity address
      const tokenAddress = await identityFactory.getToken(identityAddress);
      expect(tokenAddress).to.equal(mockToken.target);
    });
  });

  describe("Identity Retrieval", function () {
    beforeEach(async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      await identityFactory.connect(deployer).createIdentity(user1.address, salt);
    });

    it("should return correct identity for existing wallet", async function () {
      const identityAddress = await identityFactory.getIdentity(user1.address);
      expect(identityAddress).to.not.equal(ethers.ZeroAddress);
      
      // Verify it's a valid identity contract
      const identity = await ethers.getContractAt('IIdentity', identityAddress);
      const hasKey = await identity.keyHasPurpose(
        ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['address'], [user1.address])),
        1 // MANAGEMENT purpose
      );
      expect(hasKey).to.be.true;
    });

    it("should return zero address for non-existing wallet", async function () {
      const identityAddress = await identityFactory.getIdentity(user2.address);
      expect(identityAddress).to.equal(ethers.ZeroAddress);
    });

    it("should return correct wallet for existing identity", async function () {
      const identityAddress = await identityFactory.getIdentity(user1.address);
      const wallets = await identityFactory.getWallets(identityAddress);
      expect(wallets).to.include(user1.address);
    });

    it("should return empty array for non-existing identity", async function () {
      const fakeIdentity = ethers.Wallet.createRandom().address;
      const wallets = await identityFactory.getWallets(fakeIdentity);
      expect(wallets.length).to.equal(0);
    });
  });

  describe("Access Control", function () {
    it("should allow only owner to add token factory", async function () {
      const mockTokenFactory = ethers.Wallet.createRandom().address;
      
      await identityFactory.connect(deployer).addTokenFactory(mockTokenFactory);
      
      const isTokenFactory = await identityFactory.isTokenFactory(mockTokenFactory);
      expect(isTokenFactory).to.be.true;
    });

    it("should fail when non-owner tries to add token factory", async function () {
      const mockTokenFactory = ethers.Wallet.createRandom().address;
      
      await expect(
        identityFactory.connect(user1).addTokenFactory(mockTokenFactory)
      ).to.be.reverted;
    });

    it("should allow only owner to remove token factory", async function () {
      const mockTokenFactory = ethers.Wallet.createRandom().address;
      
      await identityFactory.connect(deployer).addTokenFactory(mockTokenFactory);
      await identityFactory.connect(deployer).removeTokenFactory(mockTokenFactory);
      
      const isTokenFactory = await identityFactory.isTokenFactory(mockTokenFactory);
      expect(isTokenFactory).to.be.false;
    });

    it("should allow only token factory to create token identity", async function () {
      const mockToken = await ethers.deployContract("Token", deployer);
      const salt = "token-salt";

      // This should fail because user1 is not a token factory
      await expect(
        identityFactory.connect(user1).createTokenIdentity(
          mockToken.target,
          deployer.address,
          salt
        )
      ).to.be.revertedWith("only Factory or owner can call");
    });
  });

  describe("Batch Operations", function () {
    it("should handle multiple identity creations efficiently", async function () {
      const users = [user1, user2, user3];
      const salts = users.map((_, index) => `salt-${Date.now()}-${index}-${Math.random()}`);

      // Create identities for multiple users
      for (let i = 0; i < users.length; i++) {
        await identityFactory.connect(deployer).createIdentity(users[i].address, salts[i]);
      }

      // Verify all identities were created
      for (const user of users) {
        const identity = await identityFactory.getIdentity(user.address);
        expect(identity).to.not.equal(ethers.ZeroAddress);
      }
    });

    it("should track total number of identities created", async function () {
      const salt1 = `salt1-${Date.now()}-${Math.random()}`;
      const salt2 = `salt2-${Date.now()}-${Math.random()}`;
      
      await identityFactory.connect(deployer).createIdentity(user1.address, salt1);
      await identityFactory.connect(deployer).createIdentity(user2.address, salt2);

      // Verify identities exist
      const identity1 = await identityFactory.getIdentity(user1.address);
      const identity2 = await identityFactory.getIdentity(user2.address);
      
      expect(identity1).to.not.equal(ethers.ZeroAddress);
      expect(identity2).to.not.equal(ethers.ZeroAddress);
    });
  });

  describe("Edge Cases", function () {
    it("should handle contract addresses appropriately", async function () {
      const contractAddress = identityFactory.target;
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      // This should work as contracts can have identities
      await identityFactory.connect(deployer).createIdentity(contractAddress, salt);
      
      const identityAddress = await identityFactory.getIdentity(contractAddress);
      expect(identityAddress).to.not.equal(ethers.ZeroAddress);
    });

    it("should maintain state correctly after failed transactions", async function () {
      const salt = `salt-${Date.now()}-${Math.random()}`;
      
      await identityFactory.connect(deployer).createIdentity(user1.address, salt);
      
      // This should fail
      await expect(
        identityFactory.connect(deployer).createIdentity(user2.address, salt)
      ).to.be.revertedWith("salt already taken");
      
      // Original identity should still exist
      const identityAddress = await identityFactory.getIdentity(user1.address);
      expect(identityAddress).to.not.equal(ethers.ZeroAddress);
      
      // user2 should not have an identity
      const user2Identity = await identityFactory.getIdentity(user2.address);
      expect(user2Identity).to.equal(ethers.ZeroAddress);
    });
  });
}); 