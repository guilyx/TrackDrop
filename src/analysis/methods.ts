/** Function selectors common enough to name without a network lookup. */
export const KNOWN_METHODS: Record<string, string> = {
  '0x': 'transfer (native)',
  '0x095ea7b3': 'approve',
  '0xa9059cbb': 'transfer',
  '0x23b872dd': 'transferFrom',
  '0xa22cb465': 'setApprovalForAll',
  '0x3593564c': 'execute',
  '0x24856bc3': 'execute',
  '0x5ae401dc': 'multicall',
  '0xac9650d8': 'multicall',
  '0x7ff36ab5': 'swapExactETHForTokens',
  '0x18cbafe5': 'swapExactTokensForETH',
  '0x38ed1739': 'swapExactTokensForTokens',
  '0x414bf389': 'exactInputSingle',
  '0xc04b8d59': 'exactInput',
  '0x12aa3caf': 'swap',
  '0x7c025200': 'swap',
  '0x0502b1c5': 'unoswap',
  '0xd0e30db0': 'deposit',
  '0x2e1a7d4d': 'withdraw',
  '0x3ccfd60b': 'withdraw',
  '0x1249c58b': 'mint',
  '0xa0712d68': 'mint',
  '0x4e71d92d': 'claim',
  '0x6a761202': 'execTransaction',
  '0x1fad948c': 'handleOps',
  '0xf305d719': 'addLiquidityETH',
  '0x5c19a95c': 'delegate',
  '0x56781388': 'castVote',
  '0xf14fcbc8': 'commit',
};

/** "swap(address,(address,uint256),bytes)" -> "swap" */
export const shortSignature = (sig: string) => sig.split('(')[0];

export function methodName(selector: string, lookedUp?: Record<string, string>): string | null {
  if (!selector) return null;
  // Cosmos message types ("MsgDelegate") and Hyperliquid fill directions ("Open Long") are already names.
  if (!selector.startsWith('0x')) return selector.startsWith('Msg') ? selector.slice(3) : selector;
  return KNOWN_METHODS[selector] ?? lookedUp?.[selector] ?? null;
}
