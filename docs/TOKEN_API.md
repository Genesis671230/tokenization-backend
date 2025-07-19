# Token API Documentation

This document describes all available token-related API endpoints.

## Base URL
All endpoints are prefixed with `/api/token` (adjust according to your routing setup).

## Authentication
Most endpoints require authentication. Include the authentication token in the request headers.

## Rate Limiting
- **General API Limiter**: Applied to all routes
- **Blockchain Limiter**: Applied to blockchain-related operations
- **Strict Limiter**: Applied to critical operations like deletion
- **Speed Limiter**: Applied to all routes for performance

---

## Endpoints

### 1. Create Token
**POST** `/createToken`

Creates a new security token with compliance modules and claim data.

**Request Body:**
```json
{
  "tokenData": {
    "ownerAddress": "0x...",
    "irAgentAddress": "0x...",
    "tokenAgentAddress": "0x...",
    "name": "Token Name",
    "symbol": "TKN",
    "decimals": 18,
    "prefix": "TKN",
    "complianceModules": {
      "CountryAllowModule": [10, 97, 10],
      "CountryRestrictModule": [15, 25, 30],
      "MaxBalanceModule": [10000]
    },
    "assetType": "real-estate",
    "assetDescription": "Commercial real estate",
    "assetValue": "1000000",
    "jurisdiction": "US",
    "description": "Token description",
    "logoUrl": "https://example.com/logo.png",
    "website": "https://example.com"
  },
  "claimData": {
    "claimTopics": ["KYC", "AML"],
    "claimIissuers": ["0x...", "0x..."],
    "issuerClaims": ["claim1", "claim2"]
  }
}
```

**Response:**
```json
{
  "success": true,  
  "message": "Token created successfully",
  "tokenAddress": "0x...",
  "tokenLockSmartContract": "0x...",
  "contractSuite": "TREXSuite",
  "tokenId": "64f...",
  "modules": {
    "data": [...]
  },
  "details": {
    "explorerLink": "https://explorer.../address/0x...",
    "timestamp": "2024-01-01T00:00:00.000Z"
  }
}
```

### 2. Get Token by Address
**GET** `/getToken?address=0x...`

Retrieves token information by contract address.

**Query Parameters:**
- `address` (required): Token contract address

**Response:**
```json
{
  "success": true,
  "token": {
    "id": "64f...",
    "name": "Token Name",
    "symbol": "TKN",
    "decimals": 18,
    "prefix": "TKN",
    "ownerAddress": "0x...",
    "deploymentInfo": {
      "tokenAddress": "0x...",
      "network": "holesky",
      "explorerLink": "https://..."
    },
    "status": "deployed",
    "complianceModules": [...],
    "claimData": {...},
    "metrics": {...}
  },
  "message": "Token retrieved successfully"
}
```

### 3. Get All Tokens
**GET** `/getAllTokens`

Retrieves all tokens with pagination and filtering.

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 10)
- `status` (optional): Filter by status ('creating', 'deployed', 'active', 'paused', 'frozen', 'failed')
- `ownerAddress` (optional): Filter by owner address
- `search` (optional): Search in name, symbol, or prefix
- `sortBy` (optional): Sort field (default: 'createdAt')
- `sortOrder` (optional): Sort order ('asc' or 'desc', default: 'desc')

**Response:**
```json
{
  "success": true,
  "tokens": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 25,
    "pages": 3
  },
  "message": "Tokens retrieved successfully"
}
```

### 4. Get Token by ID
**GET** `/getTokenById/:id`

Retrieves token information by database ID.

**Path Parameters:**
- `id` (required): Token database ID

**Response:**
```json
{
  "success": true,
  "token": {...},
  "message": "Token retrieved successfully"
}
```

### 5. Get Tokens by Owner
**GET** `/getTokensByOwner/:ownerAddress`

Retrieves all tokens owned by a specific address.

**Path Parameters:**
- `ownerAddress` (required): Owner wallet address

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 10)

**Response:**
```json
{
  "success": true,
  "tokens": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 5,
    "pages": 1
  },
  "message": "Tokens retrieved successfully"
}
```

### 6. Get Token Analytics
**GET** `/getTokenAnalytics/:id`

Retrieves analytics and metrics for a specific token.

**Path Parameters:**
- `id` (required): Token database ID

**Response:**
```json
{
  "success": true,
  "analytics": {
    "basicInfo": {
      "name": "Token Name",
      "symbol": "TKN",
      "totalSupply": "1000000",
      "circulatingSupply": "500000"
    },
    "metrics": {
      "totalTransactions": 150,
      "totalHolders": 25,
      "totalVolume": "75000",
      "lastTransactionAt": "2024-01-01T00:00:00.000Z"
    },
    "compliance": {
      "totalModules": 3,
      "activeModules": 3,
      "failedModules": 0
    },
    "deployment": {
      "network": "holesky",
      "deployedAt": "2024-01-01T00:00:00.000Z",
      "contractSuite": "TREXSuite"
    }
  },
  "message": "Token analytics retrieved successfully"
}
```

