const { ethers } = require("ethers");
require("dotenv").config();
const gatewayAbi =
  require("../../deployedData/sepolia/implementationAuthority.json").gateway
    .interface.fragments;
const idFactoryAbi =
  require("../../deployedData/sepolia/identityFactory.json").identityFactoryAbi;
const identityFactoryAddress =
  require("../../deployedData/sepolia/identityFactory.json").identityFactory
    .target;

const {
  createKYC: createKYCService,
  getKYCByWallet: getKYCByWalletService,
  getKYCById: getKYCByIdService,
  getAllKYC: getAllKYCService,
  updateKYCStatus: updateKYCStatusService,
  deleteKYC: deleteKYCService,
  getKYCStats: getKYCStatsService,
  checkKYCExists,
  checkEmailExists,
} = require("../../services/kycService");
const multer = require("multer");
require("dotenv").config();
const path = require("path");
const {
  deployIdentity,
} = require("../../scripts/integration/idFactoryFunctionalities");
const { addKey } = require("../../scripts/sequences/addKey");
const fs = require("fs").promises;

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = "uploads/kyc";
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname)
    );
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf/;
    const extname = allowedTypes.test(
      path.extname(file.originalname).toLowerCase()
    );
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error("Only image (jpeg, jpg, png) and PDF files are allowed"));
    }
  },
});

// Get multer upload middleware
const getUploadMiddleware = () => {
  return upload.fields([
    { name: "idDocument", maxCount: 1 },
    { name: "addressProof", maxCount: 1 },
  ]);
};

const provider = new ethers.JsonRpcProvider(
  "https://eth-sepolia.g.alchemy.com/v2/iTjmSIGowoVe_izFhSIcCWxXtj1UYFQO"
);
const signer = new ethers.Wallet(
  process.env.DEPLOYER,
  provider
);

const createOnChainId = async (req, res) => {
  try {
    const { walletAddress } = req.params;
    const response = await deployIdentity(
      identityFactoryAddress,
      walletAddress,
      signer
    );
    
    res.status(200).json({
      success: true,
      message: "OnChainID created successfully",
      data: response,
    });
  } catch (error) {
    console.error("OnChainID creation error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to create OnChainID",
    });
  }
};

