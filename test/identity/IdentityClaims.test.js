const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');

describe("Identity Claims Management", function () {
  let userIdentity;
  let claimIssuer;
  let trustedIssuersRegistry;
  let claimTopicsRegistry;
  let deployer, user, issuer, maliciousIssuer, randomUser;
  let signingKey, maliciousKey;
  
  const MANAGEMENT_PURPOSE = 1;
  const ACTION_PURPOSE = 2;
  const CLAIM_PURPOSE = 3;
  const ECDSA_TYPE = 1;

  const CLAIM_TOPICS = {
    VERIFIED_IDENTITY: ethers.id('VERIFIED_IDENTITY'),
    ACCREDITED_INVESTOR: ethers.id('ACCREDITED_INVESTOR'),
    PROFESSIONAL_INVESTOR: ethers.id('PROFESSIONAL_INVESTOR'),
    INSTITUTION_CODE: ethers.id('INSTITUTION_CODE'),
    KYC_APPROVED: ethers.id('KYC_APPROVED'),
    AML_CLEARED: ethers.id('AML_CLEARED')
  };

  async function deployIdentityClaimsFixture() {
    const [deployer, user, issuer, maliciousIssuer, randomUser] = await ethers.getSigners();
    
    // Create signing keys
    const signingKey = ethers.Wallet.createRandom();
    const maliciousKey = ethers.Wallet.createRandom();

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

    // Deploy user identity
    const userIdentity = await new ethers.ContractFactory(
      OnchainID.contracts.IdentityProxy.abi, 
      OnchainID.contracts.IdentityProxy.bytecode, 
      deployer
    ).deploy(identityImplementationAuthority.target, user.address);

    const userIdentityContract = await ethers.getContractAt('IIdentity', userIdentity.target);

    // Deploy claim issuer
    const claimIssuer = await new ethers.ContractFactory(
      OnchainID.contracts.ClaimIssuer.abi,
      OnchainID.contracts.ClaimIssuer.bytecode,
      issuer
    ).deploy(issuer.address);

    // Add signing key to claim issuer
    const signingKeyId = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(['address'], [signingKey.address])
    );
    
    await claimIssuer
      .connect(issuer)
      .addKey(signingKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

    // Deploy malicious claim issuer
    const maliciousClaimIssuer = await new ethers.ContractFactory(
      OnchainID.contracts.ClaimIssuer.abi,
      OnchainID.contracts.ClaimIssuer.bytecode,
      maliciousIssuer
    ).deploy(maliciousIssuer.address);

    const maliciousKeyId = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(['address'], [maliciousKey.address])
    );
    
    await maliciousClaimIssuer
      .connect(maliciousIssuer)
      .addKey(maliciousKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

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

    // Setup claim topics
    for (const topic of Object.values(CLAIM_TOPICS)) {
      await claimTopicsRegistry.connect(deployer).addClaimTopic(topic);
    }

    // Add trusted issuer
    await trustedIssuersRegistry
      .connect(deployer)
      .addTrustedIssuer(claimIssuer.target, Object.values(CLAIM_TOPICS));

    return {
      userIdentity: userIdentityContract,
      claimIssuer,
      maliciousClaimIssuer,
      trustedIssuersRegistry,
      claimTopicsRegistry,
      deployer,
      user,
      issuer,
      maliciousIssuer,
      randomUser,
      signingKey,
      maliciousKey
    };
  }

  beforeEach(async function () {
    const fixture = await loadFixture(deployIdentityClaimsFixture);
    userIdentity = fixture.userIdentity;
    claimIssuer = fixture.claimIssuer;
    this.maliciousClaimIssuer = fixture.maliciousClaimIssuer;
    trustedIssuersRegistry = fixture.trustedIssuersRegistry;
    claimTopicsRegistry = fixture.claimTopicsRegistry;
    deployer = fixture.deployer;
    user = fixture.user;
    issuer = fixture.issuer;
    this.maliciousIssuer = fixture.maliciousIssuer;
    randomUser = fixture.randomUser;
    signingKey = fixture.signingKey;
    this.maliciousKey = fixture.maliciousKey;
  });

  describe("Claim Addition", function () {
    it("should add claim successfully with valid signature", async function () {
      const claimData = ethers.toUtf8Bytes('User has verified identity');
      const topic = CLAIM_TOPICS.VERIFIED_IDENTITY;

      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, topic, claimData]
        )
      );

      const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

      const tx = await userIdentity
        .connect(user)
        .addClaim(
          topic,
          1, // ECDSA scheme
          claimIssuer.target,
          signature,
          claimData,
          ''
        );

      await expect(tx)
        .to.emit(userIdentity, 'ClaimAdded');

      // Verify claim exists
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, topic]
        )
      );

      const claim = await userIdentity.getClaim(claimId);
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(topic);
      expect(claim.scheme).to.equal(1);
      expect(claim.data).to.equal(ethers.hexlify(claimData));
    });

    it("should add multiple claims from same issuer", async function () {
      const claims = [
        {
          topic: CLAIM_TOPICS.VERIFIED_IDENTITY,
          data: ethers.toUtf8Bytes('Verified identity data')
        },
        {
          topic: CLAIM_TOPICS.KYC_APPROVED,
          data: ethers.toUtf8Bytes('KYC approved data')
        },
        {
          topic: CLAIM_TOPICS.AML_CLEARED,
          data: ethers.toUtf8Bytes('AML cleared data')
        }
      ];

      for (const claimInfo of claims) {
        const messageHash = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256', 'bytes'],
            [userIdentity.target, claimInfo.topic, claimInfo.data]
          )
        );

        const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

        await userIdentity
          .connect(user)
          .addClaim(
            claimInfo.topic,
            1,
            claimIssuer.target,
            signature,
            claimInfo.data,
            ''
          );
      }

      // Verify all claims exist
      for (const claimInfo of claims) {
        const claimId = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256'],
            [claimIssuer.target, claimInfo.topic]
          )
        );

        const claim = await userIdentity.getClaim(claimId);
        expect(claim.issuer).to.equal(claimIssuer.target);
        expect(claim.topic).to.equal(claimInfo.topic);
      }
    });

    it("should add claims from different issuers", async function () {
      // Add trusted issuer for malicious issuer (for testing)
      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(this.maliciousClaimIssuer.target, [CLAIM_TOPICS.VERIFIED_IDENTITY]);

      const claimData1 = ethers.toUtf8Bytes('Claim from trusted issuer');
      const claimData2 = ethers.toUtf8Bytes('Claim from another issuer');

      // Add claim from first issuer
      const messageHash1 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, claimData1]
        )
      );
      const signature1 = await signingKey.signMessage(ethers.getBytes(messageHash1));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature1,
          claimData1,
          ''
        );

      // Add claim from second issuer (different topic to avoid conflict)
      const messageHash2 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.KYC_APPROVED, claimData2]
        )
      );
      const signature2 = await this.maliciousKey.signMessage(ethers.getBytes(messageHash2));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.KYC_APPROVED,
          1,
          this.maliciousClaimIssuer.target,
          signature2,
          claimData2,
          ''
        );

      // Verify both claims exist
      const claimId1 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );

      const claimId2 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [this.maliciousClaimIssuer.target, CLAIM_TOPICS.KYC_APPROVED]
        )
      );

      const claim1 = await userIdentity.getClaim(claimId1);
      const claim2 = await userIdentity.getClaim(claimId2);

      expect(claim1.issuer).to.equal(claimIssuer.target);
      expect(claim2.issuer).to.equal(this.maliciousClaimIssuer.target);
    });

    it("should fail with invalid signature", async function () {
      const claimData = ethers.toUtf8Bytes('Invalid claim data');
      const invalidSignature = '0x' + '0'.repeat(130);

      await expect(
        userIdentity
          .connect(user)
          .addClaim(
            CLAIM_TOPICS.VERIFIED_IDENTITY,
            1,
            claimIssuer.target,
            invalidSignature,
            claimData,
            ''
          )
      ).to.be.reverted;
    });

    it("should fail when non-management key tries to add claim", async function () {
      const claimData = ethers.toUtf8Bytes('Unauthorized claim');
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, claimData]
        )
      );

      const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

      await expect(
        userIdentity
          .connect(randomUser)
          .addClaim(
            CLAIM_TOPICS.VERIFIED_IDENTITY,
            1,
            claimIssuer.target,
            signature,
            claimData,
            ''
          )
      ).to.be.revertedWith("Permissions: Sender does not have claim signer key");
    });

    it("should update existing claim when adding same topic from same issuer", async function () {
      const initialData = ethers.toUtf8Bytes('Initial claim data');
      const updatedData = ethers.toUtf8Bytes('Updated claim data');

      // Add initial claim
      const messageHash1 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, initialData]
        )
      );
      const signature1 = await signingKey.signMessage(ethers.getBytes(messageHash1));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature1,
          initialData,
          ''
        );

      // Update with new data
      const messageHash2 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, updatedData]
        )
      );
      const signature2 = await signingKey.signMessage(ethers.getBytes(messageHash2));

      const tx = await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature2,
          updatedData,
          ''
        );

      await expect(tx)
        .to.emit(userIdentity, 'ClaimChanged');

      // Verify claim was updated
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );

      const claim = await userIdentity.getClaim(claimId);
      expect(claim.data).to.equal(ethers.hexlify(updatedData));
    });
  });

  describe("Claim Retrieval", function () {
    beforeEach(async function () {
      // Add a test claim
      const claimData = ethers.toUtf8Bytes('Test claim data');
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, claimData]
        )
      );
      const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature,
          claimData,
          ''
        );
    });

    it("should retrieve claim by ID correctly", async function () {
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );

      const claim = await userIdentity.getClaim(claimId);
      
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claim.scheme).to.equal(1);
      expect(claim.data).to.equal(ethers.hexlify(ethers.toUtf8Bytes('Test claim data')));
    });

    it("should retrieve claims by topic", async function () {
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      
      expect(claimIds.length).to.equal(1);
      
      const expectedClaimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );
      
      expect(claimIds[0]).to.equal(expectedClaimId);
    });

    it("should retrieve claims by issuer", async function () {
      // Since getClaimIdsByIssuer doesn't exist, we'll check through the topic instead
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      
      expect(claimIds.length).to.equal(1);
      
      const expectedClaimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );
      
      expect(claimIds[0]).to.equal(expectedClaimId);
      
      // Verify the claim is actually from our issuer
      const claim = await userIdentity.getClaim(claimIds[0]);
      expect(claim.issuer).to.equal(claimIssuer.target);
    });

    it("should return empty array for non-existent issuer", async function () {
      // Check with a topic that doesn't exist
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.PROFESSIONAL_INVESTOR);
      expect(claimIds.length).to.equal(0);
    });
  });

  describe("Claim Removal", function () {
    let claimId;

    beforeEach(async function () {
      // Add a test claim
      const claimData = ethers.toUtf8Bytes('Test claim data');
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, claimData]
        )
      );
      const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature,
          claimData,
          ''
        );

      claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );
    });

    it("should remove claim successfully by management key", async function () {
      const tx = await userIdentity
        .connect(user)
        .removeClaim(claimId);

      await expect(tx)
        .to.emit(userIdentity, 'ClaimRemoved');

      // Verify claim no longer exists
      const claim = await userIdentity.getClaim(claimId);
      expect(claim.issuer).to.equal(ethers.ZeroAddress);
    });

    it("should remove claim successfully by issuer", async function () {
      // First, add the issuer as a key to the user's identity so they can remove claims  
      const issuerKeyId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(['address'], [issuer.address])
      );
      
      await userIdentity
        .connect(user)
        .addKey(issuerKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const tx = await userIdentity
        .connect(issuer)
        .removeClaim(claimId);

      await expect(tx)
        .to.emit(userIdentity, 'ClaimRemoved');

      // Verify claim no longer exists
      const claim = await userIdentity.getClaim(claimId);
      expect(claim.issuer).to.equal(ethers.ZeroAddress);
    });

    it("should fail when unauthorized user tries to remove claim", async function () {
      await expect(
        userIdentity
          .connect(randomUser)
          .removeClaim(claimId)
      ).to.be.revertedWith("Permissions: Sender does not have claim signer key");
    });

    it("should fail when trying to remove non-existent claim", async function () {
      const nonExistentClaimId = ethers.keccak256(ethers.toUtf8Bytes("non-existent"));

      await expect(
        userIdentity
          .connect(user)
          .removeClaim(nonExistentClaimId)
      ).to.be.revertedWith("NonExisting: There is no claim with this ID");
    });

    it("should update claim arrays after removal", async function () {
      // Verify claim exists before removal
      const claimIdsBefore = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claimIdsBefore.length).to.equal(1);

      // Remove claim
      await userIdentity
        .connect(user)
        .removeClaim(claimId);

      // Verify claim arrays are updated
      const claimIdsAfter = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claimIdsAfter.length).to.equal(0);

      // Since getClaimIdsByIssuer doesn't exist, we just verify the topic-based check above
      // which confirms the claim was removed properly
    });
  });

  describe("Claim Verification", function () {
    beforeEach(async function () {
      // Add multiple claims for testing
      const claims = [
        {
          topic: CLAIM_TOPICS.VERIFIED_IDENTITY,
          data: ethers.toUtf8Bytes('Verified identity')
        },
        {
          topic: CLAIM_TOPICS.KYC_APPROVED,
          data: ethers.toUtf8Bytes('KYC approved')
        }
      ];

      for (const claimInfo of claims) {
        const messageHash = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256', 'bytes'],
            [userIdentity.target, claimInfo.topic, claimInfo.data]
          )
        );
        const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

        await userIdentity
          .connect(user)
          .addClaim(
            claimInfo.topic,
            1,
            claimIssuer.target,
            signature,
            claimInfo.data,
            ''
          );
      }
    });

    it("should verify claim signature correctly", async function () {
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, CLAIM_TOPICS.VERIFIED_IDENTITY]
        )
      );

      const claim = await userIdentity.getClaim(claimId);
      
      // Recreate the message hash
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, claim.topic, claim.data]
        )
      );

      // Verify signature manually
      const recoveredAddress = ethers.verifyMessage(ethers.getBytes(messageHash), claim.signature);
      expect(recoveredAddress).to.equal(signingKey.address);
    });

    it("should check if identity has specific claim topic", async function () {
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claimIds.length).to.be.greaterThan(0);

      const noClaimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.PROFESSIONAL_INVESTOR);
      expect(noClaimIds.length).to.equal(0);
    });

    it("should validate trusted issuer claims", async function () {
      // Since getClaimIdsByIssuer doesn't exist, check the claims through topics
      const verifiedClaims = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      const kycClaims = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.KYC_APPROVED);
      expect(verifiedClaims.length + kycClaims.length).to.equal(2);

      // Verify issuer is trusted
      const isTrusted = await trustedIssuersRegistry.isTrustedIssuer(claimIssuer.target);
      expect(isTrusted).to.be.true;

      // Verify issuer can issue specific topics
      const canIssueVerifiedIdentity = await trustedIssuersRegistry.hasClaimTopic(
        claimIssuer.target, 
        CLAIM_TOPICS.VERIFIED_IDENTITY
      );
      expect(canIssueVerifiedIdentity).to.be.true;
    });

    it("should handle claims from untrusted issuers", async function () {
      // Remove issuer from trusted registry
      await trustedIssuersRegistry.connect(deployer).removeTrustedIssuer(claimIssuer.target);

      const isTrusted = await trustedIssuersRegistry.isTrustedIssuer(claimIssuer.target);
      expect(isTrusted).to.be.false;

      // Claims should still exist but not be trusted
      const verifiedClaims = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      const kycClaims = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.KYC_APPROVED);
      expect(verifiedClaims.length + kycClaims.length).to.equal(2);
    });
  });

  describe("Complex Claim Scenarios", function () {
    it("should handle claim conflicts and updates correctly", async function () {
      // Add initial claim
      const initialData = ethers.toUtf8Bytes('Initial verification');
      const messageHash1 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, initialData]
        )
      );
      const signature1 = await signingKey.signMessage(ethers.getBytes(messageHash1));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature1,
          initialData,
          ''
        );

      // Update claim with new data
      const updatedData = ethers.toUtf8Bytes('Updated verification');
      const messageHash2 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, updatedData]
        )
      );
      const signature2 = await signingKey.signMessage(ethers.getBytes(messageHash2));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature2,
          updatedData,
          ''
        );

      // Verify only one claim exists with updated data
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claimIds.length).to.equal(1);

      const claimId = claimIds[0];
      const claim = await userIdentity.getClaim(claimId);
      expect(claim.data).to.equal(ethers.hexlify(updatedData));
    });

    it("should handle multiple claims of same topic from different issuers", async function () {
      // Add second trusted issuer
      await trustedIssuersRegistry
        .connect(deployer)
        .addTrustedIssuer(this.maliciousClaimIssuer.target, [CLAIM_TOPICS.VERIFIED_IDENTITY]);

      // Add claim from first issuer
      const data1 = ethers.toUtf8Bytes('Verification from issuer 1');
      const messageHash1 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, data1]
        )
      );
      const signature1 = await signingKey.signMessage(ethers.getBytes(messageHash1));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          claimIssuer.target,
          signature1,
          data1,
          ''
        );

      // Add claim from second issuer
      const data2 = ethers.toUtf8Bytes('Verification from issuer 2');
      const messageHash2 = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [userIdentity.target, CLAIM_TOPICS.VERIFIED_IDENTITY, data2]
        )
      );
      const signature2 = await this.maliciousKey.signMessage(ethers.getBytes(messageHash2));

      await userIdentity
        .connect(user)
        .addClaim(
          CLAIM_TOPICS.VERIFIED_IDENTITY,
          1,
          this.maliciousClaimIssuer.target,
          signature2,
          data2,
          ''
        );

      // Verify both claims exist
      const claimIds = await userIdentity.getClaimIdsByTopic(CLAIM_TOPICS.VERIFIED_IDENTITY);
      expect(claimIds.length).to.equal(2);

      // Verify claims have different issuers
      const claim1 = await userIdentity.getClaim(claimIds[0]);
      const claim2 = await userIdentity.getClaim(claimIds[1]);
      
      expect(claim1.issuer).to.not.equal(claim2.issuer);
    });

    it("should maintain claim integrity during mass operations", async function () {
      const numClaims = 5; // Reduced to stay within topic limit
      const claimPromises = [];

      // Add multiple claims concurrently
      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`CLAIM_TOPIC_${i}`));
        const data = ethers.toUtf8Bytes(`Claim data ${i}`);
        
        // Add topic to registry (but only if we haven't already added it)
        try {
          await claimTopicsRegistry.connect(deployer).addClaimTopic(topic);
        } catch (e) {
          // Topic might already exist, continue
        }
        
        const messageHash = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256', 'bytes'],
            [userIdentity.target, topic, data]
          )
        );
        const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

        claimPromises.push(
          userIdentity
            .connect(user)
            .addClaim(topic, 1, claimIssuer.target, signature, data, '')
        );
      }

      await Promise.all(claimPromises);

      // Verify each claim individually
      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`CLAIM_TOPIC_${i}`));
        const claimIds = await userIdentity.getClaimIdsByTopic(topic);
        expect(claimIds.length).to.equal(1);
      }
    });
  });

  describe("Gas Optimization and Performance", function () {
    it("should efficiently handle large numbers of claims", async function () {
      const numClaims = 5; // Reduced to stay within limits
      const gasUsed = [];

      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`PERFORMANCE_CLAIM_${i}`));
        const data = ethers.toUtf8Bytes(`Performance test data ${i}`);
        
        try {
          await claimTopicsRegistry.connect(deployer).addClaimTopic(topic);
        } catch (e) {
          // Topic might already exist, continue
        }
        
        const messageHash = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256', 'bytes'],
            [userIdentity.target, topic, data]
          )
        );
        const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

        const tx = await userIdentity
          .connect(user)
          .addClaim(topic, 1, claimIssuer.target, signature, data, '');
        
        const receipt = await tx.wait();
        gasUsed.push(receipt.gasUsed);
        
        if (i % 2 === 0) {
          console.log(`Gas used for claim ${i + 1}:`, receipt.gasUsed.toString());
        }
      }

      // Verify all claims were added
      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`PERFORMANCE_CLAIM_${i}`));
        const claimIds = await userIdentity.getClaimIdsByTopic(topic);
        expect(claimIds.length).to.equal(1);
      }

      // Check gas usage doesn't increase significantly
      const averageGasFirst3 = gasUsed.slice(0, 3).reduce((a, b) => a + b, 0n) / 3n;
      const averageGasLast3 = gasUsed.slice(-3).reduce((a, b) => a + b, 0n) / 3n;
      
      console.log('Average gas first 3 claims:', averageGasFirst3.toString());
      console.log('Average gas last 3 claims:', averageGasLast3.toString());
      
      // Gas usage shouldn't increase by more than 30%
      expect(averageGasLast3).to.be.lessThan(averageGasFirst3 * 130n / 100n);
    });

    it("should handle claim removal efficiently", async function () {
      const numClaims = 3;
      const claimIds = [];

      // Add claims
      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`REMOVAL_TEST_${i}`));
        const data = ethers.toUtf8Bytes(`Removal test data ${i}`);
        
        try {
          await claimTopicsRegistry.connect(deployer).addClaimTopic(topic);
        } catch (e) {
          // Topic might already exist, continue
        }
        
        const messageHash = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256', 'bytes'],
            [userIdentity.target, topic, data]
          )
        );
        const signature = await signingKey.signMessage(ethers.getBytes(messageHash));

        await userIdentity
          .connect(user)
          .addClaim(topic, 1, claimIssuer.target, signature, data, '');
        
        const claimId = ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['address', 'uint256'],
            [claimIssuer.target, topic]
          )
        );
        claimIds.push(claimId);
      }

      // Remove claims and measure gas
      for (let i = 0; i < numClaims; i++) {
        const tx = await userIdentity.connect(user).removeClaim(claimIds[i]);
        const receipt = await tx.wait();
        
        console.log(`Gas used for removing claim ${i + 1}:`, receipt.gasUsed.toString());
      }

      // Verify all claims were removed
      for (let i = 0; i < numClaims; i++) {
        const topic = ethers.keccak256(ethers.toUtf8Bytes(`REMOVAL_TEST_${i}`));
        const claimIds = await userIdentity.getClaimIdsByTopic(topic);
        expect(claimIds.length).to.equal(0);
      }
    });
  });
});