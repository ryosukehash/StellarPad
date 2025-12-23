import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const wrappedEthFactory = await ethers.getContractFactory("WrappedETH");
  const token = await wrappedEthFactory.deploy();
  const tokenAddress = await token.getAddress();

  const factoryFactory = await ethers.getContractFactory("StellarPadFactory");
  const factory = await factoryFactory.deploy(tokenAddress);
  const factoryAddress = await factory.getAddress();

  return { token, tokenAddress, factory, factoryAddress };
}

describe("StellarPad", function () {
  let signers: Signers;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  it("creates a campaign, accepts encrypted contributions, and withdraws all funds", async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    const { token, tokenAddress, factory } = await deployFixture();

    const mintAlice = 3_000_000_000_000_000_000n; // 3 wETH (18 decimals)
    const mintBob = 2_000_000_000_000_000_000n; // 2 wETH

    await (await token.connect(signers.alice).faucet(mintAlice)).wait();
    await (await token.connect(signers.bob).faucet(mintBob)).wait();

    const endTime = BigInt(Math.floor(Date.now() / 1000) + 3600);
    await (await factory.connect(signers.deployer).createCampaign("Demo", 10_000_000_000_000_000_000n, endTime)).wait();
    const campaignAddress = await factory.campaignAt(0);
    const campaign = await ethers.getContractAt("StellarPadCampaign", campaignAddress);

    const operatorUntil = BigInt(Math.floor(Date.now() / 1000) + 86400);
    await (await token.connect(signers.alice).setOperator(campaignAddress, operatorUntil)).wait();
    await (await token.connect(signers.bob).setOperator(campaignAddress, operatorUntil)).wait();

    const aliceContribution = 1_000_000_000_000_000_000n; // 1 wETH
    const bobContribution = 2_000_000_000_000_000_000n; // 2 wETH

    const aliceEncrypted = await fhevm
      .createEncryptedInput(tokenAddress, campaignAddress)
      .add64(aliceContribution)
      .encrypt();

    await (await campaign.connect(signers.alice).contribute(aliceEncrypted.handles[0], aliceEncrypted.inputProof)).wait();

    const bobEncrypted = await fhevm.createEncryptedInput(tokenAddress, campaignAddress).add64(bobContribution).encrypt();
    await (await campaign.connect(signers.bob).contribute(bobEncrypted.handles[0], bobEncrypted.inputProof)).wait();

    const encryptedTotal = await campaign.totalContributed();
    const clearTotal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedTotal, campaignAddress, signers.deployer);
    expect(clearTotal).to.eq(aliceContribution + bobContribution);

    const encryptedAlice = await campaign.contributedOf(signers.alice.address);
    const clearAlice = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedAlice, campaignAddress, signers.alice);
    expect(clearAlice).to.eq(aliceContribution);

    const encryptedBob = await campaign.contributedOf(signers.bob.address);
    const clearBob = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBob, campaignAddress, signers.bob);
    expect(clearBob).to.eq(bobContribution);

    await (await campaign.connect(signers.deployer).endAndWithdraw()).wait();

    const ownerEncryptedBalance = await token.confidentialBalanceOf(signers.deployer.address);
    const ownerClearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      ownerEncryptedBalance,
      await token.getAddress(),
      signers.deployer,
    );

    expect(ownerClearBalance).to.eq(aliceContribution + bobContribution);

    await expect(campaign.connect(signers.alice).contribute(aliceEncrypted.handles[0], aliceEncrypted.inputProof)).to.be
      .reverted;
  });
});