const addTrustedIssuerKeyToIdentity = async (req, res) => {
  try {
    const { walletAddress } = req.params;
    const { identityAddress, claimIssuerAddress } = req.body;

    const response = await addKey(identityAddress, claimIssuerAddress, signer);
    console.log(response, "here is a response");
    res.status(200).json({
      success: true,
      message: "Trusted issuer key added to identity successfully",
      data: response,
    });
  } catch (error) {
    console.error("Add trusted issuer key to identity error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to add trusted issuer key to identity",
    });
  }
};
const createKYC = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      dateOfBirth,
      gender,
      nationality,
      address,
      city,
      country,
      idType,
      idNumber,
      occupation,
      annualIncome,
      walletAddress,
    } = req.body;

    // Setup contract interfaces
    const idFactoryInterface = new ethers.Interface([
      "function getIdentity(address _wallet) view returns (address)",
    ]);
    const data = idFactoryInterface.encodeFunctionData("getIdentity", [
      walletAddress,
    ]);

    const gateway = new ethers.Contract(GATEWAY_ADDRESS, gatewayAbi, signer);
    let identityAddress = await gateway.callFactory(data);

    // Check for ONCHAINID
    if (identityAddress !== ethers.ZeroAddress) {
      const identity = new ethers.Contract(
        identityAddress,
        [
          "function getClaimIdsByTopic(uint256 _topic) view returns (bytes32[])",
          "function getClaim(bytes32 _claimId) view returns (uint256 topic, uint256 scheme, address issuer, bytes signature, bytes data, string uri)",
        ],
        provider
      );

      // 1. Get IdentityRegistry from token contract
      const token = new ethers.Contract(TOKEN_ADDRESS, tokenAbi, provider);
      const identityRegistryAddress = await token.identityRegistry();
      const identityRegistry = new ethers.Contract(
        identityRegistryAddress,
        [
          "function topicsRegistry() view returns (address)",
          "function issuersRegistry() view returns (address)",
        ],
        provider
      );

      // 2. Get required claim topics
      const topicsRegistryAddress = await identityRegistry.topicsRegistry();
      const topicsRegistry = new ethers.Contract(
        topicsRegistryAddress,
        ["function getClaimTopics() view returns (uint256[])"],
        provider
      );
      const requiredTopics = await topicsRegistry.getClaimTopics();

      // 3. Get trusted issuers
      const issuersRegistryAddress = await identityRegistry.issuersRegistry();
      const issuersRegistry = new ethers.Contract(
        issuersRegistryAddress,
        [
          "function getTrustedIssuers() view returns (address[])",
          "function getTrustedClaimTopics(address issuer) view returns (uint256[])",
        ],
        provider
      );
      const trustedIssuers = await issuersRegistry.getTrustedIssuers();

      // 4. Validate user claims for each required topic
      for (const topic of requiredTopics) {
        const claimIds = await identity.getClaimIdsByTopic(topic);
        let valid = false;

        for (const id of claimIds) {
          const claim = await identity.getClaim(id);
          for (const issuer of trustedIssuers) {
            const issuerTopics = await issuersRegistry.getTrustedClaimTopics(
              issuer
            );
            if (
              claim.issuer.toLowerCase() === issuer.toLowerCase() &&
              issuerTopics.map(Number).includes(Number(topic))
            ) {
              valid = true;
              break;
            }
          }
          if (valid) break;
        }

        if (!valid) {
          return res.status(400).json({
            success: false,
            error: `Missing or invalid claim for required topic ${topic}`,
          });
        }
      }

      const existingKYC = await checkKYCExists(walletAddress);
      if (existingKYC) {
        return res.status(400).json({
          success: false,
          error: "KYC application already exists for this wallet address",
        });
      }
    } else {
      // Deploy ONCHAINID if not found
      const signature = await signer.signMessage("first_kyc_application");
      const expiryTime = Math.floor(Date.now() / 1000) + 86400;

      const tx = await gateway.deployIdentityWithSalt(
        walletAddress,
        "kyc_application_salt",
        expiryTime,
        signature,
        {
          gasLimit: 700000,
          gasPrice: ethers.parseUnits("20", "gwei"),
        }
      );

      const receipt = await tx.wait();
      identityAddress = receipt.logs[0]?.address || ethers.ZeroAddress;
    }

    // Email check
    const existingEmail = await checkEmailExists(email);
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        error: "Email address is already registered",
      });
    }

    // File uploads
    let idDocumentUrl = "";
    let addressProofUrl = "";

    if (req.files?.idDocument?.[0]) {
      idDocumentUrl = `/uploads/kyc/${req.files.idDocument[0].filename}`;
    }
    if (req.files?.addressProof?.[0]) {
      addressProofUrl = `/uploads/kyc/${req.files.addressProof[0].filename}`;
    }

    if (!idDocumentUrl || !addressProofUrl) {
      return res.status(400).json({
        success: false,
        error: "ID and Address proof documents are required",
      });
    }

    const kycData = {
      firstName,
      lastName,
      email,
      phone,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
      gender,
      nationality,
      address,
      city,
      country,
      idType,
      idNumber,
      occupation,
      annualIncome,
      walletAddress,
      onChainId: identityAddress,
      idDocumentUrl,
      addressProofUrl,
    };

    const savedKYC = await createKYCService(kycData);

    return res.status(201).json({
      success: true,
      message: "KYC application submitted successfully",
      data: {
        id: savedKYC._id,
        status: savedKYC.status,
        fullName: savedKYC.fullName,
        email: savedKYC.email,
        walletAddress: savedKYC.walletAddress,
        submittedAt: savedKYC.createdAt,
      },
    });
  } catch (error) {
    console.error("KYC creation error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Failed to create KYC application",
    });
  }
};

