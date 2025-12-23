import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, get } = hre.deployments;

  const token = await get("WrappedETH");
  const deployed = await deploy("StellarPadFactory", {
    from: deployer,
    args: [token.address],
    log: true,
  });

  console.log(`StellarPadFactory contract: ${deployed.address}`);
};

export default func;
func.id = "deploy_stellarpad_factory";
func.tags = ["StellarPadFactory"];
func.dependencies = ["WrappedETH"];

