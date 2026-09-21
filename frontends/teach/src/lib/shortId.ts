// Every user id is the Supabase auth UUID - not something anyone can read out
// loud or search by as-is. This derives a short, human-referenceable code
// (last 5 hex chars, capitalized) purely for display/search convenience; it is
// NOT guaranteed unique on its own (collisions are possible across a large
// user base) and must never be used as a lookup key server-side, only as a
// client-side label/search aid alongside the real id.
export function shortId(id: string | null | undefined): string {
    if (!id) return "-----";
    return id.slice(-5).toUpperCase();
}
