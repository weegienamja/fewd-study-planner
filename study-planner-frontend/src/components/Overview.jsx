import { dayLabel, duration } from "../planLabels";
import { Attention } from "./StudyPlan";
import { clockTime } from "../../../shared/availability.js";
export default function Overview({ data }) {
  const { account, schedule: p } = data;
  const first = [...p.locked, ...p.recommendations]
    .sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start)
    .slice(0, 5);
  return (
    <div className="planning-layout">
      <div>
        <h2>Workload overview</h2>
        <p className="overview-lead">
          {account.total - account.completed} outstanding · {data.overdue} overdue
        </p>
        <dl className="ledger">
          {Object.entries({
            "Weekly availability": duration(data.weekCapacity),
            "Remaining estimated work": duration(p.required),
            "Allocated in 28 days": duration(p.allocated),
            "Unscheduled effort": duration(p.shortfall),
            "Completed tasks": account.completed + " of " + account.total,
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {p.unknown > 0 && <p>{p.unknown} outstanding estimates needed.</p>}
        <h2>Work by module</h2>
        {data.modules.length ? (
          <table className="workload-table">
            <thead>
              <tr>
                {["Module", "Estimate (h)", "Logged (h)", "Left (h)"].map((h) => (
                  <th scope="col" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.modules.map((m) => (
                <tr key={m.name}>
                  <th scope="row">{m.name}</th>
                  {["estimated", "recorded", "remaining"].map((k) => (
                    <td key={k}>{m[k] / 100}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Add a task to compare study effort.</p>
        )}
        <Attention items={data.items} />
      </div>
      <aside>
        <h2>Next deadlines</h2>
        {data.upcoming.length ? (
          <ul className="plain-list">
            {data.upcoming.map((t) => (
              <li key={t._id}>
                <strong>{t.title}</strong>
                <small>
                  {dayLabel(t.deadline)} · {t.analysis?.risk}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p>No upcoming deadlines.</p>
        )}
        <h2>Next study sessions</h2>
        {first.length ? (
          <ul className="plain-list">
            {first.map((s, i) => (
              <li key={i}>
                <strong>{s.title}</strong>
                <small>
                  {dayLabel(s.day)} · {clockTime(s.start)} · {s.id ? "Reserved" : "Recommended"}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p>No upcoming sessions.</p>
        )}
      </aside>
    </div>
  );
}
