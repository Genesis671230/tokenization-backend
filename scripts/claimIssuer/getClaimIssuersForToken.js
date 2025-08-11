const { ethers } = require('hardhat');
const {
    contracts: { Identity }
} = require('@onchain-id/solidity');

async function getClaimIssuersForToken(token) {
    const tokenContract = new ethers.Contract(token, Identity.abi, useRpcProvider(config.rpc, config.deployer.privateKey));
    try {
        console.log('Getting claim issuers for token...');
        return await token.getClaimIssuers();
    } catch (error) {
        console.error(error);
        throw error;
    }
}

module.exports = { getClaimIssuersForToken };