const { deployClaimIssuer } = require('../../scripts/claimIssuer/deploy-claim-issuer')

// POST /api/v1/claims/issuer/deploy
// Body: { privateKey: string, institutionCode?: string }
exports.deploy = async (req, res) => {
  try {
    const { privateKey, institutionCode } = req.body || {}

    if (!privateKey || typeof privateKey !== 'string') {
      return res.status(400).json({ success: false, error: 'privateKey is required' })
    }

    const { claimIssuerContract, TIR } = await deployClaimIssuer(
      undefined, // TIR (will be loaded from config inside the script if undefined)
      undefined, // issuerWallet (derived from privateKey if undefined)
      undefined, // deployer
      privateKey,
      institutionCode
    )

    const claimIssuerAddress = await claimIssuerContract.getAddress()
    const tirAddress = await TIR.getAddress()

    return res.status(201).json({
      success: true,
      data: {
        claimIssuerAddress,
        trustedIssuersRegistry: tirAddress,
        institutionCode: institutionCode || null
      }
    })
  } catch (error) {
    console.error('deploy ClaimIssuer error:', error)
    return res.status(500).json({ success: false, error: error.message || 'Failed to deploy ClaimIssuer' })
  }
}

exports.list = async (req, res) => {
  try {
    const fs = require('fs')
    const path = require('path')
    const network = process.env.NETWORK || 'sepolia'
    const filePath = path.join(__dirname, '../../deployedData', network, 'claimIssuers.json')
    if (!fs.existsSync(filePath)) {
      return res.status(200).json({ success: true, data: { network, issuers: [] } })
    }
    const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    return res.status(200).json({ success: true, data: content })
  } catch (error) {
    console.error('list ClaimIssuers error:', error)
    return res.status(500).json({ success: false, error: error.message || 'Failed to list ClaimIssuers' })
  }
} 