const { ethers } = require('ethers');
const ClaimRequest = require('../../model/schema/claimRequest');
const { contracts: { Identity } } = require('@onchain-id/solidity');
const tokenAbi = require('../../artifacts/contracts/token/Token.sol/Token.json').abi;
const { getKey } = require('../../scripts/integration/FrontendIntegration/addKey');
const { signClaim } = require('../../scripts/sequences/signClaim');
const { addClaim } = require('../../scripts/sequences/addClaim');
require('dotenv').config();

const sepoliaRpcUrl = process.env.SEPOLIA_RPC_URL;
const issuerPrivateKey = process.env.CLAIM_ISSUER_PK; // Claim issuer private key for signing on demo

if (!sepoliaRpcUrl) throw new Error('SEPOLIA_RPC_URL missing');
if (!issuerPrivateKey) console.warn('[WARN] CLAIM_ISSUER_PK not set; signing endpoints will fail');

const provider = new ethers.JsonRpcProvider(sepoliaRpcUrl);
const issuerWallet = issuerPrivateKey ? new ethers.Wallet(issuerPrivateKey, provider) : null;

// Create a new claim request by investor
const createClaimRequest = async (req, res) => {
  try {
    const { investorWallet, identityAddress, tokenAddress, issuerAddress, claimTopic } = req.body;
    if (!investorWallet || !identityAddress || !tokenAddress || !claimTopic) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const existing = await ClaimRequest.findOne({ investorWallet, tokenAddress, issuerAddress: issuerAddress || { $exists: false }, claimTopic, status: { $in: ['PENDING', 'KEY_ADDED'] } });
    if (existing) {
      return res.status(200).json({ success: true, data: existing, message: 'Existing request in progress' });
    }

    const created = await ClaimRequest.create({ investorWallet, identityAddress, tokenAddress, issuerAddress, claimTopic });
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    console.error('createClaimRequest error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to create claim request' });
  }
};

// Add issuer key to investor identity (must be executed by investor wallet in ideal flow; demo uses server signer if configured)
const addIssuerKeyToIdentity = async (req, res) => {
  // try {
  //   const { requestId } = req.params;
  //   const request = await ClaimRequest.findById(requestId);
  //   if (!request) return res.status(404).json({ success: false, error: 'Request not found' });

  //   const identity = new ethers.Contract(request.identityAddress, Identity.abi, provider);

  //   // Compute key for issuer
  //   const key = await getKey(request.issuerAddress);

  //   // NOTE: In production, this TX should be initiated by the investor signer.
  //   // Here we attempt with issuerWallet if it has permissions; otherwise this will revert.
  //   if (!issuerWallet) return res.status(500).json({ success: false, error: 'Issuer wallet not configured' });

  //   const tx = await identity.connect(issuerWallet).addKey(key, 3, 1);
  //   const receipt = await tx.wait();

  //   request.status = 'KEY_ADDED';
  //   request.txHash = receipt?.hash || request.txHash;
  //   await request.save();

  //   return res.json({ success: true, data: request });
  // } catch (error) {
  //   console.error('addIssuerKeyToIdentity error:', error);
  //   res.status(500).json({ success: false, error: error.message || 'Failed to add issuer key' });
  // }
};

// Issuer signs claim for the request
const signClaimForRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await ClaimRequest.findById(requestId);
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    if (!issuerWallet) return res.status(500).json({ success: false, error: 'Issuer wallet not configured' });

    const claim = await signClaim(issuerWallet.address, request.identityAddress, issuerWallet);

    request.signature = claim.signature;
    request.claimData = claim.data;
    request.uri = claim.uri;
    request.status = 'SIGNED';
    await request.save();

    return res.json({ success: true, data: request });
  } catch (error) {
    console.error('signClaimForRequest error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to sign claim' });
  }
};

// Issuer adds the signed claim to the investor identity
const addClaimToIdentity = async (req, res) => {
  try {
    const { requestId } = req.params;
    const request = await ClaimRequest.findById(requestId);
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    if (!issuerWallet) return res.status(500).json({ success: false, error: 'Issuer wallet not configured' });

    const claimForUser = {
      data: request.claimData,
      issuer: request.issuerAddress,
      topic: request.claimTopic,
      scheme: 1,
      identity: request.identityAddress,
      signature: request.signature,
      uri: request.uri || 'https://example.com'
    };

    await addClaim(request.identityAddress, claimForUser, issuerWallet);

    request.status = 'ADDED';
    await request.save();

    return res.json({ success: true, data: request });
  } catch (error) {
    console.error('addClaimToIdentity error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to add claim' });
  }
};

// List requests for a given issuer
const listIssuerRequests = async (req, res) => {
  try {
    const { issuerAddress, status } = req.query;
    console.log(issuerAddress, status, "here is a issuer address and status");
    const filter = {};
    if (issuerAddress) filter.issuerAddress = issuerAddress;
    if (status) filter.status = status;
    
    const requests = await ClaimRequest.find(filter).sort({ createdAt: -1 });
    console.log(requests, "here is a issuer address and status");
    return res.status(200).json({ success: true, data: requests });
  } catch (error) {
    console.error('listIssuerRequests error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to list requests' });
  }
};

const removeClaimTopicfromTokenRegistry = async (req, res) => {
  try {
    const { tokenAddress, claimTopic } = req.body;
    const token = new ethers.Contract(tokenAddress, tokenAbi, provider);
    const tokenIdentityRegistry = await token.identityRegistry();
    const identityRegistry = new ethers.Contract(
      tokenIdentityRegistry,
      [
        "function topicsRegistry() view returns (address)",
        "function issuersRegistry() view returns (address)",
      ],
      provider
    );
    const topicsRegistryAddress = await identityRegistry.topicsRegistry();

    const topicsRegistry = new ethers.Contract(
      topicsRegistryAddress, 
      ["function getClaimTopics() view returns (uint256[])"],
      provider
    );
    
    const tx = await topicsRegistry.removeClaimTopic(claimTopic);
    await tx.wait();
    return res.json({ success: true, data: tx });
  } catch (error) {
    console.error('removeClaimTopicfromTokenRegistry error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to remove claim topic from token registry' });
  }
}

module.exports = {
  createClaimRequest,
  addIssuerKeyToIdentity,
  signClaimForRequest,
  addClaimToIdentity,
  listIssuerRequests,
}; 