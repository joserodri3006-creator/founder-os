export const GOAL_PERIODS = ["week", "month", "quarter", "year"] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];
export const GOAL_DIRECTIONS = ["at_least", "at_most"] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];
export const GOAL_SOURCES = ["automatic", "manual"] as const;
export type GoalSource = (typeof GOAL_SOURCES)[number];

export const GOAL_METRICS = {
  new_leads: "Neue Leads",
  won_leads: "Gewonnene Leads",
  customers_created: "Neue Kunden",
  orders: "Aufträge",
  order_value: "Auftragswert",
  income: "Einnahmen",
  expense: "Ausgaben",
  balance: "Saldo",
  active_products: "Aktive Produkte",
  open_tasks: "Offene Aufgaben",
  completed_tasks: "Erledigte Aufgaben",
  overdue_tasks: "Überfällige Aufgaben",
  agent_runs: "Agentenläufe",
  failed_agent_runs: "Fehlerhafte Agentenläufe",
} as const;
export type GoalMetric = keyof typeof GOAL_METRICS;

export function isGoalMetric(value: unknown): value is GoalMetric {
  return typeof value === "string" && value in GOAL_METRICS;
}

export function calculateGoalResult(target: number, actual: number | null, direction: GoalDirection) {
  if (actual === null || !Number.isFinite(actual)) return { variance: null, achievement: null };
  const variance = actual - target;
  let achievement: number;
  if (target === 0) achievement = direction === "at_most" ? (actual <= 0 ? 100 : 0) : (actual >= 0 ? 100 : 0);
  else if (direction === "at_most") achievement = actual <= target ? 100 : Math.max(0, (target / actual) * 100);
  else achievement = (actual / target) * 100;
  return { variance, achievement };
}

export function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
