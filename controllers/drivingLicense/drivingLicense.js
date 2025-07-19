const DrivingLicense = require('../../model/schema/drivingLicense');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');

// Configure multer for file upload
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    const dir = 'uploads/drivingLicenses';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: function(req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Not an image! Please upload an image.'), false);
    }
  }
});

// Create new driving license
const createDrivingLicense = async (req, res) => {
  try {
    const licenseData = {
      ...req.body,
      profileImage: req.files['profileImage'][0].path,
      fingerprint: req.files['fingerprint'][0].path,
      signature: req.files['signature'] ? req.files['signature'][0].path : null
    };

    const license = new DrivingLicense({
        fullName: licenseData.fullName,
        fatherName: licenseData.fatherName,
        cnic: licenseData.cnic,
        contactNumber: licenseData.contactNumber,
        bloodGroup: licenseData.bloodGroup,
        dateOfBirth: licenseData.dateOfBirth,
        gender: licenseData.gender,
        expiryDate: licenseData.expiryDate,
        licenseType: licenseData.licenseType,
        permanentAddress: licenseData.permanentAddress,
        currentAddress: licenseData.currentAddress,
        province: licenseData.province,
        issuingAuthority: licenseData.issuingAuthority,
        vehicleTypes: licenseData.vehicleTypes,
        profileImage: licenseData.profileImage,
        fingerprint: licenseData.fingerprint,
        signature: licenseData.signature
    });
    await license.save();
    console.log(license,"license");


    res.status(201).json({
      success: true,
      data: license
    });
  } catch (error) {
    console.log(error,"error"); 
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

// Get all driving licenses
const getDrivingLicenses = async (req, res) => {
  try {
    console.log("getLicenses");
    const getLicenses = await DrivingLicense.find();
    console.log(getLicenses,"getLicenses");
    const { page = 1, limit = 10, search, province, status } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { fullName: new RegExp(search, 'i') },
        { licenseNumber: new RegExp(search, 'i') },
        { cnic: new RegExp(search, 'i') }
      ];
    }

    if (province) query.province = province||"KPK";
    if (status) query.status = status||"Active";

    const licenses = await DrivingLicense.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

     

    const count = await DrivingLicense.countDocuments(query);

    res.json({
      success: true,
      data: licenses,
      totalPages: Math.ceil(count / limit),
      currentPage: page
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get single driving license
const getDrivingLicense = async (req, res) => {
  try {
    const license = await DrivingLicense.findById(req.params.id);
    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Driving license not found'
      });
    }
    res.json({
      success: true,
      data: license
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Update driving license
const updateDrivingLicense = async (req, res) => {
  try {
    const updateData = { ...req.body };
    
    if (req.files) {
      if (req.files['profileImage']) {
        updateData.profileImage = req.files['profileImage'][0].path;
      }
      if (req.files['fingerprint']) {
        updateData.fingerprint = req.files['fingerprint'][0].path;
      }
      if (req.files['signature']) {
        updateData.signature = req.files['signature'][0].path;
      }
    }

    const license = await DrivingLicense.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Driving license not found'
      });
    }

    res.json({
      success: true,
      data: license
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

// Delete driving license
const deleteDrivingLicense = async (req, res) => {
  try {
    const license = await DrivingLicense.findById(req.params.id);
    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Driving license not found'
      });
    }

    // Delete associated files
    if (license.profileImage) fs.unlinkSync(license.profileImage);
    if (license.fingerprint) fs.unlinkSync(license.fingerprint);
    if (license.signature) fs.unlinkSync(license.signature);

    await license.remove();

    res.json({
      success: true,
      data: {}
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Verify driving license
const verifyDrivingLicense = async (req, res) => {
  try {
    const license = await DrivingLicense.findOne({ licenseNumber: req.params.licenseNumber });
    res.json({ success: true, data: license });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Generate PDF license
const generateLicensePDF = async (req, res) => {
  try {
    const license = await DrivingLicense.findById(req.params.id);
    console.log(license,"license");
    // if (!license) {
    //   return res.status(404).json({
    //     success: false,
    //     error: 'Driving license not found'
    //   });
    // }

    // const doc = new PDFDocument({
    //   size: [600, 400],
    //   layout: 'landscape'
    // });

    // Set response headers
    // res.setHeader('Content-Type', 'application/pdf');
    // res.setHeader('Content-Disposition', `attachment; filename=license-${license.licenseNumber}.pdf`);

    // Pipe the PDF to the response
    // doc.pipe(res);

    // Generate QR Code
    // const qrCodeData = await QRCode.toDataURL(license.qrCode);

    // Add content to PDF
    // Front side
    // doc.image('path/to/logo.png', 50, 50, { width: 50 })
    //    .fontSize(20)
    //    .text('DRIVING LICENSE', 250, 50)
    //    .fontSize(12)
    //    .text(`License No: ${license.licenseNumber}`, 50, 100)
    //    .text(`Name: ${license.fullName}`, 50, 120)
    //    .text(`CNIC: ${license.cnic}`, 50, 140)
       // Add more fields...

    // Add QR Code
    // doc.image(qrCodeData, 500, 300, { width: 50 });

    // doc.end();
    // console.log("PDF generated");
    res.send(license);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

module.exports = {
  upload,
  createDrivingLicense,
  getDrivingLicenses,
  getDrivingLicense,
  updateDrivingLicense,
  deleteDrivingLicense,
  generateLicensePDF,
  verifyDrivingLicense
}; 