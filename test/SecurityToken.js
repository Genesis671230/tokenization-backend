const { expect } = require("chai");
const { ethers } = require("hardhat");
const OnchainID = require('@onchain-id/solidity');
const { BigNumber } = require('ethers');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');
require("@nomicfoundation/hardhat-chai-matchers");
const { deployFullSuiteFixture, deployIdentityProxy } = require("./full-suite");
const { getKey } = require("../scripts/integration/FrontendIntegration/addKey");
const e = require("cors");
// const { get } = require("../routes/identityRoutes");
describe("SecurityToken Contract", function () {
    let securityToken, identityStorage, owner, agent, user1, user2, user3, _user1IdentityContract, modularCompliance, identityFactory, trexFactory, claimIssuerContract;

    beforeEach(async function () {
        [owner, agent, claimIssuer, user1, user2, user3] = await ethers.getSigners();


        const { factories, suite } = await loadFixture(deployFullSuiteFixture);

        identityFactory = await ethers.getContractAt('IIdFactory', factories.identityFactory.target);
        trexFactory = await ethers.getContractAt('TREXFactory', factories.trexFactory.target);
        // claimIssuerContract = await ethers.getContractAt('IClaimIssuer', suite.claimIssuerContract.target);
        // initilize security token
        const claimIssuerContractInstance = await new ethers.ContractFactory(
            OnchainID.contracts.ClaimIssuer.abi,
            OnchainID.contracts.ClaimIssuer.bytecode,
            claimIssuer
        ).deploy(claimIssuer.address);

        claimIssuerContract = await ethers.getContractAt('IClaimIssuer', claimIssuerContractInstance.target);

        await claimIssuerContract
            .connect(claimIssuer)
            .addKey(await getKey(claimIssuer.address), 3, 1);

        const maxModule = await ethers.deployContract("MaxBalanceModule");
        const supplyModule = await ethers.deployContract("SupplyLimitModule");
        const transferModule = await ethers.deployContract("TransferRestrictModule");

        const allowModule = await ethers.deployContract("CountryAllowModule");
        const restrictModule = await ethers.deployContract("CountryRestrictModule");

        const maxModuleProxy = await ethers.deployContract("ModuleProxy", [
            maxModule.getAddress(),
            maxModule.interface.encodeFunctionData("initialize"),
        ]);

        const supplyModuleProxy = await ethers.deployContract("ModuleProxy", [
            supplyModule.getAddress(),
            supplyModule.interface.encodeFunctionData("initialize"),
        ]);

        const ifaceAllow = new ethers.Interface([
            'function batchAllowCountries(uint16[])'
        ]);
        const ifaceRestrict = new ethers.Interface([
            'function batchRestrictCountries(uint16[])'
        ]);

        const ifaceMaxBalance = new ethers.Interface([
            'function setMaxBalance(uint256)'
        ]);
        const ifaceSupplyLimit = new ethers.Interface([
            'function setSupplyLimit(uint256 _limit)'
        ]);
        const ifaceTransferRestrict = new ethers.Interface([
            'function batchDisallowUsers(address[])'
        ]);

        const maxModuleSetting = ifaceMaxBalance.encodeFunctionData("setMaxBalance", [ethers.parseEther("10000")]);
        const supplyModuleSetting = ifaceSupplyLimit.encodeFunctionData("setSupplyLimit", [ethers.parseEther("1000000")]);

        const tokenPrefix = "MOBIUS";

        await trexFactory.connect(owner).deployTREXSuite(
            tokenPrefix,
            {
                owner: owner.address,
                name: "MOBIUS",
                symbol: "MOB",
                decimals: 18,
                irs: ethers.ZeroAddress,
                ONCHAINID: ethers.ZeroAddress,
                irAgents: [agent.address],
                tokenAgents: [agent.address],
                complianceModules: [await maxModuleProxy.target, await supplyModuleProxy.target],
                complianceSettings: [maxModuleSetting, supplyModuleSetting],
                lockContract: ethers.ZeroAddress

            },
            {
                claimTopics: [ethers.id('KYC')],
                issuers: [claimIssuerContractInstance.target],
                issuerClaims: [[ethers.id('KYC')]]
            }
        );

        const securityTokenAddress = await trexFactory.getToken(tokenPrefix);

        securityToken = await ethers.getContractAt('Token', securityTokenAddress);

        // console.log("securityToken", securityToken.target);

        const idSt = await securityToken.identityRegistry();

        identityStorage = await ethers.getContractAt('IdentityRegistry', idSt);
        // // adding users to identity storage
        await identityFactory.connect(owner).createIdentity(user1.address, "user1");
        await identityFactory.connect(owner).createIdentity(user2.address, "user2");
        await identityFactory.connect(owner).createIdentity(user3.address, "user3");

        // adding keys to identity
        let user1IdentityContract = await ethers.getContractAt('IIdentity', await identityFactory.getIdentity(user1.address));
        let user2IdentityContract = await ethers.getContractAt('IIdentity', await identityFactory.getIdentity(user2.address));
        let user3IdentityContract = await ethers.getContractAt('IIdentity', await identityFactory.getIdentity(user3.address));
        _user1IdentityContract=user1IdentityContract
        // KEYS
        await user1IdentityContract.connect(user1).addKey(await getKey(user1.address), 2, 1);
        await user2IdentityContract.connect(user2).addKey(await getKey(user2.address), 2, 1);
        await user3IdentityContract.connect(user3).addKey(await getKey(user3.address), 2, 1);

        // Claims

        const user1Claim = {
            data: ethers.hexlify(ethers.toUtf8Bytes('Some claim public data.')),
            issuer: claimIssuerContractInstance.target,
            topic: ethers.id('KYC'),
            scheme: 1,
            identity: await identityFactory.getIdentity(user1.address),
            signature: '',
        };

        user1Claim.signature = await claimIssuer.signMessage(
            ethers.getBytes(
                ethers.keccak256(
                    ethers.AbiCoder.defaultAbiCoder().encode(
                        ['address', 'uint256', 'bytes'],
                        [user1Claim.identity, user1Claim.topic, user1Claim.data]
                    ),
                ),
            ),
        );

        const user2Claim = {
            data: ethers.hexlify(ethers.toUtf8Bytes('Some claim public data.')),
            issuer: claimIssuerContractInstance.target,
            topic: ethers.id('KYC'),
            scheme: 1,
            identity: await identityFactory.getIdentity(user2.address),
            signature: '',
        };

        user2Claim.signature = await claimIssuer.signMessage(
            ethers.getBytes(
                ethers.keccak256(
                    ethers.AbiCoder.defaultAbiCoder().encode(
                        ['address', 'uint256', 'bytes'],
                        [user2Claim.identity, user2Claim.topic, user2Claim.data]
                    ),
                ),
            ),
        );

        const user3Claim = {
            data: ethers.hexlify(ethers.toUtf8Bytes('Some claim public data.')),
            issuer: claimIssuerContractInstance.target,
            topic: ethers.id('KYC'),
            scheme: 1,
            identity: await identityFactory.getIdentity(user3.address),
            signature: '',
        };

        user3Claim.signature = await claimIssuer.signMessage(
            ethers.getBytes(
                ethers.keccak256(
                    ethers.AbiCoder.defaultAbiCoder().encode(
                        ['address', 'uint256', 'bytes'],
                        [user3Claim.identity, user3Claim.topic, user3Claim.data]
                    ),
                ),
            ),
        );

        // add claims
        await user1IdentityContract.connect(user1).addClaim(user1Claim.topic, user1Claim.scheme, user1Claim.issuer, user1Claim.signature, user1Claim.data, '');
        await user2IdentityContract.connect(user2).addClaim(user2Claim.topic, user2Claim.scheme, user2Claim.issuer, user2Claim.signature, user2Claim.data, '');
        await user3IdentityContract.connect(user3).addClaim(user3Claim.topic, user3Claim.scheme, user3Claim.issuer, user3Claim.signature, user3Claim.data, '');

        const user1Identity = await identityFactory.getIdentity(user1.address);
        const user2Identity = await identityFactory.getIdentity(user2.address);
        const user3Identity = await identityFactory.getIdentity(user3.address);

        await identityStorage.connect(agent).batchRegisterIdentity([user1.address, user2.address, user3.address], [user1Identity, user2Identity, user3Identity], [91, 92, 93]);

        // minting tokens

        await securityToken.connect(agent).mint(user1.address, ethers.parseEther("100"));
        await securityToken.connect(agent).mint(user2.address, ethers.parseEther("100"));
        await securityToken.connect(agent).mint(user3.address, ethers.parseEther("100"));
    });

    describe("Initialization", function () {

        it("Should initialize with correct values", async function () {
            expect(await securityToken.name()).to.equal("MOBIUS");
            expect(await securityToken.symbol()).to.equal("MOB");
            expect((await securityToken.decimals()).toString()).to.equal("18");
            // expect((await securityToken.totalSupply()).toString()).to.equal("0");
        });
    });

    describe("setName", function () {
        it("Should allow owner to set a new name", async function () {
            await securityToken.setName("NewTokenName");
            expect(await securityToken.name()).to.equal("NewTokenName");
        });

        it("Should revert if name is an empty string", async function () {
            await expect(securityToken.setName("")).to.be.revertedWith("invalid argument - empty string");
        });

        it("Should revert if non-owner tries to set name", async function () {
            await expect(
                securityToken.connect(user1).setName("AnotherTokenName")
            ).to.be.revertedWith("Ownable: caller is not the owner");
        });
    });

    describe("setSymbol", function () {
        it("Should allow owner to set a new symbol", async function () {
            await securityToken.setSymbol("NEW");
            expect(await securityToken.symbol()).to.equal("NEW");
        });

        it("Should revert if symbol is an empty string", async function () {
            await expect(securityToken.setSymbol("")).to.be.revertedWith("invalid argument - empty string");
        });

        it("Should revert if non-owner tries to set symbol", async function () {
            await expect(securityToken.connect(user1).setSymbol("SYM")).to.be.revertedWith("Ownable: caller is not the owner");
        });
    });

    // describe("setIdentityStorage", function () {
    //     it("Should allow owner to set a new identity storage address", async function () {
    //         const newIdentityStorage = await ethers.getContractFactory("IdentityStorage");
    //         const newIdentityInstance = await newIdentityStorage.deploy();
    //         console.log("Deployed at :", newIdentityInstance.target);

    //         await securityToken.setIdentityStorage(newIdentityInstance);
    //         expect(await securityToken.identityStorage()).to.equal(newIdentityInstance);
    //     });

    //     it("Should revert if address is zero", async function () {
    //         await expect(securityToken.setIdentityStorage(ethers.ZeroAddress)).to.be.revertedWith("invalid argument - zero address");
    //     });

    //     it("Should revert if non-owner tries to set identity storage", async function () {
    //         const newIdentityStorage = await ethers.getContractFactory("IdentityStorage");
    //         const newIdentityInstance = await newIdentityStorage.deploy();
    //         newIdentityInstance.target;

    //         await expect(securityToken.connect(user1).
    //             setIdentityStorage(newIdentityInstance)).to.be.revertedWithCustomError(securityToken, "OwnableUnauthorizedAccount").withArgs(user1.address);
    //     });
    // });

    // describe("Ownership and Agent Roles", function () {
    //     it("Only owner or agent can call functions with onlyOwnerOrAgent modifier", async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);
    //         await securityToken.mint(user1.address, ethers.parseEther("1000"));
    //         await expect(securityToken.connect(user1).freezePartialTokens(user1.address, 1000)).to.be.revertedWith("Caller is not owner or agent");
    //         await securityToken.addAgent(agent.address);
    //         await securityToken.connect(agent).freezePartialTokens(user1.address, 1000);
    //         expect(await securityToken.getFrozenTokens(user1.address)).to.equal(1000);
    //     });
    // });

    // describe("Minting and Burning", function () {
    //     beforeEach(async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);
    //     });

    //     it("Should mint tokens for a valid investor", async function () {
    //         await securityToken.connect(owner).mint(user1.address, ethers.parseEther("1000"));
    //         expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("1000"));
    //     });

    //     it("Should not mint tokens above maxTotalSupply", async function () {
    //         await expect(
    //             securityToken.connect(owner).mint(user1.address, ethers.parseEther("1000001"))
    //         ).to.be.revertedWith("Minting exceeds total supply limit");
    //     });

    //     it("Should burn tokens from user address", async function () {
    //         await securityToken.connect(owner).mint(user1.address, ethers.parseEther("1000"));
    //         await securityToken.connect(owner).burn(user1.address, ethers.parseEther("500"));
    //         expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("500"));
    //     });
    // });


    // describe("Transfers", function () {
    //     beforeEach(async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);
    //         await securityToken.mint(user1.address, ethers.parseEther("1000"));
    //     });

    //     it("Should transfer tokens between users", async function () {
    //         await securityToken.unpause();
    //         await securityToken.connect(user1).transfer(user2.address, ethers.parseEther("500"));
    //         expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("500"));
    //     });

    //     it("Should not transfer tokens if paused", async function () {
    //         expect(securityToken.connect(user1).transfer(user2.address, ethers.parseEther("500"))).to.be.revertedWith("Pausable: paused");
    //     });

    //     it("Should prevent transfers from frozen addresses", async function () {
    //         await securityToken.unpause();
    //         await securityToken.setAddressFrozen(user1.address, true);
    //         await expect(securityToken.connect(user1).transfer(user2.address, ethers.parseEther("500"))).to.be.revertedWith("wallet is frozen");
    //     });
    // });

    // describe("Batch Operations", function () {
    //     it("Should perform batch minting", async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);
    //         await securityToken.batchMint([user1.address, user2.address], [ethers.parseEther("100"), ethers.parseEther("200")]);
    //         expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("100"));
    //         expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("200"));
    //     });

    //     it("Should perform batch transfer", async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);
    //         await securityToken.mint(user1.address, ethers.parseEther("500"));
    //         await securityToken.unpause();
    //         await securityToken.connect(user1).batchTransfer([user2.address], [ethers.parseEther("200")]);
    //         expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("200"));
    //     });
    // });

    // describe("Pausing and Unpausing", function () {
    //     it("Only owner can pause and unpause the contract", async function () {
    //         await expect(securityToken.connect(user1).pause()).to.be.revertedWithCustomError(securityToken, "OwnableUnauthorizedAccount").withArgs(user1.address);
    //         await expect(securityToken.connect(user1).unpause()).to.be.revertedWithCustomError(securityToken, "OwnableUnauthorizedAccount").withArgs(user1.address);
    //     });
    // });

    // describe("Forced Transfers and Freezing Scenarios", function () {
    //     beforeEach(async function () {
    //         await identityStorage.connect(owner).registerUsers([user1.address, user2.address]);

    //         await securityToken.mint(user1.address, ethers.parseEther("1000"));
    //         await securityToken.mint(user2.address, ethers.parseEther("1000"));

    //         await securityToken.addAgent(agent.address);
    //     });

    //     describe("Forced Transfer", function () {
    //         it("Should force transfer even if tokens are frozen", async function () {
    //             // Freeze part of user1's tokens
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("500"));

    //             // Agent initiates forced transfer despite frozen tokens
    //             await securityToken.connect(agent).forcedTransfer(user1.address, user2.address, ethers.parseEther("700"));

    //             // Check balances post forced transfer
    //             expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("300"));
    //             expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("1700"));
    //         });

    //         it("Should fail forced transfer if insufficient tokens after freezing", async function () {
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("800"));
    //             await expect(
    //                 securityToken.connect(agent).forcedTransfer(user1.address, user2.address, ethers.parseEther("1100"))
    //             ).to.be.revertedWith("sender balance too low");
    //         });

    //         it("Should emit TokensUnfrozen event during forced transfer if required", async function () {
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("800"));

    //             // Expect TokensUnfrozen event because forced transfer requires unfreezing some tokens
    //             await expect(securityToken.connect(agent).forcedTransfer(user1.address, user2.address, ethers.parseEther("900")))
    //                 .to.emit(securityToken, "TokensUnfrozen")
    //                 .withArgs(user1.address, ethers.parseEther("700"));

    //             expect(await securityToken.getFrozenTokens(user1.address)).to.equal(ethers.parseEther("100"));
    //         });

    //         it("Should revert forced transfer if recipient is not a valid investor", async function () {
    //             await expect(
    //                 securityToken.connect(agent).forcedTransfer(user1.address, user3.address, ethers.parseEther("500"))
    //             ).to.be.revertedWith("Transfer not possible");
    //         });
    //     });

    //     describe("Batch Forced Transfer", function () {
    //         it("Should allow batch forced transfer for multiple accounts", async function () {
    //             await securityToken.connect(agent).batchForcedTransfer(
    //                 [user1.address, user2.address],
    //                 [user2.address, user1.address],
    //                 [ethers.parseEther("300"), ethers.parseEther("500")]
    //             );

    //             expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("1200"));
    //             expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("800"));
    //         });

    //         it("Should handle batch forced transfer where some tokens are frozen", async function () {
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("200"));
    //             await securityToken.freezePartialTokens(user2.address, ethers.parseEther("300"));

    //             await securityToken.connect(agent).batchForcedTransfer(
    //                 [user1.address, user2.address],
    //                 [user2.address, user1.address],
    //                 [ethers.parseEther("900"), ethers.parseEther("1700")]
    //             );

    //             expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("1800"));
    //             expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("200"));
    //         });

    //         it("Should revert batch forced transfer if any transfer fails", async function () {
    //             await expect(
    //                 securityToken.connect(agent).batchForcedTransfer(
    //                     [user1.address, user3.address],
    //                     [user3.address, user1.address],
    //                     [ethers.parseEther("300"), ethers.parseEther("300")]
    //                 )
    //             ).to.be.revertedWith("Transfer not possible");
    //         });

    //         it("Should emit TokensUnfrozen event in batch forced transfer if required", async function () {
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("200"));
    //             await securityToken.freezePartialTokens(user2.address, ethers.parseEther("300"));

    //             await expect(securityToken.connect(agent).batchForcedTransfer(
    //                 [user1.address, user2.address],
    //                 [user2.address, user1.address],
    //                 [ethers.parseEther("900"), ethers.parseEther("1700")]
    //             ))
    //                 .to.emit(securityToken, "TokensUnfrozen")
    //                 .withArgs(user1.address, ethers.parseEther("100"))
    //                 .and.to.emit(securityToken, "TokensUnfrozen")
    //                 .withArgs(user2.address, ethers.parseEther("100"));

    //             expect(await securityToken.getFrozenTokens(user1.address)).to.equal(ethers.parseEther("100"));
    //             expect(await securityToken.getFrozenTokens(user2.address)).to.equal(ethers.parseEther("200"));
    //         });
    //     });

    //     describe("Edge Case Scenarios", function () {

    //         it("Should handle transferring entire balance when partially frozen", async function () {
    //             await securityToken.freezePartialTokens(user1.address, ethers.parseEther("200"));
    //             await securityToken.connect(agent).forcedTransfer(user1.address, user2.address, ethers.parseEther("1000"));

    //             expect(await securityToken.balanceOf(user1.address)).to.equal(ethers.parseEther("0"));
    //             expect(await securityToken.balanceOf(user2.address)).to.equal(ethers.parseEther("2000"));
    //         });

    //         it("Should revert forced transfer if from or to address is zero", async function () {
    //             await expect(securityToken.connect(agent).forcedTransfer(ethers.ZeroAddress, user2.address, ethers.parseEther("100")))
    //                 .to.be.revertedWith("sender balance too low");
    //             await expect(securityToken.connect(agent).forcedTransfer(user1.address, ethers.ZeroAddress, ethers.parseEther("100")))
    //                 .to.be.revertedWith("Transfer not possible");
    //         });

    //         it("Should fail batchForcedTransfer if arrays have unequal lengths", async function () {
    //             await expect(securityToken.connect(agent).batchForcedTransfer(
    //                 [user1.address, user2.address],
    //                 [user2.address],
    //                 [ethers.parseEther("300"), ethers.parseEther("300")]
    //             )).to.be.revertedWithPanic("0x32");
    //         });
    //     });
    // });
    describe("Identity Management", function () {
        describe("Identity Creation", function () {
            it("Should allow owner to create identities for users", async function () {
                const identity1 = await identityFactory.getIdentity(user1.address);
                const identity2 = await identityFactory.getIdentity(user2.address);
                const identity3 = await identityFactory.getIdentity(user3.address);

                expect(identity1).to.not.equal(ethers.ZeroAddress);
                expect(identity2).to.not.equal(ethers.ZeroAddress);
                expect(identity3).to.not.equal(ethers.ZeroAddress);
            });

            it("Should revert when non-owner tries to create identity", async function () {
                await expect(
                    identityFactory.connect(user1).createIdentity(user1.address, "newuser")
                ).to.be.revertedWith("Ownable: caller is not the owner");
            });
        });

        describe("Identity Registration", function () {
            it("Should allow agent to register identities", async function () {
                const isRegistered1 = await identityStorage.contains(user1.address);
                const isRegistered2 = await identityStorage.contains(user2.address);
                const isRegistered3 = await identityStorage.contains(user3.address);

                expect(isRegistered1).to.be.true;
                expect(isRegistered2).to.be.true;
                expect(isRegistered3).to.be.true;
            });
            it("Should check if user is verified or not", async function () {
                const isRegistered1 = await identityStorage.isVerified(user1.address);
                const isRegistered2 = await identityStorage.isVerified(user2.address);
                const isRegistered3 = await identityStorage.isVerified(user3.address);

                expect(isRegistered1).to.be.true;
                expect(isRegistered2).to.be.true;
                expect(isRegistered3).to.be.true;
            });

            it("Should revert when non-agent tries to register identity", async function () {
                const newUserIdentity = await identityFactory.getIdentity(user1.address);
                await expect(
                    identityStorage.connect(user1).registerIdentity(user1.address, newUserIdentity, 99)
                ).to.be.revertedWith("AgentRole: caller does not have the Agent role");
            });

            it("Should return correct country for registered users", async function () {
                const country1 = await identityStorage.investorCountry(user1.address);
                const country2 = await identityStorage.investorCountry(user2.address);
                const country3 = await identityStorage.investorCountry(user3.address);

                expect(country1).to.equal(91);
                expect(country2).to.equal(92);
                expect(country3).to.equal(93);
            });
        });
    });

    describe("Token Management", function () {
        describe("Token Deployment", function () {
            it("Should deploy token with correct parameters", async function () {
                expect(await securityToken.name()).to.equal("MOBIUS");
                expect(await securityToken.symbol()).to.equal("MOB");
                expect(await securityToken.decimals()).to.equal(18);
            });

            it("Should set correct owner", async function () {
                expect(await securityToken.owner()).to.equal(owner.address);
            });
        });

        describe("Token Minting", function () {
            it("Should allow agent to mint tokens", async function () {
                const balance1 = await securityToken.balanceOf(user1.address);
                const balance2 = await securityToken.balanceOf(user2.address);
                const balance3 = await securityToken.balanceOf(user3.address);

                expect(balance1).to.equal(ethers.parseEther("100"));
                expect(balance2).to.equal(ethers.parseEther("100"));
                expect(balance3).to.equal(ethers.parseEther("100"));
            });

            it("Should revert when non-agent tries to mint", async function () {
                await expect(
                    securityToken.connect(user1).mint(user1.address, ethers.parseEther("10"))
                ).to.be.revertedWith("AgentRole: caller does not have the Agent role");
            });

            it("Should revert when minting to unverified identity", async function () {
                const newUser = ethers.Wallet.createRandom();
                await expect(
                    securityToken.connect(agent).mint(newUser.address, ethers.parseEther("10"))
                ).to.be.revertedWith("Identity is not verified.");
            });
        });

        describe("Token Transfers", function () {
            it("Should allow transfer between verified identities", async function () {
                await securityToken.connect(agent).unpause();
               
                
                await securityToken.connect(user1).transfer(user2.address, ethers.parseEther("10"));
                const balance1 = await securityToken.balanceOf(user1.address);
                const balance2 = await securityToken.balanceOf(user2.address);

                expect(balance1).to.equal(ethers.parseEther("90"));
                expect(balance2).to.equal(ethers.parseEther("110"));
            });

            it("Should revert transfer to unverified identity", async function () {
                await securityToken.connect(agent).unpause();
                const newUser = ethers.Wallet.createRandom();
                await expect(
                    securityToken.connect(user1).transfer(newUser.address, ethers.parseEther("10"))
                ).to.be.revertedWith("Transfer not possible");
            });
        });
    });

    describe("Claim Verification", function () {
       

        it("Should reject invalid claims", async function () {
            const fakeClaim = {
                data: ethers.hexlify(ethers.toUtf8Bytes('Fake claim data')),
                issuer: claimIssuerContract.target,
                topic: ethers.id('KYC'),
                scheme: 1,
                identity: await identityFactory.getIdentity(user1.address),
                signature: '0x1234',
            };

            await expect(
                _user1IdentityContract.connect(user1).addClaim(fakeClaim.topic, fakeClaim.scheme, fakeClaim.issuer, fakeClaim.signature, fakeClaim.data, '')
            ).to.be.revertedWith("invalid claim");
        });
    });

    describe("Compliance Modules", function () {
        describe("MaxBalanceModule", function () {
            it("Should enforce maximum balance limit", async function () {

                await expect(
                    securityToken.connect(agent).mint(user1.address, ethers.parseEther("50000"))
                ).to.be.revertedWith("Compliance not followed");
            });

            it("Should allow transfers that don't exceed max balance", async function () {
                await securityToken.connect(agent).unpause();
                await securityToken.connect(user1).transfer(user2.address, ethers.parseEther("10"));
                const balance2 = await securityToken.balanceOf(user2.address);
                expect(balance2).to.equal(ethers.parseEther("110"));
            });

            it("Should revert transfers that would exceed max balance Insufficient Balance", async function () {
                await securityToken.connect(agent).unpause();
                await expect(
                    securityToken.connect(user1).transfer(user2.address, ethers.parseEther("101"))
                ).to.be.revertedWith("Insufficient Balance");
            });
        });

        describe("SupplyLimitModule", function () {
            it("Should enforce total supply limit", async function () {
                // Current supply is 300 (100 per user)
                await expect(
                    securityToken.connect(agent).mint(user1.address, ethers.parseEther("999701"))
                ).to.be.revertedWith("Compliance not followed");
            });

            it("Should allow minting within supply limit", async function () {
                
                
                await securityToken.connect(agent).mint(user1.address, ethers.parseEther("100"));
                const totalSupply = await securityToken.totalSupply();
                expect(totalSupply).to.equal(ethers.parseEther("400"));
            });
        });
    });

    // describe("Access Control", function () {
    //     it("Should allow owner to add new agents", async function () {
    //         const newAgent = ethers.Wallet.createRandom();
    //         await securityToken.connect(owner).addTokenAgent(newAgent.address);
    //         expect(await securityToken.isTokenAgent(newAgent.address)).to.be.true;
    //     });

    //     it("Should revert when non-owner tries to add agents", async function () {
    //         const newAgent = ethers.Wallet.createRandom();
    //         await expect(
    //             securityToken.connect(user1).addTokenAgent(newAgent.address)
    //         ).to.be.revertedWith("Ownable: caller is not the owner");
    //     });

    //     it("Should allow owner to remove agents", async function () {
    //         await securityToken.connect(owner).removeTokenAgent(agent.address);
    //         expect(await securityToken.isTokenAgent(agent.address)).to.be.false;
    //     });
    // });

});
