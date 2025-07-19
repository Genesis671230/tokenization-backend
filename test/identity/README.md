# Identity Test Suite

This directory contains comprehensive test cases for identity creation and interaction with ERC3643 identities. The test suite covers all aspects of OnchainID and TREX identity management.

## Test Files Overview

### 1. IdentityFactory.test.js
Tests for OnchainID identity factory operations:
- **Factory Deployment**: Verifies correct deployment and configuration
- **Identity Creation**: Tests user identity creation with salts and validation
- **Token Identity Creation**: Tests token-specific identity creation
- **Identity Retrieval**: Tests getting identities by wallet/token address
- **Access Control**: Tests permissions for factory operations
- **Batch Operations**: Tests efficient handling of multiple operations
- **Edge Cases**: Tests error handling and edge cases

### 2. IdentityRegistry.test.js
Tests for identity registry operations:
- **Registry Deployment**: Verifies proper setup with supporting contracts
- **Identity Registration**: Tests single and batch identity registration
- **Identity Updates**: Tests updating identities and countries
- **Identity Deletion**: Tests removing identities from registry
- **Identity Verification**: Tests compliance verification logic
- **Registry Configuration**: Tests updating registry components
- **Performance**: Tests large-scale operations and gas optimization

### 3. ClaimIssuer.test.js
Tests for claim issuer functionality:
- **Deployment**: Tests claim issuer contract deployment
- **Key Management**: Tests adding/removing signing keys
- **Key Verification**: Tests key purpose and type validation
- **Claim Operations**: Tests claim signing and verification
- **Trusted Issuer Integration**: Tests integration with trusted issuer registry
- **Self-Signing**: Tests claim issuer self-claim capabilities
- **Performance**: Tests gas optimization for key operations

### 4. IdentityClaims.test.js
Tests for identity claims management:
- **Claim Addition**: Tests adding claims with valid signatures
- **Claim Retrieval**: Tests getting claims by topic/issuer
- **Claim Removal**: Tests removing claims and updating arrays
- **Claim Verification**: Tests signature verification and validation
- **Complex Scenarios**: Tests claim conflicts, updates, and mass operations
- **Performance**: Tests efficient handling of large numbers of claims

### 5. IdentityCompliance.test.js
Tests for identity compliance and ERC3643 integration:
- **Token Operations**: Tests identity verification for minting/transfers
- **Compliance Rules**: Tests various compliance requirements
- **Country-Based Compliance**: Tests country restrictions and updates
- **Trusted Issuer Management**: Tests issuer trust relationships
- **Modular Compliance**: Tests integration with modular compliance system
- **Performance**: Tests concurrent operations and optimization

### 6. IdentityKeyManagement.test.js
Tests for identity key management:
- **Initial Setup**: Tests default key configuration
- **Adding Keys**: Tests adding keys with different purposes
- **Removing Keys**: Tests key removal and array management
- **Key Verification**: Tests key purpose and data retrieval
- **Access Control**: Tests permission-based operations
- **Edge Cases**: Tests key rotation, replacement, and error handling

## Running the Tests

### Prerequisites
- Node.js and npm installed
- Hardhat development environment set up
- OnchainID Solidity package installed

### Install Dependencies
```bash
npm install @onchain-id/solidity
npm install @nomicfoundation/hardhat-network-helpers
```

### Run Individual Test Files
```bash
# Run identity factory tests
npx hardhat test test/identity/IdentityFactory.test.js

# Run identity registry tests
npx hardhat test test/identity/IdentityRegistry.test.js

# Run claim issuer tests
npx hardhat test test/identity/ClaimIssuer.test.js

# Run identity claims tests
npx hardhat test test/identity/IdentityClaims.test.js

# Run compliance tests
npx hardhat test test/identity/IdentityCompliance.test.js

# Run key management tests
npx hardhat test test/identity/IdentityKeyManagement.test.js
```

### Run All Identity Tests
```bash
# Run the entire identity test suite
npx hardhat test test/identity/

# Run with gas reporting
REPORT_GAS=true npx hardhat test test/identity/

# Run with verbose output
npx hardhat test test/identity/ --verbose
```

