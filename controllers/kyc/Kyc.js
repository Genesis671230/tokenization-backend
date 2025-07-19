const { ethers } = require('ethers');
const gatewayAbi = require('../../deployedData/sepolia/implementationAuthority.json').gateway.interface.fragments;
const idFactoryAbi = require('../../deployedData/sepolia/identityFactory.json').identityFactoryAbi;

const {
  createKYC: createKYCService,
  getKYCByWallet: getKYCByWalletService,
  getKYCById: getKYCByIdService,
  getAllKYC: getAllKYCService,
  updateKYCStatus: updateKYCStatusService,
  deleteKYC: deleteKYCService,
  getKYCStats: getKYCStatsService,
  checkKYCExists,
  checkEmailExists
} = require('../../services/kycService');
const multer = require('multer');
require('dotenv').config();
const path = require('path');
const fs = require('fs').promises;

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/kyc';
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image (jpeg, jpg, png) and PDF files are allowed'));
    }
  }
});

// Get multer upload middleware
const getUploadMiddleware = () => {
  return upload.fields([
    { name: 'idDocument', maxCount: 1 },
    { name: 'addressProof', maxCount: 1 }
  ]);
};

const provider = new ethers.JsonRpcProvider("https://eth-sepolia.g.alchemy.com/v2/iTjmSIGowoVe_izFhSIcCWxXtj1UYFQO")
const signer = new ethers.Wallet("7a393b4df7807af0c5795d393201a7469b45456fdcae1640efc6dfb205bc47db", provider);

// Create new KYC application
const createKYC = async (req, res) => {
  console.log(req.body,'here is a req body')

  try {
    const gateway = new ethers.Contract("0xbdef05068A871a20a5b079C5DE5fB1b530a6D539", gatewayAbi, signer);
    const signature = await signer.signMessage("first_kyc_application")
    console.log(signature,'here is a signature')
    
    // Calculate expiry time (24 hours from now)
    const currentTime = Math.floor(Date.now() / 1000); // Current time in seconds
    const expiryTime = currentTime + (24 * 60 * 60); // 24 hours from now
    
    const tx = await gateway.deployIdentityWithSalt(
      "0xD2E33B6ACDE32e80E6553270C349C9BC8E45aCf0",
      "kyc_application_salt", // salt - use a meaningful salt
      expiryTime, // signatureExpiry - use proper timestamp
      signature, // signature - the signed message
      {
        gasLimit: 500000, // Set gas limit
        gasPrice: ethers.parseUnits("20", "gwei") // Set gas price
      }
    )
    const receipt = await tx.wait()
    console.log(receipt,'here is a receipt')
    const onChainIdAddress = receipt
    console.log(onChainIdAddress.address,'here is a onChainIdAddress')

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
      onChainId
    } = req.body;

    // Check if KYC already exists for this wallet address
    const existingKYC = await checkKYCExists(walletAddress);
    if (existingKYC) {
      return res.status(400).json({
        success: false,
        error: 'KYC application already exists for this wallet address'
      });
    }

    // Check if email is already used
    const existingEmail = await checkEmailExists(email);
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        error: 'Email address is already registered'
      });
    }

    // Handle file uploads
    let idDocumentUrl = '';
    let addressProofUrl = '';

    if (req.files) {
      if (req.files.idDocument && req.files.idDocument[0]) {
        idDocumentUrl = `/uploads/kyc/${req.files.idDocument[0].filename}`;
      }
      if (req.files.addressProof && req.files.addressProof[0]) {
        addressProofUrl = `/uploads/kyc/${req.files.addressProof[0].filename}`;
      }
    }

    // Validate required files
    if (!idDocumentUrl) {
      return res.status(400).json({
        success: false,
        error: 'ID document is required'
      });
    }

    if (!addressProofUrl) {
      return res.status(400).json({
        success: false,
        error: 'Address proof document is required'
      });
    }

    // Create new KYC application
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
      idDocumentUrl: idDocumentUrl || null,
      addressProofUrl: addressProofUrl || null,
      walletAddress
    };

    const savedKYC = await createKYCService(kycData);
    console.log(savedKYC,'here is a saved kyc')
    res.status(201).json({
      success: true,
      message: 'KYC application submitted successfully',
      data: {
        id: savedKYC._id,
        status: savedKYC.status,
        fullName: savedKYC.fullName,
        email: savedKYC.email,
        walletAddress: savedKYC.walletAddress,
        submittedAt: savedKYC.createdAt
      }
    });

  } catch (error) {
    console.error('KYC creation error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create KYC application'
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
        error: 'KYC application not found'
      });
    }

    res.json({
      success: true,
      data: kyc
    });

  } catch (error) {
    console.error('Get KYC error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to retrieve KYC application'
    });
  }
};
const getIdentityStatus = async (req, res) => {
  try {
    const { walletAddress } = req.params;

    const identityContract = new ethers.Contract("0x2911E433a390c017591cb078C68a17960fd654ea", idFactoryAbi, signer);
    const identityStatus = await identityContract.getIdentity(walletAddress);
    console.log(identityStatus,'here is a identity status')

    res.json({
      success: true,
      data: identityStatus
    });
  } catch (error) {
    console.error('Get identity status error:', error);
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
        error: 'KYC application not found'
      });
    }

    res.json({
      success: true,
      data: kyc
    });

  } catch (error) {
    console.error('Get KYC by ID error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to retrieve KYC application'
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
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const pagination = { page, limit, status, search, sortBy, sortOrder };
    const result = await getAllKYCService({}, pagination);

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });

  } catch (error) {
    console.error('Get all KYC error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to retrieve KYC applications'
    });
  }
};

// Update KYC status (admin only)
const updateKYCStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason, notes } = req.body;

    if (!['PENDING', 'APPROVED', 'REJECTED', 'UNDER_REVIEW'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status value'
      });
    }

    const updateData = {
      status,
      reviewedAt: new Date(),
      notes
    };

    if (status === 'REJECTED' && rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    const kyc = await updateKYCStatusService(id, updateData);

    if (!kyc) {
      return res.status(404).json({
        success: false,
        error: 'KYC application not found'
      });
    }

    res.json({
      success: true,
      message: 'KYC status updated successfully',
      data: {
        id: kyc._id,
        status: kyc.status,
        fullName: kyc.fullName,
        email: kyc.email,
        walletAddress: kyc.walletAddress,
        reviewedAt: kyc.reviewedAt
      }
    });

  } catch (error) {
    console.error('Update KYC status error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update KYC status'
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
        error: 'KYC application not found'
      });
    }

    // Delete associated files
    if (kyc.idDocumentUrl) {
      const idDocPath = path.join(process.cwd(), kyc.idDocumentUrl);
      try {
        await fs.unlink(idDocPath);
      } catch (fileError) {
        console.error('Error deleting ID document:', fileError);
      }
    }

    if (kyc.addressProofUrl) {
      const addressProofPath = path.join(process.cwd(), kyc.addressProofUrl);
      try {
        await fs.unlink(addressProofPath);
      } catch (fileError) {
        console.error('Error deleting address proof:', fileError);
      }
    }

    await deleteKYCService(id);

    res.json({
      success: true,
      message: 'KYC application deleted successfully'
    });

  } catch (error) {
    console.error('Delete KYC error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete KYC application'
    });
  }
};

// Get KYC statistics (admin only)
const getKYCStats = async (req, res) => {
  try {
    const stats = await getKYCStatsService();

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Get KYC stats error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to retrieve KYC statistics'
    });
  }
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
  getIdentityStatus
};
