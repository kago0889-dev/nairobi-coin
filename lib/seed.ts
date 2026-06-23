import { db } from "@/db";
import {
  users,
  bots,
  traders,
  stakingPlans,
  signals,
  faqs,
  testimonials,
  wallets,
  posts,
  newsItems,
  economicEvents,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { sql } from "drizzle-orm";

let seeded = false;

// Copy-trading roster. Minimum copy amount starts at $5 and increases gradually
// from the first trader to the last.
export const TRADER_ROSTER = [
  { name: "CEO Gatimu", roi: "318.40", winRate: "79.20", drawdown: "11.80", followers: 14200, totalAssets: "2450000", strategy: "Swing / Trend", bio: "Lead strategist. Disciplined BTC & gold swing trader.", minCopy: "5" },
  { name: "Amin FX", roi: "276.10", winRate: "81.50", drawdown: "9.40", followers: 11800, totalAssets: "1890000", strategy: "Forex Scalping", bio: "High-precision forex scalper on majors.", minCopy: "10" },
  { name: "Pizzo FX", roi: "302.70", winRate: "76.30", drawdown: "13.20", followers: 10400, totalAssets: "1650000", strategy: "Momentum", bio: "Momentum specialist riding strong intraday moves.", minCopy: "15" },
  { name: "Blue Bull FX", roi: "244.90", winRate: "83.10", drawdown: "7.90", followers: 9600, totalAssets: "1420000", strategy: "Breakout", bio: "Patient breakout trader, tight risk control.", minCopy: "25" },
  { name: "Flossin", roi: "361.20", winRate: "72.60", drawdown: "18.40", followers: 13100, totalAssets: "2100000", strategy: "Aggressive Day Trading", bio: "Aggressive day trader chasing volatility.", minCopy: "40" },
  { name: "Deleon FX", roi: "229.50", winRate: "84.70", drawdown: "6.80", followers: 8700, totalAssets: "1280000", strategy: "Mean Reversion", bio: "Calm reversion trader, steady compounding.", minCopy: "60" },
  { name: "Kafuri FX", roi: "287.30", winRate: "77.90", drawdown: "12.60", followers: 9200, totalAssets: "1390000", strategy: "Swing", bio: "Multi-day swing setups across FX & indices.", minCopy: "85" },
  { name: "Thee Pluto", roi: "344.80", winRate: "74.10", drawdown: "16.10", followers: 15600, totalAssets: "2380000", strategy: "Crypto Momentum", bio: "Crypto momentum trader with a big following.", minCopy: "120" },
  { name: "Ainesh", roi: "198.60", winRate: "86.20", drawdown: "5.90", followers: 7400, totalAssets: "1050000", strategy: "DCA / Yield", bio: "Conservative compounder, lowest drawdown.", minCopy: "160" },
  { name: "Sammy Boy Kenya", roi: "312.10", winRate: "75.80", drawdown: "14.30", followers: 12800, totalAssets: "1980000", strategy: "Trend Following", bio: "Trend follower riding macro waves on gold & crypto.", minCopy: "200" },
];

// Upsert the roster by id so renames/min-copy changes apply without breaking FKs.
async function syncTraders() {
  try {
    for (let i = 0; i < TRADER_ROSTER.length; i++) {
      const id = i + 1;
      const t = TRADER_ROSTER[i];
      const existing = await db.select().from(traders).where(sql`${traders.id} = ${id}`).limit(1);
      if (existing.length > 0) {
        await db.update(traders).set(t).where(sql`${traders.id} = ${id}`);
      } else {
        await db.insert(traders).values(t);
      }
    }
  } catch {
    // table not ready
  }
}

export async function ensureSeed() {
  if (seeded) return;
  // Idempotently seed market intelligence content (safe to run repeatedly).
  await ensureMarketContent();
  await syncTraders();
  try {
    const existing = await db.select({ c: sql<number>`count(*)` }).from(bots);
    if (Number(existing[0]?.c ?? 0) > 0) {
      seeded = true;
      return;
    }
  } catch {
    return; // table not ready yet
  }

  // --- Admin user (credentials configurable via env for production) ---
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@nairobicoinfx.com").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@12345";
  const adminExists = await db
    .select()
    .from(users)
    .where(sql`${users.email} = ${adminEmail}`)
    .limit(1);
  let adminId: number;
  if (adminExists.length === 0) {
    const [admin] = await db
      .insert(users)
      .values({
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        fullName: "Super Admin",
        role: "admin",
        status: "active",
        country: "Kenya",
        kycStatus: "verified",
        referralCode: "NCFXADMIN",
      })
      .returning();
    adminId = admin.id;
  } else {
    adminId = adminExists[0].id;
  }

  // --- Test account (for trying the platform). Starts with a test balance so
  // you can immediately test trading, bots, copy & signals. ---
  const testEmail = "test@nairobicoinfx.com";
  const testExists = await db.select().from(users).where(sql`${users.email} = ${testEmail}`).limit(1);
  if (testExists.length === 0) {
    const [t] = await db
      .insert(users)
      .values({
        email: testEmail,
        passwordHash: hashPassword("Test@12345"),
        fullName: "Test Account",
        role: "user",
        status: "active",
        country: "Kenya",
        kycStatus: "verified",
        emailVerified: true,
        referralCode: "NCFXTEST",
      })
      .returning();
    await db.insert(wallets).values([
      { userId: t.id, asset: "USDT", available: "1000", pending: "0", locked: "0" },
      { userId: t.id, asset: "BTC", available: "0", pending: "0", locked: "0" },
      { userId: t.id, asset: "ETH", available: "0", pending: "0", locked: "0" },
    ]);
  }

  // --- 10 Trading Bots ---
  await db.insert(bots).values([
    { name: "Lamu Yield", type: "DCA", description: "Conservative yield bot pairing staking rewards with measured spot accumulation. Great for beginners.", apy: "48.70", winRate: "90.20", risk: "Low", minInvestment: "10", pairs: "USDT, ADA/USDT" },
    { name: "Savannah Grid", type: "Grid", description: "Classic grid strategy that profits from sideways volatility across major altcoins.", apy: "96.50", winRate: "81.00", risk: "Low", minInvestment: "15", pairs: "SOL/USDT, BNB/USDT" },
    { name: "Kilimanjaro DCA", type: "DCA", description: "Dollar-cost-averaging accumulator designed for long-term BTC & gold positions.", apy: "64.20", winRate: "88.40", risk: "Low", minInvestment: "20", pairs: "BTC/USDT, XAU/USD" },
    { name: "Rift Valley Reversion", type: "Grid", description: "Mean-reversion grid that fades overextended moves on high-cap crypto.", apy: "112.60", winRate: "77.80", risk: "Medium", minInvestment: "30", pairs: "ETH/USDT, SOL/USDT" },
    { name: "Nairobi Falcon", type: "AI", description: "Adaptive deep-learning bot that trades BTC & ETH using multi-timeframe momentum and sentiment fusion.", apy: "182.40", winRate: "74.20", risk: "Medium", minInvestment: "50", pairs: "BTC/USDT, ETH/USDT" },
    { name: "Tsavo Trend", type: "AI", description: "Trend-following neural net that rides extended moves on indices and stocks.", apy: "148.90", winRate: "70.30", risk: "Medium", minInvestment: "75", pairs: "NAS100, SPX500" },
    { name: "Mombasa Breakout", type: "Scalping", description: "Volatility breakout bot that enters on confirmed range expansions.", apy: "166.40", winRate: "65.90", risk: "High", minInvestment: "100", pairs: "BTC/USDT, NVDA" },
    { name: "Maasai Momentum", type: "Scalping", description: "High-frequency scalper capturing micro-trends on liquid forex pairs.", apy: "210.30", winRate: "68.50", risk: "High", minInvestment: "150", pairs: "EUR/USD, GBP/USD" },
    { name: "Equator Quant", type: "AI", description: "Multi-strategy quant ensemble that rotates capital between trend, reversion & arb regimes.", apy: "234.10", winRate: "72.60", risk: "High", minInvestment: "200", pairs: "Portfolio" },
    { name: "Serengeti Arb", type: "Arbitrage", description: "Cross-exchange arbitrage engine exploiting price gaps with near-zero directional risk.", apy: "73.80", winRate: "92.10", risk: "Low", minInvestment: "300", pairs: "Multi-exchange" },
  ]);

  // --- Traders for copy trading (synced via TRADER_ROSTER) ---
  await db.insert(traders).values(TRADER_ROSTER);

  // --- Staking plans ---
  await db.insert(stakingPlans).values([
    { asset: "USDT", name: "Flexible USDT", apy: "8.50", lockDays: 0, minAmount: "50" },
    { asset: "USDT", name: "USDT 30-Day Lock", apy: "14.00", lockDays: 30, minAmount: "100" },
    { asset: "BTC", name: "BTC 60-Day Vault", apy: "6.20", lockDays: 60, minAmount: "0.01" },
    { asset: "ETH", name: "ETH Staking Pro", apy: "9.80", lockDays: 90, minAmount: "0.1" },
    { asset: "SOL", name: "SOL High-Yield", apy: "18.40", lockDays: 120, minAmount: "1" },
  ]);

  // --- AI Signals ---
  await db.insert(signals).values([
    { symbol: "BTC/USDT", market: "Crypto", action: "buy", confidence: 82, entry: "67250", stopLoss: "65800", takeProfit: "70400", riskReward: "1:2.2", strategy: "Trend Following", reasoning: "Price reclaimed the 50-EMA on the 4H with rising volume and bullish RSI divergence. Sentiment is net positive and funding remains neutral, favoring continuation toward the prior swing high." },
    { symbol: "ETH/USDT", market: "Crypto", action: "buy", confidence: 71, entry: "3520", stopLoss: "3410", takeProfit: "3760", riskReward: "1:2.1", strategy: "Breakout", reasoning: "Compression breakout above the descending trendline. Volume confirms participation; invalidation sits below the consolidation low." },
    { symbol: "EUR/USD", market: "Forex", action: "sell", confidence: 64, entry: "1.0856", stopLoss: "1.0910", takeProfit: "1.0750", riskReward: "1:1.9", strategy: "Mean Reversion", reasoning: "Pair is overextended at the upper Bollinger band into a key supply zone ahead of US data. Bearish rejection candle supports a fade." },
    { symbol: "XAU/USD", market: "Commodities", action: "hold", confidence: 55, entry: "2345", stopLoss: "2300", takeProfit: "2410", riskReward: "1:1.4", strategy: "Swing", reasoning: "Gold is mid-range with mixed momentum. Wait for a decisive break of 2360 resistance or 2320 support before committing risk." },
    { symbol: "NAS100", market: "Indices", action: "buy", confidence: 77, entry: "18320", stopLoss: "18020", takeProfit: "18950", riskReward: "1:2.1", strategy: "Momentum", reasoning: "Tech leadership remains strong; index is holding above the rising 20-day average with constructive breadth." },
  ]);

  // --- FAQs ---
  await db.insert(faqs).values([
    { category: "Deposits", question: "How do I deposit funds?", answer: "Go to Wallet → Deposit and choose crypto, bank transfer, mobile money, or card. Crypto deposits credit after network confirmations; fiat methods are reviewed by our team.", sortOrder: 1 },
    { category: "Withdrawals", question: "How long do withdrawals take?", answer: "Crypto withdrawals are processed within minutes after verification. Bank and mobile money payouts typically settle within 1 business day after fraud checks pass.", sortOrder: 2 },
    { category: "Security", question: "How are my funds protected?", answer: "We use cold storage, multi-signature wallets, withdrawal verification, device tracking, and optional two-factor authentication on every account.", sortOrder: 3 },
    { category: "Fees", question: "What are your trading fees?", answer: "Spot trading starts at 0.10% maker / 0.10% taker. Futures start at 0.02% / 0.05%. Bots and copy trading charge a transparent performance fee only on profits.", sortOrder: 4 },
    { category: "KYC", question: "Do I need to verify my identity?", answer: "Basic trading is available immediately. To unlock higher limits and fiat withdrawals, complete KYC by uploading a government ID and a selfie in your dashboard.", sortOrder: 5 },
  ]);

  // --- Testimonials ---
  await db.insert(testimonials).values([
    { name: "David Kamau", role: "Full-time trader, Nairobi", rating: 5, profit: "+312%", content: "The copy trading and AI signals completely changed my results. Withdrawals are fast and the platform feels institutional-grade." },
    { name: "Sarah Achieng", role: "Crypto investor", rating: 5, profit: "+148%", content: "I started with the Savannah Grid bot and the passive returns have been consistent. The dashboard is the cleanest I've used." },
    { name: "Michael Otieno", role: "Forex swing trader", rating: 5, profit: "+97%", content: "Risk controls on the AI engine are excellent. It tells me exactly why it took a trade and respects my daily loss limits." },
    { name: "Grace Wambui", role: "Part-time trader", rating: 4, profit: "+64%", content: "Staking plus referrals gives me income even when I'm not trading. Support has been responsive every time." },
  ]);

  // --- Social posts ---
  await db.insert(posts).values([
    { userId: adminId, authorName: "Amani Kibet", content: "BTC just reclaimed the 50-EMA on the 4H with strong volume. Watching for continuation toward 70K. Risk defined below 65.8K. 🚀", symbol: "BTC/USDT", sentiment: "bullish", likes: 142 },
    { userId: adminId, authorName: "Zuri Mwangi", content: "EUR/USD looking heavy into US data. Fading the rally with a tight stop above 1.0910.", symbol: "EUR/USD", sentiment: "bearish", likes: 88 },
    { userId: adminId, authorName: "Jabari Otieno", content: "SOL momentum is insane right now. Trimming some into strength and trailing my stop. Manage risk, don't get greedy. 🧠", symbol: "SOL/USDT", sentiment: "bullish", likes: 211 },
    { userId: adminId, authorName: "Neema Wanjiku", content: "Reminder: consistency beats home runs. My DCA bot quietly compounded another solid week. 📈", symbol: "", sentiment: "neutral", likes: 64 },
  ]);

  seeded = true;
}

let marketContentSeeded = false;
async function ensureMarketContent() {
  if (marketContentSeeded) return;
  try {
    const n = await db.select({ c: sql<number>`count(*)` }).from(newsItems);
    if (Number(n[0]?.c ?? 0) === 0) {
      await db.insert(newsItems).values([
        { headline: "Spot Bitcoin ETFs see record weekly inflows", source: "Reuters", asset: "BTC/USDT", sentiment: "bullish", bullish: 78, bearish: 22, impact: "high", summary: "Institutional demand accelerates as ETF products absorb supply, tightening float." },
        { headline: "Ethereum core devs confirm next upgrade timeline", source: "CoinDesk", asset: "ETH/USDT", sentiment: "bullish", bullish: 68, bearish: 32, impact: "medium", summary: "Scalability improvements expected to lower fees and boost network activity." },
        { headline: "US Dollar firms ahead of key inflation print", source: "Bloomberg", asset: "EUR/USD", sentiment: "bearish", bullish: 35, bearish: 65, impact: "high", summary: "Traders position defensively into CPI; EUR/USD pressured near resistance." },
        { headline: "Gold holds gains on safe-haven demand", source: "FT", asset: "XAU/USD", sentiment: "bullish", bullish: 60, bearish: 40, impact: "medium", summary: "Geopolitical uncertainty supports bullion despite a stronger dollar." },
        { headline: "Tech mega-caps lead equity indices higher", source: "WSJ", asset: "NAS100", sentiment: "bullish", bullish: 72, bearish: 28, impact: "medium", summary: "AI-driven earnings optimism keeps breadth constructive on the Nasdaq." },
        { headline: "Regulators signal clearer crypto framework", source: "The Block", asset: "BTC/USDT", sentiment: "neutral", bullish: 52, bearish: 48, impact: "high", summary: "Policy clarity could reduce tail risk but near-term reaction muted." },
      ]);
    }
    const e = await db.select({ c: sql<number>`count(*)` }).from(economicEvents);
    if (Number(e[0]?.c ?? 0) === 0) {
      const now = Date.now();
      const h = 3600000;
      await db.insert(economicEvents).values([
        { title: "US CPI (YoY)", country: "United States", currency: "USD", impact: "high", forecast: "3.2%", previous: "3.4%", eventTime: new Date(now + 4 * h) },
        { title: "FOMC Interest Rate Decision", country: "United States", currency: "USD", impact: "high", forecast: "5.50%", previous: "5.50%", eventTime: new Date(now + 26 * h) },
        { title: "ECB Press Conference", country: "Eurozone", currency: "EUR", impact: "high", forecast: "—", previous: "—", eventTime: new Date(now + 28 * h) },
        { title: "UK GDP (QoQ)", country: "United Kingdom", currency: "GBP", impact: "medium", forecast: "0.3%", previous: "0.1%", eventTime: new Date(now + 50 * h) },
        { title: "US Non-Farm Payrolls", country: "United States", currency: "USD", impact: "high", forecast: "180K", previous: "175K", eventTime: new Date(now + 72 * h) },
        { title: "Crude Oil Inventories", country: "United States", currency: "USD", impact: "low", forecast: "-1.2M", previous: "0.7M", eventTime: new Date(now + 8 * h) },
      ]);
    }
    marketContentSeeded = true;
  } catch {
    // tables not ready yet
  }
}
