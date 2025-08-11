const {ethers} = require('ethers');
const {abi} = require('../../../../artifacts/contracts/token/Token.sol/Token.json');
const {abi: identityRegistryAbi} = require('../../../../artifacts/contracts/registry/interface/IIdentityRegistry.sol/IIdentityRegistry.json');
const {abi: trustedIssuersRegistryAbi} = require('../../../../artifacts/contracts/registry/interface/ITrustedIssuersRegistry.sol/ITrustedIssuersRegistry.json');
const {abi: claimTopicsRegistryAbi} = require('../../../../artifacts/contracts/registry/interface/IClaimTopicsRegistry.sol/IClaimTopicsRegistry.json');
const {abi: identityStorageAbi} = require('../../../../artifacts/contracts/registry/interface/IIdentityRegistryStorage.sol/IIdentityRegistryStorage.json');
const { initializeBlockchain } = require('../../Utils/blockchainSetup');

const { provider, deployer, signer } = initializeBlockchain();

async function getTokenBalance(tokenAddress, address) {
    const token = new ethers.Contract(tokenAddress, abi, ethers.provider);
    return await token.balanceOf(address);
}
async function getTokenName(tokenAddress) {
    const token = new ethers.Contract(tokenAddress, abi, ethers.provider);
    return await token.name();
}

async function getTokenDetails(tokenAddress) {
    console.log(tokenAddress, "token address");
    const token = new ethers.Contract(tokenAddress, abi, provider);
    console.log("Token:", token);
    const identityRegistry = await token.identityRegistry();
    console.log("Identity registry:", identityRegistry);
    const identityRegistryContract = new ethers.Contract(identityRegistry, identityRegistryAbi, provider);
    const trustedIssuersRegistry = await identityRegistryContract.issuersRegistry();
    console.log("Trusted issuers registry:", trustedIssuersRegistry);
    const trustedIssuersRegistryContract = new ethers.Contract(trustedIssuersRegistry, trustedIssuersRegistryAbi, provider);
    const trustedIssuers = await trustedIssuersRegistryContract.getTrustedIssuers();
    console.log("Trusted issuers:", trustedIssuers);
    const claimTopicsRegistry = await identityRegistryContract.topicsRegistry();
    console.log("Claim topics registry:", claimTopicsRegistry);
    const claimTopicsRegistryContract = new ethers.Contract(claimTopicsRegistry, claimTopicsRegistryAbi, provider);
    const claimTopics = (await claimTopicsRegistryContract.getClaimTopics()).toString();
    console.log("Claim topics:", claimTopics);


    const identityStorage = await identityRegistryContract.identityStorage();
    console.log("Identity storage:", identityStorage);
    const identityStorageContract = new ethers.Contract(identityStorage, identityStorageAbi, provider);
    // const identityStorageData = await identityStorageContract.ide;
    // console.log("Identity storage:", identityStorageData);

    // const compliance = await token.compliance();
    const paused = await token.paused();
    const owner = await token.owner();
    const totalSupply = (await token.totalSupply()).toString();

    const tokenDetails = {
        identityRegistry: identityRegistry,
        trustedIssuersRegistry: trustedIssuersRegistry,
        claimTopicsRegistry: claimTopicsRegistry,
        identityStorage: identityStorage,
        trustedIssuers: trustedIssuers,
        claimTopics:claimTopics,
        // compliance: compliance,
        paused: paused,
        owner: owner,
        totalSupply: totalSupply
    }
    return tokenDetails;
}

async function addComplaince(tokenAddress) {
    
}
module.exports = {
    getTokenBalance,
    getTokenDetails
}