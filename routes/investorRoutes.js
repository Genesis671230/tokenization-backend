const express = require('express');
const router = express.Router();
const Investor = require('../model/schema/investor');
const Order = require('../model/schema/order');
const complianceService = require('../services/complianceService');
const AuditLog = require('../model/schema/auditLog');

// Get all investors with analytics
router.get('/', async (req, res) => {
  try {
    const { page = 0, size = 50, status, jurisdiction, search } = req.query;
    
    // Check if database has any real investor data
    const investorCount = await Investor.countDocuments();
    
    if (investorCount === 0) {
      // Return mock data for development when no real data exists
      const mockInvestors = [
        {
          investorId: "mock_investor_1",
          InvestorDetails: {
            walletAddress: "0x742D35e19c4C67E1A0542729A64B9C15e45Dca1f",
            fullName: "John Smith",
            email: "john.smith@example.com",
            countryOfResidence: "Singapore",
            accreditedInvestorStatus: true,
            countryCode: "SG",
            identityDocuments: {
              identityProof: "QmSampleIPFSHash1",
              proofOfAddress: "QmSampleIPFSHash2",
              proofOfIncome: "QmSampleIPFSHash3",
              bankProof: "QmSampleIPFSHash4",
              otherDocs: []
            }
          },
          tokenAddress: "0x1234567890ABCDEFabcdef1234567890ABCDEF12",
          investorAddress: "0x742D35e19c4C67E1A0542729A64B9C15e45Dca1f",
          claimData: {
            data: [
              { contract: "0x1234567890ABCDEFabcdef1234567890ABCDEF12", issuer: "KYC Issuer", name: "KYC" },
              { contract: "0x234567890ABCDEFabcdef1234567890ABCDEF12", issuer: "AML Issuer", name: "AML" },
              { contract: "0x34567890ABCDEFabcdef1234567890ABCDEF12", issuer: "Accredited Issuer", name: "ACCREDITED" }
            ]
          },
          investorIdentityAddress: "0x5678901234ABCDEFabcdef5678901234ABCDEF56",
          claimStatus: {
            kycVerified: true,
            amlVerified: true,
            accreditationVerified: true,
            jurisdictionCompliant: true,
            termsAccepted: true
          },
          status: "active",
          claimForUser: {
            data: [
              {
                data: "0x123456789abcdef",
                identity: "0x5678901234ABCDEFabcdef5678901234ABCDEF56",
                issuer: "0x1234567890ABCDEFabcdef1234567890ABCDEF12",
                scheme: 1,
                signature: "0xsignature1",
                topic: "0x1",
                uri: "https://example.com/kyc"
              },
              {
                data: "0x789abcdef123456",
                identity: "0x5678901234ABCDEFabcdef5678901234ABCDEF56",
                issuer: "0x234567890ABCDEFabcdef1234567890ABCDEF12",
                scheme: 1,
                signature: "0xsignature2",
                topic: "0x2",
                uri: "https://example.com/aml"
              }
            ]
          },
          piMetadata: {
            updationTimeMS: Date.now(),
            creationTimeMS: Date.now() - 86400000,
            entityId: "mock_entity_1",
            tenantID: "mock_tenant",
            transactionId: "mock_tx_1"
          }
        },
        {
          investorId: "mock_investor_2",
          InvestorDetails: {
            walletAddress: "0x8E8C123e32f4E4D2a0d5C0B8e3F2A1b9D5C4E7F8",
            fullName: "Sarah Johnson",
            email: "sarah.johnson@example.com",
            countryOfResidence: "United Arab Emirates",
            accreditedInvestorStatus: true,
            countryCode: "AE",
            identityDocuments: {
              identityProof: "QmSampleIPFSHash5",
              proofOfAddress: "QmSampleIPFSHash6",
              proofOfIncome: "QmSampleIPFSHash7",
              bankProof: "QmSampleIPFSHash8",
              otherDocs: []
            }
          },
          tokenAddress: "0x87C1E24C5A5D5F5b5e5D5c5B5a5F5E5d5C5b5A5f",
          investorAddress: "0x8E8C123e32f4E4D2a0d5C0B8e3F2A1b9D5C4E7F8",
          claimData: {
            data: [
              { contract: "0x4567890ABCDEFabcdef4567890ABCDEF45", issuer: "KYC Compliance", name: "KYC" },
              { contract: "0x567890ABCDEFabcdef567890ABCDEF567", issuer: "AML Compliance", name: "AML" },
              { contract: "0x67890ABCDEFabcdef67890ABCDEF6789", issuer: "UAE Qualified Investor", name: "QUALIFIED_INVESTOR" }
            ]
          },
          investorIdentityAddress: "0x9012345678ABCDEFabcdef9012345678ABCDEF90",
          claimStatus: {
            kycVerified: true,
            amlVerified: true,
            accreditationVerified: true,
            jurisdictionCompliant: true,
            termsAccepted: true
          },
          status: "active",
          claimForUser: {
            data: [
              {
                data: "0xabcdef123456789",
                identity: "0x9012345678ABCDEFabcdef9012345678ABCDEF90",
                issuer: "0x4567890ABCDEFabcdef4567890ABCDEF45",
                scheme: 1,
                signature: "0xsignature3",
                topic: "0x1",
                uri: "https://example.com/kyc"
              }
            ]
          },
          piMetadata: {
            updationTimeMS: Date.now(),
            creationTimeMS: Date.now() - 172800000,
            entityId: "mock_entity_2",
            tenantID: "mock_tenant",
            transactionId: "mock_tx_2"
          }
        }
      ];

      return res.json({
        success: true,
        data: mockInvestors,
        pagination: {
          page: 0,
          size: 50,
          total: mockInvestors.length,
          total_pages: 1
        }
      });
    }

    // Real database logic (when investors exist)
    const filter = {};
    if (status) filter.status = status;
    if (jurisdiction) filter.jurisdiction = jurisdiction;
    if (search) {
      filter.$or = [
        { 'profile.full_name': { $regex: search, $options: 'i' } },
        { 'profile.email': { $regex: search, $options: 'i' } },
        { wallet_address: { $regex: search, $options: 'i' } }
      ];
    }

    // Get investors with pagination
    const investors = await Investor.find(filter)
      .skip(page * size)
      .limit(parseInt(size))
      .sort({ created_at: -1 });

    // Get analytics for each investor
    const investorsWithAnalytics = await Promise.all(
      investors.map(async (investor) => {
        // Get order statistics
        const orderStats = await Order.aggregate([
          { $match: { investor_wallet: investor.wallet_address } },
          {
            $group: {
              _id: null,
              total_orders: { $sum: 1 },
              total_invested: { $sum: '$investment_amount' },
              completed_orders: {
                $sum: { $cond: [{ $eq: ['$status', 'allocated'] }, 1, 0] }
              },
              pending_orders: {
                $sum: { $cond: [{ $in: ['$status', ['pending_payment', 'payment_confirmed', 'approved']] }, 1, 0] }
              }
            }
          }
        ]);

        const stats = orderStats[0] || {
          total_orders: 0,
          total_invested: 0,
          completed_orders: 0,
          pending_orders: 0
        };

        // Get recent orders
        const recentOrders = await Order.find({ 
          investor_wallet: investor.wallet_address 
        })
          .sort({ created_at: -1 })
          .limit(5)
          .select('order_number token_address investment_amount status created_at');

        return {
          ...investor.toObject(),
          analytics: {
            total_orders: stats.total_orders,
            total_invested_usd: stats.total_invested,
            completed_orders: stats.completed_orders,
            pending_orders: stats.pending_orders,
            success_rate: stats.total_orders > 0 ? (stats.completed_orders / stats.total_orders * 100).toFixed(1) : 0,
            avg_investment: stats.total_orders > 0 ? (stats.total_invested / stats.total_orders).toFixed(2) : 0
          },
          recent_orders: recentOrders
        };
      })
    );

    // Get total count for pagination
    const totalCount = await Investor.countDocuments(filter);

    res.json({
      success: true,
      data: investorsWithAnalytics,
      pagination: {
        page: parseInt(page),
        size: parseInt(size),
        total: totalCount,
        total_pages: Math.ceil(totalCount / size)
      }
    });

  } catch (error) {
    console.error('Error fetching investors:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch investors',
      details: error.message
    });
  }
});

