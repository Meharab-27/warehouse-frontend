import { ArrowRight, CircleCheckBig } from "lucide-react";
import Link from "next/link";
import { num, type Row, rows } from "@/lib/domain";
import { count, t } from "@/lib/i18n";
import { describe, type Job } from "@/lib/tasks";
import {
  Empty,
  Header,
  Loading,
  Problem,
  useData,
  useWorkspace,
} from "./shared";
import { buttonVariants } from "./ui/button";

function useJobs() {
  const { user } = useWorkspace();
  const query = useData<Row>("/dashboard/tasks", {}, true, {
    refetchInterval: 120000,
  });
  const jobs = rows(query.data?.data.tasks).flatMap(
    (task) => describe(task, user.role) ?? [],
  );
  return { query, jobs, total: num(query.data?.data ?? {}, "total") };
}
function JobItem({ job, first = false }: { job: Job; first?: boolean }) {
  return (
    <li className="job" data-priority={job.priority}>
      <i aria-hidden="true" />
      <div>
        <strong>{job.title}</strong>
        {job.priority === 1 && <span className="sr-only">{t("Urgent")}</span>}
        {job.detail && <small>{job.detail}</small>}
      </div>
      <Link
        href={job.href}
        className={buttonVariants({ variant: first ? "default" : "outline" })}
      >
        {job.action}
      </Link>
    </li>
  );
}
/** The few things worth doing first, on the overview. */
export function Briefing() {
  const { query, jobs, total } = useJobs();
  // An older API has no task list. The rest of the overview still works.
  if (query.error) return null;
  if (!query.data)
    return (
      <section className="panel" aria-busy="true">
        <Loading />
      </section>
    );
  const top = jobs.slice(0, 3);
  return (
    <section className="panel briefing">
      <div className="panelHead">
        <h2>
          {top.length
            ? count(
                top.length,
                "1 thing needs you today",
                "{n} things need you today",
              )
            : t("Nothing is waiting for you")}
        </h2>
        {total > top.length && (
          <Link className="textLink" href="/tasks">
            {t("See all {n}", { n: total })}
            <ArrowRight />
          </Link>
        )}
      </div>
      {top.length ? (
        <ul>
          {top.map((job, i) => (
            <JobItem key={job.key} job={job} first={!i} />
          ))}
        </ul>
      ) : (
        <p className="briefingDone">
          <CircleCheckBig />
          {t("New work shows up here as it arrives.")}
        </p>
      )}
    </section>
  );
}
const groups: [number, string][] = [
  [1, "Do first"],
  [2, "Today"],
  [3, "When you have time"],
];
/** Everything waiting for this person, most urgent first. */
export function Tasks() {
  const { query, jobs, total } = useJobs();
  return (
    <div className="stack">
      <Header
        name={t("My tasks")}
        subtitle={t(
          "Work waiting for you, most urgent first. A task disappears once it’s done.",
        )}
      />
      {query.error ? (
        <Problem error={query.error} retry={() => query.refetch()} />
      ) : !query.data ? (
        <Loading />
      ) : !jobs.length ? (
        <section className="panel">
          <Empty>
            {t("Nothing is waiting for you. New work shows up here.")}
          </Empty>
        </section>
      ) : (
        <>
          {groups.map(([priority, name]) => {
            const list = jobs.filter((j) => j.priority === priority);
            return list.length ? (
              <section className="panel" key={priority}>
                <h2>{t(name)}</h2>
                <ul>
                  {list.map((job, i) => (
                    <JobItem
                      key={job.key}
                      job={job}
                      first={job.key === jobs[0].key && !i}
                    />
                  ))}
                </ul>
              </section>
            ) : null;
          })}
          {total > jobs.length && (
            <p>
              {t(
                "Showing the oldest of each kind. {n} more will appear as you finish these.",
                { n: total - jobs.length },
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}
/** For the count on the navigation. */
export function useTaskCount() {
  return useJobs().total;
}
