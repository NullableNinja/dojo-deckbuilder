// The lowercase, dash-separated slug that names a fighter's art folder (and a pose's file name). Pure.
export function presentationSlug(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