// Get specific investor by wallet address
router.get('/wallet/:walletAddress', async (req, res) => {
  try {
    const { walletAddress } = req.params;
    const normalizedAddress = complianceService.normalizeAddress(walletAddress);

    const investor = await Investor.findOne({ 
      wallet_address: normalizedAddress 
    });

    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Get comprehensive analytics
    const orderStats = await Order.aggregate([
      { $match: { investor_wallet: normalizedAddress } },
      {
        $group: {
          _id: null,
          total_orders: { $sum: 1 },
          total_invested: { $sum: '$investment_amount' },
          completed_orders: {
            $sum: { $cond: [{ $eq: ['$status', 'allocated'] }, 1, 0] }
          },
          pending_orders: {
            $sum: { $cond: [{ $in: ['$status', ['pending_payment', 'payment_confirmed', 'approved']] }, 1, 0] }
          },
          avg_investment: { $avg: '$investment_amount' }
        }
      }
    ]);

    const stats = orderStats[0] || {
      total_orders: 0,
      total_invested: 0,
      completed_orders: 0,
      pending_orders: 0,
      avg_investment: 0
    };

    // Get all orders for this investor
    const orders = await Order.find({ 
      investor_wallet: normalizedAddress 
    }).sort({ created_at: -1 });

    // Get token breakdown
    const tokenBreakdown = await Order.aggregate([
      { $match: { investor_wallet: normalizedAddress } },
      {
        $group: {
          _id: '$token_address',
          token_symbol: { $first: '$token_symbol' },
          total_invested: { $sum: '$investment_amount' },
          total_orders: { $sum: 1 },
          avg_investment: { $avg: '$investment_amount' }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        investor: investor.toObject(),
        analytics: {
          total_orders: stats.total_orders,
          total_invested_usd: stats.total_invested,
          completed_orders: stats.completed_orders,
          pending_orders: stats.pending_orders,
          success_rate: stats.total_orders > 0 ? (stats.completed_orders / stats.total_orders * 100).toFixed(1) : 0,
          avg_investment: stats.avg_investment?.toFixed(2) || 0
        },
        orders: orders,
        token_breakdown: tokenBreakdown
      }
    });

  } catch (error) {
    console.error('Error fetching investor details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch investor details',
      details: error.message
    });
  }
});

