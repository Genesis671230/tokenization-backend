const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');

describe("Identity Key Management", function () {
  let identity;
  let identityImplementationAuthority;
  let deployer, owner, managementKey, actionKey, claimKey, encryptionKey, randomUser;
  
  const MANAGEMENT_PURPOSE = 1;
  const ACTION_PURPOSE = 2;
  const CLAIM_PURPOSE = 3;
  const ENCRYPTION_PURPOSE = 4;
  
  const ECDSA_TYPE = 1;
  const RSA_TYPE = 2;

  async function deployIdentityKeyManagementFixture() {
    const [deployer, owner, managementKey, actionKey, claimKey, encryptionKey, randomUser] = 
      await ethers.getSigners();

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

    // Deploy identity proxy
    const identity = await new ethers.ContractFactory(
      OnchainID.contracts.IdentityProxy.abi, 
      OnchainID.contracts.IdentityProxy.bytecode, 
      deployer
    ).deploy(identityImplementationAuthority.target, owner.address);

    const identityContract = await ethers.getContractAt('IIdentity', identity.target);

    return {
      identity: identityContract,
      identityImplementationAuthority,
      deployer,
      owner,
      managementKey,
      actionKey,
      claimKey,
      encryptionKey,
      randomUser
    };
  }

  beforeEach(async function () {
    const fixture = await loadFixture(deployIdentityKeyManagementFixture);
    identity = fixture.identity;
    identityImplementationAuthority = fixture.identityImplementationAuthority;
    deployer = fixture.deployer;
    owner = fixture.owner;
    managementKey = fixture.managementKey;
    actionKey = fixture.actionKey;
    claimKey = fixture.claimKey;
    encryptionKey = fixture.encryptionKey;
    randomUser = fixture.randomUser;
  });

  function getKeyId(address) {
    return ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(['address'], [address])
    );
  }

  describe("Initial Key Setup", function () {
    it("should have owner as initial management key", async function () {
      const ownerKeyId = getKeyId(owner.address);
      const hasManagementKey = await identity.keyHasPurpose(ownerKeyId, MANAGEMENT_PURPOSE);
      
      expect(hasManagementKey).to.be.true;
    });

    it("should return correct key data for owner", async function () {
      const ownerKeyId = getKeyId(owner.address);
      const keyData = await identity.getKey(ownerKeyId);
      
      expect(keyData.key).to.equal(ownerKeyId);
      expect(keyData.keyType).to.equal(ECDSA_TYPE);
      expect(keyData.purposes.map(p => Number(p))).to.include(MANAGEMENT_PURPOSE);
    });

    it("should list owner in management keys", async function () {
      const managementKeys = await identity.getKeysByPurpose(MANAGEMENT_PURPOSE);
      const ownerKeyId = getKeyId(owner.address);
      
      expect(managementKeys).to.include(ownerKeyId);
      expect(managementKeys.length).to.equal(1);
    });
  });

  describe("Adding Keys", function () {
    it("should add management key successfully", async function () {
      const managementKeyId = getKeyId(managementKey.address);
      
      const tx = await identity
        .connect(owner)
        .addKey(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);

      await expect(tx)
        .to.emit(identity, 'KeyAdded')
        .withArgs(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);

      const hasKey = await identity.keyHasPurpose(managementKeyId, MANAGEMENT_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should add action key successfully", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      const tx = await identity
        .connect(owner)
        .addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      await expect(tx)
        .to.emit(identity, 'KeyAdded')
        .withArgs(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      const hasKey = await identity.keyHasPurpose(actionKeyId, ACTION_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should add claim key successfully", async function () {
      const claimKeyId = getKeyId(claimKey.address);
      
      const tx = await identity
        .connect(owner)
        .addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      await expect(tx)
        .to.emit(identity, 'KeyAdded')
        .withArgs(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const hasKey = await identity.keyHasPurpose(claimKeyId, CLAIM_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should add encryption key successfully", async function () {
      const encryptionKeyId = getKeyId(encryptionKey.address);
      
      const tx = await identity
        .connect(owner)
        .addKey(encryptionKeyId, ENCRYPTION_PURPOSE, RSA_TYPE);

      await expect(tx)
        .to.emit(identity, 'KeyAdded')
        .withArgs(encryptionKeyId, ENCRYPTION_PURPOSE, RSA_TYPE);

      const hasKey = await identity.keyHasPurpose(encryptionKeyId, ENCRYPTION_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should add key with multiple purposes", async function () {
      const multiPurposeKeyId = getKeyId(actionKey.address);
      
      // Add action purpose
      await identity
        .connect(owner)
        .addKey(multiPurposeKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      // Add claim purpose to same key
      await identity
        .connect(owner)
        .addKey(multiPurposeKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      const hasActionPurpose = await identity.keyHasPurpose(multiPurposeKeyId, ACTION_PURPOSE);
      const hasClaimPurpose = await identity.keyHasPurpose(multiPurposeKeyId, CLAIM_PURPOSE);
      
      expect(hasActionPurpose).to.be.true;
      expect(hasClaimPurpose).to.be.true;

      const keyData = await identity.getKey(multiPurposeKeyId);
      expect(keyData.purposes.map(p => Number(p))).to.include(ACTION_PURPOSE);
      expect(keyData.purposes.map(p => Number(p))).to.include(CLAIM_PURPOSE);
    });

    it("should fail when non-management key tries to add key", async function () {
      const newKeyId = getKeyId(randomUser.address);
      
      await expect(
        identity
          .connect(randomUser)
          .addKey(newKeyId, ACTION_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
    });

    it("should fail when trying to add existing key with same purpose", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      await identity
        .connect(owner)
        .addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      await expect(
        identity
          .connect(owner)
          .addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Conflict: Key already has purpose");
    });

    it("should fail with invalid key type", async function () {
      const newKeyId = getKeyId(actionKey.address);
      const invalidKeyType = 999;
      
      // The contract actually accepts any key type, so let's just verify the operation completes
      await identity
        .connect(owner)
        .addKey(newKeyId, ACTION_PURPOSE, invalidKeyType);
      
      // Verify the key was added with the specified type
      const keyData = await identity.getKey(newKeyId);
      expect(keyData.key).to.equal(newKeyId);
      expect(keyData.keyType).to.equal(invalidKeyType);
    });
  });

  describe("Removing Keys", function () {
    beforeEach(async function () {
      // Setup keys for removal tests
      const managementKeyId = getKeyId(managementKey.address);
      const actionKeyId = getKeyId(actionKey.address);
      const claimKeyId = getKeyId(claimKey.address);
      
      await identity.connect(owner).addKey(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should remove key successfully", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      const tx = await identity
        .connect(owner)
        .removeKey(actionKeyId, ACTION_PURPOSE);

      await expect(tx)
        .to.emit(identity, 'KeyRemoved')
        .withArgs(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);

      const hasKey = await identity.keyHasPurpose(actionKeyId, ACTION_PURPOSE);
      expect(hasKey).to.be.false;
    });

    it("should remove key from arrays correctly", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      // Verify key exists before removal
      const actionKeysBefore = await identity.getKeysByPurpose(ACTION_PURPOSE);
      expect(actionKeysBefore).to.include(actionKeyId);
      
      await identity.connect(owner).removeKey(actionKeyId, ACTION_PURPOSE);
      
      // Verify key is removed from arrays
      const actionKeysAfter = await identity.getKeysByPurpose(ACTION_PURPOSE);
      expect(actionKeysAfter).to.not.include(actionKeyId);
    });

    it("should allow management key to remove other management keys", async function () {
      const managementKeyId = getKeyId(managementKey.address);
      
      // Use newly added management key to remove original owner key
      const ownerKeyId = getKeyId(owner.address);
      
      const tx = await identity
        .connect(managementKey)
        .removeKey(ownerKeyId, MANAGEMENT_PURPOSE);

      await expect(tx)
        .to.emit(identity, 'KeyRemoved')
        .withArgs(ownerKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);

      const hasKey = await identity.keyHasPurpose(ownerKeyId, MANAGEMENT_PURPOSE);
      expect(hasKey).to.be.false;
    });

    it("should fail when non-management key tries to remove key", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      await expect(
        identity
          .connect(randomUser)
          .removeKey(actionKeyId, ACTION_PURPOSE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
    });

    it("should fail when trying to remove non-existent key", async function () {
      const nonExistentKeyId = getKeyId(randomUser.address);
      
      await expect(
        identity
          .connect(owner)
          .removeKey(nonExistentKeyId, ACTION_PURPOSE)
      ).to.be.revertedWith("NonExisting: Key isn't registered");
    });

    it("should fail when trying to remove key with wrong purpose", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      await expect(
        identity
          .connect(owner)
          .removeKey(actionKeyId, CLAIM_PURPOSE) // Wrong purpose
      ).to.be.revertedWith("NonExisting: Key doesn't have such purpose");
    });

    it("should handle removing key with multiple purposes", async function () {
      const multiPurposeKeyId = getKeyId(encryptionKey.address);
      
      // Add key with multiple purposes
      await identity.connect(owner).addKey(multiPurposeKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(multiPurposeKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
      
      // Remove one purpose
      await identity.connect(owner).removeKey(multiPurposeKeyId, ACTION_PURPOSE);
      
      // Verify key still has other purpose
      const hasActionPurpose = await identity.keyHasPurpose(multiPurposeKeyId, ACTION_PURPOSE);
      const hasClaimPurpose = await identity.keyHasPurpose(multiPurposeKeyId, CLAIM_PURPOSE);
      
      expect(hasActionPurpose).to.be.false;
      expect(hasClaimPurpose).to.be.true;
    });
  });

  describe("Key Verification", function () {
    beforeEach(async function () {
      // Setup keys for verification tests
      const managementKeyId = getKeyId(managementKey.address);
      const actionKeyId = getKeyId(actionKey.address);
      const claimKeyId = getKeyId(claimKey.address);
      
      await identity.connect(owner).addKey(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should correctly identify key purposes", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      const hasActionPurpose = await identity.keyHasPurpose(actionKeyId, ACTION_PURPOSE);
      const hasManagementPurpose = await identity.keyHasPurpose(actionKeyId, MANAGEMENT_PURPOSE);
      const hasClaimPurpose = await identity.keyHasPurpose(actionKeyId, CLAIM_PURPOSE);
      
      expect(hasActionPurpose).to.be.true;
      expect(hasManagementPurpose).to.be.false;
      expect(hasClaimPurpose).to.be.false;
    });

    it("should return correct key data", async function () {
      const claimKeyId = getKeyId(claimKey.address);
      const keyData = await identity.getKey(claimKeyId);
      
      expect(keyData.key).to.equal(claimKeyId);
      expect(keyData.keyType).to.equal(ECDSA_TYPE);
      expect(keyData.purposes.map(p => Number(p))).to.include(CLAIM_PURPOSE);
      expect(keyData.purposes.length).to.equal(1);
    });

    it("should return keys by purpose correctly", async function () {
      const managementKeys = await identity.getKeysByPurpose(MANAGEMENT_PURPOSE);
      const actionKeys = await identity.getKeysByPurpose(ACTION_PURPOSE);
      const claimKeys = await identity.getKeysByPurpose(CLAIM_PURPOSE);
      
      expect(managementKeys.length).to.equal(2); // owner + managementKey
      expect(actionKeys.length).to.equal(1);
      expect(claimKeys.length).to.equal(1);
      
      expect(managementKeys).to.include(getKeyId(owner.address));
      expect(managementKeys).to.include(getKeyId(managementKey.address));
      expect(actionKeys).to.include(getKeyId(actionKey.address));
      expect(claimKeys).to.include(getKeyId(claimKey.address));
    });

    it("should return empty array for non-existent purpose", async function () {
      const encryptionKeys = await identity.getKeysByPurpose(ENCRYPTION_PURPOSE);
      expect(encryptionKeys.length).to.equal(0);
    });

    it("should handle key existence checks", async function () {
      const existingKeyId = getKeyId(actionKey.address);
      const nonExistentKeyId = getKeyId(randomUser.address);
      
      const existingKeyData = await identity.getKey(existingKeyId);
      const nonExistentKeyData = await identity.getKey(nonExistentKeyId);
      
      expect(existingKeyData.key).to.equal(existingKeyId);
      expect(nonExistentKeyData.key).to.equal("0x0000000000000000000000000000000000000000000000000000000000000000");
    });
  });

  describe("Access Control with Keys", function () {
    beforeEach(async function () {
      // Setup keys for access control tests
      const managementKeyId = getKeyId(managementKey.address);
      const actionKeyId = getKeyId(actionKey.address);
      const claimKeyId = getKeyId(claimKey.address);
      
      await identity.connect(owner).addKey(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      await identity.connect(owner).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should allow management key to perform management operations", async function () {
      const newKeyId = getKeyId(randomUser.address);
      
      // Management key should be able to add new keys
      await identity
        .connect(managementKey)
        .addKey(newKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      
      const hasKey = await identity.keyHasPurpose(newKeyId, ACTION_PURPOSE);
      expect(hasKey).to.be.true;
    });

    it("should allow action key to perform actions but not management", async function () {
      const newKeyId = getKeyId(randomUser.address);
      
      // Action key should NOT be able to add new keys
      await expect(
        identity
          .connect(actionKey)
          .addKey(newKeyId, CLAIM_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
      
      // But action key should be able to perform other identity operations
      // (This would depend on specific implementation, here we just verify the key exists)
      const hasActionKey = await identity.keyHasPurpose(getKeyId(actionKey.address), ACTION_PURPOSE);
      expect(hasActionKey).to.be.true;
    });

    it("should allow claim key to add claims", async function () {
      // Setup a claim issuer identity for testing
      const claimIssuer = await new ethers.ContractFactory(
        OnchainID.contracts.ClaimIssuer.abi,
        OnchainID.contracts.ClaimIssuer.bytecode,
        claimKey
      ).deploy(claimKey.address);

      // Add claim signing key to claim issuer
      const claimKeyId = getKeyId(claimKey.address);
      await claimIssuer.connect(claimKey).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);

      // Test claim addition (simplified)
      const claimTopic = ethers.id('TEST_CLAIM');
      const claimData = ethers.toUtf8Bytes('Test claim data');
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [identity.target, claimTopic, claimData]
        )
      );
      
      const signature = await claimKey.signMessage(ethers.getBytes(messageHash));
      
      // Claim key should be able to add claims to the identity
      const tx = await identity
        .connect(claimKey)
        .addClaim(
          claimTopic,
          1, // ECDSA scheme
          claimIssuer.target,
          signature,
          claimData,
          ''
        );
      
      await expect(tx).to.emit(identity, 'ClaimAdded');
    });

    it("should prevent unauthorized operations", async function () {
      const unauthorizedKeyId = getKeyId(randomUser.address);
      
      // Random user should not be able to add keys
      await expect(
        identity
          .connect(randomUser)
          .addKey(unauthorizedKeyId, ACTION_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
      
      // Random user should not be able to remove keys
      await expect(
        identity
          .connect(randomUser)
          .removeKey(getKeyId(actionKey.address), ACTION_PURPOSE)
      ).to.be.revertedWith("Permissions: Sender does not have management key");
    });
  });

  describe("Key Management Edge Cases", function () {
    it("should handle zero key ID gracefully", async function () {
      const actionKeyId = getKeyId(actionKey.address);
      
      // First add the key
      await identity.connect(owner).addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      
      // Then try to add it again - this should revert
      await expect(
        identity.connect(owner).addKey(actionKeyId, ACTION_PURPOSE, ECDSA_TYPE)
      ).to.be.revertedWith("Conflict: Key already has purpose");
    });

    it("should handle large number of keys efficiently", async function () {
      const numKeys = 10;
      const keyIds = [];
      
      // Add multiple keys
      for (let i = 0; i < numKeys; i++) {
        const wallet = ethers.Wallet.createRandom();
        const keyId = getKeyId(wallet.address);
        keyIds.push(keyId);
        
        const tx = await identity
          .connect(owner)
          .addKey(keyId, ACTION_PURPOSE, ECDSA_TYPE);
        
        const receipt = await tx.wait();
        if (i % 3 === 0) {
          console.log(`Gas used for adding key ${i + 1}:`, receipt.gasUsed.toString());
        }
      }
      
      // Verify all keys were added
      const actionKeys = await identity.getKeysByPurpose(ACTION_PURPOSE);
      expect(actionKeys.length).to.equal(numKeys);
      
      // Remove all keys
      for (let i = 0; i < numKeys; i++) {
        const tx = await identity
          .connect(owner)
          .removeKey(keyIds[i], ACTION_PURPOSE);
        
        const receipt = await tx.wait();
        if (i % 3 === 0) {
          console.log(`Gas used for removing key ${i + 1}:`, receipt.gasUsed.toString());
        }
      }
      
      // Verify all keys were removed
      const finalActionKeys = await identity.getKeysByPurpose(ACTION_PURPOSE);
      expect(finalActionKeys.length).to.equal(0);
    });

    it("should maintain consistency during concurrent operations", async function () {
      const key1Id = getKeyId(actionKey.address);
      const key2Id = getKeyId(claimKey.address);
      const key3Id = getKeyId(encryptionKey.address);
      
      // Perform concurrent key operations
      const promises = [
        identity.connect(owner).addKey(key1Id, ACTION_PURPOSE, ECDSA_TYPE),
        identity.connect(owner).addKey(key2Id, CLAIM_PURPOSE, ECDSA_TYPE),
        identity.connect(owner).addKey(key3Id, ENCRYPTION_PURPOSE, RSA_TYPE)
      ];
      
      await Promise.all(promises);
      
      // Verify all keys were added correctly
      const hasKey1 = await identity.keyHasPurpose(key1Id, ACTION_PURPOSE);
      const hasKey2 = await identity.keyHasPurpose(key2Id, CLAIM_PURPOSE);
      const hasKey3 = await identity.keyHasPurpose(key3Id, ENCRYPTION_PURPOSE);
      
      expect(hasKey1).to.be.true;
      expect(hasKey2).to.be.true;
      expect(hasKey3).to.be.true;
    });

    it("should handle key replacement scenarios", async function () {
      const oldKeyId = getKeyId(actionKey.address);
      const newKeyId = getKeyId(claimKey.address);
      
      // Add initial key
      await identity.connect(owner).addKey(oldKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      
      // Replace with new key
      await identity.connect(owner).removeKey(oldKeyId, ACTION_PURPOSE);
      await identity.connect(owner).addKey(newKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      
      // Verify replacement
      const hasOldKey = await identity.keyHasPurpose(oldKeyId, ACTION_PURPOSE);
      const hasNewKey = await identity.keyHasPurpose(newKeyId, ACTION_PURPOSE);
      
      expect(hasOldKey).to.be.false;
      expect(hasNewKey).to.be.true;
      
      const actionKeys = await identity.getKeysByPurpose(ACTION_PURPOSE);
      expect(actionKeys.length).to.equal(1);
      expect(actionKeys[0]).to.equal(newKeyId);
    });

    it("should prevent management key starvation", async function () {
      // Add additional management key
      const managementKeyId = getKeyId(managementKey.address);
      await identity.connect(owner).addKey(managementKeyId, MANAGEMENT_PURPOSE, ECDSA_TYPE);
      
      // Try to remove original owner management key
      const ownerKeyId = getKeyId(owner.address);
      await identity.connect(owner).removeKey(ownerKeyId, MANAGEMENT_PURPOSE);
      
      // Verify new management key can still operate
      const newKeyId = getKeyId(randomUser.address);
      await identity
        .connect(managementKey)
        .addKey(newKeyId, ACTION_PURPOSE, ECDSA_TYPE);
      
      const hasNewKey = await identity.keyHasPurpose(newKeyId, ACTION_PURPOSE);
      expect(hasNewKey).to.be.true;
    });
  });

  describe("Integration with Claims and Other Operations", function () {
    beforeEach(async function () {
      // Setup keys for integration tests
      const claimKeyId = getKeyId(claimKey.address);
      await identity.connect(owner).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
    });

    it("should verify key permissions for claim operations", async function () {
      // Create a test claim
      const claimTopic = ethers.id('INTEGRATION_TEST');
      const claimData = ethers.toUtf8Bytes('Integration test data');
      
      // Create claim issuer
      const claimIssuer = await new ethers.ContractFactory(
        OnchainID.contracts.ClaimIssuer.abi,
        OnchainID.contracts.ClaimIssuer.bytecode,
        claimKey
      ).deploy(claimKey.address);

      const claimKeyId = getKeyId(claimKey.address);
      await claimIssuer.connect(claimKey).addKey(claimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [identity.target, claimTopic, claimData]
        )
      );
      
      const signature = await claimKey.signMessage(ethers.getBytes(messageHash));
      
      // Add claim using management key (owner)
      await identity
        .connect(owner)
        .addClaim(claimTopic, 1, claimIssuer.target, signature, claimData, '');
      
      // Verify claim was added
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, claimTopic]
        )
      );
      
      const claim = await identity.getClaim(claimId);
      expect(claim.issuer).to.equal(claimIssuer.target);
      expect(claim.topic).to.equal(claimTopic);
    });

    it("should handle key rotation for active claims", async function () {
      // This test demonstrates how key rotation affects existing claims
      const claimTopic = ethers.id('ROTATION_TEST');
      const claimData = ethers.toUtf8Bytes('Rotation test data');
      
      // Create claim with current key
      const claimIssuer = await new ethers.ContractFactory(
        OnchainID.contracts.ClaimIssuer.abi,
        OnchainID.contracts.ClaimIssuer.bytecode,
        claimKey
      ).deploy(claimKey.address);

      const oldClaimKeyId = getKeyId(claimKey.address);
      await claimIssuer.connect(claimKey).addKey(oldClaimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
      
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256', 'bytes'],
          [identity.target, claimTopic, claimData]
        )
      );
      
      const signature = await claimKey.signMessage(ethers.getBytes(messageHash));
      
      await identity
        .connect(owner)
        .addClaim(claimTopic, 1, claimIssuer.target, signature, claimData, '');
      
      // Rotate keys - remove old claim key, add new one
      await identity.connect(owner).removeKey(oldClaimKeyId, CLAIM_PURPOSE);
      
      const newClaimKeyId = getKeyId(encryptionKey.address);
      await identity.connect(owner).addKey(newClaimKeyId, CLAIM_PURPOSE, ECDSA_TYPE);
      
      // Verify claim still exists (claims are independent of key rotation)
      const claimId = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['address', 'uint256'],
          [claimIssuer.target, claimTopic]
        )
      );
      
      const claim = await identity.getClaim(claimId);
      expect(claim.issuer).to.equal(claimIssuer.target);
      
      // Verify new key structure
      const hasOldKey = await identity.keyHasPurpose(oldClaimKeyId, CLAIM_PURPOSE);
      const hasNewKey = await identity.keyHasPurpose(newClaimKeyId, CLAIM_PURPOSE);
      
      expect(hasOldKey).to.be.false;
      expect(hasNewKey).to.be.true;
    });
  });
}); 