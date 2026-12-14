-- Every buy and sale of a known asset by a wallet, as read from the chain (see parseTrade in src/lib.ts).
-- amount: tokens bought (+) or sold, as a positive UI amount; usd: the USDC that changed hands.
CREATE TABLE IF NOT EXISTS trades (
  signature TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('buy', 'sell')),
  asset_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  amount REAL NOT NULL,
  usd REAL NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trades_wallet_at ON trades (wallet, at DESC);
