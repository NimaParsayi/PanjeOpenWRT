import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Glass, Input, TabBar } from "glisse";
import { Layers, Power, Route, Settings as SettingsIcon } from "lucide-react";
import {
  apiCall,
  apiChangePassword,
  apiDeleteDat,
  apiGetDats,
  apiGetLogs,
  apiLogin,
  apiUploadDat,
  UnauthorizedError,
} from "./api";
import { ConnectView } from "./components/ConnectView";
import { orderForDir } from "./components/GlassSelect";
import { GroupsView } from "./components/GroupsView";
import { RulesView } from "./components/RulesView";
import { SettingsView } from "./components/SettingsView";
import { LogsSheet, SubsSheet } from "./components/Sheets";
import { friendlyError } from "./errors";
import { createTranslator } from "./i18n";
import type {
  DatFile,
  Group,
  Lang,
  Rule,
  Settings,
  StateResponse,
  TabId,
  ThemeMode,
} from "./types";

function detectLang(): Lang {
  const saved = localStorage.getItem("lang");
  if (saved === "fa" || saved === "en") return saved;
  return (navigator.language || "").startsWith("fa") ? "fa" : "en";
}

function detectTheme(): ThemeMode {
  const saved = localStorage.getItem("panje_theme");
  if (saved === "light" || saved === "dark" || saved === "auto") return saved;
  return "auto";
}

