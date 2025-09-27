const { ethers } = require('ethers');

// Minimal ABIs
const TOKEN_MIN_ABI = [
  'function identityRegistry() view returns (address)'
];
const IDENTITY_MIN_ABI = [
  'function getClaimIdsByTopic(uint256 _topic) view returns (bytes32[])',
  'function getClaim(bytes32 _claimId) view returns (uint256 topic, uint256 scheme, address issuer, bytes signature, bytes data, string uri)'
];
const IDENTITY_FACTORY_MIN_ABI = [
  'function getIdentity(address _wallet) view returns (address)'
];
const IDENTITY_REGISTRY_MIN_ABI = [
  'function topicsRegistry() view returns (address)',
  'function issuersRegistry() view returns (address)'
];
const TOPICS_REGISTRY_MIN_ABI = [
  'function getClaimTopics() view returns (uint256[])'
];
const ISSUERS_REGISTRY_MIN_ABI = [
  'function getTrustedIssuers() view returns (address[])',
  // Some deployments use getTrustedClaimTopics, some getTrustedIssuerClaimTopics
  'function getTrustedClaimTopics(address issuer) view returns (uint256[])',
  'function getTrustedIssuerClaimTopics(address issuer) view returns (uint256[])'
];

const normalizeAddress = (value) => {
  if (typeof value !== 'string') throw new Error('address must be a string');
  const trimmed = value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
    throw new Error(`invalid address format: ${value}`);
  }
  return trimmed.toLowerCase();
};

const toSafeNumber = (value) => {
  try {
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : value.toString();
  } catch {
    return value.toString();
  }
};

async function resolveIdentity(walletAddress, provider, identityFactoryAddress) {
  const factory = new ethers.Contract(
    identityFactoryAddress,
    IDENTITY_FACTORY_MIN_ABI,
    provider
  );
  return await factory.getIdentity(walletAddress);
}

async function getRegistries(tokenAddress, provider) {
  const token = new ethers.Contract(tokenAddress, TOKEN_MIN_ABI, provider);
  const identityRegistryAddress = await token.identityRegistry();
  if (!identityRegistryAddress || identityRegistryAddress === ethers.ZeroAddress) {
    return { identityRegistryAddress: ethers.ZeroAddress, topicsRegistryAddress: null, issuersRegistryAddress: null };
  }
  const identityRegistry = new ethers.Contract(
    identityRegistryAddress,
    IDENTITY_REGISTRY_MIN_ABI,
    provider
  );
  const [topicsRegistryAddress, issuersRegistryAddress] = await Promise.all([
    identityRegistry.topicsRegistry(),
    identityRegistry.issuersRegistry()
  ]);
  return { identityRegistryAddress, topicsRegistryAddress, issuersRegistryAddress };
}

async function getRequiredTopics(topicsRegistryAddress, provider) {
  const topicsRegistry = new ethers.Contract(
    topicsRegistryAddress,
    TOPICS_REGISTRY_MIN_ABI,
    provider
  );
  const topics = await topicsRegistry.getClaimTopics();
  return topics.map((t) => ethers.toBigInt(t));
}

async function getTrustedIssuersWithTopics(issuersRegistryAddress, provider) {
  const issuersRegistry = new ethers.Contract(
    issuersRegistryAddress,
    ISSUERS_REGISTRY_MIN_ABI,
    provider
  );
  const issuers = await issuersRegistry.getTrustedIssuers();
  const results = {};
  for (const issuer of issuers) {
    let topics;
    try {
      topics = await issuersRegistry.getTrustedClaimTopics(issuer);
    } catch (e) {
      topics = await issuersRegistry.getTrustedIssuerClaimTopics(issuer);
    }
    results[issuer.toLowerCase()] = (topics || []).map((t) => ethers.toBigInt(t));
  }
  return results;
}

async function getUserClaimsByTopic(identityAddress, topicBigInt, provider) {
  const identity = new ethers.Contract(identityAddress, IDENTITY_MIN_ABI, provider);
  const claimIds = await identity.getClaimIdsByTopic(topicBigInt);
  const claims = [];
  for (const claimId of claimIds) {
    try {
      const claim = await identity.getClaim(claimId);
      claims.push({
        claimId,
        topic: ethers.toBigInt(claim.topic),
        scheme: toSafeNumber(claim.scheme),
        issuer: claim.issuer,
        data: claim.data,
        uri: claim.uri
      });
    } catch (e) {
      // skip bad claims
    }
  }
  return claims;
}

