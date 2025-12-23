import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const TEMPLATE_END_TIME = 4102444800; // 2100-01-01T00:00:00Z

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, get } = hre.deployments;

  const token = await get("WrappedETH");
  const deployed = await deploy("StellarPadCampaign", {
    from: deployer,
    args: [token.address, deployer, "Template", 0, TEMPLATE_END_TIME],
    log: true,
  });

  console.log(`StellarPadCampaign template contract: ${deployed.address}`);

  if (hre.network.name === "sepolia") {
    await hre.run("task:stellarpad:sync-ui");
  }
};

export default func;
func.id = "deploy_stellarpad_campaign_template";
func.tags = ["StellarPadCampaign"];
func.dependencies = ["StellarPadFactory"];
