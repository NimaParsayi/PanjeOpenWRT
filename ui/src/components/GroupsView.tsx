import { Button, Checkbox, Input } from "glisse";
import { Layers, Plus, Trash2 } from "lucide-react";
import type { I18nKey } from "../i18n";
import type { Data, Group, GroupStrategy } from "../types";
import { GlassSelect } from "./GlassSelect";

interface GroupsViewProps {
  data: Data;
  t: (k: I18nKey) => string;
  onSaveGroups: (groups: Group[]) => Promise<void>;
  onOpenSubs: () => void;
}

export function GroupsView({
  data,
  t,
  onSaveGroups,
  onOpenSubs,
}: GroupsViewProps) {
  const strategyItems = [
    { value: "single", label: t("single") },
    { value: "roundRobin", label: t("roundRobin") },
    { value: "random", label: t("random") },
    { value: "leastPing", label: t("leastPing") },
  ];

  function updateGroup(idx: number, patch: Partial<Group>) {
    const next = structuredClone(data.groups);
    next[idx] = { ...next[idx], ...patch };
    onSaveGroups(next);
  }

  function toggleMember(idx: number, key: "nodes" | "subs", id: string, checked: boolean) {
    const next = structuredClone(data.groups);
    const list = (next[idx][key] || []).filter((x) => x !== id);
    if (checked) list.push(id);
    next[idx][key] = list;
    onSaveGroups(next);
  }

  function deleteGroup(idx: number) {
    const next = structuredClone(data.groups);
    next.splice(idx, 1);
    onSaveGroups(next);
  }

  function addGroup() {
    const next = structuredClone(data.groups);
    next.push({
      id: "",
      name: t("newgroup"),
      strategy: "roundRobin",
      nodes: [],
      subs: [],
    });
    onSaveGroups(next);
  }

  return (
    <div className="view-enter">
      <div className="sec-head" style={{ marginTop: 6 }}>
        <h3 className="sec-title">
          {t("groups")}
          <span className="sec-badge">{data.groups.length}</span>
        </h3>
        <Button variant="filled" size="sm" icon={<Plus size={15} />} onClick={addGroup}>
          {t("newgroup")}
        </Button>
      </div>

      {data.groups.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {data.groups.map((g, idx) => (
            <div key={g.id || idx} className="surface-card g-card" style={{ marginBottom: 0 }}>
              <div className="row-flex" style={{ flexWrap: "nowrap" }}>
                <div className="grow">
                  <Input
                    size="md"
                    defaultValue={g.name}
                    placeholder={t("name")}
                    onBlur={(e) => {
                      if (e.target.value !== g.name) {
                        updateGroup(idx, { name: e.target.value });
                      }
                    }}
                  />
                </div>
                <GlassSelect
                  size="md"
                  items={strategyItems}
                  value={g.strategy}
                  onValueChange={(v) => updateGroup(idx, { strategy: v as GroupStrategy })}
                />
                <Button
                  size="md"
                  icon={<Trash2 size={14} />}
                  aria-label={t("del")}
                  onClick={() => deleteGroup(idx)}
                />
              </div>

              <div className="member-pick" style={{ marginTop: 12 }}>
                {data.subs.map((s) => (
                  <label key={s.id} className="member-row">
                    <Checkbox
                      checked={(g.subs || []).includes(s.id)}
                      onCheckedChange={(c) => toggleMember(idx, "subs", s.id, c)}
                    />
                    <strong>{s.name}</strong>
                    <span className="setting-desc">({t("wholesub")})</span>
                  </label>
                ))}
                {data.nodes.map((n) => (
                  <label key={n.id} className="member-row">
                    <Checkbox
                      checked={(g.nodes || []).includes(n.id)}
                      onCheckedChange={(c) => toggleMember(idx, "nodes", n.id, c)}
                    />
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {n.name}
                    </span>
                  </label>
                ))}
                {data.nodes.length === 0 && data.subs.length === 0 && (
                  <div className="empty-state" style={{ padding: "14px 8px" }}>
                    <span>{t("nonodes")}</span>
                    <Button size="sm" variant="filled" icon={<Plus size={14} />} onClick={onOpenSubs}>
                      {t("addsrv")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="surface-card g-card">
          <div className="empty-state">
            <Layers size={28} opacity={0.45} />
            <Button variant="filled" icon={<Plus size={15} />} onClick={addGroup}>
              {t("newgroup")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
