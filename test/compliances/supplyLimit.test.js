const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { ethers, upgrades } = require("hardhat");
const { deployComplianceFixture } = require("./deploy-compliance.fixture");
const { deploySuiteWithModularCompliancesFixture } = require("../full-suite");

async function deploySupplyLimitFixture() {
  const context = await loadFixture(deployComplianceFixture);

  const module = await ethers.deployContract("SupplyLimitModule");
  const encodedInit = module.interface.encodeFunctionData("initialize");

  const proxy = await ethers.deployContract("ModuleProxy", [
    await module.getAddress(),
    encodedInit,
  ]);

  const complianceModule = await ethers.getContractAt(
    "SupplyLimitModule",
    await proxy.getAddress()
  );

  await context.suite.compliance.addModule(await complianceModule.getAddress());

  return {
    ...context,
    suite: {
      ...context.suite,
      complianceModule,
    },
  };
}
async function deploySupplyLimitFullSuite() {
  console.log("Step 1: Loading base suite...");
  const context = await loadFixture(deploySuiteWithModularCompliancesFixture);
  const module = await ethers.deployContract("SupplyLimitModule");
  const moduleAddress = await module.getAddress();
  const proxy = await ethers.deployContract("ModuleProxy", [
    moduleAddress,
    module.interface.encodeFunctionData("initialize"),
  ]);
  const proxyAddress = await proxy.getAddress();
  const complianceModule = await ethers.getContractAt(
    "SupplyLimitModule",
    proxyAddress
  );
  await context.suite.compliance.bindToken(
    await context.suite.token.getAddress()
  );
  await context.suite.compliance.addModule(await complianceModule.getAddress());

  return {
    ...context,
    suite: {
      ...context.suite,
      complianceModule,
    },
  };
}

