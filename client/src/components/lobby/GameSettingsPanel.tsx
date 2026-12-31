// GameSettingsPanel — host-controlled game-rules toggles with rule set
// selector. Range controls flow into columns when the panel has room.

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronUp, Settings, Globe } from "lucide-react";
import {
  type GameSettings,
  type SettingsRuleSet,
  BUILT_IN_RULE_SETS,
  getCustomRuleSets,
  saveCustomRuleSets,
  settingsMatchRuleSet,
} from "../../types/game";
import { Toggle } from "../ui/Toggle";
import { useI18n } from "../../i18n";

interface GameSettingsPanelProps {
  isHost: boolean;
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  defaultExpanded?: boolean;
  /**
   * Room visibility lives on the room, not in GameSettings — keeping it out
   * of the settings object means it can't break rule-set matching.
   */
  isPublic?: boolean;
  onPublicChange?: (isPublic: boolean) => void;
}

const LABEL_STYLE: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 12,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--ink-secondary)",
  fontWeight: 600,
};

const ROW_LABEL_STYLE: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: 14,
  fontWeight: 600,
  color: "var(--ink-primary)",
  lineHeight: 1.25,
};

const ROW_HINT_STYLE: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: 12,
  color: "var(--ink-secondary)",
  marginTop: 2,
  lineHeight: 1.3,
};

const CheckTile = Toggle;