// Get KYC by wallet address
const getKYCByWallet = async (req, res) => {
  try {
    const { walletAddress } = req.params;

    const kyc = await getKYCByWalletService(walletAddress);

    if (!kyc) {
      return res.status(404).json({
        success: false,
        error: "KYC application not found",
      });
    }

    res.json({
      success: true,
      data: kyc,
    });
  } catch (error) {
    console.error("Get KYC error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to retrieve KYC application",
    });
  }
};
const getIdentityStatus = async (req, res) => {
  try {
    const { walletAddress } = req.params;

    const identityContract = new ethers.Contract(
      "0x2911E433a390c017591cb078C68a17960fd654ea",
      idFactoryAbi,
      signer
    );
    const identityStatus = await identityContract.getIdentity(walletAddress);
    console.log(identityStatus, "here is a identity status");

    res.json({
      success: true,
      data: identityStatus,
    });
  } catch (error) {
    console.error("Get identity status error:", error);
  }
};
// Get KYC by ID (admin only)
const getKYCById = async (req, res) => {
  try {
    const { id } = req.params;

    const kyc = await getKYCByIdService(id);

    if (!kyc) {
      return res.status(404).json({
        success: false,
        error: "KYC application not found",
      });
    }

    res.json({
      success: true,
      data: kyc,
    });
  } catch (error) {
    console.error("Get KYC by ID error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to retrieve KYC application",
    });
  }
};

// Get all KYC applications (admin only)
const getAllKYC = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const pagination = { page, limit, status, search, sortBy, sortOrder };
    const result = await getAllKYCService({}, pagination);

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error("Get all KYC error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to retrieve KYC applications",
    });
  }
};

// Update KYC status (admin only)
const updateKYCStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason, notes } = req.body;

    if (!["PENDING", "APPROVED", "REJECTED", "UNDER_REVIEW"].includes(status)) {
      return res.status(400).json({
        success: false,
        error: "Invalid status value",
      });
    }

    const updateData = {
      status,
      reviewedAt: new Date(),
      notes,
    };

    if (status === "REJECTED" && rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    const kyc = await updateKYCStatusService(id, updateData);

    if (!kyc) {
      return res.status(404).json({
        success: false,
        error: "KYC application not found",
      });
    }

    res.json({
      success: true,
      message: "KYC status updated successfully",
      data: {
        id: kyc._id,
        status: kyc.status,
        fullName: kyc.fullName,
        email: kyc.email,
        walletAddress: kyc.walletAddress,
        reviewedAt: kyc.reviewedAt,
      },
    });
  } catch (error) {
    console.error("Update KYC status error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to update KYC status",
    });
  }
};

// Delete KYC application (admin only)
const deleteKYC = async (req, res) => {
  try {
    const { id } = req.params;

    const kyc = await getKYCByIdService(id);
    if (!kyc) {
      return res.status(404).json({
        success: false,
        error: "KYC application not found",
      });
    }

    // Delete associated files
    if (kyc.idDocumentUrl) {
      const idDocPath = path.join(process.cwd(), kyc.idDocumentUrl);
      try {
        await fs.unlink(idDocPath);
      } catch (fileError) {
        console.error("Error deleting ID document:", fileError);
      }
    }

    if (kyc.addressProofUrl) {
      const addressProofPath = path.join(process.cwd(), kyc.addressProofUrl);
      try {
        await fs.unlink(addressProofPath);
      } catch (fileError) {
        console.error("Error deleting address proof:", fileError);
      }
    }

    await deleteKYCService(id);

    res.json({
      success: true,
      message: "KYC application deleted successfully",
    });
  } catch (error) {
    console.error("Delete KYC error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to delete KYC application",
    });
  }
};

