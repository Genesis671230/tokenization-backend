# API Integration Tests

This directory contains comprehensive integration tests for the Security Token API endpoints, validating the integration between Node.js API and Ethereum smart contracts using Web3.js.

## Overview

The API integration tests cover:
- **Rate Limiting and Throttling Controls** - Validates rate limiting middleware effectiveness
- **Blockchain Integration** - Tests Web3.js integration with Ethereum smart contracts
- **Error Handling** - Validates proper error responses and edge case handling
- **Performance Testing** - Load testing and response time validation
- **Cross-API Integration** - Tests interactions between different API modules

## Test Structure

### Test Files

1. **`tokenAPI.test.js`** - Token-related API endpoints
   - Token creation, retrieval, and prefix validation
   - Blockchain contract interactions
   - Gas estimation and transaction handling

2. **`identityAPI.test.js`** - Identity management API endpoints
   - Identity creation and retrieval
   - Key management operations
   - OnchainID factory interactions

3. **`complianceAPI.test.js`** - Compliance module API endpoints
   - Compliance module deployment
   - Module parameter validation
   - Complex compliance configurations

4. **`index.test.js`** - Cross-API integration and test orchestration
   - Full workflow testing
   - Data consistency validation
   - Concurrent operation testing

## Rate Limiting Configuration

The tests validate the following rate limiting controls:

### General API Limiter
- **Window**: 15 minutes
- **Limit**: 100 requests per IP
- **Applied to**: All API endpoints

### Strict Limiter (Critical Operations)
- **Window**: 15 minutes  
- **Limit**: 10 requests per IP
- **Applied to**: Token creation, identity creation

### Blockchain Limiter
- **Window**: 5 minutes
- **Limit**: 30 requests per IP
- **Applied to**: All blockchain interactions

### Identity Limiter
- **Window**: 10 minutes
- **Limit**: 25 requests per IP
- **Applied to**: Identity operations

### Compliance Limiter
- **Window**: 5 minutes
- **Limit**: 50 requests per IP
- **Applied to**: Compliance operations

## Running the Tests

### Install Dependencies
```bash
npm install
```

### Run All API Integration Tests
```bash
npm run test:api
```

### Run Specific Test Files
```bash
# Token API tests
npx hardhat test test/api-integration/tokenAPI.test.js

# Identity API tests  
npx hardhat test test/api-integration/identityAPI.test.js

# Compliance API tests
npx hardhat test test/api-integration/complianceAPI.test.js

# Full integration tests
npx hardhat test test/api-integration/index.test.js
```

### Run All Tests (Including Unit Tests)
```bash
npm run test:all
```

## Test Categories

### 1. Rate Limiting Tests
- Validates rate limiting middleware functionality
- Tests different rate limit tiers for various operations
- Verifies proper HTTP 429 responses when limits exceeded

### 2. API Endpoint Tests
- **GET Endpoints**: Data retrieval and query parameter validation
- **POST Endpoints**: Data creation, validation, and blockchain transactions
- **Parameter Validation**: Required fields, data types, and format validation
- **Error Responses**: Proper error messages and HTTP status codes

### 3. Blockchain Integration Tests
- **Contract Interaction**: Validates Web3.js integration with smart contracts
- **Transaction Handling**: Gas estimation, confirmation waiting, and error handling
- **State Validation**: Verifies blockchain state matches API responses
- **Network Error Handling**: Timeout, congestion, and failure scenarios

### 4. Error Handling Tests
- **Input Validation**: Malformed requests, invalid parameters
- **Network Errors**: Blockchain network failures, timeouts
- **Concurrent Operations**: Race conditions and data consistency
- **Edge Cases**: Large payloads, empty requests, null values

### 5. Performance Tests
- **Load Testing**: Concurrent request handling
- **Response Time**: Performance under various load conditions
- **Batch Operations**: Efficiency of bulk operations
- **Memory Usage**: Resource consumption monitoring

## API Endpoints Tested

### Token API (`/api/token`)
- `GET /getToken` - Retrieve token information
- `POST /checkPrefix` - Validate token prefix
- `POST /createToken` - Create new security token

### Identity API (`/api/identity`)
- `POST /createIdentity` - Create new OnchainID identity
- `GET /getIdentity` - Retrieve identity information
- `GET /idFactoryAddress` - Get identity factory address
- `GET /getKeyData` - Retrieve identity key data

### Compliance API (`/api/compliance`)
- `POST /deploy-modules` - Deploy compliance modules

## Expected Behavior

### Successful Responses
- **Status Code**: 200
- **Response Format**: JSON with success indicators
- **Required Fields**: Validated and present
- **Blockchain Data**: Consistent with smart contract state

### Error Responses
- **Status Codes**: Appropriate HTTP status codes (400, 404, 429, 500)
- **Error Messages**: Clear, descriptive error messages
- **Rate Limiting**: HTTP 429 with retry-after headers
- **Validation Errors**: Specific field-level error descriptions

### Rate Limiting
- **Headers**: RateLimit-* headers present in responses
- **Throttling**: Gradual slowdown before hard limits
- **Recovery**: Proper reset after time windows

## Configuration

### Test Environment
- Uses Hardhat local blockchain for testing
- Test accounts automatically funded
- Network snapshots for test isolation

### Dependencies
- **supertest**: HTTP testing framework
- **chai**: Assertion library
- **express-rate-limit**: Rate limiting middleware
- **express-slow-down**: Request throttling middleware

## Troubleshooting

### Common Issues

1. **Rate Limit Test Failures**
   - Ensure rate limiting middleware is properly configured
   - Check that multiple requests are being made within time windows

2. **Blockchain Integration Failures** 
   - Verify Hardhat network is running
   - Check contract deployment in test setup

3. **Timeout Errors**
   - Increase test timeouts for blockchain operations
   - Verify network connectivity

4. **Dependency Errors**
   - Run `npm install` to ensure all dependencies are installed
   - Check Node.js version compatibility

### Debug Mode
Add `console.log` statements in test files and run with:
```bash
npx hardhat test test/api-integration/tokenAPI.test.js --verbose
```

## Contributing

When adding new API endpoints:
1. Add corresponding test file in this directory
2. Update this README with new endpoint documentation
3. Include rate limiting tests for new endpoints
4. Add integration tests to `index.test.js`
5. Update package.json scripts if needed

## Security Considerations

These tests validate:
- Input sanitization (XSS prevention)
- Parameter validation (injection prevention)  
- Rate limiting (DDoS protection)
- Error message security (information disclosure prevention)
- Authentication and authorization (where applicable) 