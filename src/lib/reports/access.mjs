const platformReports = new Set(["users", "institutions", "memberships"]);
const personalReports = new Set(["skills", "projects", "evidence", "evaluations"]);

export function reportAllowed(role, kind) {
  return role === "admin" ? platformReports.has(kind) || personalReports.has(kind) : (role === "learner" || role === "mentor") && personalReports.has(kind);
}

export function validIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validDateRange(from, to) {
  return (!from || validIsoDate(from)) && (!to || validIsoDate(to)) && (!from || !to || from <= to);
}
