// Earlier versions wrote zero for both an empty estimate and a deliberate zero.
export function estimateOf(task) {
  if (task.estimatedHours == null || (Number(task.estimatedHours) === 0 && !task.estimateSpecified))
    return null;
  return Math.round(Number(task.estimatedHours) * 100);
}

export function effort(task) {
  const parts = task.subtasks?.length ? task.subtasks : [task];
  let estimated = 0,
    recorded = 0,
    remaining = 0,
    missing = 0,
    complete = 0;
  for (const part of parts) {
    const estimate = estimateOf(part);
    const spent = Math.round(Number(part.actualHours || 0) * 100);
    estimated += estimate ?? 0;
    recorded += spent;
    if (task.status === "completed" || part.done) complete++;
    else if (estimate === null) missing++;
    else remaining += Math.max(0, estimate - spent);
  }
  let progress = Math.floor((100 * complete) / parts.length);
  if (!task.subtasks?.length && task.status !== "completed" && estimated > 0)
    progress = Math.min(99, Math.floor((100 * recorded) / estimated));
  return { estimated, recorded, remaining, missing, progress };
}