### 7. Check Prefix Availability
**POST** `/checkPrefix`

Checks if a token prefix is available.

**Request Body:**
```json
{
  "prefix": "TKN",
  "name": "Token Name"
}
```

**Response:**
```json
{
  "isValid": true,
  "prefix": "TKN",
  "name": "Token Name",
  "message": "Prefix is available"
}
```

### 8. Update Token Status
**PUT** `/updateTokenStatus/:id`

Updates the status of a token.

**Path Parameters:**
- `id` (required): Token database ID

**Request Body:**
```json
{
  "status": "active"
}
```

**Valid Statuses:**
- `creating`
- `deployed`
- `active`
- `paused`
- `frozen`
- `failed`

**Response:**
```json
{
  "success": true,
  "token": {...},
  "message": "Token status updated successfully"
}
```

### 9. Update Token Metadata
**PUT** `/updateTokenMetadata/:id`

Updates token metadata (description, logo, website, etc.).

**Path Parameters:**
- `id` (required): Token database ID

**Request Body:**
```json
{
  "description": "Updated description",
  "logoUrl": "https://newlogo.com/logo.png",
  "website": "https://newwebsite.com",
  "assetType": "financial",
  "assetDescription": "Updated asset description"
}
```

**Response:**
```json
{
  "success": true,
  "token": {...},
  "message": "Token metadata updated successfully"
}
```

### 10. Delete Token
**DELETE** `/deleteToken/:id`

Soft deletes a token by setting `isActive` to false.

**Path Parameters:**
- `id` (required): Token database ID

**Response:**
```json
{
  "success": true,
  "message": "Token deleted successfully"
}
```

### 11. Add Compliance Module
**POST** `/addCompliance`

Adds compliance modules to an existing token.

**Request Body:**
```json
{
  "tokenAddress": "0x...",
  "complianceModules": ["0x...", "0x..."],
  "complianceSettings": [[], []]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Compliance added successfully"
}
```

---

## Error Responses

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": "Error message",
  "errorType": "ErrorType",
  "details": "Additional details"
}
```

**Common HTTP Status Codes:**
- `200`: Success
- `201`: Created
- `400`: Bad Request
- `401`: Unauthorized
- `404`: Not Found
- `409`: Conflict
- `429`: Too Many Requests
- `500`: Internal Server Error

---

## Frontend Integration Examples

### React/TypeScript Example

```typescript
import axios from 'axios';

const API_BASE_URL = 'https://your-api-url.com/api/token';

// Create token
const createToken = async (tokenData: any, claimData: any) => {
  try {
    const response = await axios.post(`${API_BASE_URL}/createToken`, {
      tokenData,
      claimData
    });
    return response.data;
  } catch (error) {
    console.error('Error creating token:', error);
    throw error;
  }
};

// Get all tokens with pagination
const getAllTokens = async (page = 1, limit = 10, filters = {}) => {
  try {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
      ...filters
    });
    
    const response = await axios.get(`${API_BASE_URL}/getAllTokens?${params}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching tokens:', error);
    throw error;
  }
};

// Get token by ID
const getTokenById = async (id: string) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/getTokenById/${id}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching token:', error);
    throw error;
  }
};

// Update token status
const updateTokenStatus = async (id: string, status: string) => {
  try {
    const response = await axios.put(`${API_BASE_URL}/updateTokenStatus/${id}`, {
      status
    });
    return response.data;
  } catch (error) {
    console.error('Error updating token status:', error);
    throw error;
  }
};
```

### React Hook Example

```typescript
import { useState, useEffect } from 'react';

const useTokens = () => {
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchTokens = async (page = 1, filters = {}) => {
    try {
      setLoading(true);
      const data = await getAllTokens(page, 10, filters);
      setTokens(data.tokens);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTokens();
  }, []);

  return { tokens, loading, error, fetchTokens };
};
```

---

## Database Schema

The token model includes the following main fields:

- **Basic Info**: name, symbol, decimals, prefix
- **Addresses**: ownerAddress, irAgentAddress, tokenAgentAddress
- **Deployment Info**: tokenAddress, network, explorerLink
- **Compliance**: complianceModules array
- **Claims**: claimData object
- **Metadata**: description, logoUrl, website, assetType
- **Analytics**: metrics object with transaction/holder counts
- **Status**: current token status and operational flags

---

## Notes

1. All blockchain addresses are validated using ethers.js
2. Tokens are soft-deleted (isActive: false) rather than hard-deleted
3. All endpoints include proper error handling and validation
4. Rate limiting is applied to prevent abuse
5. The API supports both test and production modes
6. All timestamps are in ISO format
7. Pagination is consistent across all list endpoints
8. Search functionality supports partial matches across name, symbol, and prefix 