// Create or update investor profile
router.post('/', async (req, res) => {
  try {
    const {
      wallet_address,
      identity_address,
      profile,
      classification,
      tax_residency,
      sanctions_screening,
      privacy_compliance
    } = req.body;

    if (!wallet_address) {
      return res.status(400).json({
        success: false,
        error: 'Wallet address is required'
      });
    }

    const normalizedAddress = complianceService.normalizeAddress(wallet_address);

    // Check if investor already exists
    let investor = await Investor.findOne({ wallet_address: normalizedAddress });

    if (investor) {
      // Update existing investor
      Object.assign(investor, {
        identity_address,
        profile: { ...investor.profile, ...profile },
        classification: { ...investor.classification, ...classification },
        tax_residency: { ...investor.tax_residency, ...tax_residency },
        sanctions_screening: { ...investor.sanctions_screening, ...sanctions_screening },
        privacy_compliance: { ...investor.privacy_compliance, ...privacy_compliance },
        updated_at: new Date()
      });
    } else {
      // Create new investor
      investor = new Investor({
        wallet_address: normalizedAddress,
        identity_address,
        profile,
        classification,
        tax_residency,
        sanctions_screening,
        privacy_compliance
      });
    }

    await investor.save();

    // Log the action
    await AuditLog.create({
      actor: { type: 'system', id: 'investor_service' },
      action: investor.isNew ? 'INVESTOR_CREATE' : 'INVESTOR_UPDATE',
      entity: { type: 'investor', id: investor._id.toString() },
      request_id: req.headers['x-request-id'] || 'auto-generated',
      diff: { wallet_address: normalizedAddress },
      at: new Date()
    });

    res.json({
      success: true,
      data: {
        investor: investor.toObject(),
        message: investor.isNew ? 'Investor created successfully' : 'Investor updated successfully'
      }
    });

  } catch (error) {
    console.error('Error creating/updating investor:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create/update investor',
      details: error.message
    });
  }
});

