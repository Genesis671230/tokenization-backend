const {
  loadFixture,
  time,
} = require("@nomicfoundation/hardhat-network-helpers");

const { ethers, upgrades } = require("hardhat");
const { deployComplianceFixture } = require("./deploy-compliance.fixture");
const { deploySuiteWithModularCompliancesFixture } = require("../full-suite");
const { expect } = require("chai");

async function deployTransferRestrictFullSuite() {
  const context = await loadFixture(deploySuiteWithModularCompliancesFixture);
  const module = await ethers.deployContract("TransferRestrictModule");
  const moduleAddress = await module.getAddress();

  const proxy = await ethers.deployContract("ModuleProxy", [
    moduleAddress,
    module.interface.encodeFunctionData("initialize"),
  ]);
  const proxyAddress = await proxy.getAddress();
  const complianceModule = await ethers.getContractAt(
    "TransferRestrictModule",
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

async function deployTransferRestrictFixture() {
  const context = await loadFixture(deployComplianceFixture);

  const TransferRestrictModule = await ethers.getContractFactory(
    "TransferRestrictModule"
  );
  const complianceModule = await upgrades.deployProxy(
    TransferRestrictModule,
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

describe("Compliance Module: TransferRestrict", () => {
  it("should deploy the TransferRestrict contract and bind it to the compliance", async () => {
    const context = await loadFixture(deployTransferRestrictFullSuite);

    expect(context.suite.complianceModule.getAddress()).not.to.be.undefined;
    expect(
      await context.suite.compliance.isModuleBound(
        context.suite.complianceModule.getAddress()
      )
    ).to.be.true;
  });
  describe(".name()", () => {
    it("should return the name of the module", async () => {
      const context = await loadFixture(deployTransferRestrictFullSuite);

      expect(await context.suite.complianceModule.name()).to.be.equal(
        "TransferRestrictModule"
      );
    });
  });

  describe(".isPlugAndPlay", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployTransferRestrictFullSuite);
      expect(await context.suite.complianceModule.isPlugAndPlay()).to.be.true;
    });
  });

  describe(".canComplianceBind", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployTransferRestrictFullSuite);
      const complianceModule = await ethers.deployContract(
        "TransferRestrictModule"
      );
      expect(
        await complianceModule.canComplianceBind(
          context.suite.compliance.getAddress()
        )
      ).to.be.true;
    });
  });

  describe(".owner", () => {
    it("should return owner", async () => {
      const context = await loadFixture(deployTransferRestrictFullSuite);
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
        await ethers.deployContract("TransferRestrictModule")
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
        const context = await loadFixture(deployTransferRestrictFullSuite);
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
        const context = await loadFixture(deployTransferRestrictFullSuite);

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
        const context = await loadFixture(deployTransferRestrictFullSuite);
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
        const context = await loadFixture(deployTransferRestrictFullSuite);

        const newImplementation = await ethers.deployContract(
          "TransferRestrictModule"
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

  describe(".allowUser", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.complianceModule.allowUser(
            context.accounts.aliceWallet.address
          )
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should allow user", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        const tx = await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [
            context.accounts.aliceWallet.address,
          ]),
          context.suite.complianceModule.getAddress()
        );

        await expect(tx)
          .to.emit(context.suite.complianceModule, "UserAllowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.aliceWallet.address
          );
      });
    });
  });

  describe(".batchAllowUsers", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.complianceModule.batchAllowUsers([
            context.accounts.aliceWallet.address,
          ])
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should allow identities", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        const tx = await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function batchAllowUsers(address[] _identities)",
          ]).encodeFunctionData("batchAllowUsers", [
            [
              context.accounts.aliceWallet.address,
              context.accounts.bobWallet.address,
            ],
          ]),
          context.suite.complianceModule.getAddress()
        );

        await expect(tx)
          .to.emit(context.suite.complianceModule, "UserAllowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.aliceWallet.address
          )
          .to.emit(context.suite.complianceModule, "UserAllowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.bobWallet.address
          );
      });
    });
  });

  describe(".disallowUser", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.complianceModule.disallowUser(
            context.accounts.aliceWallet.address
          )
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should disallow user", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [
            context.accounts.aliceWallet.address,
          ]),
          context.suite.complianceModule.getAddress()
        );

        const tx = await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function disallowUser(address _userAddress)",
          ]).encodeFunctionData("disallowUser", [
            context.accounts.aliceWallet.address,
          ]),
          context.suite.complianceModule.getAddress()
        );

        await expect(tx)
          .to.emit(context.suite.complianceModule, "UserDisallowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.aliceWallet.address
          );
      });
    });
  });

  describe(".batchDisallowUsers", () => {
    describe("when calling directly", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.complianceModule.batchDisallowUsers([
            context.accounts.aliceWallet.address,
          ])
        ).to.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via compliance", () => {
      it("should disallow user", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function batchAllowUsers(address[] _identities)",
          ]).encodeFunctionData("batchAllowUsers", [
            [
              context.accounts.aliceWallet.address,
              context.accounts.bobWallet.address,
            ],
          ]),
          context.suite.complianceModule.getAddress()
        );

        const tx = await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function batchDisallowUsers(address[] _identities)",
          ]).encodeFunctionData("batchDisallowUsers", [
            [
              context.accounts.aliceWallet.address,
              context.accounts.bobWallet.address,
            ],
          ]),
          context.suite.complianceModule.getAddress()
        );

        await expect(tx)
          .to.emit(context.suite.complianceModule, "UserDisallowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.aliceWallet.address
          )
          .to.emit(context.suite.complianceModule, "UserDisallowed")
          .withArgs(
            context.suite.compliance.getAddress(),
            context.accounts.bobWallet.address
          );
      });
    });
  });

  describe(".isUserAllowed", () => {
    describe("when user is allowed", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [
            context.accounts.aliceWallet.address,
          ]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.isUserAllowed(
          context.suite.compliance.getAddress(),
          context.accounts.aliceWallet.address
        );
        expect(result).to.be.true;
      });
    });

    describe("when user is not allowed", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const result = await context.suite.complianceModule.isUserAllowed(
          context.suite.compliance.getAddress(),
          context.accounts.aliceWallet.address
        );
        expect(result).to.be.false;
      });
    });
  });

  describe(".moduleCheck", () => {
    describe("when sender and receiver are not allowed", () => {
      it("should return false", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const to = context.accounts.anotherWallet.address;
        const from = context.accounts.aliceWallet.address;
        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          10,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.false;
      });
    });

    describe("when sender is allowed", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = context.accounts.bobWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [from]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          10,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });

    describe("when receiver is allowed", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const to = context.accounts.aliceWallet.address;
        const from = context.accounts.bobWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [to]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          10,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });

    describe("when sender is null address", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const to = context.accounts.anotherWallet.address;
        const from = "0x0000000000000000000000000000000000000000";

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [from]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          10,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });

    describe("when receiver is null address", () => {
      it("should return true", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);
        const to = "0x0000000000000000000000000000000000000000";
        const from = context.accounts.anotherWallet.address;

        await context.suite.compliance.callModuleFunction(
          new ethers.Interface([
            "function allowUser(address _userAddress)",
          ]).encodeFunctionData("allowUser", [from]),
          context.suite.complianceModule.getAddress()
        );

        const result = await context.suite.complianceModule.moduleCheck(
          from,
          to,
          10,
          context.suite.compliance.getAddress()
        );
        expect(result).to.be.true;
      });
    });
  });

  describe(".moduleMintAction", () => {
    describe("when calling from a random wallet", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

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
        const context = await loadFixture(deployTransferRestrictFullSuite);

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
        const context = await loadFixture(deployTransferRestrictFullSuite);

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
        const context = await loadFixture(deployTransferRestrictFullSuite);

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

  describe(".moduleTransfer", () => {
    describe("when calling from a random wallet", () => {
      it("should revert", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.complianceModule.moduleTransferAction(
            context.accounts.aliceWallet.address,
            context.accounts.anotherWallet.address,
            10
          )
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling as the compliance", () => {
      it("should do nothing", async () => {
        const context = await loadFixture(deployTransferRestrictFullSuite);

        await expect(
          context.suite.compliance.callModuleFunction(
            new ethers.Interface([
              "function moduleTransferAction(address _from, address _to, uint256 _value)",
            ]).encodeFunctionData("moduleTransferAction", [
              context.accounts.aliceWallet.address,
              context.accounts.anotherWallet.address,
              80,
            ]),
            context.suite.complianceModule.getAddress()
          )
        ).to.eventually.be.fulfilled;
      });
    });
  });
});