describe("Compliance Module: SupplyLimit", () => {
  let expect;

  before(async () => {
    ({ expect } = await import("chai"));
  });

  it("should deploy the SupplyLimit contract and bind it to the compliance", async () => {
    const context = await loadFixture(deploySupplyLimitFixture);

    expect(await context.suite.complianceModule.getAddress()).to.not.be
      .undefined;

    const isBound = await context.suite.compliance.isModuleBound(
      await context.suite.complianceModule.getAddress()
    );

    expect(isBound).to.be.true;
  });

  describe("Compliance Module: SupplyLimit", () => {
    let expect;

    before(async () => {
      ({ expect } = await import("chai"));
    });

    it("should deploy the SupplyLimit contract and bind it to the compliance", async () => {
      const context = await loadFixture(deploySupplyLimitFixture);

      expect(await context.suite.complianceModule.getAddress()).to.not.be
        .undefined;

      const isBound = await context.suite.compliance.isModuleBound(
        await context.suite.complianceModule.getAddress()
      );

      expect(isBound).to.be.true;
    });

    describe(".name()", () => {
      it("should return the name of the module", async () => {
        const context = await loadFixture(deploySupplyLimitFixture);

        const moduleName = await context.suite.complianceModule.name();
        expect(moduleName).to.equal("SupplyLimitModule");
      });
    });
  });

  ///
  describe(".isPlugAndPlay", () => {
    it("should return true", async () => {
      const context = await loadFixture(deploySupplyLimitFixture);

      const result = await context.suite.complianceModule.isPlugAndPlay();
      expect(result).to.be.true;
    });
  });

  describe(".canComplianceBind", () => {
    it("should return true", async () => {
      const context = await loadFixture(deploySupplyLimitFixture);

      const complianceAddress = await context.suite.compliance.getAddress();
      const result = await context.suite.complianceModule.canComplianceBind(
        complianceAddress
      );

      expect(result).to.be.true;
    });
  });

  //functions

  describe(".initialize", () => {
    it("should be called only once", async () => {
      const context = await loadFixture(deployComplianceFixture);
      const deployer = context.accounts.deployer;

      const module = await ethers.deployContract("SupplyLimitModule");
      await module.connect(deployer).initialize();

      // Should revert on second call
      await expect(module.connect(deployer).initialize()).to.be.revertedWith(
        "Initializable: contract is already initialized"
      );

      expect(await module.owner()).to.equal(deployer.address);
    });
  });

  describe(".transferOwnership", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deploySupplyLimitFixture);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .transferOwnership(context.accounts.bobWallet.address)
        ).to.revertedWith("Ownable: caller is not the owner");
      });
    });

    describe("when calling with owner account", () => {
      it("should transfer ownership", async () => {
        // given
        const context = await loadFixture(deploySupplyLimitFixture);

        // when
        await context.suite.complianceModule
          .connect(context.accounts.deployer)
          .transferOwnership(context.accounts.bobWallet.address);

        // then
        const owner = await context.suite.complianceModule.owner();
        expect(owner).to.eq(context.accounts.bobWallet.address);
      });
    });
  });

  it("should set supply limit when called via compliance", async function () {
    const context = await loadFixture(deploySupplyLimitFixture);

    const iface = new ethers.Interface([
      "function setSupplyLimit(uint256 _limit)",
    ]);

    const encodedData = iface.encodeFunctionData("setSupplyLimit", [100]);

    const tx = await context.suite.compliance.callModuleFunction(
      encodedData,
      await context.suite.complianceModule.getAddress()
    );

    await expect(tx)
      .to.emit(context.suite.complianceModule, "SupplyLimitSet")
      .withArgs(await context.suite.compliance.getAddress(), 100);
  });

  describe(".getSupplyLimit", () => {
    it("should return the correct supply limit", async () => {
      const context = await loadFixture(deploySupplyLimitFixture);

      const iface = new ethers.Interface([
        "function setSupplyLimit(uint256 _limit)",
      ]);
      const encoded = iface.encodeFunctionData("setSupplyLimit", [1600]);

      await context.suite.compliance.callModuleFunction(
        encoded,
        await context.suite.complianceModule.getAddress()
      );

      const supplyLimit = await context.suite.complianceModule.getSupplyLimit(
        await context.suite.compliance.getAddress()
      );

      expect(supplyLimit).to.equal(1600);
    });
  });

  describe(".moduleCheck", () => {
    const zeroAddress = "0x0000000000000000000000000000000000000000";
    describe("when value exceeds compliance supply limit", () => {
      it("should return false", async () => {
        const context = await loadFixture(deploySupplyLimitFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = zeroAddress;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setSupplyLimit(uint256 _limit)",
          ]).encodeFunctionData("setSupplyLimit", [1600]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          101,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.false;
      });
    });

    describe("when supply limit does not exceed compliance supply limit", () => {
      it("should return true", async () => {
        const context = await loadFixture(deploySupplyLimitFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = zeroAddress;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setSupplyLimit(uint256 _limit)",
          ]).encodeFunctionData("setSupplyLimit", [1600]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          100,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });

    describe(".moduleTransferAction", () => {
      describe("when calling from a random wallet", () => {
        it("should revert", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.complianceModule.moduleTransferAction(
              context.accounts.anotherWallet.address,
              context.accounts.anotherWallet.address,
              10
            )
          ).to.be.revertedWith("only bound compliance can call");
        });
      });

      describe("when calling as the compliance", () => {
        it("should do nothing", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function moduleTransferAction(address _from, address _to, uint256 _value)",
              ]).encodeFunctionData("moduleTransferAction", [
                context.accounts.anotherWallet.address,
                context.accounts.anotherWallet.address,
                10,
              ]),
              context.suite.complianceModule.getAddress()
            )
          ).to.eventually.be.fulfilled;
        });
      });
    });

    describe(".moduleMintAction", () => {
      describe("when calling from a random wallet", () => {
        it("should revert", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.complianceModule.moduleMintAction(
              context.accounts.anotherWallet.address,
              10
            )
          ).to.be.revertedWith("only bound compliance can call");
        });
      });

      describe("when calling as the compliance", () => {
        it("should do nothing", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function moduleMintAction(address, uint256)",
              ]).encodeFunctionData("moduleMintAction", [
                context.accounts.anotherWallet.address,
                10,
              ]),
              context.suite.complianceModule.getAddress()
            )
          ).to.eventually.be.fulfilled;
        });
      });
    });

    describe(".moduleBurnAction", () => {
      describe("when calling from a random wallet", () => {
        it("should revert", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.complianceModule.moduleBurnAction(
              context.accounts.anotherWallet.address,
              10
            )
          ).to.be.revertedWith("only bound compliance can call");
        });
      });

      describe("when calling as the compliance", () => {
        it("should do nothing", async () => {
          const context = await loadFixture(deploySupplyLimitFullSuite);

          await expect(
            context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function moduleBurnAction(address, uint256)",
              ]).encodeFunctionData("moduleBurnAction", [
                context.accounts.anotherWallet.address,
                10,
              ]),
              context.suite.complianceModule.getAddress()
            )
          ).to.eventually.be.fulfilled;
        });
      });
    });
  });
});