// Update investor classification
router.patch('/:id/classification', async (req, res) => {
  try {
    const { id } = req.params;
    const { classification, source } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    const oldClassification = investor.classification;
    investor.classification = {
      ...investor.classification,
      ...classification,
      source: source || 'manual_update',
      effective_at: new Date()
    };
    investor.updated_at = new Date();

    await investor.save();

    // Log the classification change
    await AuditLog.create({
      actor: { type: 'user', id: req.user?.id || 'system' },
      action: 'INVESTOR_CLASSIFICATION_UPDATE',
      entity: { type: 'investor', id: investor._id.toString() },
      request_id: req.headers['x-request-id'] || 'auto-generated',
      diff: { 
        before: oldClassification,
        after: investor.classification
      },
      at: new Date()
    });

    res.json({
      success: true,
      data: {
        investor: investor.toObject(),
        message: 'Investor classification updated successfully'
      }
    });

  } catch (error) {
    console.error('Error updating investor classification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update investor classification',
      details: error.message
    });
  }
});

// Get investor compliance status
router.get('/:id/compliance', async (req, res) => {
  try {
    const { id } = req.params;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Check compliance status
    const complianceStatus = {
      kyc_verified: investor.verification?.kyc_status === 'verified',
      aml_cleared: investor.verification?.aml_status === 'verified',
      sanctions_clear: investor.sanctions_screening?.status === 'clear',
      classification_valid: investor.classification?.mas || investor.classification?.finma || investor.classification?.uae,
      tax_residence_confirmed: !!investor.tax_residency?.primary_jurisdiction,
      privacy_consent: investor.privacy_compliance?.gdpr_consent_at || investor.privacy_compliance?.pdpa_consent_at,
      overall_score: 0
    };

    // Calculate overall compliance score
    const checks = Object.values(complianceStatus).slice(0, -1); // Exclude overall_score
    const passedChecks = checks.filter(Boolean).length;
    complianceStatus.overall_score = Math.round((passedChecks / checks.length) * 100);

    res.json({
      success: true,
      data: {
        investor_id: investor._id,
        wallet_address: investor.wallet_address,
        compliance_status: complianceStatus,
        last_updated: investor.updated_at
      }
    });

  } catch (error) {
    console.error('Error fetching compliance status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch compliance status',
      details: error.message
    });
  }
});

// Request documents from investor
router.post('/:id/request-documents', async (req, res) => {
  try {
    const { id } = req.params;
    const { documents, message, requested_by } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Add document request to audit log
    await AuditLog.create({
      actor: { type: 'issuer', id: requested_by },
      action: 'DOCUMENT_REQUEST',
      entity: { type: 'investor', id: investor._id },
      diff: {
        documents_requested: documents,
        message: message,
        timestamp: new Date()
      }
    });

    // Update investor with document request
    const documentRequest = {
      documents: documents,
      message: message,
      requested_by: requested_by,
      requested_at: new Date(),
      status: 'pending'
    };

    investor.pending_document_requests = investor.pending_document_requests || [];
    investor.pending_document_requests.push(documentRequest);
    await investor.save();

    res.json({
      success: true,
      message: 'Document request sent successfully',
      data: {
        investor_id: investor._id,
        documents_requested: documents,
        message: message
      }
    });

  } catch (error) {
    console.error('Error requesting documents:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to request documents',
      details: error.message
    });
  }
});

// Approve investor
router.patch('/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const { approved_by, notes } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Update investor status
    investor.status = 'approved';
    investor.approved_by = approved_by;
    investor.approved_at = new Date();
    investor.notes = notes || investor.notes;
    await investor.save();

    // Add to audit log
    await AuditLog.create({
      actor: { type: 'issuer', id: approved_by },
      action: 'INVESTOR_APPROVED',
      entity: { type: 'investor', id: investor._id },
      diff: {
        status: { from: 'active', to: 'approved' },
        approved_by: approved_by,
        notes: notes
      }
    });

    res.json({
      success: true,
      message: 'Investor approved successfully',
      data: {
        investor_id: investor._id,
        status: investor.status,
        approved_by: approved_by,
        approved_at: investor.approved_at
      }
    });

  } catch (error) {
    console.error('Error approving investor:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to approve investor',
      details: error.message
    });
  }
});

