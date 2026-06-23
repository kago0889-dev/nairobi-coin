import {
  pgTable,
  serial,
  text,
  varchar,
  timestamp,
  integer,
  boolean,
  numeric,
  index,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("user"), // user | admin
    status: varchar("status", { length: 20 }).notNull().default("active"), // active | suspended
    country: varchar("country", { length: 100 }).default(""),
    phone: varchar("phone", { length: 50 }).default(""),
    kycStatus: varchar("kyc_status", { length: 20 }).notNull().default("unverified"),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    twoFactorSecret: varchar("two_factor_secret", { length: 64 }).default(""),
    twoFactorPending: varchar("two_factor_pending", { length: 64 }).default(""),
    emailVerified: boolean("email_verified").notNull().default(false),
    emailToken: varchar("email_token", { length: 80 }).default(""),
    aiMode: varchar("ai_mode", { length: 20 }).notNull().default("signal"), // signal | assisted | auto
    plan: varchar("plan", { length: 20 }).notNull().default("free"), // free | premium
    premiumUntil: timestamp("premium_until"),
    accountMode: varchar("account_mode", { length: 10 }).notNull().default("live"), // live | demo
    demoBalance: numeric("demo_balance", { precision: 18, scale: 2 }).notNull().default("10000"), // virtual practice funds
    avatarUrl: text("avatar_url").default(""),
    referralCode: varchar("referral_code", { length: 20 }).notNull().unique(),
    referredBy: integer("referred_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_users_referred_by").on(t.referredBy)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 100 }).notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (t) => [index("idx_sessions_user").on(t.userId), index("idx_sessions_expires").on(t.expiresAt)]
);

export const wallets = pgTable(
  "wallets",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    asset: varchar("asset", { length: 20 }).notNull(),
    available: numeric("available", { precision: 24, scale: 8 }).notNull().default("0"),
    pending: numeric("pending", { precision: 24, scale: 8 }).notNull().default("0"),
    locked: numeric("locked", { precision: 24, scale: 8 }).notNull().default("0"),
  },
  (t) => [uniqueIndex("uq_wallet_user_asset").on(t.userId, t.asset)]
);

export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 30 }).notNull(),
    method: varchar("method", { length: 50 }).default(""),
    asset: varchar("asset", { length: 20 }).notNull().default("USDT"),
    amount: numeric("amount", { precision: 24, scale: 8 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reference: varchar("reference", { length: 100 }).default(""),
    note: text("note").default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("idx_tx_user").on(t.userId),
    index("idx_tx_status").on(t.status),
    index("idx_tx_type").on(t.type),
  ]
);

export const positions = pgTable(
  "positions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    symbol: varchar("symbol", { length: 30 }).notNull(),
    side: varchar("side", { length: 10 }).notNull(),
    orderType: varchar("order_type", { length: 20 }).notNull().default("market"),
    size: numeric("size", { precision: 24, scale: 8 }).notNull(),
    entryPrice: numeric("entry_price", { precision: 24, scale: 8 }).notNull(),
    leverage: integer("leverage").notNull().default(1),
    stopLoss: numeric("stop_loss", { precision: 24, scale: 8 }),
    takeProfit: numeric("take_profit", { precision: 24, scale: 8 }),
    triggerPrice: numeric("trigger_price", { precision: 24, scale: 8 }), // for pending limit/stop orders
    margin: numeric("margin", { precision: 24, scale: 8 }).notNull().default("0"), // actual reserved margin
    signalId: integer("signal_id"), // if opened by following a signal
    status: varchar("status", { length: 10 }).notNull().default("open"), // pending | open | closed | cancelled
    pnl: numeric("pnl", { precision: 24, scale: 8 }).notNull().default("0"),
    openedAt: timestamp("opened_at").notNull().defaultNow(),
    closedAt: timestamp("closed_at"),
  },
  (t) => [index("idx_pos_user_status").on(t.userId, t.status)]
);

export const bots = pgTable("bots", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  description: text("description").notNull(),
  apy: numeric("apy", { precision: 8, scale: 2 }).notNull().default("0"),
  winRate: numeric("win_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  risk: varchar("risk", { length: 20 }).notNull().default("Medium"),
  minInvestment: numeric("min_investment", { precision: 18, scale: 2 }).notNull().default("100"),
  pairs: varchar("pairs", { length: 100 }).default(""),
  isActive: boolean("is_active").notNull().default(true),
});

