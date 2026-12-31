import type { TurnAlerts } from "../../hooks/usePushNotifications";
import { useState } from "react";
import { Pause, Play, SkipForward } from "lucide-react";
import { useI18n, LOCALES, type Locale } from "../../i18n";
import { useGameStore, isMonopolyDealDomain } from "../../hooks/useGameStore";
import { THEME_IDS, themes } from "../../theme/colors";
import { BottomSheet } from "../common/BottomSheet";
import {
  SOUND_THEMES,
  SOUND_THEME_LABEL,
  SOUND_THEME_HINT,
  useSoundSettings,
  previewSound,
} from "../../hooks/useSoundManager";
import { previewHaptic } from "../../hooks/useHaptics";
import { useModalParam } from "../../hooks/useModalParam";
import { Toggle } from "../ui/Toggle";
import { GoldStar } from "../ui/GoldStar";

const pill = "inline-flex min-h-8 items-center justify-center gap-1 rounded-full border border-[var(--surface-hairline)] bg-[var(--surface-inset)] px-3 text-xs font-semibold hover:bg-[var(--surface-hover)] aria-pressed:border-[var(--accent)] aria-pressed:text-[var(--accent)] disabled:opacity-40";
const heading = "flex items-center justify-between gap-2 px-4 pt-3 text-sm font-bold";

interface SettingsPanelProps {
  alerts?: TurnAlerts;
  isOpen: boolean;
  onClose: () => void;
  currentHandLimit: number;
  onUpdateSettings?: (settings: { maxHandSize: number }) => void;
  canEdit: boolean;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  musicControls?: {
    isPlaying: boolean;
    onToggle: () => void;
    onNext: () => void;
    volume?: number;
    onVolumeChange?: (volume: number) => void;
  };
}

