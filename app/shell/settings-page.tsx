"use client";

// #settings, behind the Field Agent menu: the You, Look, Play and Save tabs.
import { useFaceChoice } from "../cards/card-style";
import { useMediaQuery } from "../ui/use-media-query";
import { CareerStamp } from "../career/career-stamp";
import { SettingChoice, SettingRow, SettingsRows } from "./setting-rows";
import { ReminderRow } from "./reminder-setting";
import { HandLayoutSettings, useHandLayout } from "../mat/hand-layout-setting";
import { HAND_LAYOUT_WORDS } from "../mat/hand-layouts";
import { CardStyleSettings } from "../cards/card-style-settings";
import { ProfileSave } from "../platform/profile-save";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import { SettingsScreen } from "./settings-screen";
import { GuidedToursSettings } from "../learn/tour/guided-tours";

type SettingsTab = "you" | "look" | "play" | "save";
const SETTINGS_TABS: PageTab<SettingsTab>[] = [
  { id: "you", label: "You", hint: "Name, avatar, record" },
  { id: "look", label: "Look", hint: "Cards, colour, light" },
  { id: "play", label: "Play", hint: "Hand, motion, sound, tours" },
  { id: "save", label: "Your saves", hint: "Back up, move" },
];
/** A Settings tab named in the address, or nothing when the address names none (or one that is not a tab). */
const settingsTabOf = (named: string | undefined): SettingsTab | undefined => SETTINGS_TABS.find((entry) => entry.id === named)?.id;
/** Each tab's address. "Your saves" keeps its own, #save, which the Field Agent menu and transfer links use. */
const settingsRoute = (tab: SettingsTab): SiteRoute => (tab === "save" ? { page: "save" } : { page: "settings", tab });
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import { AgentAvatar } from "../platform/agent-avatar";
import type { AvatarPicture, PictureSource } from "../platform/avatar-picture";
import { PictureSettings } from "../platform/picture-settings";

const PICTURE_WORDS: Record<PictureSource, string> = { "built-in": "Fighter avatar", "sign-in": "Sign-in photo", gravatar: "Gravatar", upload: "Your own picture" };
import { careerStore, economy, walletOf } from "../career/career";
import { CareerRecord } from "../career/career-record";
import { readPersonalRecord } from "../career/personal-record";
import { RULE_CHAPTERS } from "../learn/rule-chapters";
import { navigate, replaceRoute, type PlaySetting, type SiteRoute } from "./routing";
import { LockedEntry, useOpensAt } from "../play/mode-link";
import { useCareer } from "../career/use-career";
import { useCareerSummary } from "../career/career-ui";
import { WardrobeRow } from "../collection/wardrobe";
import "./settings-record.css";
import "./settings-hero.css";
import { playFoley, setFoleySettings, useFoleySettings } from "../ui/paper-foley";
import { comboOffersOpenAtOnce, commentaryEnabled } from "../platform/local-toggle";
import { ACCENT_OPTIONS, AVATAR_OPTIONS, DEFAULT_USER_PREFERENCES, type AccentKey, type AvatarKey, type PresentationPreferences, type ThemeChoice } from "../platform/user-preferences";
import { AgentHandle, AgentNameForm } from "../platform/agent-name-form";
import type { AgentIdentity } from "../platform/agent-identity.ts";
import type { ScreenNameCheck } from "../platform/screen-name.ts";
import { cloudEnabled } from "../platform/cloud-config";
import { OfflineSettings } from "./offline-settings";
import { formatAmount } from "../ui/amount.ts";

type Theme = "light" | "dark";