## Test Architecture

### Fixture Pattern
All tests use the `loadFixture` pattern for efficient setup:
- Reduces test execution time by reusing contract deployments
- Ensures clean state for each test
- Provides consistent test environment

### Contract Dependencies
The test suite properly handles the complex dependency graph:
- **OnchainID Infrastructure**: Identity implementation, factory, proxy
- **TREX Components**: Registry, storage, claim topics, trusted issuers
- **Token Integration**: ERC3643 token with compliance verification
- **Claim Management**: Claim issuers and signature verification

### Test Categories

#### Unit Tests
- Individual contract functionality
- Single method testing
- Edge case validation
- Error condition testing

#### Integration Tests
- Multi-contract interactions
- End-to-end workflows
- Compliance verification flows
- Real-world usage scenarios

#### Performance Tests
- Gas optimization verification
- Large-scale operation testing
- Concurrent operation handling
- Scalability validation

## Key Features Tested

### Identity Lifecycle
1. **Creation**: Factory-based identity deployment
2. **Registration**: Adding identities to registries
3. **Verification**: Compliance checking and validation
4. **Management**: Updates, deletions, and modifications
5. **Claims**: Adding, verifying, and managing claims

### Security Features
1. **Access Control**: Role-based permissions
2. **Key Management**: Multi-purpose key handling
3. **Signature Verification**: Cryptographic validation
4. **Trusted Issuers**: Centralized trust management
5. **Compliance**: Regulatory requirement enforcement

### ERC3643 Integration
1. **Token Operations**: Minting and transfer restrictions
2. **Identity Verification**: Real-time compliance checking
3. **Claim Requirements**: Dynamic requirement enforcement
4. **Country Restrictions**: Geographic compliance
5. **Modular Compliance**: Flexible rule implementation

## Test Data and Scenarios

### Test Claim Topics
- `VERIFIED_IDENTITY`: Basic identity verification
- `ACCREDITED_INVESTOR`: Investment eligibility
- `PROFESSIONAL_INVESTOR`: Professional status
- `KYC_APPROVED`: Know Your Customer compliance
- `AML_CLEARED`: Anti-Money Laundering clearance
- `INSTITUTION_CODE`: Institutional identification

### Test Countries
- 840: United States
- 826: United Kingdom
- 124: Canada
- 999: Fictional restricted country

### Test Scenarios
- **Happy Path**: Normal operations with valid data
- **Edge Cases**: Boundary conditions and limits
- **Error Cases**: Invalid inputs and unauthorized access
- **Performance**: Large-scale and concurrent operations
- **Integration**: Multi-contract workflows

## Gas Optimization

The test suite includes gas optimization verification:
- Measures gas usage for key operations
- Validates efficiency of batch operations
- Tests scalability under load
- Compares gas usage patterns

## Debugging and Troubleshooting

### Common Issues
1. **Contract Not Found**: Ensure all dependencies are installed
2. **Signature Validation**: Check key setup and message formatting
3. **Permission Errors**: Verify caller has required roles
4. **Gas Limits**: Increase gas limit for complex operations

### Debug Tips
- Use `console.log` for debugging complex flows
- Check transaction receipts for detailed error information
- Verify contract state before and after operations
- Use hardhat's built-in debugging tools

## Contributing

When adding new tests:
1. Follow the existing fixture pattern
2. Group related tests in describe blocks
3. Use descriptive test names
4. Include both positive and negative test cases
5. Add performance tests for gas-intensive operations
6. Document complex test scenarios

## Coverage Goals

The test suite aims for:
- **Line Coverage**: >95%
- **Branch Coverage**: >90%
- **Function Coverage**: 100%
- **Statement Coverage**: >95%

Run coverage analysis:
```bash
npx hardhat coverage --testfiles "test/identity/**/*.js"
```

## References

- [OnchainID Documentation](https://github.com/onchain-id/solidity)
- [ERC3643 Specification](https://eips.ethereum.org/EIPS/eip-3643)
- [TREX Documentation](https://github.com/TokenySolutions/T-REX)
- [Hardhat Testing Guide](https://hardhat.org/tutorial/testing-contracts) 