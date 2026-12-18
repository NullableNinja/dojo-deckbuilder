// The Memo of the Day's line as Today shows it: the twist alone, without the notice's "Today: <title> - " lead-in
// (the title is printed under it). A title may hold a hyphen ("All-Hands Meeting"), so the lead-in ends at " - ".
export const memoTwist = (line: string) => line.replace(/^Today: .+? - /, "");