export function App() {
  const [lang, setLang] = useState<Lang>(detectLang);
  const [theme, setTheme] = useState<ThemeMode>(detectTheme);
  const [tab, setTab] = useState<TabId>("connect");
  const [state, setState] = useState<StateResponse | null>(null);
  const [needLogin, setNeedLogin] = useState(false);

  const [loginPw, setLoginPw] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const [pending, setPending] = useState(0);
  const [powerBusy, setPowerBusy] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [subsOpen, setSubsOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const [logs, setLogs] = useState<string[]>([]);
  const [dats, setDats] = useState<DatFile[]>([]);

  const [toast, setToast] = useState<{ msg: string; err: boolean; show: boolean }>({
    msg: "",
    err: false,
    show: false,
  });
  const toastTimer = useRef<number | null>(null);

  const t = useMemo(() => createTranslator(lang), [lang]);

  const showToast = useCallback((msg: string, err = false) => {
    setToast({ msg, err, show: true });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, err ? 4500 : 1900);
  }, []);

  // Sync HTML lang, dir, and Glisse data-theme
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    localStorage.setItem("lang", lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("panje_theme", theme);
    if (theme === "auto") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = theme;
    }
  }, [theme]);

  const request = useCallback(
    async (method: string, path: string, body?: unknown, quiet = false) => {
      setPending((p) => p + 1);
      try {
        const res = await apiCall(method, path, body);
        if (res.data) {
          setState(res);
          setNeedLogin(false);
        }
        if (res.error && !quiet) {
          showToast(friendlyError(res.error, lang), true);
        }
        return res;
      } catch (e) {
        if (e instanceof UnauthorizedError) {
          setNeedLogin(true);
          return null;
        }
        if (!quiet) showToast(friendlyError(String(e), lang), true);
        return null;
      } finally {
        setPending((p) => Math.max(0, p - 1));
      }
    },
    [showToast, lang]
  );

  const loadDats = useCallback(async () => {
    try {
      const list = await apiGetDats();
      setDats(list);
    } catch (e) {
      if (e instanceof UnauthorizedError) setNeedLogin(true);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const list = await apiGetLogs();
      setLogs(list);
    } catch (e) {
      if (e instanceof UnauthorizedError) setNeedLogin(true);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    request("GET", "state", undefined, true);
  }, [request]);

  // Load dats when entering settings
  useEffect(() => {
    if (tab === "settings" && state && !needLogin) {
      loadDats();
    }
  }, [tab, state, needLogin, loadDats]);

  // Load logs when sheet opens
  useEffect(() => {
    if (logsOpen && !needLogin) {
      loadLogs();
    }
  }, [logsOpen, needLogin, loadLogs]);

  // Periodic background refresh
  useEffect(() => {
    const id = window.setInterval(() => {
      if (
        !state ||
        needLogin ||
        document.visibilityState !== "visible" ||
        dragging ||
        document.activeElement?.matches("input,textarea,select")
      ) {
        return;
      }
      if (logsOpen) {
        loadLogs();
      } else {
        request("GET", "state", undefined, true);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [state, needLogin, dragging, logsOpen, loadLogs, request]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!loginPw || loginBusy) return;
    setLoginBusy(true);
    const res = await apiLogin(loginPw);
    setLoginBusy(false);
    if (res.error) {
      showToast(friendlyError(res.error, lang), true);
      return;
    }
    setLoginPw("");
    await request("GET", "state");
  }

  async function saveGroups(groups: Group[]) {
    await request("PUT", "groups", groups);
  }

  async function setMainGroup(mutator: (g: Group) => void) {
    if (!state) return;
    const gs = structuredClone(state.data.groups);
    const g = gs.find((x) => x.id === state.data.settings.default) || gs[0];
    if (!g) return;
    mutator(g);
    await saveGroups(gs);
  }

  async function handleSelectAuto() {
    if (!state) return;
    await setMainGroup((g) => {
      g.strategy = "leastPing";
      g.subs = state.data.subs.map((s) => s.id);
      g.nodes = state.data.nodes.filter((n) => !n.sub).map((n) => n.id);
    });
  }

  async function handleSelectNode(id: string) {
    await setMainGroup((g) => {
      g.strategy = "single";
      g.nodes = [id];
      g.subs = [];
    });
  }

  async function handleTogglePower() {
    if (!state || powerBusy) return;
    setPowerBusy(true);
    try {
      const g =
        state.data.groups.find((x) => x.id === state.data.settings.default) ||
        state.data.groups[0];
      if (
        !state.status.running &&
        g &&
        !(g.nodes || []).length &&
        !(g.subs || []).length &&
        state.data.nodes.length > 0
      ) {
        await handleSelectAuto();
      }
      await request("POST", state.status.running ? "stop" : "apply", {});
    } finally {
      setPowerBusy(false);
    }
  }

  async function handlePingAll() {
    if (pinging) return;
    setPinging(true);
    try {
      await request("POST", "nodes/ping", {});
    } finally {
      setPinging(false);
    }
  }

  async function handleSaveSettings(next: Settings) {
    const res = await request("PUT", "settings", next);
    if (res && !res.error) showToast(t("saved"));
  }

  async function handleUploadDats(files: FileList) {
    setPending((p) => p + 1);
    try {
      for (const f of Array.from(files)) {
        showToast("… " + f.name);
        const res = await apiUploadDat(f);
        if (res.error) {
          showToast(friendlyError(res.error, lang), true);
        } else {
          if (res.data) setState(res);
          showToast(t("saved"));
        }
      }
    } catch (e) {
      if (e instanceof UnauthorizedError) setNeedLogin(true);
      else showToast(friendlyError(String(e), lang), true);
    } finally {
      setPending((p) => Math.max(0, p - 1));
      loadDats();
    }
  }

  const isConnected = Boolean(state?.status.running);

  return (
    <>
      {/* Lightweight Ambient Aurora Backdrop */}
      <div className={`ambient ${isConnected ? "connected" : ""}`} aria-hidden="true" />

      {/* Subtle top progress indicator */}
      <div className={`top-progress ${pending > 0 ? "active" : ""}`}>
        <div className="top-progress-bar" />
      </div>

      {/* Floating Glass Toast */}
      <div className={`toast-wrap ${toast.show ? "show" : ""}`}>
        <Glass
          variant="regular"
          tint={toast.err ? "rgba(220, 38, 38, 0.85)" : undefined}
          className={`toast-pill ${toast.err ? "err" : ""}`}
        >
          {toast.msg}
        </Glass>
      </div>

      {needLogin || !state ? (
        <div className="shell">
          <div className="login-wrap">
            <Glass variant="regular" className="login-card">
              <form onSubmit={handleLogin}>
                <img src="/logo.png" alt="Panje" className="login-logo" />
                <div style={{ marginBottom: 14 }}>
                  <Input
                    type="password"
                    size="lg"
                    value={loginPw}
                    onValueChange={setLoginPw}
                    placeholder={t("password")}
                    autoFocus
                  />
                </div>
                <Button
                  type="submit"
                  variant="filled"
                  size="lg"
                  loading={loginBusy}
                  style={{ width: "100%" }}
                >
                  {t("login")}
                </Button>
              </form>
            </Glass>
          </div>
        </div>
      ) : (
        <div className="shell">
          {/* Minimal Floating Header */}
          <header className="topbar">
            <Glass variant="regular" className="brand-pill">
              <img src="/icon.png" alt="" />
              <span>Panje</span>
            </Glass>

            <Glass
              interactive
              variant="regular"
              className="status-pill"
              onClick={() => setLogsOpen(true)}
              role="button"
              tabIndex={0}
              title={t("logs")}
            >
              <span className={`status-dot ${state.status.running ? "on" : ""}`} />
              <span>{state.status.running ? t("running") : t("stopped")}</span>
            </Glass>
          </header>

          {/* Main Content */}
          <main className="main">
            {state.status.err && (
              <div className="err-banner">{friendlyError(state.status.err, lang)}</div>
            )}

            {tab === "connect" && (
              <ConnectView
                data={state.data}
                status={state.status}
                busy={powerBusy}
                pinging={pinging}
                isRtl={lang === "fa"}
                t={t}
                onTogglePower={handleTogglePower}
                onSelectAuto={handleSelectAuto}
                onSelectNode={handleSelectNode}
                onDeleteNode={(id) => request("DELETE", `nodes/${id}`)}
                onPingAll={handlePingAll}
                onPingSub={async (subId) => {
                  await request("POST", "nodes/ping", { sub: subId });
                }}
                onOpenSubs={() => setSubsOpen(true)}
                onOpenGroups={() => setTab("groups")}
                onGoRules={() => setTab("rules")}
                onUpdateSub={async (id) => {
                  const res = await request("POST", `subs/${id}/update`, {});
                  if (res && !res.error) showToast(t("saved"));
                }}
              />
            )}

            {tab === "groups" && (
              <GroupsView
                data={state.data}
                t={t}
                onSaveGroups={saveGroups}
                onOpenSubs={() => setSubsOpen(true)}
              />
            )}

            {tab === "rules" && (
              <RulesView
                data={state.data}
                isRtl={lang === "fa"}
                t={t}
                onQuickAdd={async (match, target, name) => {
                  const res = await request("POST", "rules/quick", {
                    match,
                    target,
                    ...(name ? { name } : {}),
                  });
                  if (res && !res.error) {
                    showToast(t("saved"));
                    return true;
                  }
                  return false;
                }}
                onSaveRules={async (rules: Rule[]) => {
                  await request("PUT", "rules", rules);
                }}
                onSetDefault={async (target: string) => {
                  await request("PUT", "settings", { ...state.data.settings, default: target });
                }}
                onDragStateChange={setDragging}
              />
            )}

            {tab === "settings" && (
              <SettingsView
                settings={state.data.settings}
                dats={dats}
                lang={lang}
                theme={theme}
                geoLoading={geoLoading}
                t={t}
                onChangeLang={setLang}
                onChangeTheme={setTheme}
                onSaveSettings={handleSaveSettings}
                onUpdateGeo={async () => {
                  setGeoLoading(true);
                  const res = await request("POST", "geo", {});
                  setGeoLoading(false);
                  if (res && !res.error) showToast(t("saved"));
                  loadDats();
                }}
                onUploadDats={handleUploadDats}
                onDeleteDat={async (name) => {
                  await apiDeleteDat(name);
                  loadDats();
                }}
                onChangePassword={async (pw) => {
                  const res = await apiChangePassword(pw);
                  if (res.error) {
                    showToast(friendlyError(res.error, lang), true);
                    return false;
                  }
                  setNeedLogin(true);
                  return true;
                }}
                onLogout={async () => {
                  await request("POST", "logout", {}, true);
                  setNeedLogin(true);
                }}
                onOpenLogs={() => setLogsOpen(true)}
              />
            )}
          </main>

          {/* Floating Glisse Liquid Glass TabBar */}
          <nav className="dock" aria-label="Navigation">
            <TabBar
              value={tab}
              onValueChange={(v) => setTab(v as TabId)}
              items={orderForDir(
                [
                  { value: "connect", label: t("connect"), icon: <Power size={18} /> },
                  { value: "groups", label: t("groups"), icon: <Layers size={18} /> },
                  { value: "rules", label: t("rules"), icon: <Route size={18} /> },
                  { value: "settings", label: t("settings"), icon: <SettingsIcon size={18} /> },
                ],
                lang === "fa"
              )}
            />
          </nav>

          {/* Draggable Glisse Sheets */}
          <SubsSheet
            open={subsOpen}
            onOpenChange={setSubsOpen}
            data={state.data}
            lang={lang}
            t={t}
            onAddSub={async (name, url, hours) => {
              const res = await request("POST", "subs", { name, url, hours });
              if (res && !res.error) {
                showToast(t("saved"));
                return true;
              }
              return false;
            }}
            onUpdateSub={async (id) => {
              const res = await request("POST", `subs/${id}/update`, {});
              if (res && !res.error) showToast(t("saved"));
            }}
            onDeleteSub={async (id) => {
              await request("DELETE", `subs/${id}`);
            }}
            onImportLinks={async (text) => {
              const res = await request("POST", "nodes/import", { text });
              if (res && !res.error) {
                showToast(t("saved"));
                return true;
              }
              return false;
            }}
          />

          <LogsSheet
            open={logsOpen}
            onOpenChange={setLogsOpen}
            logs={logs}
            t={t}
            onRefresh={loadLogs}
            onCopy={() => {
              navigator.clipboard?.writeText(logs.join("\n"));
              showToast(t("copied"));
            }}
          />
        </div>
      )}
    </>
  );
}