// Get KYC statistics (admin only)
const getKYCStats = async (req, res) => {
  try {
    const stats = await getKYCStatsService();

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Get KYC stats error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to retrieve KYC statistics",
    });
  }
};

// Constants that should be defined at the top
const GATEWAY_ADDRESS = "0xbdef05068A871a20a5b079C5DE5fB1b530a6D539";
const TOKEN_ADDRESS = "0xF2eb72851a5CA110bc652C5CA17F49C7114F1e5e"; // This should be dynamic based on token

// Simple in-memory cache for registry data to reduce RPC calls
// key: identityRegistryAddress -> { requiredTopics: number[], issuerToTopics: Record<string, number[]>, cachedAt: number }
const registryDataCache = new Map();

// Helper: normalize and validate Ethereum address (accepts all-lowercase to bypass checksum issues)
const normalizeAddressOrThrow = (value) => {
  if (typeof value !== "string") throw new Error("address must be a string");
  const trimmed = value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
    throw new Error(`invalid address format: ${value}`);
  }
  // Force lowercase to avoid mixed-case checksum errors from client inputs
  return trimmed.toLowerCase();
};

// Get OnChainID details and claims for a wallet
const getOnChainIdDetails = async (req, res) => {
  try {
    const { walletAddress } = req.params;

    const identityFactoryAbi = [
      "function getIdentity(address _wallet) view returns (address)",
    ];
    const factory = new ethers.Contract(
      identityFactoryAddress,
      identityFactoryAbi,
      provider
    );
    const identityAddress = await factory.getIdentity(walletAddress);

    if (identityAddress === ethers.ZeroAddress) {
      return res.json({
        success: true,
        data: {
          hasIdentity: false,
          identityAddress: null,
          claims: [],
          message: "No OnChainID found for this wallet",
        },
      });
    }

    // Get identity contract
    const identity = new ethers.Contract(
      identityAddress,
      [
        "function getClaimIdsByTopic(uint256 _topic) view returns (bytes32[])",
        "function getClaim(bytes32 _claimId) view returns (uint256 topic, uint256 scheme, address issuer, bytes signature, bytes data, string uri)",
        "function getClaimsByTopic(uint256 _topic) view returns (bytes32[])",
      ],
      provider
    );

    // Get all claims (common topics: 1=KYC, 2=AML, 3=Accredited Investor, etc.)
    const commonTopics = [1, 2, 3, 4, 5]; // Add more as needed
    const userClaims = [];

    for (const topic of commonTopics) {
      try {
        const claimIds = await identity.getClaimIdsByTopic(topic);
        console.log(claimIds, "here is a claim ids", commonTopics);
        for (const claimId of claimIds) {
          try {
            const claim = await identity.getClaim(claimId);
            userClaims.push({
              claimId: claimId,
              topic: Number(claim.topic),
              scheme: Number(claim.scheme),
              issuer: claim.issuer,
              data: claim.data,
              uri: claim.uri,
              topicName: getTopicName(Number(claim.topic)),
            });
          } catch (claimError) {
            console.log(`Error getting claim ${claimId}:`, claimError.message);
          }
        }
      } catch (topicError) {
        console.log(
          `Error getting claims for topic ${topic}:`,
          topicError.message
        );
      }
    }

    res.json({
      success: true,
      data: {
        hasIdentity: true,
        identityAddress,
        claims: userClaims,
        totalClaims: userClaims.length,
      },
    });
  } catch (error) {
    console.error("Get OnChainID details error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to retrieve OnChainID details",
    });
  }
};

