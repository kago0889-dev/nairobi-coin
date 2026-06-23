import { requireUser } from "@/lib/auth";
import { CRYPTO_ASSETS, isCryptoAsset, getOrCreateDepositAddress } from "@/lib/payments";
import { parseJson, oneOf, str, ValidationError } from "@/lib/validate";

// Returns (and lazily creates) a unique deposit address for the user/asset/network.
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const asset = oneOf(body.asset, "Asset", Object.keys(CRYPTO_ASSETS) as (keyof typeof CRYPTO_ASSETS)[]);
    if (!isCryptoAsset(asset)) return Response.json({ error: "Unsupported asset" }, { status: 400 });
    const networks = CRYPTO_ASSETS[asset].networks as readonly string[];
    const network = str(body.network ?? networks[0], "Network", { max: 40 });
    if (!networks.includes(network)) return Response.json({ error: "Invalid network for asset" }, { status: 400 });

    const address = await getOrCreateDepositAddress(user.id, asset, network);
    return Response.json({
      ok: true,
      address,
      asset,
      network,
      requiredConfirmations: CRYPTO_ASSETS[asset].requiredConfirmations,
    });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "Could not get address" }, { status: 500 });
  }
}
