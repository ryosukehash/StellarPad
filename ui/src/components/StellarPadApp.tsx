import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { Contract, parseUnits } from 'ethers';
import { createPublicClient, http } from 'viem';
import { sepolia } from 'viem/chains';

import { Header } from './Header';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import {
  CHAIN_ID,
  STELLARPAD_FACTORY_ABI,
  STELLARPAD_FACTORY_ADDRESS,
  STELLARPAD_CAMPAIGN_ABI,
  WRAPPED_ETH_ABI,
  WRAPPED_ETH_ADDRESS,
} from '../config/contracts';
import '../styles/StellarPadApp.css';

type TxState =
  | { status: 'idle' }
  | { status: 'signing'; label: string }
  | { status: 'pending'; label: string; hash: string }
  | { status: 'success'; label: string; hash: string }
  | { status: 'error'; label: string; message: string };

function isZeroAddress(address?: string) {
  return !address || address.toLowerCase() === '0x0000000000000000000000000000000000000000';
}

function toUint64(value: bigint) {
  const max = (1n << 64n) - 1n;
  if (value < 0n || value > max) throw new Error('Value must fit into uint64');
  return value;
}

export function StellarPadApp() {
  const { address, chainId, isConnected } = useAccount();
  const signerPromise = useEthersSigner({ chainId: CHAIN_ID });
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [tx, setTx] = useState<TxState>({ status: 'idle' });

  const [campaigns, setCampaigns] = useState<string[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<string>('');

  const [campaignInfo, setCampaignInfo] = useState<{
    owner: string;
    name: string;
    goalAmount: bigint;
    endTime: bigint;
    ended: boolean;
    isActive: boolean;
    contributorCount: bigint;
  } | null>(null);

  const [tokenBalanceHandle, setTokenBalanceHandle] = useState<`0x${string}` | null>(null);
  const [tokenBalanceClear, setTokenBalanceClear] = useState<string>('');

  const [myContributionHandle, setMyContributionHandle] = useState<`0x${string}` | null>(null);
  const [myContributionClear, setMyContributionClear] = useState<string>('');

  const [totalContributionHandle, setTotalContributionHandle] = useState<`0x${string}` | null>(null);
  const [totalContributionClear, setTotalContributionClear] = useState<string>('');

  const [createName, setCreateName] = useState('My Campaign');
  const [createGoalEth, setCreateGoalEth] = useState('1');
  const [createEndHours, setCreateEndHours] = useState('24');

  const [mintEth, setMintEth] = useState('1');
  const [contributeEth, setContributeEth] = useState('0.1');

  const publicClient = useMemo(() => {
    return createPublicClient({
      chain: sepolia,
      transport: http(sepolia.rpcUrls.default.http[0]),
    });
  }, []);

  const refreshCampaigns = useCallback(async () => {
    if (isZeroAddress(STELLARPAD_FACTORY_ADDRESS)) {
      setCampaigns([]);
      setSelectedCampaign('');
      return;
    }

    const list = (await publicClient.readContract({
      address: STELLARPAD_FACTORY_ADDRESS,
      abi: STELLARPAD_FACTORY_ABI,
      functionName: 'getCampaigns',
    })) as string[];

    setCampaigns(list);
    if (list.length > 0 && !list.includes(selectedCampaign)) setSelectedCampaign(list[0]);
    if (list.length === 0) setSelectedCampaign('');
  }, [publicClient, selectedCampaign]);

  const refreshSelectedCampaignInfo = useCallback(async () => {
    if (!selectedCampaign) {
      setCampaignInfo(null);
      setMyContributionHandle(null);
      setTotalContributionHandle(null);
      return;
    }

    const [owner, name, goalAmountRaw, endTimeRaw, ended, isActive, contributorCountRaw] = await Promise.all([
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'owner',
      }) as Promise<string>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'name',
      }) as Promise<string>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'goalAmount',
      }) as Promise<unknown>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'endTime',
      }) as Promise<unknown>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'ended',
      }) as Promise<boolean>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'isActive',
      }) as Promise<boolean>,
      publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'contributorCount',
      }) as Promise<unknown>,
    ]);

    const goalAmount = typeof goalAmountRaw === 'bigint' ? goalAmountRaw : BigInt(goalAmountRaw as number);
    const endTime = typeof endTimeRaw === 'bigint' ? endTimeRaw : BigInt(endTimeRaw as number);
    const contributorCount =
      typeof contributorCountRaw === 'bigint' ? contributorCountRaw : BigInt(contributorCountRaw as number);

    setCampaignInfo({ owner, name, goalAmount, endTime, ended, isActive, contributorCount });

    const total = (await publicClient.readContract({
      address: selectedCampaign as `0x${string}`,
      abi: STELLARPAD_CAMPAIGN_ABI,
      functionName: 'totalContributed',
    })) as `0x${string}`;
    setTotalContributionHandle(total);

    if (address) {
      const mine = (await publicClient.readContract({
        address: selectedCampaign as `0x${string}`,
        abi: STELLARPAD_CAMPAIGN_ABI,
        functionName: 'contributedOf',
        args: [address as `0x${string}`],
      })) as `0x${string}`;
      setMyContributionHandle(mine);
    } else {
      setMyContributionHandle(null);
    }
  }, [address, publicClient, selectedCampaign]);

  const refreshTokenBalance = useCallback(async () => {
    if (!address || isZeroAddress(WRAPPED_ETH_ADDRESS)) {
      setTokenBalanceHandle(null);
      return;
    }

    const handle = (await publicClient.readContract({
      address: WRAPPED_ETH_ADDRESS,
      abi: WRAPPED_ETH_ABI,
      functionName: 'confidentialBalanceOf',
      args: [address as `0x${string}`],
    })) as `0x${string}`;

    setTokenBalanceHandle(handle);
  }, [address, publicClient]);

  useEffect(() => {
    void refreshCampaigns();
  }, [refreshCampaigns]);

  useEffect(() => {
    void refreshSelectedCampaignInfo();
  }, [refreshSelectedCampaignInfo]);

  useEffect(() => {
    void refreshTokenBalance();
  }, [refreshTokenBalance]);

  const userDecryptSingle = useCallback(
    async (handle: `0x${string}`, contractAddress: `0x${string}`) => {
      if (!instance || !address || !signerPromise) throw new Error('Missing encryption components');

      const keypair = instance.generateKeypair();
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [contractAddress];

      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        [{ handle, contractAddress }],
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      return result[handle] as bigint;
    },
    [address, instance, signerPromise],
  );

  const onMint = useCallback(async () => {
    if (!address || !signerPromise) return;
    if (isZeroAddress(WRAPPED_ETH_ADDRESS)) throw new Error('WrappedETH is not configured');

    setTx({ status: 'signing', label: 'Mint wETH' });
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const amount = toUint64(parseUnits(mintEth, 18));
      const token = new Contract(WRAPPED_ETH_ADDRESS, WRAPPED_ETH_ABI, signer);

      const txResp = await token.faucet(amount);
      setTx({ status: 'pending', label: 'Mint wETH', hash: txResp.hash });
      await txResp.wait();
      setTx({ status: 'success', label: 'Mint wETH', hash: txResp.hash });
      await refreshTokenBalance();
    } catch (e) {
      setTx({ status: 'error', label: 'Mint wETH', message: e instanceof Error ? e.message : String(e) });
    }
  }, [address, mintEth, refreshTokenBalance, signerPromise]);

  const onCreateCampaign = useCallback(async () => {
    if (!address || !signerPromise) return;
    if (isZeroAddress(STELLARPAD_FACTORY_ADDRESS)) throw new Error('Factory is not configured');

    setTx({ status: 'signing', label: 'Create campaign' });
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const goal = toUint64(parseUnits(createGoalEth, 18));
      const hours = Number(createEndHours);
      if (!Number.isFinite(hours) || hours <= 0) throw new Error('End time must be a positive number of hours');

      const endTime = BigInt(Math.floor(Date.now() / 1000) + Math.floor(hours * 3600));

      const factory = new Contract(STELLARPAD_FACTORY_ADDRESS, STELLARPAD_FACTORY_ABI, signer);
      const txResp = await factory.createCampaign(createName, goal, endTime);
      setTx({ status: 'pending', label: 'Create campaign', hash: txResp.hash });
      await txResp.wait();
      setTx({ status: 'success', label: 'Create campaign', hash: txResp.hash });

      await refreshCampaigns();
    } catch (e) {
      setTx({ status: 'error', label: 'Create campaign', message: e instanceof Error ? e.message : String(e) });
    }
  }, [address, createEndHours, createGoalEth, createName, refreshCampaigns, signerPromise]);

  const onSetOperator = useCallback(async () => {
    if (!address || !signerPromise) return;
    if (!selectedCampaign) throw new Error('Select a campaign first');

    setTx({ status: 'signing', label: 'Authorize campaign' });
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const until = BigInt(Math.floor(Date.now() / 1000) + 30 * 24 * 3600);
      const token = new Contract(WRAPPED_ETH_ADDRESS, WRAPPED_ETH_ABI, signer);
      const txResp = await token.setOperator(selectedCampaign, until);
      setTx({ status: 'pending', label: 'Authorize campaign', hash: txResp.hash });
      await txResp.wait();
      setTx({ status: 'success', label: 'Authorize campaign', hash: txResp.hash });
    } catch (e) {
      setTx({ status: 'error', label: 'Authorize campaign', message: e instanceof Error ? e.message : String(e) });
    }
  }, [address, selectedCampaign, signerPromise]);

  const onContribute = useCallback(async () => {
    if (!address || !signerPromise || !instance) return;
    if (!selectedCampaign) throw new Error('Select a campaign first');

    setTx({ status: 'signing', label: 'Contribute' });
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const amount = toUint64(parseUnits(contributeEth, 18));

      const input = instance.createEncryptedInput(WRAPPED_ETH_ADDRESS, selectedCampaign);
      input.add64(amount);
      const encryptedInput = await input.encrypt();

      const campaign = new Contract(selectedCampaign, STELLARPAD_CAMPAIGN_ABI, signer);
      const txResp = await campaign.contribute(encryptedInput.handles[0], encryptedInput.inputProof);
      setTx({ status: 'pending', label: 'Contribute', hash: txResp.hash });
      await txResp.wait();
      setTx({ status: 'success', label: 'Contribute', hash: txResp.hash });

      await refreshSelectedCampaignInfo();
      await refreshTokenBalance();
    } catch (e) {
      setTx({ status: 'error', label: 'Contribute', message: e instanceof Error ? e.message : String(e) });
    }
  }, [address, contributeEth, instance, refreshSelectedCampaignInfo, refreshTokenBalance, selectedCampaign, signerPromise]);

  const onEndAndWithdraw = useCallback(async () => {
    if (!address || !signerPromise) return;
    if (!selectedCampaign) throw new Error('Select a campaign first');

    setTx({ status: 'signing', label: 'End and withdraw' });
    try {
      const signer = await signerPromise;
      if (!signer) throw new Error('Signer not available');

      const campaign = new Contract(selectedCampaign, STELLARPAD_CAMPAIGN_ABI, signer);
      const txResp = await campaign.endAndWithdraw();
      setTx({ status: 'pending', label: 'End and withdraw', hash: txResp.hash });
      await txResp.wait();
      setTx({ status: 'success', label: 'End and withdraw', hash: txResp.hash });

      await refreshSelectedCampaignInfo();
      await refreshTokenBalance();
    } catch (e) {
      setTx({ status: 'error', label: 'End and withdraw', message: e instanceof Error ? e.message : String(e) });
    }
  }, [address, refreshSelectedCampaignInfo, refreshTokenBalance, selectedCampaign, signerPromise]);

  const onDecryptTokenBalance = useCallback(async () => {
    if (!tokenBalanceHandle) return;
    setTokenBalanceClear('');
    try {
      const clear = await userDecryptSingle(tokenBalanceHandle, WRAPPED_ETH_ADDRESS);
      setTokenBalanceClear(clear.toString());
    } catch (e) {
      setTokenBalanceClear(`Decryption failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [tokenBalanceHandle, userDecryptSingle]);

  const onDecryptMyContribution = useCallback(async () => {
    if (!myContributionHandle || !selectedCampaign) return;
    setMyContributionClear('');
    try {
      const clear = await userDecryptSingle(myContributionHandle, selectedCampaign as `0x${string}`);
      setMyContributionClear(clear.toString());
    } catch (e) {
      setMyContributionClear(`Decryption failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [myContributionHandle, selectedCampaign, userDecryptSingle]);

  const onDecryptTotal = useCallback(async () => {
    if (!totalContributionHandle || !selectedCampaign) return;
    setTotalContributionClear('');
    try {
      const clear = await userDecryptSingle(totalContributionHandle, selectedCampaign as `0x${string}`);
      setTotalContributionClear(clear.toString());
    } catch (e) {
      setTotalContributionClear(`Decryption failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [selectedCampaign, totalContributionHandle, userDecryptSingle]);

  const configWarning = useMemo(() => {
    if (isZeroAddress(STELLARPAD_FACTORY_ADDRESS) || isZeroAddress(WRAPPED_ETH_ADDRESS)) {
      return 'Contracts are not configured. Deploy on Sepolia and run `npx hardhat deploy --network sepolia` to auto-sync.';
    }
    return '';
  }, []);

  return (
    <div className="stellarpad-app">
      <Header />
      <main className="container">
        <div className="grid">
          <section className="card">
            <h2 className="title">Status</h2>
            <div className="row">
              <div className="kv">
                <div className="k">Wallet</div>
                <div className="v">{isConnected ? address : 'Not connected'}</div>
              </div>
              <div className="kv">
                <div className="k">Network</div>
                <div className="v">{chainId ?? '—'} (required: {CHAIN_ID})</div>
              </div>
            </div>
            {configWarning && <div className="notice warn">{configWarning}</div>}
            {zamaError && <div className="notice warn">{zamaError}</div>}
            {zamaLoading && <div className="notice">Initializing encryption service…</div>}
            {tx.status !== 'idle' && (
              <div className={`notice ${tx.status === 'error' ? 'warn' : ''}`}>
                <div className="notice-title">{tx.label}</div>
                {tx.status === 'pending' || tx.status === 'success' ? (
                  <div className="mono">{tx.hash}</div>
                ) : null}
                {tx.status === 'error' ? <div>{tx.message}</div> : null}
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="title">Token</h2>
            <div className="row">
              <div className="kv">
                <div className="k">wETH</div>
                <div className="v mono">{WRAPPED_ETH_ADDRESS}</div>
              </div>
            </div>
            <div className="controls">
              <div className="control">
                <label className="label">Mint (ETH units)</label>
                <input className="input" value={mintEth} onChange={(e) => setMintEth(e.target.value)} />
              </div>
              <button className="button" disabled={!address} onClick={() => void onMint()}>
                Mint to my wallet
              </button>
            </div>
            <div className="controls">
              <button className="button secondary" disabled={!tokenBalanceHandle} onClick={() => void onDecryptTokenBalance()}>
                Decrypt my token balance
              </button>
              <button className="button secondary" disabled={!address} onClick={() => void refreshTokenBalance()}>
                Refresh handle
              </button>
            </div>
            <div className="kv">
              <div className="k">Encrypted balance handle</div>
              <div className="v mono">{tokenBalanceHandle ?? '—'}</div>
            </div>
            <div className="kv">
              <div className="k">Decrypted balance (uint64)</div>
              <div className="v mono">{tokenBalanceClear || '—'}</div>
            </div>
          </section>

          <section className="card">
            <h2 className="title">Campaigns</h2>
            <div className="controls">
              <button className="button secondary" onClick={() => void refreshCampaigns()}>
                Refresh list
              </button>
            </div>
            {campaigns.length === 0 ? (
              <div className="notice">No campaigns found.</div>
            ) : (
              <div className="list">
                {campaigns.map((c) => (
                  <button
                    key={c}
                    className={`list-item ${selectedCampaign === c ? 'active' : ''}`}
                    onClick={() => setSelectedCampaign(c)}
                  >
                    <span className="mono">{c}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="title">Selected Campaign</h2>
            {!selectedCampaign || !campaignInfo ? (
              <div className="notice">Select a campaign to view details.</div>
            ) : (
              <>
                <div className="kv">
                  <div className="k">Address</div>
                  <div className="v mono">{selectedCampaign}</div>
                </div>
                <div className="row">
                  <div className="kv">
                    <div className="k">Name</div>
                    <div className="v">{campaignInfo.name}</div>
                  </div>
                  <div className="kv">
                    <div className="k">Owner</div>
                    <div className="v mono">{campaignInfo.owner}</div>
                  </div>
                </div>
                <div className="row">
                  <div className="kv">
                    <div className="k">Goal (uint64)</div>
                    <div className="v mono">{campaignInfo.goalAmount.toString()}</div>
                  </div>
                  <div className="kv">
                    <div className="k">End time</div>
                    <div className="v">
                      {new Date(Number(campaignInfo.endTime) * 1000).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="row">
                  <div className="kv">
                    <div className="k">Active</div>
                    <div className="v">{campaignInfo.isActive ? 'Yes' : 'No'}</div>
                  </div>
                  <div className="kv">
                    <div className="k">Ended</div>
                    <div className="v">{campaignInfo.ended ? 'Yes' : 'No'}</div>
                  </div>
                  <div className="kv">
                    <div className="k">Contributors</div>
                    <div className="v">{campaignInfo.contributorCount.toString()}</div>
                  </div>
                </div>

                <div className="controls">
                  <button className="button secondary" disabled={!address} onClick={() => void onSetOperator()}>
                    Authorize campaign to transfer my wETH
                  </button>
                  <button className="button secondary" onClick={() => void refreshSelectedCampaignInfo()}>
                    Refresh handles
                  </button>
                </div>

                <div className="controls">
                  <div className="control">
                    <label className="label">Contribute (ETH units)</label>
                    <input className="input" value={contributeEth} onChange={(e) => setContributeEth(e.target.value)} />
                  </div>
                  <button className="button" disabled={!address || !instance} onClick={() => void onContribute()}>
                    Contribute (encrypted)
                  </button>
                </div>

                <div className="controls">
                  <button
                    className="button danger"
                    disabled={!address || address.toLowerCase() !== campaignInfo.owner.toLowerCase()}
                    onClick={() => void onEndAndWithdraw()}
                  >
                    End and withdraw to owner
                  </button>
                </div>

                <div className="divider" />

                <div className="row">
                  <div className="kv">
                    <div className="k">My contribution handle</div>
                    <div className="v mono">{myContributionHandle ?? '—'}</div>
                  </div>
                  <div className="kv">
                    <div className="k">Total contributed handle</div>
                    <div className="v mono">{totalContributionHandle ?? '—'}</div>
                  </div>
                </div>

                <div className="controls">
                  <button className="button secondary" disabled={!myContributionHandle} onClick={() => void onDecryptMyContribution()}>
                    Decrypt my contribution
                  </button>
                  <button className="button secondary" disabled={!totalContributionHandle} onClick={() => void onDecryptTotal()}>
                    Decrypt total (owner only)
                  </button>
                </div>

                <div className="row">
                  <div className="kv">
                    <div className="k">My decrypted contribution (uint64)</div>
                    <div className="v mono">{myContributionClear || '—'}</div>
                  </div>
                  <div className="kv">
                    <div className="k">Total decrypted (uint64)</div>
                    <div className="v mono">{totalContributionClear || '—'}</div>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="title">Create Campaign</h2>
            <div className="controls stacked">
              <div className="control">
                <label className="label">Name</label>
                <input className="input" value={createName} onChange={(e) => setCreateName(e.target.value)} />
              </div>
              <div className="control">
                <label className="label">Goal (ETH units)</label>
                <input className="input" value={createGoalEth} onChange={(e) => setCreateGoalEth(e.target.value)} />
              </div>
              <div className="control">
                <label className="label">Duration (hours)</label>
                <input className="input" value={createEndHours} onChange={(e) => setCreateEndHours(e.target.value)} />
              </div>
              <button className="button" disabled={!address} onClick={() => void onCreateCampaign()}>
                Create
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
