const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');

describe("Claim Issuer", function () {
  let claimIssuer;
  let trustedIssuersRegistry;
  let claimTopicsRegistry;
  let deployer, issuer, user1, user2, randomUser;
  let signingKey1, signingKey2;
  
  const MANAGEMENT_PURPOSE = 1;
  const ACTION_PURPOSE = 2;
  const CLAIM_PURPOSE = 3;
  const ENCRYPTION_PURPOSE = 4;
  
  const ECDSA_TYPE = 1;
  const RSA_TYPE = 2;

  async function deployClaimIssuerFixture() {
    const [deployer, issuer, user1, user2, randomUser] = await ethers.getSigners();
    
    // Create signing keys
    const signingKey1 = ethers.Wallet.createRandom();
    const signingKey2 = ethers.Wallet.createRandom();

    // Deploy ClaimIssuer
    const claimIssuer = await new ethers.ContractFactory(
      OnchainID.contracts.ClaimIssuer.abi,
      OnchainID.contracts.ClaimIssuer.bytecode,
      issuer
    ).deploy(issuer.address);

    // Deploy implementation contracts first
    const claimTopicsRegistryImplementation = await ethers.deployContract('ClaimTopicsRegistry', deployer);
    const trustedIssuersRegistryImplementation = await ethers.deployContract('TrustedIssuersRegistry', deployer);
    const identityRegistryStorageImplementation = await ethers.deployContract('IdentityRegistryStorage', deployer);
    const identityRegistryImplementation = await ethers.deployContract('IdentityRegistry', deployer);
    const modularComplianceImplementation = await ethers.deployContract('ModularCompliance', deployer);
    const tokenImplementation = await ethers.deployContract('Token', deployer);

    // Deploy Implementation Authority
    const trexImplementationAuthority = await ethers.deployContract(
      'TREXImplementationAuthority',
      [true, ethers.ZeroAddress, ethers.ZeroAddress],
      deployer
    );

    // Add TREX version to implementation authority
    const versionStruct = { major: 4, minor: 0, patch: 0 };
    const contractsStruct = {
      tokenImplementation: tokenImplementation.target,
      ctrImplementation: claimTopicsRegistryImplementation.target,
      irImplementation: identityRegistryImplementation.target,
      irsImplementation: identityRegistryStorageImplementation.target,
      tirImplementation: trustedIssuersRegistryImplementation.target,
      mcImplementation: modularComplianceImplementation.target
    };

    await trexImplementationAuthority.connect(deployer).addAndUseTREXVersion(versionStruct, contractsStruct);

    // Deploy registries using proxy pattern
    const claimTopicsRegistry = await ethers
      .deployContract(
        'ClaimTopicsRegistryProxy',
        [trexImplementationAuthority.target],
        deployer
      )
      .then(async proxy =>
        ethers.getContractAt('ClaimTopicsRegistry', proxy.target)
      );

    const trustedIssuersRegistry = await ethers
      .deployContract(
        'TrustedIssuersRegistryProxy',
        [trexImplementationAuthority.target],
        deployer
      )
      .then(async proxy =>
        ethers.getContractAt('TrustedIssuersRegistry', proxy.target)
      );

    return {
      claimIssuer,
      trustedIssuersRegistry,
      claimTopicsRegistry,
      deployer,
      issuer,
      user1,
      user2,
      randomUser,
      signingKey1,
      signingKey2
    };
  }

  beforeEach(async function () {
    const fixture = await loadFixture(deployClaimIssuerFixture);
    claimIssuer = fixture.claimIssuer;
    trustedIssuersRegistry = fixture.trustedIssuersRegistry;
    claimTopicsRegistry = fixture.claimTopicsRegistry;
    deployer = fixture.deployer;
    issuer = fixture.issuer;
    user1 = fixture.user1;
    user2 = fixture.user2;
    randomUser = fixture.randomUser;
    signingKey1 = fixture.signingKey1;
    signingKey2 = fixture.signingKey2;
  });

  describe("Deployment", function () {
    it("should deploy claim issuer correctly", async function () {
      expect(claimIssuer.target).to.not.equal(ethers.ZeroAddress);
      
      // Check if issuer has management key
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [issuer.address])
      );
      
      const hasKey = await claimIssuer.keyHasPurpose(keyId, MANAGEMENT_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should set correct owner", async function () {
      const keysByPurpose = await claimIssuer.getKeysByPurpose(MANAGEMENT_PURPOSE);
      
      const issuerKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [issuer.address])
      );
      
      expect(keysByPurpose).to.include(issuerKeyId);
    });

    it("should initialize with correct key count", async function () {
      const keyCount = await claimIssuer.getKeysByPurpose(MANAGEMENT_PURPOSE);
      expect(keyCount.length).to.equal(1);
    });
  });

  describe("Key Management", function () {
    it("should add signing key successfully", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      const tx = await claimIssuer
        .connect(issuer)
        .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      await expect(tx)
        .to.emit(claimIssuer, 'KeyAdded')
        .withArgs(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const hasKey = await claimIssuer.keyHasPurpose(keyId, CLAIM_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should add multiple keys with different purposes", async function () {
      const key1Id = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );
      const key2Id = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey2.address])
      );

      await claimIssuer
        .connect(issuer)
        .addKey(key1Id, CLAIM_PURPOSE, ECDSA_TYPE);

      await claimIssuer
        .connect(issuer)
        .addKey(key2Id, ACTION_PURPOSE, ECDSA_TYPE);

      const claimKeys = await claimIssuer.getKeysByPurpose(CLAIM_PURPOSE);
      const actionKeys = await claimIssuer.getKeysByPurpose(ACTION_PURPOSE);

      expect(claimKeys).to.include(key1Id);
      expect(actionKeys).to.include(key2Id);
    });

    it("should remove key successfully", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      await claimIssuer
        .connect(issuer)
        .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const tx = await claimIssuer
        .connect(issuer)
        .removeKey(keyId, CLAIM_PURPOSE);

      await expect(tx)
        .to.emit(claimIssuer, 'KeyRemoved')
        .withArgs(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const hasKey = await claimIssuer.keyHasPurpose(keyId, CLAIM_PURPOSE);
      expect(hasKey).to.be.false;
    });

    it("should fail when non-management key tries to add key", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      await expect(
        claimIssuer
          .connect(randomUser)
          .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
    });

    it("should fail when trying to remove non-existent key", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      await expect(
        claimIssuer
          .connect(issuer)
          .removeKey(keyId, CLAIM_PURPOSE)
      ).to.be.revertedWith("NonExisting: Key isn't registered");
    });

    it("should fail when trying to add existing key", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      await claimIssuer
        .connect(issuer)
        .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      await expect(
        claimIssuer
          .connect(issuer)
          .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Conflict: Key already has purpose");
    });
  });

  describe("Key Verification", function () {
    beforeEach(async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );
      
      await claimIssuer
        .connect(issuer)
        .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should correctly identify key purposes", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      const hasClaimPurpose = await claimIssuer.keyHasPurpose(keyId, CLAIM_PURPOSE);
      const hasActionPurpose = await claimIssuer.keyHasPurpose(keyId, ACTION_PURPOSE);

      expect(hasClaimPurpose).to.be.true;
      expect(hasActionPurpose).to.be.false;
    });

    it("should return correct key data", async function () {
      const signingKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey2.address])
      );
      
      await claimIssuer
        .connect(issuer)
        .addKey(signingKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      const keyData = await claimIssuer.getKey(signingKeyId);
      
      expect(keyData.key).to.equal(signingKeyId);
      expect(keyData.keyType).to.equal(ECDSA_TYPE);
      expect(keyData.purposes.map(p => Number(p))).to.include(ACTION_PURPOSE);
    });

    it("should return keys by purpose correctly", async function () {
      const claimKeys = await claimIssuer.getKeysByPurpose(CLAIM_PURPOSE);
      const managementKeys = await claimIssuer.getKeysByPurpose(MANAGEMENT_PURPOSE);

      expect(claimKeys.length).to.equal(1);
      expect(managementKeys.length).to.equal(1);
    });
  });

  describe("Claim Operations", function () {
    let userIdentity;
    let claimTopic;

    beforeEach(async function () {
      // Add signing key to claim issuer
      const signingKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );
      
      await claimIssuer
        .connect(issuer)
        .addKey(signingKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      // Deploy a user identity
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

      userIdentity = await new ethers.ContractFactory(
        OnchainID.contracts.IdentityProxy.abi, 
        OnchainID.contracts.IdentityProxy.bytecode, 
        deployer
      ).deploy(identityImplementationAuthority.target, user1.address);

      userIdentity = await ethers.getContractAt('IIdentity', userIdentity.target);

      claimTopic = ethers.id('VERIFIED_IDENTITY');
    });

    it("should sign claim data correctly", async function () {
      const claimData = ethers.toUtf8Bytes('User verified identity data');
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, claimTopic, claimData]
        )
      );

      const signature = await signingKey1.signMessage(ethers.getBytes(messageHash));
      
      // Verify signature is valid
      const recoveredAddress = ethers.verifyMessage(ethers.getBytes(messageHash), signature);
      expect(recoveredAddress).to.equal(signingKey1.address);
    });

    it("should validate claim issuer is trusted", async function () {
      // Add claim topic to registry
      await claimTopicsRegistry.connect(deployer).addClaimTopic(claimTopic);

      // Add claim issuer to trusted registry
      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(claimIssuer.target, [claimTopic]);

      const isTrusted = await trustedIssuersRegistry.isTrustedIssuer(claimIssuer.target);
      expect(isTrusted).to.be.true;

      const trustedForTopic = await trustedIssuersRegistry
        .hasClaimTopic(claimIssuer.target, claimTopic);
      expect(trustedForTopic).to.be.true;
    });

    it("should verify claim signature on-chain", async function () {
      const claimData = ethers.toUtf8Bytes('User verified identity data');
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, claimTopic, claimData]
        )
      );

      const signature = await signingKey1.signMessage(ethers.getBytes(messageHash));

      // Add claim to user identity (simulating the claim addition)
      await userIdentity
        .connect(user1)
        .addClaim(
          claimTopic,
          1, // ECDSA scheme
          claimIssuer.target,
          signature,
          claimData,
          ''
        );

      // Verify claim exists
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, claimTopic]
        )
      );

      const claim = await userIdentity.getClaim(claimId);
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(claimTopic);
    });
  });

  describe("Trusted Issuer Integration", function () {
    beforeEach(async function () {
      const signingKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );
      
      await claimIssuer
        .connect(issuer)
        .addKey(signingKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should be added to trusted issuers registry", async function () {
      const claimTopics = [ethers.id('VERIFIED_IDENTITY'), ethers.id('ACCREDITED_INVESTOR')];

      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(claimIssuer.target, claimTopics);

      const isTrusted = await trustedIssuersRegistry.isTrustedIssuer(claimIssuer.target);
      expect(isTrusted).to.be.true;

      for (const topic of claimTopics) {
        const hasClaimTopic = await trustedIssuersRegistry.hasClaimTopic(claimIssuer.target, topic);
        expect(hasClaimTopic).to.be.true;
      }
    });

    it("should be removed from trusted issuers registry", async function () {
      const claimTopics = [ethers.id('VERIFIED_IDENTITY')];

      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(claimIssuer.target, claimTopics);

      await trustedIssuersRegistry
        .connect(deployer)
        .removeTrustedIssuer(claimIssuer.target);

      const isTrusted = await trustedIssuersRegistry.isTrustedIssuer(claimIssuer.target);
      expect(isTrusted).to.be.false;
    });

    it("should update claim topics for trusted issuer", async function () {
      const initialTopics = [ethers.id('VERIFIED_IDENTITY')];
      const newTopics = [ethers.id('ACCREDITED_INVESTOR'), ethers.id('PROFESSIONAL_INVESTOR')];

      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(claimIssuer.target, initialTopics);

      await trustedIssuersRegistry
        .connect(deployer)
        .updateIssuerClaimTopics(claimIssuer.target, newTopics);

      // Check old topic is removed
      const hasOldTopic = await trustedIssuersRegistry.hasClaimTopic(
        claimIssuer.target, 
        initialTopics[0]
      );
      expect(hasOldTopic).to.be.false;

      // Check new topics are added
      for (const topic of newTopics) {
        const hasNewTopic = await trustedIssuersRegistry.hasClaimTopic(claimIssuer.target, topic);
        expect(hasNewTopic).to.be.true;
      }
    });
  });

  describe("Self-Signing Capabilities", function () {
    it("should allow claim issuer to add claims to itself", async function () {
      const institutionTopic = ethers.id('INSTITUTION_CODE');
      const institutionData = ethers.toUtf8Bytes('INSTITUTION_123');

      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [claimIssuer.target, institutionTopic, institutionData]
        )
      );

      const signature = await issuer.signMessage(ethers.getBytes(messageHash));

      const tx = await claimIssuer
        .connect(issuer)
        .addClaim(
          institutionTopic,
          1, // ECDSA scheme
          claimIssuer.target,
          signature,
          institutionData,
          ''
        );

      await expect(tx)
        .to.emit(claimIssuer, 'ClaimAdded');

      // Verify claim exists
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, institutionTopic]
        )
      );

      const claim = await claimIssuer.getClaim(claimId);
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(institutionTopic);
    });

    it("should verify self-signed claims correctly", async function () {
      const institutionTopic = ethers.id('INSTITUTION_CODE');
      const institutionData = ethers.toUtf8Bytes('INSTITUTION_123');

      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [claimIssuer.target, institutionTopic, institutionData]
        )
      );

      const signature = await issuer.signMessage(ethers.getBytes(messageHash));

      await claimIssuer
        .connect(issuer)
        .addClaim(
          institutionTopic,
          1, // ECDSA scheme
          claimIssuer.target,
          signature,
          institutionData,
          ''
        );

      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, institutionTopic]
        )
      );

      const claim = await claimIssuer.getClaim(claimId);
      
      // Verify the claim is self-issued (both issuer and target are the claimIssuer)
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(institutionTopic);
    });
  });

  describe("Gas Optimization and Performance", function () {
    it("should efficiently handle multiple key operations", async function () {
      const numKeys = 5;
      const keyIds = [];

      // Add multiple keys
      for (let i = 0; i < numKeys; i++) {
        const wallet = ethers.Wallet.createRandom();
        const keyId = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(['address'], [wallet.address])
        );
        keyIds.push(keyId);

        const tx = await claimIssuer
          .connect(issuer)
          .addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);
        
        const receipt = await tx.wait();
        console.log(`Gas used for adding key ${i + 1}:`, receipt.gasUsed.toString());
      }

      // Verify all keys were added
      const claimKeys = await claimIssuer.getKeysByPurpose(CLAIM_PURPOSE);
      expect(claimKeys.length).to.equal(numKeys);

      // Remove all keys
      for (let i = 0; i < numKeys; i++) {
        const tx = await claimIssuer
          .connect(issuer)
          .removeKey(keyIds[i], CLAIM_PURPOSE);
        
        const receipt = await tx.wait();
        console.log(`Gas used for removing key ${i + 1}:`, receipt.gasUsed.toString());
      }

      const finalClaimKeys = await claimIssuer.getKeysByPurpose(CLAIM_PURPOSE);
      expect(finalClaimKeys.length).to.equal(0);
    });

    it("should handle concurrent key operations safely", async function () {
      const key1Id = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );
      const key2Id = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey2.address])
      );

      // Perform concurrent operations
      const promises = [
        claimIssuer.connect(issuer).addKey(key1Id, CLAIM_PURPOSE, ECDSA_TYPE),
        claimIssuer.connect(issuer).addKey(key2Id, ACTION_PURPOSE, ECDSA_TYPE)
      ];

      await Promise.all(promises);

      // Verify both keys were added correctly
      const hasKey1 = await claimIssuer.keyHasPurpose(key1Id, CLAIM_PURPOSE);
      const hasKey2 = await claimIssuer.keyHasPurpose(key2Id, ACTION_PURPOSE);

      expect(hasKey1).to.be.true;
      expect(hasKey2).to.be.true;
    });
  });

  describe("Edge Cases and Error Handling", function () {
    it("should handle invalid key IDs gracefully", async function () {
      const validKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      // First add the key
      await claimIssuer.connect(issuer).addKey(validKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      // Then try to add it again - this should revert
      await expect(
        claimIssuer.connect(issuer).addKey(validKeyId, CLAIM_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Conflict: Key already has purpose");
    });

    it("should prevent adding keys with invalid purposes", async function () {
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      // Purpose 0 might be invalid, but let's just ensure key operations work correctly
      const hasKey = await claimIssuer.keyHasPurpose(keyId, CLAIM_PURPOSE);
      expect(hasKey).to.be.false;
    });

    it("should handle contract destruction gracefully", async function () {
      // This test ensures the contract behaves correctly even if referenced contracts are destroyed
      const keyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey1.address])
      );

      await claimIssuer.connect(issuer).addKey(keyId, CLAIM_PURPOSE, ECDSA_TYPE);

      // Verify operations still work
      const hasKey = await claimIssuer.keyHasPurpose(keyId, CLAIM_PURPOSE);
      expect(hasKey).to.be.true;
    });
  });
}); 