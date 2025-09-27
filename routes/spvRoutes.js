const express = require('express');
const router = express.Router();
const SPV = require('../model/schema/spv');
const AuditLog = require('../model/schema/auditLog');
const catchAsync = require('../utills/catchAsync');
const AppError = require('../utills/appError');
const { v4: uuidv4 } = require('uuid');

// Helper function to get request ID
const getRequestId = (req) => req.headers['x-request-id'] || uuidv4();

// Create new SPV
router.post('/', catchAsync(async (req, res, next) => {
  const requestId = getRequestId(req);
  const createdBy = req.user?.wallet_address || req.body.created_by || 'system';

  const spv = await SPV.create({
    ...req.body,
    created_by: createdBy
  });

  // Create audit log
  await AuditLog.createEntry({
    action: 'SPV_CREATE',
    actor: { 
      type: 'admin',
      id: createdBy,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    },
    entity: { 
      type: 'spv', 
      id: spv._id.toString(),
      description: `SPV: ${spv.legal_name}`
    },
    request_id: requestId,
    jurisdiction: spv.jurisdiction,
    regulatory_event: true,
    result: 'success',
    metadata: {
      legal_name: spv.legal_name,
      jurisdiction: spv.jurisdiction,
      entity_type: spv.entity_type,
      company_number: spv.company_number
    }
  });

  res.status(201).json({
    success: true,
    data: { spv }
  });
}));

// Get all SPVs with filtering
router.get('/', catchAsync(async (req, res, next) => {
  const { 
    jurisdiction, 
    status, 
    entity_type, 
    regulator,
    page = 1, 
    limit = 20 
  } = req.query;

  const filter = {};
  if (jurisdiction) filter.jurisdiction = jurisdiction.toUpperCase();
  if (status) filter.status = status;
  if (entity_type) filter.entity_type = entity_type;
  if (regulator) filter.primary_regulator = regulator;

  const spvs = await SPV.find(filter)
    .sort({ created_at: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await SPV.countDocuments(filter);

  res.status(200).json({
    success: true,
    data: {
      spvs: spvs.map(spv => ({
        id: spv._id,
        legal_name: spv.legal_name,
        jurisdiction: spv.jurisdiction,
        entity_type: spv.entity_type,
        status: spv.status,
        primary_regulator: spv.primary_regulator,
        active_licenses: spv.active_licenses,
        active_directors: spv.active_directors.length,
        can_issue_tokens: spv.can_issue_tokens,
        created_at: spv.createdAt
      })),
      pagination: {
        current_page: parseInt(page),
        total_pages: Math.ceil(total / limit),
        total_spvs: total
      }
    }
  });
}));

// Get SPV by ID
router.get('/:spvId', catchAsync(async (req, res, next) => {
  const spv = await SPV.findById(req.params.spvId);
  
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  // Get compliance profile and validation
  const complianceProfile = spv.getComplianceProfile();
  const validationResult = spv.isValidForTokenIssuance();

  res.status(200).json({
    success: true,
    data: {
      spv,
      compliance_profile: complianceProfile,
      issuance_validation: validationResult
    }
  });
}));

// Update SPV
router.patch('/:spvId', catchAsync(async (req, res, next) => {
  const requestId = getRequestId(req);
  const updatedBy = req.user?.wallet_address || req.body.updated_by || 'system';

  const spv = await SPV.findById(req.params.spvId);
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  const beforeData = spv.toObject();
  Object.assign(spv, req.body);
  await spv.save();

  // Create audit log
  await AuditLog.createEntry({
    action: 'SPV_UPDATE',
    actor: { 
      type: 'admin',
      id: updatedBy,
      ip_address: req.ip
    },
    entity: { 
      type: 'spv', 
      id: spv._id.toString(),
      description: `SPV: ${spv.legal_name}`
    },
    diff: {
      before: beforeData,
      after: spv.toObject()
    },
    request_id: requestId,
    jurisdiction: spv.jurisdiction,
    regulatory_event: true,
    result: 'success'
  });

  res.status(200).json({
    success: true,
    data: { spv }
  });
}));

// Add director to SPV
router.post('/:spvId/directors', catchAsync(async (req, res, next) => {
  const requestId = getRequestId(req);
  const addedBy = req.user?.wallet_address || req.body.added_by || 'system';

  const spv = await SPV.findById(req.params.spvId);
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  const newDirector = {
    ...req.body,
    appointed_at: new Date(),
    is_active: true
  };

  spv.directors.push(newDirector);
  await spv.save();

  // Create audit log
  await AuditLog.createEntry({
    action: 'SPV_DIRECTOR_ADD',
    actor: { 
      type: 'admin',
      id: addedBy,
      ip_address: req.ip
    },
    entity: { 
      type: 'spv', 
      id: spv._id.toString(),
      description: `Director added to ${spv.legal_name}`
    },
    request_id: requestId,
    jurisdiction: spv.jurisdiction,
    regulatory_event: true,
    result: 'success',
    metadata: {
      director_name: newDirector.name,
      director_role: newDirector.role
    }
  });

  res.status(201).json({
    success: true,
    data: { 
      spv,
      director: newDirector
    }
  });
}));

// Add license to SPV
router.post('/:spvId/licenses', catchAsync(async (req, res, next) => {
  const requestId = getRequestId(req);
  const addedBy = req.user?.wallet_address || req.body.added_by || 'system';

  const spv = await SPV.findById(req.params.spvId);
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  const newLicense = {
    ...req.body,
    is_active: true
  };

  spv.licenses.push(newLicense);
  await spv.save();

  // Create audit log
  await AuditLog.createEntry({
    action: 'SPV_LICENSE_ADD',
    actor: { 
      type: 'admin',
      id: addedBy,
      ip_address: req.ip
    },
    entity: { 
      type: 'spv', 
      id: spv._id.toString(),
      description: `License added to ${spv.legal_name}`
    },
    request_id: requestId,
    jurisdiction: spv.jurisdiction,
    regulatory_event: true,
    result: 'success',
    metadata: {
      license_type: newLicense.license_type,
      license_number: newLicense.license_number,
      regulator: newLicense.regulator
    }
  });

  res.status(201).json({
    success: true,
    data: { 
      spv,
      license: newLicense
    }
  });
}));

// Get SPV compliance summary
router.get('/:spvId/compliance', catchAsync(async (req, res, next) => {
  const spv = await SPV.findById(req.params.spvId);
  if (!spv) {
    return next(new AppError('SPV not found', 404));
  }

  const complianceProfile = spv.getComplianceProfile();
  const validationResult = spv.isValidForTokenIssuance();

  // Check license expiries
  const expiringLicenses = spv.licenses.filter(license => {
    if (!license.expires_at || !license.is_active) return false;
    const daysUntilExpiry = (license.expires_at - new Date()) / (1000 * 60 * 60 * 24);
    return daysUntilExpiry <= 90; // Warn if expiring within 90 days
  });

  res.status(200).json({
    success: true,
    data: {
      compliance_profile: complianceProfile,
      issuance_validation: validationResult,
      license_expiries: expiringLicenses,
      directors_count: spv.active_directors.length,
      bank_accounts_count: spv.bank_accounts?.filter(acc => acc.is_active).length || 0
    }
  });
}));

module.exports = router; 