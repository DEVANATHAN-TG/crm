import { ReportingHierarchy } from "@/server/models";

export async function getDirectReportIds(
  workspaceId: string,
  employeeId: string
): Promise<string[]> {
  const edges = await ReportingHierarchy.find({
    workspaceId,
    supervisorEmployeeId: employeeId,
  })
    .select("employeeId")
    .lean();

  const directIds = new Set<string>();
  for (const edge of edges) {
    directIds.add(edge.employeeId.toString());
  }
  return Array.from(directIds);
}

export async function getSubordinateIds(
  workspaceId: string,
  employeeId: string
): Promise<string[]> {
  const edges = await ReportingHierarchy.find({ workspaceId })
    .select("employeeId supervisorEmployeeId")
    .lean();

  const childrenBySupervisor = new Map<string, string[]>();
  for (const edge of edges) {
    if (!edge.supervisorEmployeeId) continue;
    const supId = edge.supervisorEmployeeId.toString();
    const empId = edge.employeeId.toString();
    const list = childrenBySupervisor.get(supId) ?? [];
    list.push(empId);
    childrenBySupervisor.set(supId, list);
  }

  const visited = new Set<string>();
  const queue = [...(childrenBySupervisor.get(employeeId) ?? [])];

  while (queue.length > 0) {
    const nextId = queue.shift()!;
    if (visited.has(nextId)) continue;
    visited.add(nextId);

    const children = childrenBySupervisor.get(nextId) ?? [];
    for (const childId of children) {
      if (!visited.has(childId)) {
        queue.push(childId);
      }
    }
  }

  return Array.from(visited);
}

export async function wouldCreateHierarchyCycle(
  workspaceId: string,
  employeeId: string,
  newSupervisorId?: string | null
): Promise<boolean> {
  if (!newSupervisorId) return false;
  if (newSupervisorId === employeeId) return true;

  const edges = await ReportingHierarchy.find({ workspaceId })
    .select("employeeId supervisorEmployeeId")
    .lean();

  const supervisorByEmployee = new Map<string, string>();
  for (const edge of edges) {
    if (edge.supervisorEmployeeId) {
      supervisorByEmployee.set(
        edge.employeeId.toString(),
        edge.supervisorEmployeeId.toString()
      );
    }
  }

  const visited = new Set<string>();
  let current: string | undefined = newSupervisorId;

  while (current) {
    if (current === employeeId) return true;
    if (visited.has(current)) break;
    visited.add(current);
    current = supervisorByEmployee.get(current);
  }

  return false;
}
