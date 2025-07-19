const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { deployComplianceFixture } = require("./deploy-compliance.fixture");

describe("CountryAllowModule", () => {
  async function deployComplianceWithCountryAllowModule() {
    const context = await loadFixture(deployComplianceFixture);
    const { compliance } = context.suite;

    const module = await ethers.deployContract("CountryAllowModule");
    const proxy = await ethers.deployContract("ModuleProxy", [
      module.target,
      module.interface.encodeFunctionData("initialize"),
    ]);
    const countryAllowModule = await ethers.getContractAt(
      "CountryAllowModule",
      proxy.target
    );
    await compliance.addModule(countryAllowModule.target);

    return { ...context, suite: { ...context.suite, countryAllowModule } };
  }

  describe(".name()", () => {
    it("should return the name of the module", async () => {
      const {
        suite: { countryAllowModule },
      } = await loadFixture(deployComplianceWithCountryAllowModule);
      expect(await countryAllowModule.name()).to.equal("CountryAllowModule");
    });
  });

  describe(".isPlugAndPlay()", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployComplianceWithCountryAllowModule);
      expect(await context.suite.countryAllowModule.isPlugAndPlay()).to.be.true;
    });
  });

  describe(".canComplianceBind()", () => {
    it("should return true", async () => {
      const context = await loadFixture(deployComplianceWithCountryAllowModule);
      expect(
        await context.suite.countryAllowModule.canComplianceBind(
          context.suite.compliance.target
        )
      ).to.be.true;
    });
  });

  describe(".owner", () => {
    it("should return owner", async () => {
      const context = await loadFixture(deployComplianceWithCountryAllowModule);
      expect(await context.suite.countryAllowModule.owner()).to.equal(
        context.accounts.deployer.address
      );
    });
  });

  describe(".initialize", () => {
    it("should be called only once", async () => {
      const {
        accounts: { deployer },
      } = await loadFixture(deployComplianceFixture);
      const module = await ethers.deployContract(
        "CountryAllowModule",
        [],
        deployer
      );
      await module.initialize();
      await expect(module.initialize()).to.be.revertedWith(
        "Initializable: contract is already initialized"
      );
      expect(await module.owner()).to.equal(deployer.address);
    });
  });

  describe(".addAllowedCountry()", () => {
    describe("when calling not via the Compliance contract", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { anotherWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(anotherWallet).addAllowedCountry(42)
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling as the owner", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(deployer).addAllowedCountry(42)
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via the compliance contract", () => {
      describe("when country is already allowed", () => {
        it("should revert", async () => {
          const {
            suite: { compliance, countryAllowModule },
            accounts: { deployer },
          } = await loadFixture(deployComplianceWithCountryAllowModule);

          await compliance
            .connect(deployer)
            .callModuleFunction(
              new ethers.Interface([
                "function addAllowedCountry(uint16 country)",
              ]).encodeFunctionData("addAllowedCountry", [42]),
              countryAllowModule.getAddress()
            );

          await expect(
            compliance
              .connect(deployer)
              .callModuleFunction(
                new ethers.Interface([
                  "function addAllowedCountry(uint16 country)",
                ]).encodeFunctionData("addAllowedCountry", [42]),
                countryAllowModule.getAddress()
              )
          )
            .to.be.revertedWithCustomError(
              countryAllowModule,
              "CountryAlreadyAllowed"
            )
            .withArgs(compliance.getAddress(), 42);
        });
      });

      describe("when country is not allowed", () => {
        it("should allow the given country", async () => {
          const {
            suite: { compliance, countryAllowModule },
            accounts: { deployer },
          } = await loadFixture(deployComplianceWithCountryAllowModule);

          const tx = await compliance
            .connect(deployer)
            .callModuleFunction(
              new ethers.Interface([
                "function addAllowedCountry(uint16 country)",
              ]).encodeFunctionData("addAllowedCountry", [42]),
              countryAllowModule.getAddress()
            );

          await expect(tx)
            .to.emit(countryAllowModule, "CountryAllowed")
            .withArgs(compliance.getAddress(), 42);

          expect(
            await countryAllowModule.isCountryAllowed(
              compliance.getAddress(),
              42
            )
          ).to.be.true;
        });
      });
    });
  });

  describe(".removeAllowedCountry()", () => {
    describe("when calling not via the Compliance contract", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { anotherWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(anotherWallet).removeAllowedCountry(42)
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling as the owner", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(deployer).removeAllowedCountry(42)
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via the compliance contract", () => {
      describe("when country is not allowed", () => {
        it("should revert", async () => {
          const {
            suite: { compliance, countryAllowModule },
            accounts: { deployer },
          } = await loadFixture(deployComplianceWithCountryAllowModule);

          await expect(
            compliance
              .connect(deployer)
              .callModuleFunction(
                new ethers.Interface([
                  "function removeAllowedCountry(uint16 country)",
                ]).encodeFunctionData("removeAllowedCountry", [42]),
                countryAllowModule.getAddress()
              )
          )
            .to.be.revertedWithCustomError(
              countryAllowModule,
              "CountryNotAllowed"
            )
            .withArgs(compliance.getAddress(), 42);
        });
      });

      describe("when country is allowed", () => {
        it("should disallow the given country", async () => {
          const {
            suite: { compliance, countryAllowModule },
            accounts: { deployer },
          } = await loadFixture(deployComplianceWithCountryAllowModule);

          await compliance
            .connect(deployer)
            .callModuleFunction(
              new ethers.Interface([
                "function addAllowedCountry(uint16 country)",
              ]).encodeFunctionData("addAllowedCountry", [42]),
              countryAllowModule.getAddress()
            );

          const tx = await compliance
            .connect(deployer)
            .callModuleFunction(
              new ethers.Interface([
                "function removeAllowedCountry(uint16 country)",
              ]).encodeFunctionData("removeAllowedCountry", [42]),
              countryAllowModule.getAddress()
            );

          await expect(tx)
            .to.emit(countryAllowModule, "CountryUnallowed")
            .withArgs(compliance.getAddress(), 42);

          expect(
            await countryAllowModule.isCountryAllowed(
              compliance.getAddress(),
              42
            )
          ).to.be.false;
        });
      });
    });
  });

  describe(".batchAllowCountries()", () => {
    describe("when calling not via the Compliance contract", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { anotherWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule
            .connect(anotherWallet)
            .batchAllowCountries([42, 66])
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling as the owner", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(deployer).batchAllowCountries([42, 66])
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via the compliance contract", () => {
      it("should allow the given countries", async () => {
        const {
          suite: { compliance, countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        const tx = await compliance
          .connect(deployer)
          .callModuleFunction(
            new ethers.Interface([
              "function batchAllowCountries(uint16[] calldata countries)",
            ]).encodeFunctionData("batchAllowCountries", [[42, 66]]),
            countryAllowModule.getAddress()
          );

        await expect(tx)
          .to.emit(countryAllowModule, "CountryAllowed")
          .withArgs(compliance.getAddress(), 42);
        await expect(tx)
          .to.emit(countryAllowModule, "CountryAllowed")
          .withArgs(compliance.getAddress(), 66);

        expect(
          await countryAllowModule.isCountryAllowed(compliance.getAddress(), 42)
        ).to.be.true;
        expect(
          await countryAllowModule.isCountryAllowed(compliance.getAddress(), 66)
        ).to.be.true;
      });
    });
  });

  describe(".batchDisallowCountries()", () => {
    describe("when calling not via the Compliance contract", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { anotherWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule
            .connect(anotherWallet)
            .batchDisallowCountries([42, 66])
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling as the owner", () => {
      it("should revert", async () => {
        const {
          suite: { countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        await expect(
          countryAllowModule.connect(deployer).batchDisallowCountries([42, 66])
        ).to.be.revertedWith("only bound compliance can call");
      });
    });

    describe("when calling via the compliance contract", () => {
      it("should disallow the given countries", async () => {
        const {
          suite: { compliance, countryAllowModule },
          accounts: { deployer },
        } = await loadFixture(deployComplianceWithCountryAllowModule);

        const tx = await compliance
          .connect(deployer)
          .callModuleFunction(
            new ethers.Interface([
              "function batchDisallowCountries(uint16[] calldata countries)",
            ]).encodeFunctionData("batchDisallowCountries", [[42, 66]]),
            countryAllowModule.getAddress()
          );

        await expect(tx)
          .to.emit(countryAllowModule, "CountryUnallowed")
          .withArgs(compliance.getAddress(), 42);
        await expect(tx)
          .to.emit(countryAllowModule, "CountryUnallowed")
          .withArgs(compliance.getAddress(), 66);

        expect(
          await countryAllowModule.isCountryAllowed(compliance.getAddress(), 42)
        ).to.be.false;
        expect(
          await countryAllowModule.isCountryAllowed(compliance.getAddress(), 66)
        ).to.be.false;
      });
    });
  });

  describe(".transferOwnership", () => {
    it("should revert if not called by owner", async () => {
      const context = await loadFixture(deployComplianceWithCountryAllowModule);
      await expect(
        context.suite.countryAllowModule
          .connect(context.accounts.aliceWallet)
          .transferOwnership(context.accounts.bobWallet.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("should transfer ownership if called by owner", async () => {
      const context = await loadFixture(deployComplianceWithCountryAllowModule);
      await context.suite.countryAllowModule
        .connect(context.accounts.deployer)
        .transferOwnership(context.accounts.bobWallet.address);
      expect(await context.suite.countryAllowModule.owner()).to.equal(
        context.accounts.bobWallet.address
      );
    });
  });

  describe(".moduleCheck", () => {
    describe("when identity country is allowed", () => {
      it("should return true", async () => {
        const {
          suite: { compliance, countryAllowModule },
          accounts: { deployer, aliceWallet, bobWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);
        const contract = await ethers.deployContract("MockContract");
        await compliance.bindToken(contract.getAddress());

        await compliance
          .connect(deployer)
          .callModuleFunction(
            new ethers.Interface([
              "function batchAllowCountries(uint16[] calldata countries)",
            ]).encodeFunctionData("batchAllowCountries", [[42, 66]]),
            countryAllowModule.getAddress()
          );

        await contract.setInvestorCountry(42);

        await expect(
          countryAllowModule.moduleCheck(
            aliceWallet.address,
            bobWallet.address,
            10,
            compliance.getAddress()
          )
        ).to.be.eventually.true;
        await expect(
          compliance.canTransfer(aliceWallet.address, bobWallet.address, 10)
        ).to.be.eventually.true;
      });
    });

    describe("when identity country is not allowed", () => {
      it("should return false", async () => {
        const {
          suite: { compliance, countryAllowModule },
          accounts: { deployer, aliceWallet, bobWallet },
        } = await loadFixture(deployComplianceWithCountryAllowModule);
        const contract = await ethers.deployContract("MockContract");
        await compliance.bindToken(contract.getAddress());

        await compliance
          .connect(deployer)
          .callModuleFunction(
            new ethers.Interface([
              "function batchAllowCountries(uint16[] calldata countries)",
            ]).encodeFunctionData("batchAllowCountries", [[42, 66]]),
            countryAllowModule.getAddress()
          );

        await contract.setInvestorCountry(10);

        await expect(
          countryAllowModule.moduleCheck(
            aliceWallet.address,
            bobWallet.address,
            16,
            compliance.getAddress()
          )
        ).to.be.eventually.false;
        await expect(
          compliance.canTransfer(aliceWallet.address, bobWallet.address, 16)
        ).to.be.eventually.false;
      });
    });
  });
});
