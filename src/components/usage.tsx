import { useState } from "react";
import { at, num, type Row, row } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { Header, Loading, Problem, useData } from "./shared";
import { NativeSelect } from "./ui/native-select";

const big = (n: number) => n.toLocaleString("en-US");
const cost = (usd: number) =>
  usd > 0 && usd < 0.01 ? t("Under $0.01") : `$${usd.toFixed(2)}`;
/** What the AI features used, and roughly what that cost. */
export function Usage() {
  const [days, setDays] = useState(30);
  const query = useData<Row>("/ai/usage", { days }, true, { keep: true });
  const r = query.data?.data;
  const features = r
    ? ([
        ["Ops Copilot", "Questions", row(r.copilot)],
        ["Restock agent", "Runs", row(r.restockAgent)],
      ] as const)
    : [];
  const unpriced = features.some(
    ([, , f]) => num(f, "uses") > 0 && f.estimatedCostUsd == null,
  );
  return (
    <div className="stack">
      <Header
        name="AI usage"
        subtitle={t(
          "How much the copilot and the restock agent were used, and what the model provider is likely to charge.",
        )}
      >
        <NativeSelect
          aria-label={t("Period")}
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {t("Last {n} days", { n })}
            </option>
          ))}
        </NativeSelect>
      </Header>
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !r ? (
        <Loading />
      ) : (
        <>
          <div className="usage" aria-busy={query.isFetching}>
            {features.map(([name, unit, f]) => (
              <section className="panel pad" key={name}>
                <h2>{t(name)}</h2>
                <dl className="facts">
                  {(
                    [
                      [unit, big(num(f, "uses"))],
                      [
                        "Estimated cost",
                        f.estimatedCostUsd == null
                          ? "—"
                          : cost(num(f, "estimatedCostUsd")),
                      ],
                      [
                        "Average time",
                        at(f, "averageSeconds") == null
                          ? "—"
                          : t("{n} seconds", {
                              n: Math.round(num(f, "averageSeconds")),
                            }),
                      ],
                      ["Tokens read", big(num(f, "promptTokens"))],
                      ["Tokens written", big(num(f, "completionTokens"))],
                    ] as const
                  ).map(([key, value]) => (
                    <div key={key}>
                      <dt>{t(key)}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          {unpriced && (
            <output className="notice">
              {t(
                "No prices are set, so the cost can’t be estimated. Set LLM_INPUT_PRICE_PER_MILLION and LLM_OUTPUT_PRICE_PER_MILLION on the API.",
              )}
            </output>
          )}
        </>
      )}
    </div>
  );
}
