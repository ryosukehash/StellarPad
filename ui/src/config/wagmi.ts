import { createConfig, createStorage, cookieStorage, http } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { sepolia } from 'wagmi/chains';

export const config = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: {
    [sepolia.id]: http(sepolia.rpcUrls.default.http[0]),
  },
  storage: createStorage({
    storage: cookieStorage,
  }),
  ssr: false,
});
