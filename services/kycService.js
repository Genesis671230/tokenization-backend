const { KYC } = require('../model/schema/kyc');

// Create new KYC application
const createKYC = async (kycData) => {
  try {
    const kyc = new KYC({
      firstName: kycData?.firstName || '',
      lastName: kycData?.lastName || '',
      email: kycData?.email?.toLowerCase() || '',
      phone: kycData?.phone || null,
      dateOfBirth: kycData?.dateOfBirth || null,
      gender: kycData?.gender || null,
      nationality: kycData?.nationality || null,
      address: kycData?.address || null,
      city: kycData?.city || null,
      country: kycData?.country || null,
      idType: kycData?.idType || null,
      idNumber: kycData?.idNumber || null,
      occupation: kycData?.occupation || null,
      annualIncome: kycData?.annualIncome || null,
      idDocumentUrl: kycData?.idDocumentUrl || null,
      addressProofUrl: kycData?.addressProofUrl || null,
      walletAddress: kycData?.walletAddress?.toLowerCase() || '',
      status: 'PENDING',
      onChainId: kycData?.onChainId || null
    });
    
    const savedKYC = await kyc.save();
    return savedKYC;
  } catch (error) {
    throw error;
  }
};

// Get KYC by wallet address
const getKYCByWallet = async (walletAddress) => {
  try {
    const kyc = await KYC.findByWalletAddress(walletAddress.toLowerCase());
    return kyc;
  } catch (error) {
    throw error;
  }
};

// Get KYC by ID
const getKYCById = async (id) => {
  try {
    const kyc = await KYC.findById(id);
    return kyc;
  } catch (error) {
    throw error;
  }
};

// Get all KYC applications with pagination and filters
const getAllKYC = async (filters = {}, pagination = {}) => {
  try {
    const { page = 1, limit = 10, status, search, sortBy = 'createdAt', sortOrder = 'desc' } = pagination;
    
    const query = {};

    // Apply filters
    if (status && ['PENDING', 'APPROVED', 'REJECTED', 'UNDER_REVIEW', 'VERIFIED'].includes(status)) {
      query.status = status;
    }

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { walletAddress: { $regex: search, $options: 'i' } }
      ];
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const skip = (page - 1) * limit;

    const [kycApplications, total] = await Promise.all([
      KYC.find(query)
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit)),
      KYC.countDocuments(query)
    ]);

    return {
      data: kycApplications,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        totalItems: total,
        itemsPerPage: parseInt(limit)
      }
    };
  } catch (error) {
    throw error;
  }
};

// Update KYC status
const updateKYCStatus = async (id, updateData) => {
  try {
    const kyc = await KYC.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );
    
    return kyc;
  } catch (error) {
    throw error;
  }
};

// Delete KYC application
const deleteKYC = async (id) => {
  try {
    return await KYC.findByIdAndDelete(id);
  } catch (error) {
    throw error;
  }
};

// Get KYC statistics
const getKYCStats = async () => {
  try {
    const totalApplications = await KYC.countDocuments();
    const pendingApplications = await KYC.countDocuments({ status: 'PENDING' });
    const approvedApplications = await KYC.countDocuments({ status: 'APPROVED' });
    const rejectedApplications = await KYC.countDocuments({ status: 'REJECTED' });

    const stats = await KYC.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    return {
      total: totalApplications,
      pending: pendingApplications,
      approved: approvedApplications,
      rejected: rejectedApplications,
      breakdown: stats
    };
  } catch (error) {
    throw error;
  }
};

// Check if KYC exists for wallet address
const checkKYCExists = async (walletAddress) => {
  try {
    console.log(walletAddress,'here is a wallet address')
    if(walletAddress){
      return await KYC.findByWalletAddress(walletAddress.toLowerCase());
    }
    return null;
  } catch (error) {
    throw error;
  }
};

// Check if email is already used
const checkEmailExists = async (email) => {
  try {
    if(email){
      return await KYC.findByEmail(email.toLowerCase());
    }else{
      return null
    }
  } catch (error) {
    throw error;
  }
};

// Get KYC applications by status
const getKYCByStatus = async (status) => {
  try {
    const kycList = await KYC.find({ status });
    return kycList;
  } catch (error) {
    throw error;
  }
};

// Get recent KYC applications
const getRecentKYC = async (limit = 10) => {
  try {
    const kycList = await KYC.find()
      .sort({ createdAt: -1 })
      .limit(limit);
    
    return kycList;
  } catch (error) {
    throw error;
  }
};

module.exports = {
  createKYC,
  getKYCByWallet,
  getKYCById,
  getAllKYC,
  updateKYCStatus,
  deleteKYC,
  getKYCStats,
  checkKYCExists,
  checkEmailExists,
  getKYCByStatus,
  getRecentKYC
}; 