type SettingsPageProps = { /** A transfer code from a #save/<code> link, ready to load. */ saveCode?: string; /** Opened as #save ("Your saves" in the Field Agent menu): start on that tab. */ openSaves?: boolean; /** The tab the address names (#settings/look). */ routeTab?: string; routeSetting?: PlaySetting;
  theme: Theme;
  /** What the player picked: a fixed theme, or "system" to follow the device (the default). */
  themeChoice: ThemeChoice;
  onThemeChoice: (choice: ThemeChoice) => void;
  accent: AccentKey;
  agent: AgentIdentity;
  avatar: AvatarKey;
  /** The player's own picture over the avatar (app/platform/avatar-picture.ts), and what it draws now. */
  picture: AvatarPicture;
  pictureSrc: string | null;
  signInPhoto: string | null;
  onPictureChange: (picture: AvatarPicture) => void;
  presentationPreferences: PresentationPreferences;
  onAccentChange: (accent: AccentKey) => void;
  onRename: (typed: string) => ScreenNameCheck;
  onRollName: () => AgentIdentity;
  onAvatarChange: (avatar: AvatarKey) => void;
  onPresentationPreferencesChange: (preferences: Partial<PresentationPreferences>) => void;
  onToast: (toast: { kind?: "note" | "success" | "warning" | "stamp" | "critical"; eyebrow?: string; title: string; message?: string; duration?: number }) => void;
};

const ACCENT_HEX: Record<AccentKey, string> = {
  ember: "#c84c35",
  crimson: "#b20d30",
  "hot-pink": "#d62d70",
  cobalt: "#3f65a6",
  brass: "#b57d18",
  plum: "#79568c",
  guard: "#377b7d",
};
/** The Open Dojo switch (moved here from the Card Library's retired Packs tab): a preference, not a pack action. */
function OpenDojoSetting({ onToast }: { onToast: SettingsPageProps["onToast"] }) {
  const career = useCareer();
  if (career.status !== "career" || !career.state) return null;
  const on = career.state.openDojo;
  const choose = (next: boolean) => {
    if (next === on) return;
    careerStore.setOpenDojo(next);
    onToast(next
      ? { kind: "note", eyebrow: "Open Dojo", title: "Every card on loan", message: "Ordinary practice matches earn no Merit or tickets. Special events show their own rules.", duration: 3600 }
      : { kind: "stamp", eyebrow: "My Collection", title: "Back on the record", message: "Eligible career matches can earn Merit and Booster Tickets again.", duration: 3600 });
  };
  return <section className="settings-section paper-stack" aria-labelledby="open-dojo-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Collection</span><h2 id="open-dojo-title">My Collection or Open Dojo</h2><p>Open Dojo lends you every fighter, Boss and card. Ordinary practice pays no Merit or tickets. Check special events for their reward rules.</p></div></div>
    <div className="settings-choice-grid"><SettingChoice label="My Collection" detail="Eligible matches can earn Merit and tickets" selected={!on} onClick={() => choose(false)} /><SettingChoice label="Open Dojo" detail="Full catalog for everyday practice" selected={on} onClick={() => choose(true)} /></div>
  </section>;
}

const THEME_CHOICE_LABEL: Record<ThemeChoice, string> = { system: "Match this device", light: "Daylight dojo", dark: "After-hours dojo" };
const titleCase = (text: string) => text.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());


