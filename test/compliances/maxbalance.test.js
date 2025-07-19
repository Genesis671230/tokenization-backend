const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { ethers, upgrades } = require("hardhat");
const { deployComplianceFixture } = require("./deploy-compliance.fixture");
const { deploySuiteWithModularCompliancesFixture } = require("../full-suite");
const { expect } = require("chai");

async function deployMaxBalanceFullSuite() {
  console.log("Step 1: Loading base suite...");
  const context = await loadFixture(deploySuiteWithModularCompliancesFixture);
  const module = await ethers.deployContract("MaxBalanceModule");
  const moduleAddress = await module.getAddress();
  console.log("Step 2.1: Module Address =>", moduleAddress);

  console.log("Step 3: Deploying ModuleProxy...");
  const proxy = await ethers.deployContract("ModuleProxy", [
    moduleAddress,
    module.interface.encodeFunctionData("initialize"),
  ]);
  const proxyAddress = await proxy.getAddress();
  console.log("Step 3.1: Proxy Address =>", proxyAddress);

  console.log("Step 4: Attaching MaxBalanceModule at Proxy...");
  const complianceModule = await ethers.getContractAt(
    "MaxBalanceModule",
    proxyAddress
  );

  console.log("Step 5: Burning tokens from Alice and Bob...");
  await context.suite.token
    .connect(context.accounts.tokenAgent)
    .burn(context.accounts.aliceWallet.address, 1000);
  await context.suite.token
    .connect(context.accounts.tokenAgent)
    .burn(context.accounts.bobWallet.address, 500);

  console.log("Step 6: Binding token...");
  await context.suite.compliance.bindToken(
    await context.suite.token.getAddress()
  );

  console.log("Step 7: Adding compliance module...");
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

describe("Compliance Module: MaxBalance", () => {
  it("should deploy the MaxBalance contract and bind it to the compliance", async () => {
    const context = await loadFixture(deployMaxBalanceFullSuite);
    const moduleMx = await context.suite.complianceModule.getAddress();
    const isBound = await context.suite.compliance.isModuleBound(moduleMx);
    expect(moduleMx).to.not.be.undefined;
    expect(isBound).to.be.true;
  });

  describe(".name", () => {
    it("should return the name of the module", async () => {
      const context = await loadFixture(deployMaxBalanceFullSuite);

      expect(await context.suite.complianceModule.name()).to.be.equal(
        "MaxBalanceModule"
      );
    });
  });

  describe(".isPlugAndPlay", () => {
    it("should return false", async () => {
      const context = await loadFixture(deployMaxBalanceFullSuite);
      expect(await context.suite.complianceModule.isPlugAndPlay()).to.be.false;
    });
  });

  //why below test are failing

  describe(".canComplianceBind", () => {
    describe("when token totalSupply is greater than zero", () => {
      describe("when compliance preset status is false", () => {
        it("should return false", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          await context.suite.token
            .connect(context.accounts.tokenAgent)
            .mint(context.accounts.aliceWallet.address, 1000);
          expect(
            await context.suite.complianceModule.canComplianceBind(
              context.suite.compliance.getAddress()
            )
          ).to.be.false;
        });
      });

      describe("when compliance preset status is true", () => {
        it("should return true", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          const complianceModule = await ethers.deployContract(
            "MaxBalanceModule"
          );

          await complianceModule
            .connect(context.accounts.deployer)
            .preSetModuleState(
              context.suite.compliance.getAddress(),
              context.accounts.aliceWallet.address,
              100
            );

          expect(
            await complianceModule.canComplianceBind(
              context.suite.compliance.getAddress()
            )
          ).to.be.true;
        });
      });
    });

    describe("when token totalSupply is zero", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const complianceModule = await ethers.deployContract(
          "MaxBalanceModule"
        );

        expect(
          await complianceModule.canComplianceBind(
            context.suite.compliance.getAddress()
          )
        ).to.be.true;
      });
    });
  });
  //phase 2
  describe(".setMaxBalance", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);

        await expect(
          context.suite.complianceModule.setMaxBalance(100)
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should set max balance", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);

        const tx = await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [100]),
          context.suite.complianceModule.getAddress()
        );

        await expect(tx)
          .to.emit(context.suite.complianceModule, "MaxBalanceSet")
          .withArgs(context.suite.compliance.getAddress(), 100);
      });
    });
  });

  describe(".owner", () => {
    it("should return owner", async () => {
      const context = await loadFixture(deployMaxBalanceFullSuite);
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
      const module = (await ethers.deployContract("MaxBalanceModule")).connect(
        deployer
      );
      await module.initialize();

      // when & then
      await expect(module.initialize()).to.be.revertedWith(
        "Initializable: contract is already initialized"
      );
      expect(await module.owner()).to.be.eq(deployer.address);
    });
  });

  /////
  describe(".transferOwnership", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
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
        const context = await loadFixture(deployMaxBalanceFullSuite);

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
        const context = await loadFixture(deployMaxBalanceFullSuite);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .upgradeTo(ethers.ZeroAddress)
        ).to.revertedWith("Ownable: caller is not the owner");
      });
    });

    describe("when calling with owner account", () => {
      it("should upgrade proxy", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);

        const newImplementation = await ethers.deployContract(
          "MaxBalanceModule"
        );
        const newImplAddress = await newImplementation.getAddress();

        const proxyAddress = await context.suite.complianceModule.getAddress();

        await context.suite.complianceModule
          .connect(context.accounts.deployer)
          .upgradeTo(newImplAddress);

        const implementationAddress =
          await upgrades.erc1967.getImplementationAddress(proxyAddress);

        expect(implementationAddress).to.eq(newImplAddress);
      });
    });
  });

  describe(".preSetModuleState", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .preSetModuleState(
              context.suite.compliance.getAddress(),
              context.accounts.aliceWallet.address,
              100
            )
        ).to.be.revertedWithCustomError(
          context.suite.complianceModule,
          `OnlyComplianceOwnerCanCall`
        );
      });
    });

    describe("when calling via deployer", () => {
      describe("when compliance already bound", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          await expect(
            context.suite.complianceModule
              .connect(context.accounts.deployer)
              .preSetModuleState(
                context.suite.compliance.getAddress(),
                context.accounts.aliceWallet.address,
                100
              )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `TokenAlreadyBound`
          );
        });
      });

      describe("when compliance is not yet bound", () => {
        it("should preset", async () => {
          const context = await loadFixture(deployComplianceFixture);
          const complianceModule = await ethers.deployContract(
            "MaxBalanceModule"
          );

          const tx = await complianceModule
            .connect(context.accounts.deployer)
            .preSetModuleState(
              context.suite.compliance.getAddress(),
              context.accounts.aliceWallet.address,
              100
            );

          await expect(tx)
            .to.emit(complianceModule, "IDBalancePreSet")
            .withArgs(
              context.suite.compliance.getAddress(),
              context.accounts.aliceWallet.address,
              100
            );
        });
      });
    });
  });

  describe(".presetCompleted", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .presetCompleted(context.suite.compliance.getAddress())
        ).to.be.revertedWithCustomError(
          context.suite.complianceModule,
          `OnlyComplianceOwnerCanCall`
        );
      });
    });

    describe("when calling via deployer", () => {
      it("should update preset status as true", async () => {
        const context = await loadFixture(deployComplianceFixture);
        const complianceModule = await ethers.deployContract(
          "MaxBalanceModule"
        );

        const complianceAddress = await context.suite.compliance.getAddress();

        await complianceModule
          .connect(context.accounts.deployer)
          .presetCompleted(complianceAddress);

        const canBind = await complianceModule.canComplianceBind(
          complianceAddress
        );
        expect(canBind).to.be.true;
      });
    });
  });

  describe(".batchPreSetModuleState", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        await expect(
          context.suite.complianceModule
            .connect(context.accounts.aliceWallet)
            .batchPreSetModuleState(
              context.suite.compliance.getAddress(),
              [context.accounts.aliceWallet.address],
              [100]
            )
        ).to.be.revertedWithCustomError(
          context.suite.complianceModule,
          `OnlyComplianceOwnerCanCall`
        );
      });
    });

    describe("when calling via deployer", () => {
      describe("when _id array is empty", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          await expect(
            context.suite.complianceModule
              .connect(context.accounts.deployer)
              .batchPreSetModuleState(
                context.suite.compliance.getAddress(),
                [],
                []
              )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `InvalidPresetValues`
          );
        });
      });

      describe("when the lengths of the _id and _balance arrays are not equal", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          await expect(
            context.suite.complianceModule
              .connect(context.accounts.deployer)
              .batchPreSetModuleState(
                context.suite.compliance.getAddress(),
                [
                  context.accounts.aliceWallet.address,
                  context.accounts.bobWallet.address,
                ],
                [100]
              )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `InvalidPresetValues`
          );
        });
      });

      describe("when compliance already bound", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          await expect(
            context.suite.complianceModule
              .connect(context.accounts.deployer)
              .batchPreSetModuleState(
                context.suite.compliance.getAddress(),
                [context.accounts.aliceWallet.address],
                [100]
              )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `TokenAlreadyBound`
          );
        });
      });

      describe("when compliance is not yet bound", () => {
        it("should preset", async () => {
          const context = await loadFixture(deployComplianceFixture);
          const complianceModule = await ethers.deployContract(
            "MaxBalanceModule"
          );

          const tx = await complianceModule
            .connect(context.accounts.deployer)
            .batchPreSetModuleState(
              context.suite.compliance.getAddress(),
              [
                context.accounts.aliceWallet.address,
                context.accounts.bobWallet.address,
              ],
              [100, 200]
            );

          await expect(tx)
            .to.emit(complianceModule, "IDBalancePreSet")
            .withArgs(
              context.suite.compliance.getAddress(),
              context.accounts.aliceWallet.address,
              100
            )
            .to.emit(complianceModule, "IDBalancePreSet")
            .withArgs(
              context.suite.compliance.getAddress(),
              context.accounts.bobWallet.address,
              200
            );
        });
      });
    });
  });

  //transfer function
  describe(".moduleTransferAction", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const from = context.accounts.aliceWallet.address;
        const to = context.accounts.bobWallet.address;

        await expect(
          context.suite.complianceModule.moduleTransferAction(from, to, 10)
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      describe("when value exceeds the max balance", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          const from = context.accounts.aliceWallet.address;
          const to = context.accounts.bobWallet.address;

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setMaxBalance(uint256 _max)",
            ]).encodeFunctionData("setMaxBalance", [150]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleMintAction(address _to, uint256 _value)",
            ]).encodeFunctionData("moduleMintAction", [from, 150]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setMaxBalance(uint256 _max)",
            ]).encodeFunctionData("setMaxBalance", [100]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleTransferAction(address _from, address _to, uint256 _value)",
            ]).encodeFunctionData("moduleTransferAction", [from, to, 40]),
            context.suite.complianceModule.getAddress()
          );

          await expect(
            context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function moduleTransferAction(address _from, address _to, uint256 _value)",
              ]).encodeFunctionData("moduleTransferAction", [from, to, 80]),
              context.suite.complianceModule.getAddress()
            )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `MaxBalanceExceeded`
          );
        });
      });

      describe("when value does not exceed the max balance", () => {
        it("should update receiver and sender balances", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          const from = context.accounts.aliceWallet.address;
          const to = context.accounts.bobWallet.address;
          const senderIdentity = await context.suite.identityRegistry.identity(
            context.accounts.aliceWallet.address
          );
          const receiverIdentity =
            await context.suite.identityRegistry.identity(
              context.accounts.bobWallet.address
            );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setMaxBalance(uint256 _max)",
            ]).encodeFunctionData("setMaxBalance", [150]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleMintAction(address _to, uint256 _value)",
            ]).encodeFunctionData("moduleMintAction", [from, 150]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleTransferAction(address _from, address _to, uint256 _value)",
            ]).encodeFunctionData("moduleTransferAction", [from, to, 120]),
            context.suite.complianceModule.getAddress()
          );

          const senderBalance =
            await context.suite.complianceModule.getIDBalance(
              context.suite.compliance.getAddress(),
              senderIdentity
            );
          expect(senderBalance).to.be.eq(30);

          const receiverBalance =
            await context.suite.complianceModule.getIDBalance(
              context.suite.compliance.getAddress(),
              receiverIdentity
            );
          expect(receiverBalance).to.be.eq(120);
        });
      });
    });
  });

  //mint actions
  describe(".moduleMintAction", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const to = context.accounts.bobWallet.address;

        await expect(
          context.suite.complianceModule.moduleMintAction(to, 10)
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      describe("when value exceeds the max balance", () => {
        it("should revert", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          const to = context.accounts.aliceWallet.address;

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setMaxBalance(uint256 _max)",
            ]).encodeFunctionData("setMaxBalance", [150]),
            context.suite.complianceModule.getAddress()
          );

          await expect(
            context.suite.compliance.callModuleFunction(
              new ethers.Interface([
                "function moduleMintAction(address _to, uint256 _value)",
              ]).encodeFunctionData("moduleMintAction", [to, 160]),
              context.suite.complianceModule.getAddress()
            )
          ).to.be.revertedWithCustomError(
            context.suite.complianceModule,
            `MaxBalanceExceeded`
          );
        });
      });

      describe("when value does not exceed the max balance", () => {
        it("should update minter balance", async () => {
          const context = await loadFixture(deployMaxBalanceFullSuite);
          const to = context.accounts.aliceWallet.address;
          const receiverIdentity =
            await context.suite.identityRegistry.identity(
              context.accounts.aliceWallet.address
            );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function setMaxBalance(uint256 _max)",
            ]).encodeFunctionData("setMaxBalance", [150]),
            context.suite.complianceModule.getAddress()
          );

          await context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleMintAction(address _to, uint256 _value)",
            ]).encodeFunctionData("moduleMintAction", [to, 150]),
            context.suite.complianceModule.getAddress()
          );

          const receiverBalance =
            await context.suite.complianceModule.getIDBalance(
              context.suite.compliance.getAddress(),
              receiverIdentity
            );
          expect(receiverBalance).to.be.eq(150);
        });
      });
    });
  });

  //burn actions
  describe(".moduleBurnAction", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const from = context.accounts.bobWallet.address;

        await expect(
          context.suite.complianceModule.moduleBurnAction(from, 10)
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should update sender balance", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const from = context.accounts.aliceWallet.address;
        const senderIdentity = await context.suite.identityRegistry.identity(
          context.accounts.aliceWallet.address
        );

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [150]),
          context.suite.complianceModule.getAddress()
        );

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function moduleMintAction(address _to, uint256 _value)",
          ]).encodeFunctionData("moduleMintAction", [from, 100]),
          context.suite.complianceModule.getAddress()
        );

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function moduleBurnAction(address _from, uint256 _value)",
          ]).encodeFunctionData("moduleBurnAction", [from, 90]),
          context.suite.complianceModule.getAddress()
        );

        const senderBalance = await context.suite.complianceModule.getIDBalance(
          context.suite.compliance.getAddress(),
          senderIdentity
        );
        expect(senderBalance).to.be.eq(10);
      });
    });
  });

  //module check
  describe(".moduleCheck", () => {
    describe("when identity not found", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const to = context.accounts.anotherWallet.address;
        const from = context.accounts.aliceWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [150]),
          context.suite.complianceModule.getAddress()
        );

        await expect(
          context.suite.complianceModule.moduleCheck(
            from,
            to,
            10,
            context.suite.compliance.getAddress()
          )
        ).to.revertedWith("identity not found");
      });
    });

    describe("when value exceeds compliance max balance", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = context.accounts.bobWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [150]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          170,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.false;
      });
    });

    describe("when user balance exceeds compliance max balance", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = context.accounts.bobWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [150]),
          context.suite.complianceModule.getAddress()
        );

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function moduleMintAction(address _to, uint256 _value)",
          ]).encodeFunctionData("moduleMintAction", [to, 100]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          70,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.false;
      });
    });

    describe("when user balance does not exceed compliance max balance", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployMaxBalanceFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = context.accounts.bobWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function setMaxBalance(uint256 _max)",
          ]).encodeFunctionData("setMaxBalance", [150]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          70,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });
  });
});
