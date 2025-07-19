const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deploySuiteWithModularCompliancesFixture } = require("../full-suite");

describe("ModularCompliance", function () {
  async function deployModularComplianceFullSuite() {
    console.log("Step 1: Loading full suite...");
    const context = await loadFixture(deploySuiteWithModularCompliancesFixture);

    console.log("Step 2: Deploying MaxBalanceModule...");
    const module = await ethers.deployContract("MaxBalanceModule");
    const moduleAddress = await module.getAddress();

    const proxy = await ethers.deployContract("ModuleProxy", [
      moduleAddress,
      module.interface.encodeFunctionData("initialize"),
    ]);
    const proxyAddress = await proxy.getAddress();

    const complianceModule = await ethers.getContractAt(
      "MaxBalanceModule",
      proxyAddress
    );

    await context.suite.token
      .connect(context.accounts.tokenAgent)
      .burn(context.accounts.aliceWallet.address, 1000);
    await context.suite.token
      .connect(context.accounts.tokenAgent)
      .burn(context.accounts.bobWallet.address, 500);

    await context.suite.compliance.bindToken(
      await context.suite.token.getAddress()
    );
    await context.suite.compliance.addModule(
      await complianceModule.getAddress()
    );

    return {
      ...context,
      suite: {
        ...context.suite,
        complianceModule,
      },
    };
  }

  describe("Deployment & Basics", function () {
    it("should bind to token correctly", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const tokenBound = await suite.compliance.getTokenBound();
      expect(tokenBound).to.equal(await suite.token.getAddress());
    });

    it("should list the added module as bound", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const modules = await suite.compliance.getModules();
      expect(modules).to.include(await suite.complianceModule.getAddress());
      const isBound = await suite.compliance.isModuleBound(
        await suite.complianceModule.getAddress()
      );
      expect(isBound).to.be.true;
    });

    it("should reject adding module twice", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      await expect(
        suite.compliance.addModule(await suite.complianceModule.getAddress())
      ).to.be.revertedWith("module already bound");
    });

    it("should return the correct list of modules", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const modules = await suite.compliance.getModules();
      expect(modules.length).to.equal(1);
    });
  });

  describe("Module Interactions", function () {
    it("should allow owner to callModuleFunction", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const selector =
        suite.complianceModule.interface.encodeFunctionData("isPlugAndPlay");
      await suite.compliance.callModuleFunction(
        selector,
        await suite.complianceModule.getAddress()
      );
    });

    it("should reject callModuleFunction on unbound module", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);

      const unboundModule = await ethers.deployContract("MaxBalanceModule");
      const unboundProxy = await ethers.deployContract("ModuleProxy", [
        await unboundModule.getAddress(),
        unboundModule.interface.encodeFunctionData("initialize"),
      ]);
      const unboundAttached = await ethers.getContractAt(
        "MaxBalanceModule",
        await unboundProxy.getAddress()
      );

      const selector =
        unboundAttached.interface.encodeFunctionData("isPlugAndPlay");

      await expect(
        suite.compliance.callModuleFunction(
          selector,
          await unboundAttached.getAddress()
        )
      ).to.be.revertedWith("call only on bound module");
    });
  });

  describe("Module Removal", function () {
    it("should allow removal of bound module", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const moduleAddress = await suite.complianceModule.getAddress();
      await suite.compliance.removeModule(moduleAddress);

      const modules = await suite.compliance.getModules();
      expect(modules).to.not.include(moduleAddress);
    });

    it("should reject removing unbound module", async function () {
      const { suite } = await loadFixture(deployModularComplianceFullSuite);
      const dummyModule = await ethers.deployContract("MaxBalanceModule");

      await expect(
        suite.compliance.removeModule(await dummyModule.getAddress())
      ).to.be.revertedWith("module not bound");
    });
  });

  describe("Validation", function () {
    it("should validate transfers using canTransfer", async function () {
      const { suite, accounts } = await loadFixture(
        deployModularComplianceFullSuite
      );
      const from = accounts.aliceWallet.address;
      const to = accounts.charlieWallet.address;
      const value = 1000000;

      const isValid = await suite.compliance.canTransfer(from, to, value);
      expect(isValid).to.be.false;
    });
  });
});
