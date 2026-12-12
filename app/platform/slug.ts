/** A stable, address-safe id: "Focus Cost" → "focus-cost", "H.I.Y.A.H." → "h-i-y-a-h", "DDB-RUL-006" → "ddb-rul-006". */
export const slugOf = (text: string) => text.toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
