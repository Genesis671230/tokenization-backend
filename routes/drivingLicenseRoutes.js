const express = require('express');
const router = express.Router();
const auth = require('../middelwares/auth');
const path = require('path');
const {
  upload,
  createDrivingLicense,
  getDrivingLicenses,
  getDrivingLicense,
  updateDrivingLicense,
  deleteDrivingLicense,
  generateLicensePDF,
  verifyDrivingLicense
} = require('../controllers/drivingLicense/drivingLicense');

// Configure multer fields
const uploadFields = upload.fields([
  { name: 'profileImage', maxCount: 1 },
  { name: 'fingerprint', maxCount: 1 },
  { name: 'signature', maxCount: 1 }
]);

// Routes
router.post('/', auth, uploadFields, createDrivingLicense);
router.get('/', auth, getDrivingLicenses);
router.get('/:id', auth, getDrivingLicense);
router.put('/:id', auth, uploadFields, updateDrivingLicense);
router.delete('/:id', auth, deleteDrivingLicense);
router.get('/:id/pdf', auth, generateLicensePDF);
// router.get('/:licenseNumber/verify', auth, verifyDrivingLicense);
router.use('/profile-image', express.static('uploads/drivingLicenses'));
module.exports = router;

// router.use("/user-documents", express.static("uploads/User/UserDocuments"));