import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  Input,
  SegmentedControl,
  Switch,
} from "glisse";
import {
  ChevronDown,
  Download,
  KeyRound,
  LogOut,
  Terminal,
  Trash2,
  Upload,
} from "lucide-react";
import type { I18nKey } from "../i18n";
import type { DatFile, Lang, Settings, ThemeMode } from "../types";
import { GlassSelect, orderForDir } from "./GlassSelect";

interface SettingsViewProps {
  settings: Settings;
  dats: DatFile[];
  lang: Lang;
  theme: ThemeMode;
  geoLoading: boolean;
  t: (k: I18nKey) => string;
  onChangeLang: (lang: Lang) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onSaveSettings: (next: Settings) => Promise<void>;
  onUpdateGeo: () => Promise<void>;
  onUploadDats: (files: FileList) => Promise<void>;
  onDeleteDat: (name: string) => Promise<void>;
  onChangePassword: (pw: string) => Promise<boolean>;
  onLogout: () => Promise<void>;
  onOpenLogs: () => void;
}

export function SettingsView({
  settings,
  dats,
  lang,
  theme,
  geoLoading,
  t,
  onChangeLang,
  onChangeTheme,
  onSaveSettings,
  onUpdateGeo,
  onUploadDats,
  onDeleteDat,
  onChangePassword,
  onLogout,
  onOpenLogs,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pwOpen, setPwOpen] = useState(false);
  const [pwVal, setPwVal] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  function setField<K extends keyof Settings>(key: K, val: Settings[K]) {
    setDraft((prev) => ({ ...prev, [key]: val }));
  }

  async function toggleSwitch<K extends "transparent" | "allowLan" | "autoStart">(
    key: K,
    val: boolean
  ) {
    const next = { ...draft, [key]: val };
    setDraft(next);
    await onSaveSettings(next);
  }

  async function handleSaveAdvanced() {
    setSaving(true);
    await onSaveSettings(draft);
    setSaving(false);
  }

  async function handlePasswordSubmit() {
    if (!pwVal) return;
    setPwBusy(true);
    const ok = await onChangePassword(pwVal);
    setPwBusy(false);
    if (ok) {
      setPwVal("");
      setPwOpen(false);
    }
  }

  return (
    <div className="view-enter">
      {/* General: Language, Theme, Logs */}
      <div className="sec-head" style={{ marginTop: 6 }}>
        <h3 className="sec-title">{t("general")}</h3>
      </div>

      <div className="surface-card g-card">
        <div className="setting-row">
          <div className="setting-label">{t("lang")}</div>
          <SegmentedControl
            size="sm"
            value={lang}
            onValueChange={(v) => onChangeLang(v as Lang)}
            items={orderForDir(
              [
                { value: "fa", label: "فارسی" },
                { value: "en", label: "English" },
              ],
              lang === "fa"
            )}
          />
        </div>

        <div className="setting-row">
          <div className="setting-label">{t("theme")}</div>
          <SegmentedControl
            size="sm"
            value={theme}
            onValueChange={(v) => onChangeTheme(v as ThemeMode)}
            items={orderForDir(
              [
                { value: "auto", label: t("themeAuto") },
                { value: "light", label: t("themeLight") },
                { value: "dark", label: t("themeDark") },
              ],
              lang === "fa"
            )}
          />
        </div>

        <div className="setting-row">
          <div className="setting-label">{t("logs")}</div>
          <Button size="sm" icon={<Terminal size={14} />} onClick={onOpenLogs}>
            {t("logs")}
          </Button>
        </div>
      </div>

      {/* Network essentials */}
      <div className="sec-head">
        <h3 className="sec-title">{t("network")}</h3>
      </div>

      <div className="surface-card g-card">
        <div className="setting-row">
          <div className="setting-label">{t("transparent")}</div>
          <Switch
            checked={draft.transparent}
            aria-label={t("transparent")}
            onCheckedChange={(v) => toggleSwitch("transparent", v)}
          />
        </div>
        <div className="setting-row">
          <div className="setting-label">{t("allowlan")}</div>
          <Switch
            checked={draft.allowLan}
            aria-label={t("allowlan")}
            onCheckedChange={(v) => toggleSwitch("allowLan", v)}
          />
        </div>
        <div className="setting-row">
          <div className="setting-label">{t("autoStart")}</div>
          <Switch
            checked={draft.autoStart}
            aria-label={t("autoStart")}
            onCheckedChange={(v) => toggleSwitch("autoStart", v)}
          />
        </div>
      </div>

      {/* Collapsible Advanced Network Settings */}
      <div className="surface-card g-card">
        <button
          type="button"
          className="disclosure-btn"
          onClick={() => setAdvancedOpen((o) => !o)}
          aria-expanded={advancedOpen}
        >
          <span>{t("advanced")}</span>
          <ChevronDown
            size={18}
            className={`disclosure-chevron ${advancedOpen ? "open" : ""}`}
          />
        </button>

        {advancedOpen && (
          <div className="view-enter" style={{ marginTop: 14 }}>
            <div className="field-grid">
              <div className="field-group">
                <label className="field-label">{t("panel")}</label>
                <Input
                  dir="ltr"
                  value={draft.listen}
                  onValueChange={(v) => setField("listen", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t("lan")}</label>
                <Input
                  dir="ltr"
                  value={draft.lanIface}
                  onValueChange={(v) => setField("lanIface", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t("dns")}</label>
                <Input
                  dir="ltr"
                  value={draft.dns}
                  onValueChange={(v) => setField("dns", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t("ldns")}</label>
                <Input
                  dir="ltr"
                  value={draft.localDns}
                  onValueChange={(v) => setField("localDns", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">TPROXY port</label>
                <Input
                  dir="ltr"
                  type="number"
                  value={String(draft.tproxyPort)}
                  onValueChange={(v) => setField("tproxyPort", Number(v) || 0)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">SOCKS port</label>
                <Input
                  dir="ltr"
                  type="number"
                  value={String(draft.socksPort)}
                  onValueChange={(v) => setField("socksPort", Number(v) || 0)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">HTTP port</label>
                <Input
                  dir="ltr"
                  type="number"
                  value={String(draft.httpPort)}
                  onValueChange={(v) => setField("httpPort", Number(v) || 0)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Geo dir</label>
                <Input
                  dir="ltr"
                  value={draft.assetDir}
                  onValueChange={(v) => setField("assetDir", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Xray binary (optional)</label>
                <Input
                  dir="ltr"
                  placeholder="built-in"
                  value={draft.xrayBin}
                  onValueChange={(v) => setField("xrayBin", v)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Log level</label>
                <GlassSelect
                  size="lg"
                  value={draft.logLevel}
                  onValueChange={(v) => setField("logLevel", v)}
                  items={[
                    { value: "debug", label: "debug" },
                    { value: "info", label: "info" },
                    { value: "warning", label: "warning" },
                    { value: "error", label: "error" },
                    { value: "none", label: "none" },
                  ]}
                  style={{ width: "100%" }}
                />
              </div>
            </div>

            <div className="row-flex" style={{ marginTop: 14 }}>
              <Button variant="filled" loading={saving} onClick={handleSaveAdvanced}>
                {t("save")}
              </Button>
              <span className="setting-desc">{t("restart")}</span>
            </div>
          </div>
        )}
      </div>

      {/* Geo / Rule .dat files */}
      <div className="sec-head">
        <h3 className="sec-title">{t("dat")}</h3>
      </div>

      <div className="surface-card g-card">
        <div className="setting-desc" style={{ marginBottom: 10 }}>
          {t("dathint")}
        </div>

        {dats.length > 0 ? (
          <div>
            {dats.map((f) => (
              <div key={f.name} className="setting-row">
                <div>
                  <div className="setting-label" dir="ltr">
                    {f.name}
                  </div>
                  <div className="setting-desc" dir="ltr">
                    {(f.size / 1048576).toFixed(1)} MB
                  </div>
                </div>
                <Button
                  size="sm"
                  icon={<Trash2 size={13} />}
                  aria-label={t("del")}
                  onClick={() => onDeleteDat(f.name)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: "14px 8px" }}>
            {t("nodat")}
          </div>
        )}

        <div className="row-flex" style={{ marginTop: 12 }}>
          <Button icon={<Download size={14} />} loading={geoLoading} onClick={onUpdateGeo}>
            {t("geo")}
          </Button>
          <Button
            variant="filled"
            icon={<Upload size={14} />}
            onClick={() => fileRef.current?.click()}
          >
            {t("upload")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".dat"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadDats(e.target.files);
                e.target.value = "";
              }
            }}
          />
        </div>
      </div>

      {/* Security & Session */}
      <div className="sec-head">
        <h3 className="sec-title">{t("security")}</h3>
      </div>

      <div className="surface-card g-card">
        <div className="row-flex">
          <Button icon={<KeyRound size={14} />} onClick={() => setPwOpen(true)}>
            {t("setpass")}
          </Button>
          <Button destructive icon={<LogOut size={14} />} onClick={onLogout}>
            {t("logout")}
          </Button>
        </div>
      </div>

      {/* Password Dialog */}
      <Dialog
        open={pwOpen}
        onOpenChange={setPwOpen}
        title={t("setpass")}
        description={t("passHint")}
        actions={
          <>
            <Button onClick={() => setPwOpen(false)}>{t("cancel")}</Button>
            <Button variant="filled" loading={pwBusy} onClick={handlePasswordSubmit}>
              {t("save")}
            </Button>
          </>
        }
      >
        <div style={{ marginTop: 10 }}>
          <Input
            type="password"
            value={pwVal}
            onValueChange={setPwVal}
            placeholder={t("pass")}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") handlePasswordSubmit();
            }}
          />
        </div>
      </Dialog>
    </div>
  );
}