export function GameSettingsPanel({
  isHost,
  settings,
  onSettingsChange,
  defaultExpanded = false,
  isPublic = false,
  onPublicChange,
}: GameSettingsPanelProps) {
  const { t } = useI18n();
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [customRuleSets, setCustomRuleSets] = useState<SettingsRuleSet[]>(
    getCustomRuleSets,
  );
  const [isEditingCustom, setIsEditingCustom] = useState(false);
  const [newRuleSetName, setNewRuleSetName] = useState("");

  const allRuleSets = useMemo(
    () => [...BUILT_IN_RULE_SETS, ...customRuleSets],
    [customRuleSets],
  );

  // Find which rule set matches the current settings (if any)
  const activeRuleSetId = useMemo(() => {
    const match = allRuleSets.find((p) => settingsMatchRuleSet(settings, p));
    return match?.id ?? null;
  }, [settings, allRuleSets]);

  const updateSetting = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K],
  ) => {
    onSettingsChange({ ...settings, [key]: value });
  };

  const applyRuleSet = (ruleSet: SettingsRuleSet) => {
    onSettingsChange(settings.asyncMode
      ? { ...ruleSet.settings, asyncMode: true, turnTimer: 0 }
      : ruleSet.settings);
  };

  const handleSaveRuleSet = () => {
    const name = newRuleSetName.trim();
    if (!name) return;
    const id = `custom-${Date.now()}`;
    const newRuleSet: SettingsRuleSet = {
      id,
      name,
      settings: { ...settings },
    };
    const updated = [...customRuleSets, newRuleSet];
    setCustomRuleSets(updated);
    saveCustomRuleSets(updated);
    setNewRuleSetName("");
    setIsEditingCustom(false);
  };

  const handleDeleteRuleSet = (id: string) => {
    const updated = customRuleSets.filter((p) => p.id !== id);
    setCustomRuleSets(updated);
    saveCustomRuleSets(updated);
  };

  const accent = "var(--accent)";

  return (
    <div className="deal-settings-group">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        style={{
          width: "100%",
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: "var(--ink-primary)",
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Settings className="w-4 h-4" style={{ color: accent }} />
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 700,
              fontSize: 14,
              letterSpacing: "-0.01em",
            }}
          >
            {t.gameSettings.title}
          </span>
          {!isHost && (
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 9,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--ink-muted)",
              }}
            >
              {t.gameSettings.hostOnly}
            </span>
          )}
        </span>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4" style={{ opacity: 0.7 }} />
        ) : (
          <ChevronDown className="w-4 h-4" style={{ opacity: 0.7 }} />
        )}
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 0.9, 0.32, 1] }}
            style={{ overflow: "hidden" }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                padding: "12px 16px 16px",
                borderTop: "1px solid var(--surface-hairline)",
              }}
            >
              <label className="flex items-center justify-between" style={ROW_LABEL_STYLE}>
                Async (Turn-Based)
                <Toggle checked={!!settings.asyncMode} disabled={!isHost}
                  onChange={asyncMode => onSettingsChange({ ...settings, asyncMode, turnTimer: asyncMode ? 0 : 60 })} />
              </label>
              {/* ── Room visibility ── */}
              {onPublicChange && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        ...ROW_LABEL_STYLE,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Globe
                        className="w-3.5 h-3.5"
                        style={{
                          color: isPublic ? accent : "var(--ink-secondary)",
                          flexShrink: 0,
                        }}
                      />
                      {t.gameSettings.publicGame}
                    </div>
                    {/* Indent past the icon so the hint aligns to the title
                        text, otherwise matching every other settings row. */}
                    <div style={{ ...ROW_HINT_STYLE, paddingLeft: 20 }}>
                      {t.gameSettings.publicGameHint}
                    </div>
                  </div>
                  <CheckTile
                    checked={isPublic}
                    onChange={onPublicChange}
                    disabled={!isHost}
                  />
                </div>
              )}

              {/* ── Rule set selector ── */}
              <div>
                <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                  {t.gameSettings.ruleSet}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  {allRuleSets.map((ruleSet) => {
                    const active = activeRuleSetId === ruleSet.id;
                    const canDelete = !ruleSet.builtIn && isHost;
                    const pillBg = active
                      ? "var(--accent)"
                      : "var(--surface-inset)";
                    const pillBorder = active
                      ? "transparent"
                      : "var(--surface-hairline)";
                    const pillColor = active
                      ? "#1a1208"
                      : "var(--ink-secondary)";
                    const pillShadow = active
                      ? "inset 0 1px 0 rgba(255,255,255,0.4)"
                      : "none";
                    return (
                      <div
                        key={ruleSet.id}
                        style={{
                          display: "flex",
                          alignItems: "stretch",
                          borderRadius: 8,
                          overflow: "hidden",
                          border: `1px solid ${pillBorder}`,
                        }}
                      >
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => isHost && applyRuleSet(ruleSet)}
                          disabled={!isHost}
                          style={{
                            padding: "6px 10px",
                            fontFamily: "var(--font-mono)",
                            fontSize: 12,
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            fontWeight: 700,
                            border: "none",
                            background: pillBg,
                            color: pillColor,
                            cursor: isHost ? "pointer" : "not-allowed",
                            opacity: isHost ? 1 : 0.5,
                            boxShadow: pillShadow,
                            transition:
                              "background var(--d-quick) var(--ease-out-soft)",
                          }}
                        >
                          {ruleSet.name}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRuleSet(ruleSet.id)}
                            title={t.gameSettings.deleteRuleSet}
                            style={{
                              padding: "0 7px",
                              border: "none",
                              borderLeft: `1px solid ${active ? "var(--surface-hairline-strong)" : "var(--surface-hairline)"}`,
                              background: pillBg,
                              color: pillColor,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              boxShadow: pillShadow,
                              opacity: 0.7,
                              fontSize: 9,
                              transition:
                                "background var(--d-quick) var(--ease-out-soft)",
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {/* Custom chip — click to name & save as rule set */}
                  {!activeRuleSetId && (
                    isEditingCustom && isHost ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "stretch",
                          borderRadius: 8,
                          overflow: "hidden",
                          border: "1px solid var(--surface-hairline-strong)",
                        }}
                      >
                        <input
                          type="text"
                          value={newRuleSetName}
                          onChange={(e) => setNewRuleSetName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveRuleSet();
                            if (e.key === "Escape") {
                              setIsEditingCustom(false);
                              setNewRuleSetName("");
                            }
                          }}
                          onBlur={() => {
                            if (!newRuleSetName.trim()) {
                              setIsEditingCustom(false);
                              setNewRuleSetName("");
                            }
                          }}
                          placeholder={t.gameSettings.ruleSetName}
                          autoFocus
                          style={{
                            width: 90,
                            padding: "5px 8px",
                            border: "none",
                            background: "var(--surface-inset)",
                            color: "var(--ink-primary)",
                            fontFamily: "var(--font-mono)",
                            fontSize: 12,
                            letterSpacing: "0.06em",
                            outline: "none",
                          }}
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSaveRuleSet()}
                          disabled={!newRuleSetName.trim()}
                          style={{
                            padding: "0 8px",
                            border: "none",
                            borderLeft: "1px solid var(--surface-hairline)",
                            background: newRuleSetName.trim()
                              ? "var(--accent)"
                              : "var(--surface-inset)",
                            color: newRuleSetName.trim()
                              ? "#1a1208"
                              : "var(--ink-muted)",
                            fontFamily: "var(--font-mono)",
                            fontSize: 9,
                            fontWeight: 700,
                            cursor: newRuleSetName.trim()
                              ? "pointer"
                              : "not-allowed",
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          ✓
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => isHost && setIsEditingCustom(true)}
                        style={{
                          padding: "6px 10px",
                          borderRadius: 8,
                          fontFamily: "var(--font-mono)",
                          fontSize: 12,
                          letterSpacing: "0.06em",
                          textTransform: "uppercase",
                          fontWeight: 700,
                          border: "1px dashed var(--surface-hairline-strong)",
                          background: "transparent",
                          color: "var(--ink-secondary)",
                          cursor: isHost ? "pointer" : "default",
                        }}
                      >
                        {t.gameSettings.custom}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-4 [&_input]:min-w-0">
                {/* ── Max hand size ── */}
                <div>
                  <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                    {t.gameSettings.maxHandSize}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <input
                      type="range"
                      min="7"
                      max="15"
                      value={
                        settings.maxHandSize === 999 ? 15 : settings.maxHandSize
                      }
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        updateSetting("maxHandSize", val === 15 ? 999 : val);
                      }}
                      disabled={!isHost}
                      style={{
                        flex: 1,
                        accentColor: "var(--accent)",
                        opacity: isHost ? 1 : 0.4,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 14,
                        color: "var(--ink-primary)",
                        width: 36,
                        textAlign: "center",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {settings.maxHandSize === 999 ? "∞" : settings.maxHandSize}
                    </span>
                  </div>
                </div>

                {/* ── Turn timer ── */}
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 6,
                    }}
                  >
                    <span style={LABEL_STYLE}>{t.gameSettings.turnTimer}</span>
                    {settings.asyncMode ? <span className="text-xs text-[var(--ink-muted)]">Off (Async)</span> :
                    <CheckTile
                      checked={settings.turnTimer > 0}
                      onChange={(next) =>
                        updateSetting("turnTimer", next ? 60 : 0)
                      }
                      disabled={!isHost}
                    />}
                  </div>
                  {!settings.asyncMode && settings.turnTimer > 0 && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <input
                        type="range"
                        min="10"
                        max="120"
                        step="10"
                        value={settings.turnTimer}
                        onChange={(e) => {
                          updateSetting("turnTimer", parseInt(e.target.value));
                        }}
                        disabled={!isHost}
                        style={{
                          flex: 1,
                          accentColor: "var(--accent)",
                          opacity: isHost ? 1 : 0.4,
                        }}
                      />
                      <span
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 14,
                          color: "var(--ink-primary)",
                          width: 36,
                          textAlign: "center",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {settings.turnTimer}s
                      </span>
                    </div>
                  )}
                </div>

                {/* ── Moves per turn ── */}
                <div>
                  <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                    {t.gameSettings.movesPerTurn}
                  </div>
                  <div style={ROW_HINT_STYLE}>
                    {t.gameSettings.movesPerTurnHint}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginTop: 6,
                    }}
                  >
                    <input
                      type="range"
                      min="1"
                      max="5"
                      value={settings.movesPerTurn}
                      onChange={(e) => {
                        updateSetting("movesPerTurn", parseInt(e.target.value));
                      }}
                      disabled={!isHost}
                      style={{
                        flex: 1,
                        accentColor: "var(--accent)",
                        opacity: isHost ? 1 : 0.4,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 14,
                        color: "var(--ink-primary)",
                        width: 36,
                        textAlign: "center",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {settings.movesPerTurn}
                    </span>
                  </div>
                </div>

                {/* ── Sets to win ── */}
                <div>
                  <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                    {t.gameSettings.setsToWin}
                  </div>
                  <div style={ROW_HINT_STYLE}>
                    {t.gameSettings.setsToWinHint}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginTop: 6,
                    }}
                  >
                    <input
                      type="range"
                      min="1"
                      max="5"
                      value={settings.setsToWin}
                      onChange={(e) => {
                        updateSetting("setsToWin", parseInt(e.target.value));
                      }}
                      disabled={!isHost}
                      style={{
                        flex: 1,
                        accentColor: "var(--accent)",
                        opacity: isHost ? 1 : 0.4,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 14,
                        color: "var(--ink-primary)",
                        width: 36,
                        textAlign: "center",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {settings.setsToWin}
                    </span>
                  </div>
                </div>

                {/* ── Draw cards per turn ── */}
                <div>
                  <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                    {t.gameSettings.drawCardsPerTurn}
                  </div>
                  <div style={ROW_HINT_STYLE}>
                    {t.gameSettings.drawCardsPerTurnHint}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginTop: 6,
                    }}
                  >
                    <input
                      type="range"
                      min="1"
                      max="5"
                      value={settings.drawCardsPerTurn}
                      onChange={(e) => {
                        updateSetting(
                          "drawCardsPerTurn",
                          parseInt(e.target.value),
                        );
                      }}
                      disabled={!isHost}
                      style={{
                        flex: 1,
                        accentColor: "var(--accent)",
                        opacity: isHost ? 1 : 0.4,
                      }}
                    />
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 14,
                        color: "var(--ink-primary)",
                        width: 36,
                        textAlign: "center",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {settings.drawCardsPerTurn}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Toggles ── */}
              {[
                {
                  key: "allowDuplicateSets" as const,
                  label: t.gameSettings.allowDuplicateSets,
                  hint: t.gameSettings.allowDuplicateSetsHint,
                },
                {
                  key: "wildcardFlipCountsAsMove" as const,
                  label: t.gameSettings.wildcardFlipCountsAsMove,
                  hint: t.gameSettings.wildcardFlipHint,
                },
                {
                  key: "requireHouseBeforeHotel" as const,
                  label: t.gameSettings.requireHouseBeforeHotel,
                  hint: t.gameSettings.requireHouseBeforeHotelHint,
                },
              ].map(({ key, label, hint }) => (
                <div
                  key={key}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={ROW_LABEL_STYLE}>{label}</div>
                    <div style={ROW_HINT_STYLE}>{hint}</div>
                  </div>
                  <CheckTile
                    checked={!!settings[key]}
                    onChange={(next) => updateSetting(key, next)}
                    disabled={!isHost}
                  />
                </div>
              ))}

              {/* ── Bot speed ── */}
              <div>
                <div style={{ ...LABEL_STYLE, marginBottom: 6 }}>
                  {t.gameSettings.botSpeed}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["slow", "normal", "fast", "instant"] as const).map(
                    (speed) => {
                      const active = settings.botSpeed === speed;
                      const speedLabels = {
                        slow: t.gameSettings.slow,
                        normal: t.gameSettings.normal,
                        fast: t.gameSettings.fast,
                        instant: t.gameSettings.instant,
                      } as const;
                      return (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => updateSetting("botSpeed", speed)}
                          disabled={!isHost}
                          aria-pressed={active}
                          className="min-h-9 flex-1 rounded-full border border-[var(--surface-hairline)] bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--ink-secondary)] aria-pressed:border-[var(--accent)] aria-pressed:text-[var(--accent)] disabled:opacity-60"
                        >
                          {speedLabels[speed]}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
