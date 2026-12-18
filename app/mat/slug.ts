// The lowercase, dash-separated slug that names a fighter's art folder (and a pose's file name). Pure.
export function presentationSlug(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// A sprite folder named differently from its card's slug (the loader and the art counts both read this).
const SPRITE_FOLDER_OWNERS: Record<string, string> = { "coupon-carl": "coupon-carl-black-belt-in-fine-print" };

/** The fighter slug a sprites folder belongs to: itself, unless the folder is named differently from its card. */
export function spriteFolderOwner(folder: string) {
  return SPRITE_FOLDER_OWNERS[folder] ?? folder;
}
