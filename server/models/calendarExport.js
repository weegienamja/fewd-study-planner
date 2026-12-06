import { validDeadline } from "../../shared/taskViews.js";
import { activeReservation, clockTime } from "../../shared/availability.js";
const escape = (value) =>
  String(value)
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\n|\r/g, "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
function folded(line) {
  let result = "",
    length = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (length + bytes > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += char;
    length += bytes;
  }
  return result;
}
export function calendarExport(tasks, reservations, now = new Date()) {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Student Study Planner//EN", "CALSCALE:GREGORIAN"];
  function event(id, title, start, duration) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escape(id) + "@student-study-planner",
      "DTSTAMP:" + stamp,
      start,
      "DURATION:" + duration,
      "SUMMARY:" + escape(title),
      "END:VEVENT",
    );
  }
  const byId = new Map(tasks.map((t) => [t._id, t]));
  for (const task of tasks.filter((t) => validDeadline(t.deadline)))
    event(
      task._id,
      "Deadline: " + task.title,
      "DTSTART;VALUE=DATE:" + task.deadline.replaceAll("-", ""),
      "P1D",
    );
  for (const item of reservations) {
    const task = byId.get(item.taskId);
    if (!activeReservation(item, byId)) continue;
    event(
      item.id,
      task ? "Study: " + task.title : item.title,
      "DTSTART:" + item.day.replaceAll("-", "") + "T" + clockTime(item.start).replace(":", "") + "00",
      "PT" + (item.end - item.start) + "M",
    );
  }
  return lines.concat("END:VCALENDAR").map(folded).join("\r\n") + "\r\n";
}
