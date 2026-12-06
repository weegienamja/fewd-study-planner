export const demoEnabled = process.env.NODE_ENV !== "production" && process.env.PLANNER_DEMO !== "0";
export let disabledDemoId;
export function disableDemoSessions(id) {
  disabledDemoId = id;
}