export default function SettingsPage({ theme, themeChoice, onThemeChoice, accent, agent, avatar, picture, pictureSrc, signInPhoto, onPictureChange, presentationPreferences, onAccentChange, onRename, onRollName, onAvatarChange, onPresentationPreferencesChange, onToast, saveCode, openSaves, routeTab, routeSetting }: SettingsPageProps) {
  const closePlaySetting = () => replaceRoute({ page: "settings", tab: "play" });
  const [savedNotice, setSavedNotice] = useState("Profile loaded from this browser.");
  const handLayout = useHandLayout();
  const deviceReduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const commentary = commentaryEnabled.use();
  // One tab at a time instead of eight sections in a row. Every tab has an address (#settings/look); #save (and a
  // #save/<code> link) is "Your saves". The address wins; with none, the tab is remembered for the visit.
  const [tab, chooseTab] = usePageTab(SETTINGS_TABS, "paper-fu-settings-tab", saveCode || openSaves ? "save" : settingsTabOf(routeTab));
  const selectedAccent = useMemo(() => ACCENT_OPTIONS.find((option) => option.id === accent) ?? ACCENT_OPTIONS[0], [accent]);

  useEffect(() => setSavedNotice("Saved on this device"), [presentationPreferences]);

  const chooseAccent = (next: AccentKey) => {
    onAccentChange(next);
    setSavedNotice("Accent saved");
  };

  const resetPreferences = () => {
    onPresentationPreferencesChange({
      density: DEFAULT_USER_PREFERENCES.density,
      reducedMotion: DEFAULT_USER_PREFERENCES.reducedMotion,
      toastDuration: DEFAULT_USER_PREFERENCES.toastDuration,
      effectIntensity: DEFAULT_USER_PREFERENCES.effectIntensity,
      displayFace: DEFAULT_USER_PREFERENCES.displayFace,
    });
    onAccentChange(DEFAULT_USER_PREFERENCES.accent);
    setSavedNotice("Defaults restored");
    onToast({ kind: "stamp", eyebrow: "Personal settings", title: "Defaults restored", message: "The Department has returned your dojo to Ember standard.", duration: 3200 });
  };

  const record = useMemo(readPersonalRecord, []);
  const face = useFaceChoice();
  const comboAtOnce = comboOffersOpenAtOnce.use();
  const sound = useFoleySettings();
  const career = useCareer();
  const position = useCareerSummary()?.position ?? 1;
  // The record's two ways into the Card Library say when it opens, until it does (app/play/mode-link.tsx).
  const libraryOpensAt = useOpensAt({ page: "cards" });
  return <main className="page-shell shell settings-page" aria-labelledby="settings-title">
    <SettingsHero savedNotice={savedNotice} />

    <PageTabs id="settings" label="Settings" tabs={SETTINGS_TABS} value={tab} onChange={chooseTab} route={settingsRoute} sticky className="settings-sections">
    <SettingsScreen tab={tab}>
    {/* Summary first (docs/design/pages/design.md §3): each section is one row saying where it stands; its controls
        open in a sheet. The name is the one thing on "You", so it stays on the page. */}
    {tab === "you" && <>
      <section className="settings-section paper-stack" aria-labelledby="profile-settings-title">
        <div className="settings-section-heading"><div><span className="eyebrow">Agent identity</span><h2 id="profile-settings-title">File your field agent</h2><p>Keep the name the Department dealt you, roll another, or file your own.</p></div><div className="settings-profile-badge"><AgentAvatar fallback={AVATAR_IMAGES[avatar]} picture={pictureSrc} /><span><small>Current agent</small><strong><AgentHandle agent={agent} /></strong></span></div></div>
        <AgentNameForm agent={agent} onRename={onRename} onRoll={onRollName} />
      </section>
      <SettingsRows label="Your agent">
        <SettingRow label="Avatar" value={AVATAR_OPTIONS.find((option) => option.id === avatar)?.label ?? ""} eyebrow="Agent identity">
          <p>The face on your ID card and beside your name.</p>
          <div className="settings-avatar-grid" role="radiogroup" aria-label="Choose your fighter avatar">{AVATAR_OPTIONS.map((option) => <button key={option.id} type="button" className={`settings-avatar-choice${avatar === option.id ? " is-selected" : ""}`} role="radio" aria-checked={avatar === option.id} onClick={() => onAvatarChange(option.id)}><img src={AVATAR_IMAGES[option.id]} alt="" loading="lazy" /><span><strong>{option.label}</strong><small>{option.quip}</small></span>{avatar === option.id && <b aria-hidden="true">✓</b>}</button>)}</div>
        </SettingRow>
        <SettingRow label="Picture" value={PICTURE_WORDS[picture.source]} eyebrow="Agent identity">
          <PictureSettings picture={picture} avatarSrc={AVATAR_IMAGES[avatar]} signInPhoto={signInPhoto} onChange={onPictureChange} />
        </SettingRow>
        <SettingRow label="Board token" value="Story Mode and the Ladder" eyebrow="Agent identity">
          <div className="settings-token-row"><WardrobeRow slot="boardToken" level={position} /><p>Your board token is the piece that hops along Story Mode's board and the Corporate Ladder. More are paid on the Clearance Level track.</p></div>
        </SettingRow>
        <SettingRow label="Personal record" value={`${record.certifiedChapters} of ${RULE_CHAPTERS.length} rule chapters`} eyebrow="Personal record">
          <p>{cloudEnabled ? "Saved in this browser. Sign in to keep it on every device." : "Your record stays in this browser. No account. No backend. No committee minutes."}</p>
          <div className="settings-profile-stats settings-record">
        <button type="button" onClick={() => navigate({ page: "rules" })}><strong>{record.certifiedChapters}<small> / {RULE_CHAPTERS.length}</small></strong><span>rule chapters certified</span><i aria-hidden="true">→</i></button>
        {libraryOpensAt === null ? <button type="button" onClick={() => navigate({ page: "cards", view: "binder" })}><strong>{record.binderCards}</strong><span>{record.binderCards === 1 ? "card" : "cards"} in the Dojo Binder</span><i aria-hidden="true">→</i></button>
          : <LockedEntry level={libraryOpensAt}><strong>{record.binderCards}</strong><span>{record.binderCards === 1 ? "card" : "cards"} in the Dojo Binder</span></LockedEntry>}
        <button type="button" onClick={() => navigate({ page: "search" })}><strong>{record.recentSearches}</strong><span>searches on file</span><i aria-hidden="true">→</i></button>
        {career.state && career.status !== "unavailable" ? (libraryOpensAt === null ? <button type="button" onClick={() => navigate({ page: "cards" })}><strong>{economy.levelOf(career.state)}<small> CL · {walletOf(career.state).tickets} tickets</small></strong><span>Clearance Level · {formatAmount(career.state.merit)} Merit</span><i aria-hidden="true">→</i></button>
          : <LockedEntry level={libraryOpensAt}><strong>{economy.levelOf(career.state)}<small> CL · {walletOf(career.state).tickets} tickets</small></strong><span>Clearance Level · {formatAmount(career.state.merit)} Merit</span></LockedEntry>) : <div><strong>OPEN</strong><span>Dojo: the full catalog is on loan</span></div>}
      </div>
        </SettingRow>
      </SettingsRows>
    </>}
    {tab === "look" && <SettingsRows label="Look">
      <SettingRow label="Card style" value={titleCase(face.worn)} eyebrow="Look"><CardStyleSettings onToast={onToast} /></SettingRow>
      <SettingRow label="Accent" value={selectedAccent.label} eyebrow="House colors">
      <section className="settings-section paper-stack" aria-labelledby="accent-title">
        <div className="settings-section-heading"><div><span className="eyebrow">House colors</span><h2 id="accent-title">Pick your accent</h2><p>The accent travels through buttons, stamps, route transitions, progress marks, and the little moments that say “this is yours.” Severity colors still keep their meaning where the interface needs them to.</p></div><div className="settings-current-swatch" style={{ "--settings-swatch": ACCENT_HEX[accent] } as CSSProperties}><i aria-hidden="true" /><span>Current filing<strong>{selectedAccent.label}</strong></span></div></div>
        <div className="accent-grid" role="radiogroup" aria-label="Accent color">
          {ACCENT_OPTIONS.map((option) => <button key={option.id} type="button" className={`accent-choice accent-choice--${option.id}${accent === option.id ? " is-selected" : ""}`} role="radio" aria-checked={accent === option.id} onClick={() => chooseAccent(option.id)}><span className="accent-choice-swatch" aria-hidden="true" /><span className="accent-choice-copy"><strong>{option.label}</strong><small>{option.shortLabel}</small><em>{option.description}</em></span>{accent === option.id && <b className="accent-choice-mark" aria-hidden="true">✓</b>}</button>)}
        </div>
        <div className="settings-accent-preview"><div><span className="settings-preview-label">Live preview</span><strong>Stamp your own filing</strong><p>The selected accent shows up here immediately, in both lighting conditions.</p></div><div className="settings-preview-actions"><button type="button" className="button primary" onClick={() => onToast({ kind: "stamp", eyebrow: "Accent preview", title: `${selectedAccent.label} is on the case`, message: "The color has been authorized across the game.", duration: 3200 })}>Test accent</button><span className="settings-preview-stamp">{selectedAccent.shortLabel}</span></div></div>
      </section>
      </SettingRow>
      <SettingRow label="Lighting" value={THEME_CHOICE_LABEL[themeChoice]} eyebrow="Lighting department">
        <section className="settings-section paper-stack" aria-labelledby="lighting-title">
        <div className="settings-section-heading"><div><span className="eyebrow">Lighting department</span><h2 id="lighting-title">Choose the dojo hour</h2><p>Light and dark are both first-class Dojo Deckbuilder tables. Pick the one that makes your paperwork look most dangerous.</p></div></div>
        <div className="settings-choice-grid settings-choice-grid--theme"><SettingChoice label="Match this device" detail={`Follows your device · ${theme === "dark" ? "after hours" : "daylight"} now`} selected={themeChoice === "system"} onClick={() => themeChoice !== "system" && onThemeChoice("system")} /><SettingChoice label="Daylight dojo" detail="Paper, pigment, open play" selected={themeChoice === "light"} onClick={() => themeChoice !== "light" && onThemeChoice("light")} /><SettingChoice label="After-hours dojo" detail="Ink, brass, quiet focus" selected={themeChoice === "dark"} onClick={() => themeChoice !== "dark" && onThemeChoice("dark")} /></div>
      </section>
      </SettingRow>
      <div className="settings-profile-actions"><button type="button" className="button ghost" onClick={resetPreferences}>Restore style defaults</button></div>
    </SettingsRows>}
    {tab === "play" && <div className="settings-play-groups">
    <SettingsRows label="Accessibility" heading>
      <SettingRow label="Motion" value={presentationPreferences.reducedMotion ? "Reduced" : deviceReduced ? "Reduced by device" : "Follows device"} eyebrow="Motion protocol" addressed={routeSetting === "motion"} onCloseAddress={closePlaySetting}>
        <section className="settings-section paper-stack" aria-labelledby="motion-title">
        <div className="settings-section-heading"><div><span className="eyebrow">Motion protocol</span><h2 id="motion-title">Control the theatrics</h2><p>Keep the meaning, turn down the spectacle. This setting affects the shared interaction language.</p></div></div>
        <div className="settings-choice-grid"><SettingChoice label="Follow device" detail={deviceReduced ? "Your device requests reduced motion" : "Your device allows effects"} selected={!presentationPreferences.reducedMotion} onClick={() => onPresentationPreferencesChange({ reducedMotion: false })} /><SettingChoice label="Reduce motion" detail="Use quieter effects at the dojo" selected={presentationPreferences.reducedMotion} onClick={() => onPresentationPreferencesChange({ reducedMotion: true })} /></div>
      </section>
      </SettingRow>
      <SettingRow label="Sound and commentary" value={`${sound.enabled ? `${Math.round(sound.volume * 100)}% volume` : "Sound off"} · ${commentary ? "Commentary on" : "Commentary off"}`} eyebrow="Sound department" addressed={routeSetting === "audio"} onCloseAddress={closePlaySetting}><SoundSettings /></SettingRow>
      <SettingRow label="Interface density and feedback" value={`${presentationPreferences.density === "tight" ? "Compact" : "Roomy"} · ${Number(presentationPreferences.toastDuration) / 1000}s notices`} eyebrow="Interface layout">
      <section className="settings-section paper-stack" aria-labelledby="rhythm-title">
        <div className="settings-section-heading"><div><h2 id="rhythm-title">Interface density and feedback</h2><p>Saved with your agent profile, so your save file and cloud save keep them too.</p></div></div>
        <div className="settings-control-grid">
          <label className="settings-control"><span>Paper density</span><select value={presentationPreferences.density} onChange={(event) => onPresentationPreferencesChange({ density: event.target.value as PresentationPreferences["density"] })}><option value="roomy">Roomy paper</option><option value="tight">Tight filing</option></select><small>How much breathing room the interface keeps between papers.</small></label>
          <label className="settings-control"><span>Notice duration</span><select value={presentationPreferences.toastDuration} onChange={(event) => onPresentationPreferencesChange({ toastDuration: event.target.value as PresentationPreferences["toastDuration"] })}><option value="1800">Quick · 1.8 seconds</option><option value="4200">Standard · 4.2 seconds</option><option value="9000">Long · 9 seconds</option></select><small>Tap a notice to pause or resume it. Hovering or focusing also pauses it.</small></label>
          <label className="settings-control"><span>Impact intensity</span><select value={presentationPreferences.effectIntensity} onChange={(event) => onPresentationPreferencesChange({ effectIntensity: event.target.value as PresentationPreferences["effectIntensity"] })}><option value="quiet">Quiet tap</option><option value="standard">Standard hit</option><option value="high">HIYAH! maximum</option></select><small>Controls the volume of shared interface motion.</small></label>
          <label className="settings-control"><span>Display typeface</span><select value={presentationPreferences.displayFace} onChange={(event) => onPresentationPreferencesChange({ displayFace: event.target.value as PresentationPreferences["displayFace"] })}><option value="classic">Classic · Lilita One</option><option value="condensed">Condensed · Barlow</option></select><small>The lettering for headings across the game.</small></label>
        </div>
      </section>
      </SettingRow>
    </SettingsRows>
    <SettingsRows label="Match controls" heading>
      <SettingRow label="Hand layout" value={HAND_LAYOUT_WORDS[handLayout].label} eyebrow="On the mat" addressed={routeSetting === "hand-layout"} onCloseAddress={closePlaySetting}><HandLayoutSettings onChosen={(id) => onToast({ kind: "stamp", eyebrow: "On the mat", title: `${HAND_LAYOUT_WORDS[id].label} filed`, message: "Your hand takes this layout on a phone.", duration: 2400 })} /></SettingRow>
      <SettingRow label="Breakthrough offers" value={comboAtOnce ? "Open at once" : "Quiet chip"} eyebrow="Learned Combos"><ComboOfferSettings /></SettingRow>
    </SettingsRows>
    <SettingsRows label="Career and training" heading>
      {career.status === "career" && career.state && <SettingRow label="My Collection or Open Dojo" value={career.state.openDojo ? "Open Dojo" : "My Collection"} eyebrow="Collection" addressed={routeSetting === "collection"} onCloseAddress={closePlaySetting}><OpenDojoSetting onToast={onToast} /></SettingRow>}
      <SettingRow label="Guided tours" value="Start or replay a lesson" eyebrow="Tours" addressed={routeSetting === "guided-tours"} onCloseAddress={closePlaySetting}><GuidedToursSettings /></SettingRow>
      <ReminderRow />
      <OfflineSettings />
    </SettingsRows>
    </div>}
    {tab === "save" && <>
      <ProfileSave onToast={onToast} initialCode={saveCode} />
      <SettingsRows label="Career on file">
        <CareerStamp />
        <SettingRow label="Career-only code" value="Dojo Record, Merit, card stamps and foils" eyebrow="Career on file"><CareerRecord onToast={onToast} /></SettingRow>
      </SettingsRows>
    </>}
    </SettingsScreen>
    </PageTabs>
  </main>;
}