export function SettingsPanel({
  alerts,
  isOpen,
  onClose,
  currentHandLimit,
  onUpdateSettings,
  canEdit,
  sfxEnabled,
  onToggleSfx,
  musicControls,
}: SettingsPanelProps) {
  const { t, locale, setLocale } = useI18n();
  const {
    theme,
    setTheme,
    useSocialistTheme,
    setUseSocialistTheme,
    tapToConfirm,
    setTapToConfirm,
  } = useGameStore();
  const [draftLimit, setHandLimit] = useState<number | null>(null);
  const handLimit = draftLimit ?? currentHandLimit;
  const soundTheme = useSoundSettings((s) => s.soundTheme);
  const setSoundTheme = useSoundSettings((s) => s.setSoundTheme);
  const hapticsEnabled = useSoundSettings((s) => s.hapticsEnabled);
  const toggleHaptics = useSoundSettings((s) => s.toggleHaptics);
  const { open: openModal } = useModalParam();

  // Closing via navigation also discards the unsaved limit.
  if (!isOpen && draftLimit !== null) setHandLimit(null);

  const editable = canEdit && !!onUpdateSettings;
  const english = locale === "en";

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={t.settings.title}
      height="h-[90dvh]"
      maxWidth="max-w-2xl"
      footer={editable && (
        <button
          type="button"
          className="w-full rounded-lg bg-[var(--accent)] py-2 font-semibold text-black"
          onClick={() => {
            onUpdateSettings({ maxHandSize: handLimit });
            onClose();
          }}
        >
          {t.settings.save}
        </button>
      )}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm font-medium">
        <section className="deal-settings-group self-start">
          <h2 className={heading}>
            {english ? "Table & Theme" : t.settings.theme}
            <span className="text-xs font-medium text-[var(--ink-secondary)]">{themes[theme].name}</span>
          </h2>
          <div className="grid grid-cols-5 gap-2 p-4">
            {THEME_IDS.map((id) => {
              const swatch = themes[id];
              return (
                <button
                  key={id}
                  type="button"
                  title={swatch.name}
                  aria-label={swatch.name}
                  aria-pressed={theme === id}
                  onClick={() => setTheme(id)}
                  className="flex h-9 items-end justify-end rounded-lg border border-[var(--surface-hairline)] p-1.5 hover:border-[var(--ink-secondary)] aria-pressed:ring-2 aria-pressed:ring-[var(--accent)]"
                  style={{ background: `radial-gradient(120% 90% at 50% 30%, ${swatch.felt}, ${swatch.felt2})` }}
                >
                  <span className="size-2 rounded-full" style={{ background: swatch.accent }} />
                </button>
              );
            })}
          </div>
          {!isMonopolyDealDomain && (
            <label className="deal-settings-row">
              <span className="flex items-center gap-1"><GoldStar size={13} /> Co-Opoly Deal</span>
              <Toggle checked={useSocialistTheme} onChange={setUseSocialistTheme} />
            </label>
          )}
          <label className="deal-settings-row">
            {t.settings.language}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="deal-surface-inset min-w-0 max-w-40 px-2 py-1.5 text-sm [color-scheme:dark]"
            >
              {LOCALES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
        </section>

        <section className="deal-settings-group">
          <h2 className={heading}>{english ? "Audio & Feedback" : t.settings.soundTheme}</h2>
          {alerts && (
            <div className="deal-settings-row">
              <label className="flex w-full items-center justify-between gap-2">
                <span>Turn Notifications
                  {alerts.hint && <small className="block text-[var(--ink-muted)]">{alerts.hint}</small>}
                </span>
                <Toggle checked={alerts.status === "subscribed"} disabled={alerts.status === "loading"}
                  onChange={alerts.toggle} />
              </label>
            </div>
          )}
          <div className="deal-settings-row">
            <div className="w-full">
              <label className="flex items-center justify-between gap-2">
                {t.settings.soundEffects}
                <Toggle checked={sfxEnabled} onChange={onToggleSfx} />
              </label>
              <div role="group" aria-label={t.settings.soundTheme} className="mt-2 flex flex-wrap gap-1">
                {SOUND_THEMES.map((id) => (
                  <button
                    type="button"
                    key={id}
                    className={pill}
                    title={SOUND_THEME_HINT[id]}
                    aria-pressed={soundTheme === id}
                    disabled={!sfxEnabled}
                    onClick={() => {
                      setSoundTheme(id);
                      previewSound(id, "setComplete");
                    }}
                  >
                    {SOUND_THEME_LABEL[id]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {musicControls && (
            <div className="deal-settings-row flex-wrap">
              <div className="flex w-full items-center justify-between gap-2">
                {t.settings.backgroundMusic}
                <div className="flex shrink-0 gap-1">
                  <button type="button" className={pill} aria-label={t.settings.backgroundMusic}
                    aria-pressed={musicControls.isPlaying} onClick={musicControls.onToggle}>
                    {musicControls.isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  <button type="button" className={pill} onClick={musicControls.onNext}>
                    <SkipForward size={14} /> {t.common.next}
                  </button>
                </div>
              </div>
              {musicControls.volume != null && musicControls.onVolumeChange && (
                <input type="range" min={0} max={1} step={0.01} value={musicControls.volume}
                  aria-label={english ? "Music volume" : t.settings.backgroundMusic}
                  className="w-full accent-[var(--accent)]"
                  onChange={(event) => musicControls.onVolumeChange?.(event.currentTarget.valueAsNumber)} />
              )}
            </div>
          )}
          <label className="deal-settings-row">
            {t.settings.haptics}
            <Toggle checked={hapticsEnabled} onChange={() => {
              toggleHaptics();
              if (!hapticsEnabled) previewHaptic("complete");
            }} />
          </label>
        </section>

        <section className="deal-settings-group md:col-span-2">
          <h2 className={heading}>{english ? "Controls & Rules" : t.common.rules}</h2>
          <div className={editable ? "grid md:grid-cols-2" : "grid"}>
            <label className="deal-settings-row">
              {t.settings.tapToConfirm}
              <Toggle checked={tapToConfirm} onChange={setTapToConfirm} />
            </label>
            {editable && (
              <div className="deal-settings-row border-[var(--surface-hairline)] border-t md:border-t-0 md:border-s">
                {t.settings.handLimit}
                <div className="flex items-center gap-2 tabular-nums">
                  <button type="button" className={pill} aria-label={`− ${t.settings.handLimit}`}
                    disabled={handLimit <= 5} onClick={() => setHandLimit(handLimit === 999 ? 14 : handLimit - 1)}>−</button>
                  <output>{handLimit === 999 ? "∞" : handLimit}</output>
                  <button type="button" className={pill} aria-label={`+ ${t.settings.handLimit}`}
                    disabled={handLimit >= Math.max(10, currentHandLimit)}
                    onClick={() => setHandLimit(handLimit === 14 ? 999 : handLimit + 1)}>+</button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
      <div className="mt-4 text-center text-xs text-[var(--ink-secondary)]">
        <div className="flex items-center justify-center gap-2 [&>*:hover]:text-[var(--accent)]">
          <a href="https://buymeacoffee.com/alexwohlbruck" target="_blank" rel="noopener noreferrer">{t.lobby.buyMeACoffee}</a>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => openModal("credits")}>{t.settings.credits}</button>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/alexwohlbruck/coopoly-deal" target="_blank" rel="noopener noreferrer">
            {english ? "Source" : t.common.sourceCode}
          </a>
        </div>
        <div className="mt-1 text-[var(--ink-muted)]">
          {t.lobby.madeWithLoveBy} <a href="https://alex.wohlbruck.com" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Alex Wohlbruck</a>
        </div>
        <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
          Responsive UI &amp; async fork by{" "}
          <a href="https://cello.design" target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-[var(--accent)]">
            Cello Rondon
          </a>
          {" · "}
          <a href="https://github.com/celloopa/coopoly-deal" target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-[var(--accent)]">
            Fork
          </a>
        </div>
      </div>
    </BottomSheet>
  );
}