// Reject investor
router.patch('/:id/reject', async (req, res) => {
  try {
    const { id } = req.params;
    const { rejected_by, reason } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Update investor status
    investor.status = 'rejected';
    investor.rejected_by = rejected_by;
    investor.rejected_at = new Date();
    investor.rejection_reason = reason;
    await investor.save();

    // Add to audit log
    await AuditLog.create({
      actor: { type: 'issuer', id: rejected_by },
      action: 'INVESTOR_REJECTED',
      entity: { type: 'investor', id: investor._id },
      diff: {
        status: { from: 'active', to: 'rejected' },
        rejected_by: rejected_by,
        reason: reason
      }
    });

    res.json({
      success: true,
      message: 'Investor rejected successfully',
      data: {
        investor_id: investor._id,
        status: investor.status,
        rejected_by: rejected_by,
        rejection_reason: reason
      }
    });

  } catch (error) {
    console.error('Error rejecting investor:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reject investor',
      details: error.message
    });
  }
});

// Request transaction proof
router.post('/:id/request-proof', async (req, res) => {
  try {
    const { id } = req.params;
    const { transaction_hash, requested_by, message } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Create proof request
    const proofRequest = {
      transaction_hash: transaction_hash,
      requested_by: requested_by,
      message: message,
      requested_at: new Date(),
      status: 'pending'
    };

    investor.pending_proof_requests = investor.pending_proof_requests || [];
    investor.pending_proof_requests.push(proofRequest);
    await investor.save();

    // Add to audit log
    await AuditLog.create({
      actor: { type: 'issuer', id: requested_by },
      action: 'PROOF_REQUEST',
      entity: { type: 'investor', id: investor._id },
      diff: {
        transaction_hash: transaction_hash,
        message: message
      }
    });

    res.json({
      success: true,
      message: 'Proof request sent successfully',
      data: {
        investor_id: investor._id,
        transaction_hash: transaction_hash,
        request_id: proofRequest._id
      }
    });

  } catch (error) {
    console.error('Error requesting proof:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to request proof',
      details: error.message
    });
  }
});

// Get investor full details with claims and compliance
router.get('/:id/details', async (req, res) => {
  try {
    const { id } = req.params;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    // Get orders for this investor
    const orders = await Order.find({ investor_wallet: investor.wallet_address });

          // Get compliance status using compliance service
      let onchainClaims = [];
      if (investor.wallet_address) {
        try {
          // Use existing KYC endpoint to get OnChain ID details which includes claims
          const response = await fetch(`http://localhost:5001/api/v1/kyc/identity/details/${investor.wallet_address}`);
          if (response.ok) {
            const claimsData = await response.json();
            onchainClaims = claimsData.claims || [];
          }
        } catch (error) {
          console.warn('Could not fetch on-chain claims:', error.message);
        }
      }

    res.json({
      success: true,
      data: {
        investor: investor,
        orders: orders,
        onchain_claims: onchainClaims,
        compliance_summary: {
          kyc_verified: investor.kyc_status === 'verified',
          aml_cleared: !!investor.aml_risk_rating,
          sanctions_clear: investor.sanctions_screening?.status === 'clear',
          total_invested: investor.analytics?.total_invested_usd || 0,
          order_count: orders.length,
          success_rate: investor.analytics?.success_rate || 0,
          risk_score: investor.sanctions_screening?.risk_score || 'low'
        }
      }
    });

  } catch (error) {
    console.error('Error fetching investor details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch investor details',
      details: error.message
    });
  }
});

// Suspend investor
router.patch('/:id/suspend', async (req, res) => {
  try {
    const { id } = req.params;
    const { suspended_by, reason } = req.body;

    const investor = await Investor.findById(id);
    if (!investor) {
      return res.status(404).json({
        success: false,
        error: 'Investor not found'
      });
    }

    investor.status = 'suspended';
    investor.suspended_by = suspended_by;
    investor.suspended_at = new Date();
    investor.suspension_reason = reason;
    await investor.save();

    // Add to audit log
    await AuditLog.create({
      actor: { type: 'issuer', id: suspended_by },
      action: 'INVESTOR_SUSPENDED',
      entity: { type: 'investor', id: investor._id },
      diff: {
        status: { from: 'active', to: 'suspended' },
        reason: reason
      }
    });

    res.json({
      success: true,
      message: 'Investor suspended successfully',
      data: { investor_id: investor._id, status: investor.status }
    });

  } catch (error) {
    console.error('Error suspending investor:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to suspend investor',
      details: error.message
    });
  }
});

module.exports = router; 