/** The page's head: its title and the "saved" status (on a phone, one strip; app/shell/settings-hero.css). */
function SettingsHero({ savedNotice }: { savedNotice: string }) {
  return <header className="settings-hero paper-stack">
    <div className="settings-hero-copy"><span className="eyebrow">Personal filing</span><h1 id="settings-title">Settings</h1><p>Manage your Field Agent, appearance, play preferences, and save data.</p><span className="settings-saved" role="status"><i aria-hidden="true" />{savedNotice}</span></div>
    <div className="settings-hero-art" aria-hidden="true"><span className="settings-form-number">FORM 00·YOU</span><strong>STYLE<br />AUTHORITY</strong><b>APPROVED</b><i /></div>
  </header>;
}

/** Second Printing Combo offers: a Breakthrough waits as a quiet chip on the mat, or opens its sheet at once. */
function ComboOfferSettings() {
  const atOnce = comboOffersOpenAtOnce.use();
  return <section className="settings-section paper-stack" aria-labelledby="combo-offers-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Learned Combos</span><h2 id="combo-offers-title">Breakthrough offers</h2><p>Performing a Combo's pattern can earn a Breakthrough: a free Combo, offered once a match at most. A Belt promotion's draft always opens as one sheet.</p></div></div>
    <div className="settings-choice-grid"><SettingChoice label="Quiet chip" detail="Waits beside the mat until you open it" selected={!atOnce} onClick={() => comboOffersOpenAtOnce.set(false)} /><SettingChoice label="Open at once" detail="Shows the offer sheet as soon as it appears" selected={atOnce} onClick={() => comboOffersOpenAtOnce.set(true)} /></div>
  </section>;
}

