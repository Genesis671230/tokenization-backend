const {
  loadFixture,
  time,
} = require("@nomicfoundation/hardhat-network-helpers");

const { ethers, upgrades } = require("hardhat");
const { deployComplianceFixture } = require("./deploy-compliance.fixture");
const { deploySuiteWithModularCompliancesFixture } = require("../full-suite");
const { expect } = require("chai");

async function deployTimeTransferLimitsFixture() {
  const context = await loadFixture(deployComplianceFixture);

  const TimeTransfersLimitsModule = await ethers.getContractFactory(
    "TimeTransfersLimitsModule"
  );
  const complianceModule = await upgrades.deployProxy(
    TimeTransfersLimitsModule,
    []
  );
  await context.suite.compliance.addModule(complianceModule.getAddress());

  return {
    ...context,
    contracts: {
      ...context.suite,
      complianceModule,
    },
  };
}

async function deployTimeTransferLimitsFullSuite() {
  console.log("Step 1: Loading base suite...");
  const context = await loadFixture(deploySuiteWithModularCompliancesFixture);
  const module = await ethers.deployContract("TimeTransfersLimitsModule");
  const moduleAddress = await module.getAddress();
  const proxy = await ethers.deployContract("ModuleProxy", [
    moduleAddress,
    module.interface.encodeFunctionData("initialize"),
  ]);
  const proxyAddress = await proxy.getAddress();
  const complianceModule = await ethers.getContractAt(
    "TimeTransfersLimitsModule",
    proxyAddress
  );
  await context.suite.compliance.bindToken(
    await context.suite.token.getAddress()
  );
  await context.suite.compliance.addModule(await complianceModule.getAddress());

  console.log("Setup done");

  return {
    ...context,
    suite: {
      ...context.suite,
      complianceModule,
    },
  };
}

