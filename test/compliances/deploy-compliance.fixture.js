const { ethers } = require("hardhat");

async function deployComplianceFixture() {
  const [deployer, aliceWallet, bobWallet, anotherWallet] =
    await ethers.getSigners();

  const compliance = await ethers.deployContract(
    "ModularCompliance",
    [],
    deployer
  );
  await compliance.init();

  return {
    accounts: {
      deployer,
      aliceWallet,
      bobWallet,
      anotherWallet,
    },
    suite: {
      compliance,
    },
  };
}

module.exports = {
  deployComplianceFixture,
};
