const express = require('express');
const router = express.Router();
const multer = require('multer');
const {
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
} = require('../controllers/kyc/Kyc');
const { PinataSDK } = require('pinata');
require('dotenv').config();


const pinata = new PinataSDK({
  pinataJwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiI5MWE2NjBlOS02M2IyLTQzZDEtOWJhNS0xYzQzODAwZWQ4OTAiLCJlbWFpbCI6InN5bmFwc2VzMTIzMDk3NUBnbWFpbC5jb20iLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZSwicGluX3BvbGljeSI6eyJyZWdpb25zIjpbeyJkZXNpcmVkUmVwbGljYXRpb25Db3VudCI6MSwiaWQiOiJGUkExIn0seyJkZXNpcmVkUmVwbGljYXRpb25Db3VudCI6MSwiaWQiOiJOWUMxIn1dLCJ2ZXJzaW9uIjoxfSwibWZhX2VuYWJsZWQiOmZhbHNlLCJzdGF0dXMiOiJBQ1RJVkUifSwiYXV0aGVudGljYXRpb25UeXBlIjoic2NvcGVkS2V5Iiwic2NvcGVkS2V5S2V5IjoiZmIzMGY4OTIzZGIzNzMwMDIzNDEiLCJzY29wZWRLZXlTZWNyZXQiOiIwNzI3NTQxNzU2NzdiMjdkNDBjNGQ2NTMwYzExZGI1YjBkODA4M2U0OThkNzQxODU2MDMwMWMxMDkzNDBiZTMzIiwiZXhwIjoxNzgyOTA3NDQyfQ.D2wgXLUo4A_luzKIfzmOe37L4w1hTf0_XRe5DwRvyLM',
  pinataGateway: 'gold-managing-bison-922.mypinata.cloud'
})
// Middleware for admin authentication (you can implement your own auth middleware)
const requireAuth = (req, res, next) => {
  // Add your authentication logic here
  // For now, we'll use a simple header check
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  // Add your admin authorization logic here
  // For now, we'll use a simple header check
  const adminHeader = req.headers['x-admin-token'];
  if (!adminHeader || adminHeader !== 'admin-secret-token') {
    return res.status(403).json({
      success: false,
      error: 'Admin access required'
    });
  }
  next();
};

// Public routes (for users to submit KYC)

router.get('/presigned_url', async (req, res) => {

	// Handle Auth
  
 

  const url = await pinata.upload.public.createSignedURL({
    expires: 60 // Last for 60 seconds
  })
  console.log("url", url)

  return res.status(200).json({url})
})
router.post('/submit', getUploadMiddleware(), createKYC);
router.post('/create-onchainid/:walletAddress', createOnChainId);
router.post('/add-trusted-issuer-key/:walletAddress', addTrustedIssuerKeyToIdentity);
router.post('/identity/status/:walletAddress', getIdentityStatus);
router.get('/status/:walletAddress', getKYCByWallet);

// New routes for OnChainID and eligibility
router.get('/identity/details/:walletAddress', getOnChainIdDetails);
router.get('/eligibility/:walletAddress/:tokenAddress', checkTokenEligibility);

router.get('/test', (req, res) => {
  res.json({ message: 'KYC route is working' });
});

// Admin routes (protected)
router.get('/admin/all',  getAllKYC);
router.get('/admin/stats', requireAuth, requireAdmin, getKYCStats);
router.get('/admin/:id', requireAuth, requireAdmin, getKYCById);
router.patch('/admin/:id/status', requireAuth, requireAdmin, updateKYCStatus);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteKYC);

// Error handling middleware for multer errors
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File size too large. Maximum size is 10MB.'
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: 'Too many files uploaded.'
      });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: 'Unexpected file field.'
      });
    }
  }
  
  if (error.message.includes('Only image')) {
    return res.status(400).json({
      success: false,
      error: error.message
    });
  }
  
  next(error);
});

module.exports = router; 