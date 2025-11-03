# ERC-3643 Tokenization Platform

![Solidity](https://img.shields.io/badge/Solidity-0.8.17-blue)
![Node.js](https://img.shields.io/badge/Node.js-18.17.0-green)
![Hardhat](https://img.shields.io/badge/Hardhat-2.22.18-yellow)
![License](https://img.shields.io/badge/License-GPL--3.0-red)

Enterprise-grade tokenization platform implementing the **ERC-3643 (T-REX)** standard for compliant security tokens. Combines Ethereum smart contracts with a Node.js/Express backend API, supporting multi-jurisdiction compliance for **UAE (FSRA/DFSA)**, **Singapore (MAS)**, and **Switzerland (FINMA)**.

---

## 📋 Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Usage](#-usage)
- [Project Structure](#-project-structure)
- [Smart Contracts](#-smart-contracts)
- [API Endpoints](#-api-endpoints)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Known Issues](#-known-issues)
- [Contributing](#-contributing)
- [License](#-license)

---

## ✨ Features

### Smart Contract Features
- ✅ **ERC-3643 Compliant Security Tokens** with transfer restrictions
- ✅ **OnchainID Integration** (ERC-734/735) for identity management
- ✅ **Modular Compliance System** with 10+ pre-built modules
- ✅ **Factory Pattern** for streamlined token deployment
- ✅ **Upgradeable Proxies** using OpenZeppelin patterns
- ✅ **Multi-jurisdiction Support** (UAE, Singapore, Switzerland)
- ✅ **Gas-optimized Deployment** (5-10% savings)

### Backend Features
- ✅ **RESTful API** with Express.js
- ✅ **MongoDB Integration** for data persistence
- ✅ **Rate Limiting** (5 specialized limiters)
- ✅ **Multi-jurisdiction KYC/AML** workflows
- ✅ **Investment Order Management** with compliance checks
- ✅ **SPV Management** for token issuers
- ✅ **Audit Logging** for regulatory compliance
- ✅ **JWT Authentication** (requires configuration)

---

## 🏗️ Architecture

### Layered Compliance Architecture

```
┌─────────────────────────────────────────────────┐
│           Application Layer (API)               │
│  ┌──────────┬──────────┬──────────┬──────────┐ │
│  │   KYC    │  Token   │  Claims  │  Orders  │ │
│  └──────────┴──────────┴──────────┴──────────┘ │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│              Token Layer (ERC-3643)             │
│  ┌──────────────────────────────────────────┐  │
│  │  Token Contract (Transfer Restrictions)  │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│           Compliance Layer (Modular)            │
│  ┌──────────┬──────────┬──────────┬──────────┐ │
│  │MaxBalance│SupplyLim │TimeLimit │ Country  │ │
│  └──────────┴──────────┴──────────┴──────────┘ │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│            Registry Layer (Identity)            │
│  ┌──────────────┬──────────────┬─────────────┐ │
│  │   Identity   │   Trusted    │    Claim    │ │
│  │   Registry   │   Issuers    │   Topics    │ │
│  └──────────────┴──────────────┴─────────────┘ │
└─────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────┐
│         Identity Layer (OnchainID)              │
│  ┌──────────────────────────────────────────┐  │
│  │  Identity Contracts (ERC-734/735)        │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

---

## 📦 Prerequisites

**Required:**
- Node.js `18.17.0`
- npm `9.1.3`
- MongoDB `5.0+`
- Git

**Optional:**
- Alchemy/Infura API key (for testnet deployment)
- MetaMask or similar Web3 wallet

---

## 🚀 Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd tokenization-backend
```

### 2. Install Dependencies

```bash
npm install
```

This will install:
- Hardhat `2.22.18`
- ethers.js `6.14.4`
- OpenZeppelin Contracts `4.9.6`
- @tokenysolutions/t-rex `4.1.4`
- Express `4.18.2`
- Mongoose `7.2.4`
- And 80+ other dependencies

### 3. Set Up Environment Variables

Create a `.env` file in the project root:

```bash
# Blockchain Configuration
DEPLOYER=<your-deployer-private-key>
CLAIMISSUER=<claim-issuer-private-key>
CLAIMISSUER2=<claim-issuer-2-private-key>
IRAGENT=<ir-agent-private-key>
TOKENAGENT=<token-agent-private-key>
USER1=<test-user-1-private-key>
USER2=<test-user-2-private-key>
USER3=<test-user-3-private-key>

# Network Configuration
SEPOLIA_ProjectId=<alchemy-or-infura-project-id>

# Database Configuration
DB_URL=mongodb://127.0.0.1:27017
DB=erc3643_saas

# API Configuration (IMPORTANT: Set these!)
JWT_SECRET=<your-secure-random-secret-here>
NODE_ENV=development
PORT=5001
```

**⚠️ SECURITY WARNING:** Never commit `.env` to version control!

---

## ⚙️ Configuration

### Hardhat Networks

Configured networks (see `hardhat.config.js`):
- **hardhat** - Local development (chainId: 31337)
- **sepolia** - Ethereum testnet (primary target)
- **holesky** - Ethereum testnet
- **apothem** / **eapothem** - XDC testnet
- **mainnet** / **ankrxdc** - XDC mainnet

### Compiler Settings

- Solidity: `0.8.17` and `0.8.20`
- Optimizer: Enabled (200 runs)
- IR Optimizer: Enabled (`viaIR: true`)

---

## 💻 Usage

### Smart Contract Development

#### Compile Contracts

```bash
npx hardhat compile
```

#### Run Tests

```bash
# All tests
npm test

# Specific test suites
npm run test:identity    # Identity/OnchainID tests
npm run test:api        # API integration tests

# With gas reporting
REPORT_GAS=true npx hardhat test

# Specific test file
npx hardhat test test/identity/IdentityFactory.test.js
```

#### Deploy T-REX Suite

```bash
# Deploy full suite to Sepolia
npm run deploy-all

# Or step-by-step:
npx hardhat run scripts/STSuite/DeployIdentityFactory.js --network sepolia
npx hardhat run scripts/STSuite/DeployTrexLogicSuite.js --network sepolia
npx hardhat run scripts/STSuite/deployImplementationAuthority.js --network sepolia
npx hardhat run scripts/STSuite/proxyImplementationContracts.js --network sepolia
```

#### Start Local Hardhat Node

```bash
npx hardhat node
```

### Backend API Development

#### Start Production Server

```bash
npm start
```

#### Start Development Server (with auto-reload)

```bash
npm run dev
```

#### Build Webpack Bundle

```bash
npm run build
```

Server will run on `http://localhost:5001` (or PORT from `.env`)

---

## 📁 Project Structure

```
tokenization-backend/
├── contracts/                 # Solidity smart contracts
│   ├── token/                # ERC-3643 token implementation
│   │   ├── Token.sol         # Main token contract
│   │   ├── IToken.sol        # Token interface
│   │   └── TokenStorage.sol  # Storage layout
│   ├── compliance/           # Compliance modules
│   │   └── modular/
│   │       ├── ModularCompliance.sol
│   │       └── modules/      # 10+ compliance modules
│   ├── registry/             # Identity registries
│   │   ├── implementation/
│   │   │   ├── IdentityRegistry.sol
│   │   │   ├── TrustedIssuersRegistry.sol
│   │   │   └── ClaimTopicsRegistry.sol
│   │   └── interface/
│   ├── factory/              # Factory contracts
│   │   ├── TREXFactory.sol   # Token factory
│   │   ├── TREXGateway.sol   # Gateway with fee management
│   │   ├── ITREXFactory.sol
│   │   └── ITREXGateway.sol
│   ├── proxy/                # Upgradeable proxies
│   └── roles/                # Access control
├── scripts/                  # Deployment & management scripts
│   ├── STSuite/             # T-REX deployment scripts
│   ├── sequences/           # Multi-step sequences
│   ├── integration/         # Integration helpers
│   └── suites/              # Suite deployment
├── test/                    # Test suites
│   ├── identity/            # OnchainID tests (6 files)
│   └── api-integration/     # API tests
├── controllers/             # Express route controllers
├── routes/                  # API route definitions
├── services/                # Business logic layer
├── model/                   # MongoDB schemas
│   └── schema/              # 12 data models
├── middleware/              # Express middleware
├── utills/                  # Utility functions
├── db/                      # Database configuration
├── hardhat.config.js        # Hardhat configuration
├── package.json             # Dependencies
└── index.js                 # Main server entry point
```

---

## 🔐 Smart Contracts

### Core Contracts (84 total)

#### Factory Contracts
- **TREXFactory** - Deploys complete T-REX token suites
- **TREXGateway** - Gateway with deployer management & fees
- **TREXImplementationAuthority** - Manages contract upgrades

#### Token Contracts
- **Token** (ERC-3643) - Compliant security token with restrictions
- **TokenStorage** - Persistent storage layout
- Implements all ERC-20 + ERC-3643 functions (56 total)

#### Registry Contracts
- **IdentityRegistry** - Maps wallets to identities
- **IdentityRegistryStorage** - Storage layer
- **TrustedIssuersRegistry** - Approved claim issuers
- **ClaimTopicsRegistry** - Required claim types

#### Compliance Modules (10 modules)
1. **MaxBalanceModule** - Per-address token limits
2. **SupplyLimitModule** - Total supply caps
3. **TimeTransfersLimitsModule** - Time-based transfer limits
4. **TransferRestrictModule** - Custom restrictions
5. **CountryAllowModule** - Country whitelist
6. **CountryRestrictModule** - Country blacklist
7. **TimeExchangeLimitsModule** - Exchange time limits
8. **ExchangeMonthlyLimitsModule** - Monthly volume limits
9. **ConditionalTransferModule** - Conditional approvals
10. **TransferFeesModule** - Transfer fee implementation

#### Proxy Contracts
- AbstractProxy - Base proxy pattern
- TokenProxy, IdentityRegistryProxy, etc. (7 total)

---

## 🌐 API Endpoints

### Base URL: `/api/v1`

#### KYC Routes (`/kyc`)
- `POST /submit` - Submit KYC application
- `GET /status/:walletAddress` - Get KYC status
- `POST /approve/:id` - Approve KYC
- `POST /reject/:id` - Reject KYC
- `GET /eligibility/:wallet/:token` - Check token eligibility

#### Token Routes (`/token`)
- `POST /createToken` - Deploy new ERC-3643 token
- `GET /getToken` - Get token by address
- `GET /getAllTokens` - List all tokens
- `GET /getTokenById/:id` - Get token by database ID
- `GET /getTokensByOwner/:ownerAddress` - Get owner's tokens
- `POST /mintTokens` - Mint new tokens
- `POST /addCompliance` - Add compliance module

#### Identity Routes (`/identity`)
- `POST /createIdentity` - Create OnchainID identity
- `GET /getIdentity/:wallet` - Get identity for wallet
- `POST /addKey` - Add key to identity
- `GET /getKeys/:identity` - Get identity keys

#### Claims Routes (`/claims`)
- `POST /addClaim` - Add claim to identity
- `GET /getClaims/:identity` - Get identity claims
- `POST /removeClaim` - Remove claim

#### Investment Routes (`/investments`)
- `POST /orders` - Create investment order
- `GET /orders/:orderId` - Get order details
- `PATCH /orders/:orderId/status` - Update order status
- `GET /investor/:wallet/orders` - Get investor orders
- `GET /spv/:spvId/orders` - Get SPV orders
- `GET /compliance/dashboard` - Compliance dashboard

#### SPV Routes (`/spvs`)
- `POST /` - Create SPV
- `GET /` - List SPVs (with filters)
- `GET /:spvId` - Get SPV details
- `PATCH /:spvId` - Update SPV
- `POST /:spvId/directors` - Add director
- `POST /:spvId/licenses` - Add license
- `GET /:spvId/compliance` - Get compliance status

#### Investor Routes (`/investors`)
- `POST /` - Register investor
- `GET /:investorId` - Get investor details
- `PATCH /:investorId` - Update investor
- `GET /:investorId/portfolio` - Get portfolio

### Rate Limits

| Type | Limit | Window |
|------|-------|--------|
| General API | 100 requests | 15 min |
| Strict (create ops) | 10 requests | 15 min |
| Blockchain calls | 30 requests | 5 min |
| Identity operations | 25 requests | 10 min |
| Compliance checks | 50 requests | 5 min |

---

## 🧪 Testing

### Smart Contract Tests

Located in `test/identity/`:
- ✅ IdentityFactory.test.js
- ✅ IdentityRegistry.test.js
- ✅ ClaimIssuer.test.js
- ✅ IdentityClaims.test.js
- ✅ IdentityCompliance.test.js
- ✅ IdentityKeyManagement.test.js

**Test Coverage:** Comprehensive coverage for identity layer

**Claim Topics Used:**
- `1` - VERIFIED_IDENTITY
- `2` - ACCREDITED_INVESTOR
- `3` - KYC_APPROVED
- `4` - AML_CLEARED

**Test Countries:**
- `840` - United States
- `826` - United Kingdom
- `124` - Canada
- `999` - Restricted (test)

### API Integration Tests

Located in `test/api-integration/`:
- ✅ Rate limiting tests
- ✅ Token API tests
- ✅ Identity API tests
- ✅ Compliance API tests

**Backend Tests:** ⚠️ Unit/integration tests not yet implemented

---

## 🚢 Deployment

### Deployment Order (Critical!)

```bash
# 1. Deploy Identity Factory
npx hardhat run scripts/STSuite/DeployIdentityFactory.js --network sepolia

# 2. Deploy T-REX Logic Suite
npx hardhat run scripts/STSuite/DeployTrexLogicSuite.js --network sepolia

# 3. Deploy Implementation Authority
npx hardhat run scripts/STSuite/deployImplementationAuthority.js --network sepolia

# 4. Deploy Proxies (final step)
npx hardhat run scripts/STSuite/proxyImplementationContracts.js --network sepolia
```

### Deployed Artifacts

Deployment data saved to:
- `deployedData/sepolia/identityFactory.json`
- `deployedData/sepolia/trexLogicAddress.json`
- `deployedData/sepolia/implementationAuthority.json`

### Gas Considerations

ERC-3643 operations are gas-intensive:
- Token deployment: ~15-20M gas
- Transfer with compliance: ~200-500k gas
- Identity creation: ~1-2M gas

**Always estimate gas before mainnet deployment!**

---


## ⚠️ Known Issues

### Critical (Requires Immediate Attention)

1. **🔴 JWT Secret Hardcoded**
   - Location: `middelwares/auth.js:13`
   - Current: `"secret_key"` (hardcoded string)
   - Fix: Use environment variable `process.env.JWT_SECRET`
   - Impact: **HIGH SECURITY RISK** - tokens can be forged

2. **🔴 No Authentication Middleware Applied**
   - Issue: Auth middleware exists but not applied to routes
   - Impact: All API endpoints are publicly accessible
   - Fix: Apply `authMiddleware` to protected routes

3. **⚠️ Console Logging in Production**
   - Issue: 81 instances of `console.log/error`
   - Impact: Sensitive data exposure in logs
   - Fix: Replace with Winston or Pino logger

### Non-Critical

4. **⚠️ No Backend Tests**
   - Unit tests for services not implemented
   - Integration tests for controllers missing
   - Target: 70% code coverage

5. **📝 No API Documentation**
   - Swagger/OpenAPI spec missing
   - Postman collection not provided
   - Fix: Add Swagger UI

6. **📝 Directory Naming**
   - Typo: `middelwares/` should be `middleware/`
   - Impact: Minor confusion
   - Fix: Rename directory

7. **📝 Token Schema Missing spvId**
   - SPV validation depends on optional field
   - Currently using guard clause workaround
   - Consider adding `spvId` field to Token schema

---


## 🤝 Contributing

### Development Workflow

1. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make changes and test**
   ```bash
   npx hardhat compile
   npm test
   ```

3. **Run linter** (if configured)
   ```bash
   npm run lint
   ```

4. **Commit changes**
   ```bash
   git add .
   git commit -m "feat: description of changes"
   ```

5. **Push and create PR**
   ```bash
   git push origin feature/your-feature-name
   ```

### Code Standards

- **Solidity:** Follow Solidity style guide
- **JavaScript:** Use async/await, no callbacks
- **Validation:** Validate all inputs at API boundary
- **Security:** Never hardcode secrets, use environment variables
- **Testing:** Write tests for new features
- **Documentation:** Update README and NatSpec comments

---

## 📄 License

This project is licensed under the **GPL-3.0 License**.

The T-REX software is dual-licensed:
- GPL v.3 (open source)
- Proprietary license (contact Tokeny)

Copyright (C) 2023, Tokeny sàrl.

---

## 🔗 Resources

- [ERC-3643 Standard](https://erc3643.org/)
- [T-REX Documentation](https://docs.tokeny.com/)
- [OnchainID](https://onchainid.com/)
- [Hardhat Documentation](https://hardhat.org/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)

---

## 📞 Support

For issues, questions, or contributions:
- Create an issue in the repository
- Check existing documentation in `CLAUDE.md`
- Review memory bank files in `memory-bank/`

---


