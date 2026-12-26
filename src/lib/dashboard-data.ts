export type DashboardAuthorization =
  | { authorized: true; ownerId: string }
  | { authorized: false; status: 401 | 403 | 503 };

export type DashboardData = {
  owner: { name: string | null; email: string };
  clients: number;
  activeLoans: number;
  outstanding: string;
  today: string;
};

export type DashboardLoadResult =
  | { kind: "denied"; status: 401 | 403 }
  | { kind: "unavailable" }
  | { kind: "ready"; data: DashboardData };

export async function loadDashboardData(dependencies: {
  authorize: () => Promise<DashboardAuthorization>;
  loadOwner: (ownerId: string) => Promise<DashboardData["owner"] | null>;
  countClients: () => Promise<number>;
  loadActiveLoans: () => Promise<{ count: number; outstanding: string | null }>;
  loadTodayCollections: () => Promise<string | null>;
}): Promise<DashboardLoadResult> {
  let access: DashboardAuthorization;
  try {
    access = await dependencies.authorize();
  } catch {
    return { kind: "unavailable" };
  }

  if (!access.authorized) {
    return access.status === 401 || access.status === 403
      ? { kind: "denied", status: access.status }
      : { kind: "unavailable" };
  }

  try {
    const [owner, clients, loans, today] = await Promise.all([
      dependencies.loadOwner(access.ownerId),
      dependencies.countClients(),
      dependencies.loadActiveLoans(),
      dependencies.loadTodayCollections(),
    ]);
    if (!owner) return { kind: "unavailable" };
    return {
      kind: "ready",
      data: {
        owner,
        clients,
        activeLoans: loans.count,
        outstanding: loans.outstanding ?? "0.00",
        today: today ?? "0.00",
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}
