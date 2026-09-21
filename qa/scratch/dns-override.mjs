// ACT Fibernet (and other Indian ISPs) DNS-hijack *.supabase.co to a
// government block page (IT Act 2000, HTTP 451) instead of resolving it -
// even against 8.8.8.8/1.1.1.1, since the hijack intercepts the query
// transparently. Real IP confirmed via Cloudflare DoH (1.1.1.1/dns-query).
// Import this before any fetch/https call that touches Supabase.
import dns from "node:dns";

const OVERRIDES = {
  "kzuvsgxqanawydghfqqp.supabase.co": "104.18.38.10",
};

const originalLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  const override = OVERRIDES[hostname];
  if (!override) return originalLookup(hostname, options, callback);
  const cb = typeof options === "function" ? options : callback;
  const wantAll = typeof options === "object" && options?.all;
  if (wantAll) return cb(null, [{ address: override, family: 4 }]);
  return cb(null, override, 4);
};
