// Which cards on a table were forged (engine/custom-cards.mjs): a light helper for the shell's Personnel records, so
// they never load the Forge's rules and effect programs (docs/performance-audit.md). app/forge/forge-five.ts re-exports it.

/** The catalog IDs of the forged cards on a table: they have no card stamps or favourites. */
export const forgedCardIds = (table: { customCards?: unknown[] } | null | undefined) => new Set(((table?.customCards ?? []) as { catalogId?: string }[]).map((spec) => String(spec?.catalogId)));