describe("Compliance Module: TimeTransferLimits", () => {
  it("should deploy the TimeTransferLimits contract and bind it to the compliance", async () => {
    const context = await loadFixture(deployTimeTransferLimitsFullSuite);

    expect(context.suite.complianceModule.getAddress()).not.to.be.undefined;
    expect(
      await context.suite.compliance.isModuleBound(
        context.suite.complianceModule.getAddress()
      )
    ).to.be.true;
  });

  describe(".name()", () => {
    it("should return the name of the module", async () => {
      const context = await loadFixture(deployTimeTransferLimitsFullSuite);

      expect(await context.suite.complianceModule.name()).to.be.equal(
        "TimeTransfersLimitsModule"
      );
    });
  });

  describe(".owner", () => {
    it("should return owner", async () => {
      const context = await loadFixture(deployTimeTransferLimitsFullSuite);
      await expect(context.suite.complianceModule.owner()).to.eventually.be.eq(
        context.accounts.deployer.address
      );
    });
  });

  describe(".initialize", () => {
    it("should be called only once", async () => {
      // given
      const {
        accounts: { deployer },
      } = await loadFixture(deployComplianceFixture);
      const module = (
        await ethers.deployContract("TimeTransfersLimitsModule")
      ).connect(deployer);
      await module.initialize();

      // when & then
      await expect(module.initialize()).to.be.revertedWith(
        "Initializable: contract is already initialized"
      );
      expect(await module.owner()).to.be.eq(deployer.address);
    });
  });

  describe(".transferOwnership", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);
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
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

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

  describe(".upgradeTo", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .upgradeTo(ethers.ZeroAddress)
        ).to.revertedWith("Ownable: caller is not the owner");
      });
    });

    describe("when calling with owner account", () => {
      it("should upgrade proxy", async () => {
        // given
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

        const newImplementation = await ethers.deployContract(
          "TimeTransfersLimitsModule"
        );
        const newImplAddress = await newImplementation.getAddress();

        const proxyAddress = await context.suite.complianceModule.getAddress();

        // when
        await context.suite.complianceModule
          .connect(context.accounts.deployer)
          .upgradeTo(newImplAddress);

        // then
        const implementationAddress =
          await upgrades.erc1967.getImplementationAddress(proxyAddress);
        expect(implementationAddress).to.eq(newImplAddress);
      });
    });
  });
  //set limits
  describe(".setTimeTransferLimit", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

        await expect(
          context.suite.complianceModule.setTimeTransferLimit({
            limitTime: 1,
            limitValue: 100,
          })
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      describe("when there is already a limit for a given time", () => {
        it("should update the limit", async () => {
          const context = await loadFixture(deployTimeTransferLimitsFullSuite);

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
            ]).encodeFunctionData("setTimeTransferLimit", [
              { limitTime: 1, limitValue: 100 },
            ]),
            context.suite.complianceModule.getAddress()
          );
          const tx = await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
            ]).encodeFunctionData("setTimeTransferLimit", [
              { limitTime: 1, limitValue: 50 },
            ]),
            context.suite.complianceModule.getAddress()
          );

          await expect(tx)
            .to.emit(context.suite.complianceModule, "TimeTransferLimitUpdated")
            .withArgs(context.suite.compliance.getAddress(), 1, 50);
        });
      });

      describe("when there are no limits for this time", () => {
        describe("when there are already 4 limits", () => {
          it("should revert", async () => {
            const context = await loadFixture(
              deployTimeTransferLimitsFullSuite
            );

            await context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
              ]).encodeFunctionData("setTimeTransferLimit", [
                { limitTime: 1, limitValue: 100 },
              ]),
              context.suite.complianceModule.getAddress()
            );
            await context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
              ]).encodeFunctionData("setTimeTransferLimit", [
                { limitTime: 7, limitValue: 1000 },
              ]),
              context.suite.complianceModule.getAddress()
            );
            await context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
              ]).encodeFunctionData("setTimeTransferLimit", [
                { limitTime: 30, limitValue: 10000 },
              ]),
              context.suite.complianceModule.getAddress()
            );
            await context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
              ]).encodeFunctionData("setTimeTransferLimit", [
                { limitTime: 365, limitValue: 100000 },
              ]),
              context.suite.complianceModule.getAddress()
            );
            await expect(
              context.suite.compliance.callModuleFunction(
                new ethers.Interface([
                  "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
                ]).encodeFunctionData("setTimeTransferLimit", [
                  { limitTime: 3650, limitValue: 1000000 },
                ]),
                context.suite.complianceModule.getAddress()
              )
            ).to.be.revertedWithCustomError(
              context.suite.complianceModule,
              `LimitsArraySizeExceeded`
            );
          });
        });

        describe("when there is not already a limit for the given time", () => {
          it("should add a new limit", async () => {
            const context = await loadFixture(
              deployTimeTransferLimitsFullSuite
            );

            const tx = await context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
              ]).encodeFunctionData("setTimeTransferLimit", [
                { limitTime: 1, limitValue: 100 },
              ]),
              context.suite.complianceModule.getAddress()
            );

            await expect(tx)
              .to.emit(
                context.suite.complianceModule,
                "TimeTransferLimitUpdated"
              )
              .withArgs(context.suite.compliance.getAddress(), 1, 100);
          });
        });
      });
    });
  });

  describe(".getTimeTransferLimits", () => {
    describe("when there is no time transfer limit", () => {
      it("should return empty array", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

        const limits =
          await context.suite.complianceModule.getTimeTransferLimits(
            context.suite.compliance.getAddress()
          );
        expect(limits.length).to.be.eq(0);
      });
    });

    describe("when there are time transfer limit", () => {
      it("should return transfer limits", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
          ]).encodeFunctionData("setTimeTransferLimit", [
            { limitTime: 10, limitValue: 120 },
          ]),
          context.suite.complianceModule.getAddress()
        );

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
          ]).encodeFunctionData("setTimeTransferLimit", [
            { limitTime: 15, limitValue: 100 },
          ]),
          context.suite.complianceModule.getAddress()
        );

        const limits =
          await context.suite.complianceModule.getTimeTransferLimits(
            context.suite.compliance.getAddress()
          );
        expect(limits.length).to.be.eq(2);
        expect(limits[0].limitTime).to.be.eq(10);
        expect(limits[0].limitValue).to.be.eq(120);
        expect(limits[1].limitTime).to.be.eq(15);
        expect(limits[1].limitValue).to.be.eq(100);
      });
    });
  });

  describe(".moduleTransferAction", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);
        const from = context.accounts.aliceWallet.address;
        const to = context.accounts.bobWallet.address;

        await expect(
          context.suite.complianceModule.moduleTransferAction(from, to, 10)
        ).to.revertedWith("only bound compliance can call");
      });
    });
  });

  describe(".moduleMintAction", () => {
    describe("when calling from a random wallet", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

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
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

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
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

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
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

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

  describe(".isPlugAndPlay", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployTimeTransferLimitsFullSuite);
      expect(await context.suite.complianceModule.isPlugAndPlay()).to.be.true;
    });
  });

  describe(".canComplianceBind", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployTimeTransferLimitsFullSuite);
      expect(
        await context.suite.complianceModule.canComplianceBind(
          context.suite.compliance.getAddress()
        )
      ).to.be.true;
    });
  });
  describe(".moduleCheck", () => {
    describe("when from is null address", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);
        expect(
          await context.suite.complianceModule.moduleCheck(
            "0x0000000000000000000000000000000000000000",
            context.accounts.bobWallet.address,
            100,
            context.suite.compliance.getAddress()
          )
        ).to.be.true;
      });
    });

    describe("when from is token agent", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);
        expect(
          await context.suite.complianceModule.moduleCheck(
            context.accounts.tokenAgent.address,
            context.accounts.bobWallet.address,
            100,
            context.suite.compliance.getAddress()
          )
        ).to.be.true;
      });
    });

    describe("when value exceeds the time limit", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployTimeTransferLimitsFullSuite);

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
          ]).encodeFunctionData("setTimeTransferLimit", [
            { limitTime: 10, limitValue: 50 },
          ]),
          context.suite.complianceModule.getAddress()
        );

        expect(
          await context.suite.complianceModule.moduleCheck(
            context.accounts.aliceWallet.address,
            context.accounts.bobWallet.address,
            100,
            context.suite.compliance.getAddress()
          )
        ).to.be.false;
      });
    });

    describe("when value does not exceed the time limit", () => {
      describe("when value exceeds the counter limit", () => {
        it("should return false", async () => {
          const context = await loadFixture(deployTimeTransferLimitsFullSuite);
          const from = context.accounts.aliceWallet.address;
          const to = context.accounts.bobWallet.address;

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
            ]).encodeFunctionData("setTimeTransferLimit", [
              { limitTime: 10, limitValue: 120 },
            ]),
            context.suite.complianceModule.getAddress()
          );
          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleTransferAction(address _from, address _to, uint256 _value)",
            ]).encodeFunctionData("moduleTransferAction", [from, to, 100]),
            context.suite.complianceModule.getAddress()
          );

          expect(
            await context.suite.complianceModule.moduleCheck(
              from,
              to,
              100,
              context.suite.compliance.getAddress()
            )
          ).to.be.false;
        });
      });

      describe("when value does not exceed the counter limit", () => {
        it("should return false", async () => {
          const context = await loadFixture(deployTimeTransferLimitsFullSuite);
          const from = context.accounts.aliceWallet.address;
          const to = context.accounts.bobWallet.address;

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
            ]).encodeFunctionData("setTimeTransferLimit", [
              { limitTime: 10, limitValue: 120 },
            ]),
            context.suite.complianceModule.getAddress()
          );

          expect(
            await context.suite.complianceModule.moduleCheck(
              from,
              to,
              100,
              context.suite.compliance.getAddress()
            )
          ).to.be.true;
        });
      });

      describe("when value exceeds the counter limit but counter is finished", () => {
        it("should return true", async () => {
          const context = await loadFixture(deployTimeTransferLimitsFullSuite);
          const from = context.accounts.aliceWallet.address;
          const to = context.accounts.bobWallet.address;

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setTimeTransferLimit(tuple(uint32 limitTime, uint256 limitValue) _limit)",
            ]).encodeFunctionData("setTimeTransferLimit", [
              { limitTime: 10, limitValue: 120 },
            ]),
            context.suite.complianceModule.getAddress()
          );
          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleTransferAction(address _from, address _to, uint256 _value)",
            ]).encodeFunctionData("moduleTransferAction", [from, to, 100]),
            context.suite.complianceModule.getAddress()
          );

          await time.increase(30);

          expect(
            await context.suite.complianceModule.moduleCheck(
              from,
              to,
              100,
              context.suite.compliance.getAddress()
            )
          ).to.be.true;
        });
      });
    });
  });
});
