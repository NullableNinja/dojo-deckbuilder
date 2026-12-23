// The one way a pay amount is printed: whole numbers with thousands commas ("1,350 Merit", "6,000"), the same in every
// locale, so the Timesheet's rooms, the full-pay meter, a result and a win's forecast all read alike.

/** `value` as the game prints Merit, Petty Cash, tickets and levels' worth: "1,350". */
export const formatAmount = (value: number): string => value.toLocaleString("en-US");
