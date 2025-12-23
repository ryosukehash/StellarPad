import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployed = await deploy("WrappedETH", {
    from: deployer,
    log: true,
  });

  console.log(`WrappedETH contract: ${deployed.address}`);
};

export default func;
func.id = "deploy_wrapped_eth";
func.tags = ["WrappedETH"];