function getTopicName(topic) {
  const topicNames = {
    1: 'KYC',
    2: 'AML',
    3: 'Accredited Investor',
    4: 'Age Verification',
    5: 'Country Verification',
    6: 'Identity Verification',
    7: 'Credit Check',
    8: 'Income Verification'
  };
  return topicNames[topic] || `Topic ${topic}`;
}

async function checkEligibility({ walletAddress, tokenAddress, provider, identityFactoryAddress, bytecodeCheck = true }) {
  const wallet = normalizeAddress(walletAddress);
  const token = normalizeAddress(tokenAddress);

  if (bytecodeCheck) {
    const bytecode = await provider.getCode(token);
    if (bytecode === '0x') {
      return {
        success: false,
        data: {
          eligible: false,
          hasIdentity: false,
          reason: 'Provided tokenAddress has no bytecode (not a contract)',
          requiredClaims: [],
          userClaims: [],
          missingClaims: [],
          trustedIssuers: []
        }
      };
    }
  }

  const identityAddress = await resolveIdentity(wallet, provider, identityFactoryAddress);
  if (identityAddress === ethers.ZeroAddress) {
    return {
      success: true,
      data: {
        eligible: false,
        hasIdentity: false,
        reason: 'No OnChainID found',
        requiredClaims: [],
        userClaims: [],
        missingClaims: [],
        trustedIssuers: []
      }
    };
  }

  const { identityRegistryAddress, topicsRegistryAddress, issuersRegistryAddress } = await getRegistries(token, provider);
  if (!identityRegistryAddress || identityRegistryAddress === ethers.ZeroAddress) {
    return {
      success: true,
      data: {
        eligible: false,
        hasIdentity: true,
        identityAddress,
        requiredClaims: [],
        userClaims: [],
        missingClaims: [],
        trustedIssuers: [],
        reason: 'Token has no IdentityRegistry configured'
      }
    };
  }

  const [requiredTopicsBig, issuerToTopicsMap] = await Promise.all([
    getRequiredTopics(topicsRegistryAddress, provider),
    getTrustedIssuersWithTopics(issuersRegistryAddress, provider)
  ]);

  const userValidClaims = [];
  const missingTopics = [];

  for (const topicBig of requiredTopicsBig) {
    const claims = await getUserClaimsByTopic(identityAddress, topicBig, provider);
    let hasValid = false;
    for (const c of claims) {
      const issuerLower = c.issuer.toLowerCase();
      const issuerTopics = issuerToTopicsMap[issuerLower] || [];
      if (issuerTopics.find((t) => t === topicBig)) {
        hasValid = true;
        userValidClaims.push({
          topic: toSafeNumber(topicBig),
          topicName: getTopicName(Number(toSafeNumber(topicBig))),
          issuer: c.issuer,
          claimId: c.claimId
        });
        break;
      }
    }
    if (!hasValid) {
      const safeTopic = toSafeNumber(topicBig);
      missingTopics.push({ topic: safeTopic, topicName: getTopicName(Number(safeTopic)) });
    }
  }

  const eligible = missingTopics.length === 0;
  const trustedIssuersList = Object.entries(issuerToTopicsMap).map(([address, topics]) => ({
    address,
    topics: topics.map((t) => toSafeNumber(t))
  }));

  return {
    success: true,
    data: {
      eligible,
      hasIdentity: true,
      identityAddress,
      requiredClaims: requiredTopicsBig.map((t) => ({ topic: toSafeNumber(t), topicName: getTopicName(Number(toSafeNumber(t))) })),
      userClaims: userValidClaims,
      missingClaims: missingTopics,
      trustedIssuers: trustedIssuersList,
      reason: eligible ? 'All requirements met' : `Missing required claims: ${missingTopics.map((t) => t.topicName).join(', ')}`
    }
  };
}

module.exports = {
  normalizeAddress,
  resolveIdentity,
  getRegistries,
  getRequiredTopics,
  getTrustedIssuersWithTopics,
  getUserClaimsByTopic,
  checkEligibility
}; 