export const userBots = pgTable(
  "user_bots",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    botId: integer("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    investment: numeric("investment", { precision: 18, scale: 2 }).notNull(),
    profit: numeric("profit", { precision: 18, scale: 2 }).notNull().default("0"),
    trades: integer("trades").notNull().default(0),
    wins: integer("wins").notNull().default(0),
    status: varchar("status", { length: 20 }).notNull().default("running"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    lastSettledAt: timestamp("last_settled_at").notNull().defaultNow(),
  },
  (t) => [index("idx_userbots_user").on(t.userId)]
);

export const stakingPlans = pgTable("staking_plans", {
  id: serial("id").primaryKey(),
  asset: varchar("asset", { length: 20 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  apy: numeric("apy", { precision: 6, scale: 2 }).notNull(),
  lockDays: integer("lock_days").notNull(),
  minAmount: numeric("min_amount", { precision: 18, scale: 2 }).notNull().default("50"),
});

export const userStakes = pgTable(
  "user_stakes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: integer("plan_id")
      .notNull()
      .references(() => stakingPlans.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    rewards: numeric("rewards", { precision: 18, scale: 8 }).notNull().default("0"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    endsAt: timestamp("ends_at").notNull(),
  },
  (t) => [index("idx_userstakes_user").on(t.userId)]
);

export const traders = pgTable("traders", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  avatar: text("avatar").default(""),
  roi: numeric("roi", { precision: 8, scale: 2 }).notNull().default("0"),
  winRate: numeric("win_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  drawdown: numeric("drawdown", { precision: 5, scale: 2 }).notNull().default("0"),
  followers: integer("followers").notNull().default(0),
  totalAssets: numeric("total_assets", { precision: 18, scale: 2 }).notNull().default("0"),
  strategy: varchar("strategy", { length: 100 }).default(""),
  bio: text("bio").default(""),
  minCopy: numeric("min_copy", { precision: 18, scale: 2 }).notNull().default("5"),
});

export const copyFollows = pgTable(
  "copy_follows",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    traderId: integer("trader_id")
      .notNull()
      .references(() => traders.id, { onDelete: "cascade" }),
    allocation: numeric("allocation", { precision: 18, scale: 2 }).notNull(),
    profit: numeric("profit", { precision: 18, scale: 2 }).notNull().default("0"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    lastSettledAt: timestamp("last_settled_at").notNull().defaultNow(),
  },
  (t) => [index("idx_copy_user").on(t.userId)]
);

export const posts = pgTable(
  "posts",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    authorName: varchar("author_name", { length: 255 }).notNull(),
    content: text("content").notNull(),
    symbol: varchar("symbol", { length: 30 }).default(""),
    sentiment: varchar("sentiment", { length: 20 }).default("neutral"),
    likes: integer("likes").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_posts_created").on(t.createdAt)]
);

export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  authorName: varchar("author_name", { length: 255 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const signals = pgTable("signals", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 30 }).notNull(),
  market: varchar("market", { length: 30 }).notNull().default("Crypto"),
  action: varchar("action", { length: 10 }).notNull(),
  confidence: integer("confidence").notNull().default(50),
  entry: numeric("entry", { precision: 24, scale: 8 }).notNull(),
  stopLoss: numeric("stop_loss", { precision: 24, scale: 8 }).notNull(),
  takeProfit: numeric("take_profit", { precision: 24, scale: 8 }).notNull(),
  riskReward: varchar("risk_reward", { length: 20 }).default(""),
  strategy: varchar("strategy", { length: 50 }).default(""),
  reasoning: text("reasoning").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | closed | cancelled
  outcome: varchar("outcome", { length: 20 }).notNull().default("pending"), // pending | win | loss | breakeven
  resultPct: numeric("result_pct", { precision: 8, scale: 2 }).notNull().default("0"),
  tier: varchar("tier", { length: 20 }).notNull().default("free"), // free | premium
  closedAt: timestamp("closed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const faqs = pgTable("faqs", {
  id: serial("id").primaryKey(),
  category: varchar("category", { length: 50 }).notNull().default("General"),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  role: varchar("role", { length: 100 }).default(""),
  avatar: text("avatar").default(""),
  rating: integer("rating").notNull().default(5),
  profit: varchar("profit", { length: 50 }).default(""),
  content: text("content").notNull(),
});

export const agentDecisions = pgTable(
  "agent_decisions",
  {
    id: serial("id").primaryKey(),
    agent: varchar("agent", { length: 60 }).notNull(),
    symbol: varchar("symbol", { length: 30 }).default(""),
    action: varchar("action", { length: 20 }).notNull(), // scan | buy | sell | hold | block | rebalance | alert
    confidence: integer("confidence").notNull().default(50),
    condition: varchar("condition", { length: 40 }).default(""), // trending | sideways | volatile
    detail: text("detail").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_agent_decisions_created").on(t.createdAt)]
);

export const kycSubmissions = pgTable(
  "kyc_submissions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    docType: varchar("doc_type", { length: 40 }).notNull(),
    docNumber: varchar("doc_number", { length: 80 }).notNull(),
    fullLegalName: varchar("full_legal_name", { length: 200 }).notNull(),
    dateOfBirth: varchar("date_of_birth", { length: 20 }).default(""),
    fileName: varchar("file_name", { length: 255 }).default(""),
    fileData: text("file_data").default(""), // base64 thumbnail / reference
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | approved | rejected
    note: text("note").default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_kyc_user").on(t.userId)]
);

export const riskSettings = pgTable("risk_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  maxRiskPerTrade: numeric("max_risk_per_trade", { precision: 5, scale: 2 }).notNull().default("2"),
  dailyLossLimit: numeric("daily_loss_limit", { precision: 14, scale: 2 }).notNull().default("500"),
  weeklyLossLimit: numeric("weekly_loss_limit", { precision: 14, scale: 2 }).notNull().default("2000"),
  maxDrawdown: numeric("max_drawdown", { precision: 5, scale: 2 }).notNull().default("25"),
  maxOpenTrades: integer("max_open_trades").notNull().default(10),
  maxLeverage: integer("max_leverage").notNull().default(20),
});

export const newsItems = pgTable("news_items", {
  id: serial("id").primaryKey(),
  headline: text("headline").notNull(),
  source: varchar("source", { length: 80 }).notNull(),
  asset: varchar("asset", { length: 30 }).default(""),
  sentiment: varchar("sentiment", { length: 20 }).notNull().default("neutral"),
  bullish: integer("bullish").notNull().default(50),
  bearish: integer("bearish").notNull().default(50),
  impact: varchar("impact", { length: 20 }).notNull().default("medium"), // low | medium | high
  summary: text("summary").default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const economicEvents = pgTable("economic_events", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 160 }).notNull(),
  country: varchar("country", { length: 60 }).notNull(),
  currency: varchar("currency", { length: 10 }).default(""),
  impact: varchar("impact", { length: 20 }).notNull().default("medium"),
  forecast: varchar("forecast", { length: 40 }).default(""),
  previous: varchar("previous", { length: 40 }).default(""),
  eventTime: timestamp("event_time").notNull(),
});

// ---- Payments: single source of truth for deposits & withdrawals ----
// The `reference` column is UNIQUE — this is the core idempotency guard that
// makes duplicate Paystack webhooks / crypto tx-hash submissions impossible.
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 20 }).notNull(), // paystack | crypto
    method: varchar("method", { length: 30 }).notNull(), // card | mobile_money | bank | crypto
    direction: varchar("direction", { length: 12 }).notNull(), // deposit | withdrawal
    asset: varchar("asset", { length: 20 }).notNull(), // USDT | BTC | ETH | USDC ...
    network: varchar("network", { length: 30 }).default(""),
    currency: varchar("currency", { length: 10 }).notNull().default("USD"),
    amount: numeric("amount", { precision: 24, scale: 8 }).notNull(), // credited asset amount
    fiatAmount: numeric("fiat_amount", { precision: 18, scale: 2 }).default("0"),
    reference: varchar("reference", { length: 120 }).notNull().unique(), // paystack ref OR tx hash OR internal id
    address: varchar("address", { length: 200 }).default(""),
    confirmations: integer("confirmations").notNull().default(0),
    requiredConfirmations: integer("required_confirmations").notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | verified | credited | rejected | failed | processing | completed
    verified: boolean("verified").notNull().default(false),
    note: text("note").default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("idx_payments_user").on(t.userId),
    index("idx_payments_status").on(t.status),
    index("idx_payments_direction").on(t.direction),
  ]
);

