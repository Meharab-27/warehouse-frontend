import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/apiClient";
import { label, type Row, str, type User } from "@/lib/domain";
import { type Action, actions } from "@/lib/forms";
import { count, t } from "@/lib/i18n";
import { useWorkspace } from "./shared";
import { Button } from "./ui/button";

const sections = ["sales-orders", "purchase-orders", "transfers"];
/**
 * What can be done to all of these records at once: steps every one of them
 * allows that need no answers. Cancelling and rejecting stay one at a time.
 */
export function bulkActions(section: string, user: User, records: Row[]) {
  if (!sections.includes(section) || !records.length) return [];
  const each = records.map((r) =>
    actions(section, user, r).filter(
      (a) =>
        !a.danger &&
        !a.lines &&
        !a.upload &&
        !a.checkout &&
        !a.name.startsWith("Edit ") &&
        !a.fields?.({}).length,
    ),
  );
  return each[0].filter((a) =>
    each.every((list) => list.some((b) => b.name === a.name)),
  );
}
export function BulkBar({
  section,
  records,
  done,
}: {
  section: string;
  records: Row[];
  /** The records that couldn't be changed stay selected. */
  done: (left: string[]) => void;
}) {
  const { user, notify } = useWorkspace();
  const client = useQueryClient();
  const [asking, setAsking] = useState<string>(),
    // Live updates can drop records from the list while this runs.
    [progress, setProgress] = useState({ finished: 0, total: 0 });
  const options = bulkActions(section, user, records);
  const run = useMutation({
    mutationFn: async (name: string) => {
      const failed: { id: string; text: string }[] = [];
      setProgress({ finished: 0, total: records.length });
      // One at a time: they compete for the same stock.
      for (const r of records) {
        const action = actions(section, user, r).find(
          (a: Action) => a.name === name,
        );
        try {
          if (action)
            await api(action.path, {
              method: action.method,
              body: action.fixed ?? {},
            });
        } catch (e) {
          failed.push({
            id: str(r, "id"),
            text: `${label(r)}: ${t((e as Error).message)}`,
          });
        }
        setProgress((p) => ({ ...p, finished: p.finished + 1 }));
      }
      return { failed, total: records.length };
    },
    onSuccess: async ({ failed, total }) => {
      await client.invalidateQueries({ queryKey: ["data"] });
      setAsking(undefined);
      done(failed.map((f) => f.id));
      if (failed.length < total)
        notify(
          t("{n} of {total} done", { n: total - failed.length, total }),
          failed.length ? "warning" : "success",
        );
      for (const f of failed.slice(0, 4)) notify(f.text, "error");
    },
  });
  const chosen = options.find((a) => a.name === asking);
  return (
    <div className="bulkBar" role="toolbar" aria-label={t("Selected records")}>
      <strong>
        {run.isPending
          ? t("{n} of {total} done", {
              n: progress.finished,
              total: progress.total,
            })
          : chosen
            ? count(
                records.length,
                "{action}: 1 record?",
                "{action}: {n} records?",
                { action: t(chosen.name) },
              )
            : count(records.length, "1 selected", "{n} selected")}
      </strong>
      {chosen ? (
        <>
          <Button
            type="button"
            disabled={run.isPending}
            onClick={() => run.mutate(chosen.name)}
          >
            {t(run.isPending ? "Working…" : "Yes, do it")}
          </Button>
          <Button
            variant="outline"
            type="button"
            disabled={run.isPending}
            onClick={() => setAsking(undefined)}
          >
            {t("Back")}
          </Button>
        </>
      ) : (
        <>
          {options.map((a) => (
            <Button
              key={a.name}
              type="button"
              onClick={() => setAsking(a.name)}
            >
              {t(a.name)}
            </Button>
          ))}
          {!options.length && (
            <small>{t("These records need different steps.")}</small>
          )}
          <Button variant="outline" type="button" onClick={() => done([])}>
            {t("Clear")}
          </Button>
        </>
      )}
    </div>
  );
}