/** Paper Foley: on/off, volume and a few test sounds. Kept in its own store (app/ui/paper-foley.ts) so the mat's mute chip and this page agree. */
function SoundSettings() {
  const sound = useFoleySettings();
  const commentary = commentaryEnabled.use();
  const percent = Math.round(sound.volume * 100);
  return <section className="settings-section paper-stack" aria-labelledby="sound-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Sound department</span><h2 id="sound-title">Paper Foley and the press box</h2><p>Every sound in the dojo is made from office supplies: a rubber stamp for a Block, a paper tear for a Hit, a desk bell for each round, a filing drawer for a K.O. Sound is never the only signal; everything you hear is also shown.</p></div></div>
    <div className="settings-choice-grid"><SettingChoice label="Sound on" detail="Stamps, tears and bells" selected={sound.enabled} onClick={() => { setFoleySettings({ enabled: true }); playFoley("stamp"); }} /><SettingChoice label="Sound off" detail="No paper sound effects" selected={!sound.enabled} onClick={() => setFoleySettings({ enabled: false })} /></div>
    <div className="settings-control-grid settings-sound-controls">
      <label className="settings-control"><span>Volume · {percent}%</span><input type="range" min={0} max={100} step={5} value={percent} disabled={!sound.enabled} onChange={(event) => setFoleySettings({ volume: Number(event.target.value) / 100 })} /><small>Use the sound samples below to hear this volume.</small></label>
      <div className="settings-control settings-commentary"><span>Ringside Commentary Desk</span><div className="settings-choice-grid"><SettingChoice label="Commentary on" detail="Two announcers call the match" selected={commentary} onClick={() => commentaryEnabled.set(true)} /><SettingChoice label="Commentary off" detail="Just the fight log" selected={!commentary} onClick={() => commentaryEnabled.set(false)} /></div><small>Dale from Filing calls the action and Compliance Officer Prue adds colour. Screen readers hear the play-by-play as it happens.</small></div>
      <div className="settings-control"><span>Sound samples</span><div className="settings-sound-tests">{([["stamp", "Block"], ["slap", "Hit"], ["tear-heavy", "Heavy hit"], ["bell", "Round"], ["register", "Purchase"], ["fanfare", "Belt up"], ["knockout", "K.O."]] as const).map(([id, label]) => <button key={id} type="button" className="button ghost" disabled={!sound.enabled} onClick={() => playFoley(id)}>{label}</button>)}</div><small>Your browser starts sound after your first tap on the page.</small></div>
    </div>
  </section>;
}