// Deterministic per-user deposit addresses (unique per user+asset+network).
export const paymentAddresses = pgTable(
  "payment_addresses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    asset: varchar("asset", { length: 20 }).notNull(),
    network: varchar("network", { length: 30 }).notNull(),
    address: varchar("address", { length: 200 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_addr_user_asset_network").on(t.userId, t.asset, t.network)]
);

// Practice trades — completely isolated from the live money engine. Settles
// against users.demoBalance (virtual funds), never the real wallets.
export const demoTrades = pgTable(
  "demo_trades",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    symbol: varchar("symbol", { length: 30 }).notNull(),
    side: varchar("side", { length: 10 }).notNull(),
    size: numeric("size", { precision: 24, scale: 8 }).notNull(),
    entryPrice: numeric("entry_price", { precision: 24, scale: 8 }).notNull(),
    leverage: integer("leverage").notNull().default(1),
    margin: numeric("margin", { precision: 18, scale: 2 }).notNull(),
    stopLoss: numeric("stop_loss", { precision: 24, scale: 8 }),
    takeProfit: numeric("take_profit", { precision: 24, scale: 8 }),
    status: varchar("status", { length: 10 }).notNull().default("open"), // open | closed
    pnl: numeric("pnl", { precision: 18, scale: 2 }).notNull().default("0"),
    openedAt: timestamp("opened_at").notNull().defaultNow(),
    closedAt: timestamp("closed_at"),
  },
  (t) => [index("idx_demo_user_status").on(t.userId, t.status)]
);

export type User = typeof users.$inferSelect;
export type Bot = typeof bots.$inferSelect;
export type Trader = typeof traders.$inferSelect;
export type Signal = typeof signals.$inferSelect;
export type Position = typeof positions.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type AgentDecision = typeof agentDecisions.$inferSelect;
export type NewsItem = typeof newsItems.$inferSelect;
export type EconomicEvent = typeof economicEvents.$inferSelect;
export type Payment = typeof payments.$inferSelect;
