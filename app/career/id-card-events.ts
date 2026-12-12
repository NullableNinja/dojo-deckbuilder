// Opening the Field Agent ID card from anywhere (Settings › Your saves, search, the sign-in reminder): the card lives in
// the app shell, so pages dispatch this event and the shell opens it at the asked-for face.
export const OPEN_ID_CARD_EVENT = "paper-fu:open-id-card";
export type OpenIdCardDetail = { face: "front" | "back" };
export const openIdCard = (detail: OpenIdCardDetail) => window.dispatchEvent(new CustomEvent<OpenIdCardDetail>(OPEN_ID_CARD_EVENT, { detail }));