// Check eligibility for a specific token
const checkTokenEligibility = async (req, res) => {
  try {
    let { walletAddress, tokenAddress } = req.params;

    try {
      walletAddress = normalizeAddressOrThrow(walletAddress);
      tokenAddress = normalizeAddressOrThrow(tokenAddress);
    } catch (addrErr) {
      return res.status(400).json({ success: false, error: addrErr.message });
    }

    // Resolve user's OnChainID via IdentityFactory
    const identityFactoryMinimalAbi = [
      "function getIdentity(address _wallet) view returns (address)",
    ];
    const factory = new ethers.Contract(
      identityFactoryAddress,
      identityFactoryMinimalAbi,
      provider
    );
    const identityAddress = await factory.getIdentity(walletAddress);

    if (identityAddress === ethers.ZeroAddress) {
      return res.json({
        success: true,
        data: {
          eligible: false,
          hasIdentity: false,
          reason: "No OnChainID found",
          requiredClaims: [],
          userClaims: [],
          missingClaims: [],
          trustedIssuers: [],
        },
      });
    }

    // Verify tokenAddress is a contract
    const bytecode = await provider.getCode(tokenAddress);
    if (bytecode === "0x") {
      return res.status(400).json({
        success: false,
        error: "Provided tokenAddress has no bytecode (not a contract)",
      });
    }

    // Token -> IdentityRegistry
    const token = new ethers.Contract(
      tokenAddress,
      ["function identityRegistry() view returns (address)"],
      provider
    );

    let identityRegistryAddress;
    try {
      identityRegistryAddress = await token.identityRegistry();
    } catch (e) {
      const isDecodeError =
        e?.code === "BAD_DATA" ||
        e?.shortMessage?.includes("could not decode result data");
      if (isDecodeError) {
        return res.json({
          success: true,
          data: {
            eligible: false,
            hasIdentity: true,
            identityAddress,
            requiredClaims: [],
            userClaims: [],
            missingClaims: [],
            trustedIssuers: [],
            reason:
              "Token does not expose identityRegistry(); cannot evaluate compliance",
          },
        });
      }
      throw e;
    }

    if (!identityRegistryAddress || identityRegistryAddress === ethers.ZeroAddress) {
      return res.json({
        success: true,
        data: {
          eligible: false,
          hasIdentity: true,
          identityAddress,
          requiredClaims: [],
          userClaims: [],
          missingClaims: [],
          trustedIssuers: [],
          reason: "Token has no IdentityRegistry configured",
        },
      });
    }

    const identityRegistry = new ethers.Contract(
      identityRegistryAddress,
      [
        "function topicsRegistry() view returns (address)",
        "function issuersRegistry() view returns (address)",
      ],
      provider
    );

    // TTL for cache (ms)
    const CACHE_TTL_MS = 5 * 60 * 1000;
    const cacheKey = identityRegistryAddress.toLowerCase();
    let cached = registryDataCache.get(cacheKey);

    let requiredTopics;
    let issuerToTopicsObj;

    if (!cached || Date.now() - cached.cachedAt > CACHE_TTL_MS) {
      // Fetch registries
      const [topicsRegistryAddress, issuersRegistryAddress] = await Promise.all([
        identityRegistry.topicsRegistry(),
        identityRegistry.issuersRegistry(),
      ]);

      const topicsRegistry = new ethers.Contract(
        topicsRegistryAddress,
        ["function getClaimTopics() view returns (uint256[])"],
        provider
      );

      const issuersRegistry = new ethers.Contract(
        issuersRegistryAddress,
        [
          "function getTrustedIssuers() view returns (address[])",
          "function getTrustedIssuerClaimTopics(address issuer) view returns (uint256[])",
        ],
        provider
      );

      // Batch fetch required topics and trusted issuers
      const [fetchedRequiredTopics, trustedIssuers] = await Promise.all([
        topicsRegistry.getClaimTopics(),
        issuersRegistry.getTrustedIssuers(),
      ]);

      // Build issuer -> topics[] (numbers)
      const issuerTopicsArrays = await Promise.all(
        trustedIssuers.map((issuer) =>
          issuersRegistry.getTrustedIssuerClaimTopics(issuer)
        )
      );
      issuerToTopicsObj = {};
      trustedIssuers.forEach((issuer, idx) => {
        issuerToTopicsObj[issuer] = (issuerTopicsArrays[idx] || []).map((t) => t.toString());
      });

      requiredTopics = fetchedRequiredTopics.map((t) => t.toString());

      // Save to cache
      registryDataCache.set(cacheKey, {
        requiredTopics,
        issuerToTopics: issuerToTopicsObj,
        cachedAt: Date.now(),
      });
    } else {
      requiredTopics = cached.requiredTopics;
      issuerToTopicsObj = cached.issuerToTopics;
    }

    // Identity contract for reading claims
    const identity = new ethers.Contract(
      identityAddress,
      [
        "function getClaimIdsByTopic(uint256 _topic) view returns (bytes32[])",
        "function getClaim(bytes32 _claimId) view returns (uint256 topic, uint256 scheme, address issuer, bytes signature, bytes data, string uri)",
      ],
      provider
    );

    const userValidClaims = [];
    const missingTopics = [];

    // For each required topic, check if user has a claim from a trusted issuer for that topic
    if(requiredTopics.includes(1)){

      console.log(requiredTopics, "here is a required topics for armani");
    }
    for (const requiredTopic of requiredTopics) {
      let hasValidClaim = false;

      try {
        const claimIds = await identity.getClaimIdsByTopic(requiredTopic);
        for (const claimId of claimIds) {
          try {
            const claim = await identity.getClaim(claimId);
            const issuerLower = claim.issuer;
            const trustedTopicsForIssuer = issuerToTopicsObj[issuerLower] || [];

            if (trustedTopicsForIssuer.includes(Number(requiredTopic))) {
              hasValidClaim = true;
              userValidClaims.push({
                topic: (requiredTopic),
                topicName: getTopicName(Number(requiredTopic)),
                issuer: claim.issuer,
                claimId: claimId,
              });
              break;
            }
          } catch (claimError) {
            console.log(`Error checking claim ${claimId}:`, claimError.message);
          }
        }
      } catch (topicError) {
        console.log(`Error getting claims for topic ${requiredTopic}:`, topicError.message);
      }

      if (!hasValidClaim) {
        missingTopics.push({
          topic: (requiredTopic),
          topicName: getTopicName(Number(requiredTopic)),
        });
      }
    }

    const eligible = missingTopics.length === 0;

    // Return trusted issuers with their topics to help client show options
    const trustedIssuersList = Object.entries(issuerToTopicsObj).map(
      ([address, topics]) => ({ address, topics })
    );

    return res.json({
      success: true,
      data: {
        eligible,
        hasIdentity: true,
        identityAddress,
        requiredClaims: requiredTopics.map((t) => ({
          topic: (t),
          topicName: getTopicName(Number(t)),
        })),
        userClaims: userValidClaims,
        missingClaims: missingTopics,
        trustedIssuers: trustedIssuersList,
        reason: eligible
          ? "All requirements met"
          : `Missing required claims: ${missingTopics.map((t) => t.topicName).join(", ")}`,
      },
    });
  } catch (error) {
    console.error("Check token eligibility error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Failed to check token eligibility",
    });
  }
};

// Helper function to get topic names
const getTopicName = (topic) => {
  const topicNames = {
    1: "KYC",
    2: "AML",
    3: "Accredited Investor",
    4: "Age Verification",
    5: "Country Verification",
    6: "Identity Verification",
    7: "Credit Check",
    8: "Income Verification",
  };
  return topicNames[topic] || `Topic ${topic}`;
};

module.exports = {
  getUploadMiddleware,
  createKYC,
  getKYCByWallet,
  getKYCById,
  getAllKYC,
  updateKYCStatus,
  deleteKYC,
  getKYCStats,
  getIdentityStatus,
  getOnChainIdDetails,
  checkTokenEligibility,
  createOnChainId,
  addTrustedIssuerKeyToIdentity,
};
