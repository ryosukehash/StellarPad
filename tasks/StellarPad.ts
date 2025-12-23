import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";
import fs from "node:fs";
import path from "node:path";

task("task:stellarpad:addresses", "Prints StellarPad deployment addresses").setAction(
  async function (_taskArguments: TaskArguments, hre) {
    const { deployments } = hre;
    const token = await deployments.getOrNull("WrappedETH");
    const factory = await deployments.getOrNull("StellarPadFactory");

    console.log(`WrappedETH     : ${token?.address ?? "(not deployed)"}`);
    console.log(`StellarPadFactory: ${factory?.address ?? "(not deployed)"}`);
  },
);

task("task:stellarpad:mint", "Mints test wETH to an address (uint64 smallest units)")
  .addParam("amount", "Amount in token smallest units (uint64)")
  .addOptionalParam("to", "Receiver address (defaults to deployer)")
  .addOptionalParam("token", "WrappedETH address (defaults to deployments)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const tokenDeployment = taskArguments.token
      ? { address: taskArguments.token }
      : await deployments.get("WrappedETH");

    const signers = await ethers.getSigners();
    const receiver = (taskArguments.to as string | undefined) ?? signers[0].address;
    const amount = BigInt(taskArguments.amount);

    const token = await ethers.getContractAt("WrappedETH", tokenDeployment.address);
    const tx = await token.mint(receiver, amount);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:stellarpad:create-campaign", "Creates a new campaign via the factory")
  .addParam("name", "Campaign name")
  .addParam("goal", "Goal amount in token smallest units (uint64)")
  .addParam("end", "End time as unix timestamp (uint48)")
  .addOptionalParam("factory", "Factory address (defaults to deployments)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const factoryDeployment = taskArguments.factory
      ? { address: taskArguments.factory }
      : await deployments.get("StellarPadFactory");

    const factory = await ethers.getContractAt("StellarPadFactory", factoryDeployment.address);
    const tx = await factory.createCampaign(taskArguments.name, BigInt(taskArguments.goal), BigInt(taskArguments.end));
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:stellarpad:set-operator", "Sets a StellarPadCampaign as token operator for the caller")
  .addParam("campaign", "Campaign address")
  .addParam("until", "Operator expiry timestamp (uint48)")
  .addOptionalParam("token", "WrappedETH address (defaults to deployments)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const tokenDeployment = taskArguments.token
      ? { address: taskArguments.token }
      : await deployments.get("WrappedETH");
    const token = await ethers.getContractAt("WrappedETH", tokenDeployment.address);

    const tx = await token.setOperator(taskArguments.campaign, BigInt(taskArguments.until));
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:stellarpad:contribute", "Contributes to a campaign with an encrypted amount")
  .addParam("campaign", "Campaign address")
  .addParam("amount", "Amount in token smallest units (uint64)")
  .addOptionalParam("token", "WrappedETH address (defaults to deployments)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const tokenDeployment = taskArguments.token
      ? { address: taskArguments.token }
      : await deployments.get("WrappedETH");

    const signers = await ethers.getSigners();

    const encryptedAmount = await fhevm
      .createEncryptedInput(tokenDeployment.address, taskArguments.campaign)
      .add64(BigInt(taskArguments.amount))
      .encrypt();

    const campaign = await ethers.getContractAt("StellarPadCampaign", taskArguments.campaign);
    const tx = await campaign.contribute(encryptedAmount.handles[0], encryptedAmount.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:stellarpad:decrypt", "Decrypts an euint64 handle returned by a campaign view")
  .addParam("handle", "Ciphertext handle (bytes32)")
  .addParam("contract", "Contract address that holds the ciphertext (campaign address)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const signers = await ethers.getSigners();
    const clear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      taskArguments.handle,
      taskArguments.contract,
      signers[0],
    );
    console.log(`Clear value: ${clear.toString()}`);
  });

task("task:stellarpad:sync-ui", "Writes Sepolia deployment addresses and ABIs into the UI (TypeScript)")
  .addOptionalParam("out", "Output file path (defaults to ui/src/config/contracts.ts)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    if (hre.network.name !== "sepolia") {
      throw new Error(`Refusing to sync UI for network '${hre.network.name}'. Only 'sepolia' is allowed.`);
    }

    const deploymentsDir = path.join(process.cwd(), "deployments", hre.network.name);

    const wrappedEthJson = JSON.parse(fs.readFileSync(path.join(deploymentsDir, "WrappedETH.json"), "utf8"));
    const factoryJson = JSON.parse(fs.readFileSync(path.join(deploymentsDir, "StellarPadFactory.json"), "utf8"));
    const campaignJson = JSON.parse(fs.readFileSync(path.join(deploymentsDir, "StellarPadCampaign.json"), "utf8"));

    const outPath = taskArguments.out
      ? path.resolve(String(taskArguments.out))
      : path.join(process.cwd(), "ui", "src", "config", "contracts.ts");

    const file = `// Auto-generated from deployments/sepolia. Do not edit by hand.
export const CHAIN_ID = 11155111 as const;

export const WRAPPED_ETH_ADDRESS = ${JSON.stringify(wrappedEthJson.address)} as const;
export const STELLARPAD_FACTORY_ADDRESS = ${JSON.stringify(factoryJson.address)} as const;
export const STELLARPAD_CAMPAIGN_TEMPLATE_ADDRESS = ${JSON.stringify(campaignJson.address)} as const;

export const WRAPPED_ETH_ABI = ${JSON.stringify(wrappedEthJson.abi, null, 2)} as const;
export const STELLARPAD_FACTORY_ABI = ${JSON.stringify(factoryJson.abi, null, 2)} as const;
export const STELLARPAD_CAMPAIGN_ABI = ${JSON.stringify(campaignJson.abi, null, 2)} as const;
`;

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, file, "utf8");

    console.log(`Wrote UI contracts config: ${outPath}`);
  });
