const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');

describe("Identity Registry", function () {
  let identityRegistry;
  let identityRegistryStorage;
  let claimTopicsRegistry;
  let trustedIssuersRegistry;
  let identityFactory;
  let identityImplementationAuthority;
  let deployer, agent, user1, user2, user3, claimIssuer;
  let user1Identity, user2Identity, user3Identity;
  let claimIssuerContract;

  async function deployIdentityProxy(implementationAuthority, managementKey, signer) {
    const identity = await new ethers.ContractFactory(
      OnchainID.contracts.IdentityProxy.abi, 
      OnchainID.contracts.IdentityProxy.bytecode, 
      signer
    ).deploy(implementationAuthority, managementKey);

    return ethers.getContractAt('IIdentity', identity.target, signer);
  }

  async function deployIdentityRegistryFixture() {
    const [deployer, agent, user1, user2, user3, claimIssuer] = await ethers.getSigners();

    // Deploy identity infrastructure
    const identityImplementation = await new ethers.ContractFactory(
      OnchainID.contracts.Identity.abi,
      OnchainID.contracts.Identity.bytecode,
      deployer,
    ).deploy(deployer.address, true);

    const identityImplementationAuthority = await new ethers.ContractFactory(
      OnchainID.contracts.ImplementationAuthority.abi,
      OnchainID.contracts.ImplementationAuthority.bytecode,
      deployer,
    ).deploy(identityImplementation.target);

    const identityFactory = await new ethers.ContractFactory(
      OnchainID.contracts.Factory.abi, 
      OnchainID.contracts.Factory.bytecode, 
      deployer
    ).deploy(identityImplementationAuthority.target);

    // Deploy TREX implementation contracts
    const claimTopicsRegistryImplementation = await ethers.deployContract('ClaimTopicsRegistry', deployer);
    const trustedIssuersRegistryImplementation = await ethers.deployContract('TrustedIssuersRegistry', deployer);
    const identityRegistryStorageImplementation = await ethers.deployContract('IdentityRegistryStorage', deployer);
    const identityRegistryImplementation = await ethers.deployContract('IdentityRegistry', deployer);
    const modularComplianceImplementation = await ethers.deployContract('ModularCompliance', deployer);
    const tokenImplementation = await ethers.deployContract('Token', deployer);

    // Deploy TREX implementation authority
    const trexImplementationAuthority = await ethers.deployContract(
      'TREXImplementationAuthority',
      [true, ethers.ZeroAddress, ethers.ZeroAddress],
      deployer,
    );

    const versionStruct = {
      major: 4,
      minor: 0,
      patch: 0,
    };
    const contractsStruct = {
      tokenImplementation: tokenImplementation.target,
      ctrImplementation: claimTopicsRegistryImplementation.target,
      irImplementation: identityRegistryImplementation.target,
      irsImplementation: identityRegistryStorageImplementation.target,
      tirImplementation: trustedIssuersRegistryImplementation.target,
      mcImplementation: modularComplianceImplementation.target,
    };

    await trexImplementationAuthority.connect(deployer).addAndUseTREXVersion(versionStruct, contractsStruct);

    // Deploy proxy contracts
    const claimTopicsRegistry = await ethers
      .deployContract('ClaimTopicsRegistryProxy', [trexImplementationAuthority.target], deployer)
      .then(async (proxy) => ethers.getContractAt('ClaimTopicsRegistry', proxy.target));

    const trustedIssuersRegistry = await ethers
      .deployContract('TrustedIssuersRegistryProxy', [trexImplementationAuthority.target], deployer)
      .then(async (proxy) => ethers.getContractAt('TrustedIssuersRegistry', proxy.target));

    const identityRegistryStorage = await ethers
      .deployContract('IdentityRegistryStorageProxy', [trexImplementationAuthority.target], deployer)
      .then(async (proxy) => ethers.getContractAt('IdentityRegistryStorage', proxy.target));

    const identityRegistry = await ethers
      .deployContract(
        'IdentityRegistryProxy',
        [trexImplementationAuthority.target, trustedIssuersRegistry.target, claimTopicsRegistry.target, identityRegistryStorage.target],
        deployer,
      )
      .then(async (proxy) => ethers.getContractAt('IdentityRegistry', proxy.target));

    // Bind identity registry to storage
    await identityRegistryStorage.connect(deployer).bindIdentityRegistry(identityRegistry.target);

    // Add agent to identity registry
    await identityRegistry.connect(deployer).addAgent(agent.address);

    // Create identities for users
    const user1Identity = await deployIdentityProxy(identityImplementationAuthority.target, user1.address, deployer);
    const user2Identity = await deployIdentityProxy(identityImplementationAuthority.target, user2.address, deployer);
    const user3Identity = await deployIdentityProxy(identityImplementationAuthority.target, user3.address, deployer);

    // Deploy claim issuer
    const claimIssuerContract = await new ethers.ContractFactory(
      OnchainID.contracts.ClaimIssuer.abi,
      OnchainID.contracts.ClaimIssuer.bytecode,
      claimIssuer
    ).deploy(claimIssuer.address);

    const claimIssuerSigningKey = ethers.Wallet.createRandom();
    await claimIssuerContract
      .connect(claimIssuer)
      .addKey(
        ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['address'], [claimIssuerSigningKey.address])), 
        3, 
        1
      );

    // Setup claim topics
    const claimTopics = [ethers.id('CLAIM_TOPIC')];
    await claimTopicsRegistry.connect(deployer).addClaimTopic(claimTopics[0]);
    await trustedIssuersRegistry.connect(deployer).addTrustedIssuer(claimIssuerContract.target, claimTopics);

    return {
      identityRegistry,
      identityRegistryStorage,
      claimTopicsRegistry,
      trustedIssuersRegistry,
      identityFactory,
      identityImplementationAuthority,
      deployer,
      agent,
      user1,
      user2,
      user3,
      claimIssuer,
      user1Identity,
      user2Identity,
      user3Identity,
      claimIssuerContract,
      claimTopics,
      claimIssuerSigningKey
    };
  }

  beforeEach(async function () {
    const fixture = await loadFixture(deployIdentityRegistryFixture);
    identityRegistry = fixture.identityRegistry;
    identityRegistryStorage = fixture.identityRegistryStorage;
    claimTopicsRegistry = fixture.claimTopicsRegistry;
    trustedIssuersRegistry = fixture.trustedIssuersRegistry;
    identityFactory = fixture.identityFactory;
    identityImplementationAuthority = fixture.identityImplementationAuthority;
    deployer = fixture.deployer;
    agent = fixture.agent;
    user1 = fixture.user1;
    user2 = fixture.user2;
    user3 = fixture.user3;
    claimIssuer = fixture.claimIssuer;
    user1Identity = fixture.user1Identity;
    user2Identity = fixture.user2Identity;
    user3Identity = fixture.user3Identity;
    claimIssuerContract = fixture.claimIssuerContract;
    this.claimTopics = fixture.claimTopics;
    this.claimIssuerSigningKey = fixture.claimIssuerSigningKey;
  });

  describe("Registry Deployment", function () {
    it("should deploy identity registry correctly", async function () {
      expect(identityRegistry.target).to.not.equal(ethers.ZeroAddress);
      
      const ctr = await identityRegistry.topicsRegistry();
      const tir = await identityRegistry.issuersRegistry();
      const irs = await identityRegistry.identityStorage();
      
      expect(ctr).to.equal(claimTopicsRegistry.target);
      expect(tir).to.equal(trustedIssuersRegistry.target);
      expect(irs).to.equal(identityRegistryStorage.target);
    });

    it("should set correct owner", async function () {
      const owner = await identityRegistry.owner();
      expect(owner).to.equal(deployer.address);
    });

    it("should have agent properly configured", async function () {
      const isAgent = await identityRegistry.isAgent(agent.address);
      expect(isAgent).to.be.true;
    });
  });

  describe("Identity Registration", function () {
    it("should register identity successfully", async function () {
      const tx = await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840); // US country code

      await expect(tx)
        .to.emit(identityRegistry, 'IdentityRegistered')
        .withArgs(user1.address, user1Identity.target);

      const storedIdentity = await identityRegistry.identity(user1.address);
      expect(storedIdentity).to.equal(user1Identity.target);

      const country = await identityRegistry.investorCountry(user1.address);
      expect(country).to.equal(840);
    });

    it("should batch register identities successfully", async function () {
      const addresses = [user1.address, user2.address];
      const identities = [user1Identity.target, user2Identity.target];
      const countries = [840, 826]; // US, UK

      await identityRegistry
        .connect(agent)
        .batchRegisterIdentity(addresses, identities, countries);

      for (let i = 0; i < addresses.length; i++) {
        const storedIdentity = await identityRegistry.identity(addresses[i]);
        expect(storedIdentity).to.equal(identities[i]);
        
        const country = await identityRegistry.investorCountry(addresses[i]);
        expect(country).to.equal(countries[i]);
      }
    });

    it("should fail when non-agent tries to register", async function () {
      await expect(
        identityRegistry
          .connect(user1)
          .registerIdentity(user1.address, user1Identity.target, 840)
      ).to.be.revertedWith("AgentRole: caller does not have the Agent role");
    });

    it("should fail with zero addresses", async function () {
      await expect(
        identityRegistry
          .connect(agent)
          .registerIdentity(ethers.ZeroAddress, user1Identity.target, 840)
      ).to.be.revertedWith("invalid argument - zero address");

      await expect(
        identityRegistry
          .connect(agent)
          .registerIdentity(user1.address, ethers.ZeroAddress, 840)
      ).to.be.revertedWith("invalid argument - zero address");
    });

    it("should fail when identity already registered", async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);

      await expect(
        identityRegistry
          .connect(agent)
          .registerIdentity(user1.address, user2Identity.target, 826)
      ).to.be.revertedWith("address stored already");
    });
  });

  describe("Identity Updates", function () {
    beforeEach(async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);
    });

    it("should update identity successfully", async function () {
      const tx = await identityRegistry
        .connect(agent)
        .updateIdentity(user1.address, user2Identity.target);

      await expect(tx)
        .to.emit(identityRegistry, 'IdentityUpdated')
        .withArgs(user1Identity.target, user2Identity.target);

      const updatedIdentity = await identityRegistry.identity(user1.address);
      expect(updatedIdentity).to.equal(user2Identity.target);
    });

    it("should update country successfully", async function () {
      const tx = await identityRegistry
        .connect(agent)
        .updateCountry(user1.address, 826); // UK

      await expect(tx)
        .to.emit(identityRegistry, 'CountryUpdated')
        .withArgs(user1.address, 826);

      const updatedCountry = await identityRegistry.investorCountry(user1.address);
      expect(updatedCountry).to.equal(826);
    });

    it("should fail when non-agent tries to update", async function () {
      await expect(
        identityRegistry
          .connect(user1)
          .updateIdentity(user1.address, user2Identity.target)
      ).to.be.revertedWith("AgentRole: caller does not have the Agent role");

      await expect(
        identityRegistry
          .connect(user1)
          .updateCountry(user1.address, 826)
      ).to.be.revertedWith("AgentRole: caller does not have the Agent role");
    });
  });

  describe("Identity Deletion", function () {
    beforeEach(async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);
    });

    it("should delete identity successfully", async function () {
      const tx = await identityRegistry
        .connect(agent)
        .deleteIdentity(user1.address);

      await expect(tx)
        .to.emit(identityRegistry, 'IdentityRemoved')
        .withArgs(user1.address, user1Identity.target);

      const deletedIdentity = await identityRegistry.identity(user1.address);
      expect(deletedIdentity).to.equal(ethers.ZeroAddress);

      const contains = await identityRegistry.contains(user1.address);
      expect(contains).to.be.false;
    });

    it("should fail when non-agent tries to delete", async function () {
      await expect(
        identityRegistry
          .connect(user1)
          .deleteIdentity(user1.address)
      ).to.be.revertedWith("AgentRole: caller does not have the Agent role");
    });
  });

  describe("Identity Verification", function () {
    beforeEach(async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);
    });

    it("should return false for unverified identity (no claims)", async function () {
      const isVerified = await identityRegistry.isVerified(user1.address);
      expect(isVerified).to.be.false;
    });

    it("should return true for verified identity with valid claims", async function () {
      // Add claim to user1's identity
      const claimForUser1 = {
        data: ethers.hexlify(ethers.toUtf8Bytes('Valid claim data')),
        issuer: claimIssuerContract.target,
        topic: this.claimTopics[0],
        scheme: 1,
        identity: user1Identity.target,
        signature: '',
      };

      claimForUser1.signature = await this.claimIssuerSigningKey.signMessage(
        ethers.getBytes(
          ethers.keccak256(
            ethers.AbiCoder.defaultAbiCoder().encode(
              ['address', 'uint256', 'bytes'], 
              [claimForUser1.identity, claimForUser1.topic, claimForUser1.data]
            ),
          ),
        ),
      );

      await user1Identity
        .connect(user1)
        .addClaim(
          claimForUser1.topic, 
          claimForUser1.scheme, 
          claimForUser1.issuer, 
          claimForUser1.signature, 
          claimForUser1.data, 
          ''
        );

      const isVerified = await identityRegistry.isVerified(user1.address);
      expect(isVerified).to.be.true;
    });

    it("should return false for non-registered identity", async function () {
      const isVerified = await identityRegistry.isVerified(user2.address);
      expect(isVerified).to.be.false;
    });

    it("should return true when no claim topics are required", async function () {
      // Remove all claim topics
      await claimTopicsRegistry.connect(deployer).removeClaimTopic(this.claimTopics[0]);
      
      const isVerified = await identityRegistry.isVerified(user1.address);
      expect(isVerified).to.be.true;
    });

    it("should return false for identity with invalid claims", async function () {
      // Add claim with wrong signature
      const invalidClaim = {
        data: ethers.hexlify(ethers.toUtf8Bytes('Invalid claim data')),
        issuer: claimIssuerContract.target,
        topic: this.claimTopics[0],
        scheme: 1,
        identity: user1Identity.target,
        signature: '0x' + '0'.repeat(130), // Invalid signature
      };

      await expect(
        user1Identity
          .connect(user1)
          .addClaim(
            invalidClaim.topic, 
            invalidClaim.scheme, 
            invalidClaim.issuer, 
            invalidClaim.signature, 
            invalidClaim.data, 
            ''
          )
      ).to.be.reverted;
    });
  });

  describe("Registry Configuration", function () {
    it("should update claim topics registry", async function () {
      const newCTR = await ethers.deployContract('ClaimTopicsRegistry', deployer);
      
      const tx = await identityRegistry
        .connect(deployer)
        .setClaimTopicsRegistry(newCTR.target);

      await expect(tx)
        .to.emit(identityRegistry, 'ClaimTopicsRegistrySet')
        .withArgs(newCTR.target);

      const updatedCTR = await identityRegistry.topicsRegistry();
      expect(updatedCTR).to.equal(newCTR.target);
    });

    it("should update trusted issuers registry", async function () {
      const newTIR = await ethers.deployContract('TrustedIssuersRegistry', deployer);
      
      const tx = await identityRegistry
        .connect(deployer)
        .setTrustedIssuersRegistry(newTIR.target);

      await expect(tx)
        .to.emit(identityRegistry, 'TrustedIssuersRegistrySet')
        .withArgs(newTIR.target);

      const updatedTIR = await identityRegistry.issuersRegistry();
      expect(updatedTIR).to.equal(newTIR.target);
    });

    it("should update identity registry storage", async function () {
      const newIRS = await ethers.deployContract('IdentityRegistryStorage', deployer);
      
      const tx = await identityRegistry
        .connect(deployer)
        .setIdentityRegistryStorage(newIRS.target);

      await expect(tx)
        .to.emit(identityRegistry, 'IdentityStorageSet')
        .withArgs(newIRS.target);

      const updatedIRS = await identityRegistry.identityStorage();
      expect(updatedIRS).to.equal(newIRS.target);
    });

    it("should fail when non-owner tries to update configuration", async function () {
      const newCTR = await ethers.deployContract('ClaimTopicsRegistry', deployer);
      
      await expect(
        identityRegistry
          .connect(user1)
          .setClaimTopicsRegistry(newCTR.target)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("Contains Check", function () {
    it("should return true for registered identity", async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);

      const contains = await identityRegistry.contains(user1.address);
      expect(contains).to.be.true;
    });

    it("should return false for non-registered identity", async function () {
      const contains = await identityRegistry.contains(user1.address);
      expect(contains).to.be.false;
    });

    it("should return false after identity deletion", async function () {
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);

      await identityRegistry
        .connect(agent)
        .deleteIdentity(user1.address);

      const contains = await identityRegistry.contains(user1.address);
      expect(contains).to.be.false;
    });
  });

  describe("Batch Operations Performance", function () {
    it("should handle large batch registrations efficiently", async function () {
      const batchSize = 10;
      const addresses = [];
      const identities = [];
      const countries = [];

      // Create test data
      for (let i = 0; i < batchSize; i++) {
        const wallet = ethers.Wallet.createRandom();
        const identity = await deployIdentityProxy(
          identityImplementationAuthority.target, 
          wallet.address, 
          deployer
        );
        
        addresses.push(wallet.address);
        identities.push(identity.target);
        countries.push(840 + i); // Different country codes
      }

      const tx = await identityRegistry
        .connect(agent)
        .batchRegisterIdentity(addresses, identities, countries);
      
      const receipt = await tx.wait();
      console.log("Gas Used for batch registration:", receipt.gasUsed.toString());

      // Verify all registrations
      for (let i = 0; i < batchSize; i++) {
        const storedIdentity = await identityRegistry.identity(addresses[i]);
        expect(storedIdentity).to.equal(identities[i]);
      }
    });

    it("should maintain consistency during concurrent operations", async function () {
      // Register user1
      await identityRegistry
        .connect(agent)
        .registerIdentity(user1.address, user1Identity.target, 840);

      // Perform concurrent operations
      const promises = [
        identityRegistry.connect(agent).updateCountry(user1.address, 826),
        identityRegistry.connect(agent).registerIdentity(user2.address, user2Identity.target, 124),
        identityRegistry.contains(user1.address),
        identityRegistry.isVerified(user1.address)
      ];

      const results = await Promise.all(promises);
      
      // Verify final state
      const user1Country = await identityRegistry.investorCountry(user1.address);
      const user2StoredIdentity = await identityRegistry.identity(user2.address);
      
      expect(user1Country).to.equal(826);
      expect(user2StoredIdentity).to.equal(user2Identity.target);
    });
  });
}); 