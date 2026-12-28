import { withAuth } from "@/server/auth/withAuth";
import { Capa, Company, Deal, Lead, SupportIssue } from "@/server/models";
import { buildScopeFilter, hasAction } from "@/server/rbac";
import { ok } from "@/server/utils/apiResponse";

interface SearchResultItem {
  id: string;
  label: string;
  subLabel: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const GET = withAuth(async (req, _context, auth) => {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return ok<{
      leads: SearchResultItem[];
      companies: SearchResultItem[];
      deals: SearchResultItem[];
      issues: SearchResultItem[];
      capas: SearchResultItem[];
    }>({ leads: [], companies: [], deals: [], issues: [], capas: [] });
  }

  const escaped = escapeRegex(q);
  // Prefix regex keeps index usage efficient and prevents regex injection
  const prefixRegex = new RegExp(`^${escaped}`, "i");

  const canViewLeads = hasAction(auth.permissions, "Leads", "View");
  const canViewCustomers = hasAction(auth.permissions, "Customers", "View");
  const canViewDeals = hasAction(auth.permissions, "Deals", "View");
  const canViewCapa = hasAction(auth.permissions, "Capa", "View");

  const [leads, companies, deals, issues, capas] = await Promise.all([
    canViewLeads
      ? buildScopeFilter(auth, "Leads", {
          ownerField: "createdBy",
          assignedField: "assignedEmployeeId",
        }).then((scope) =>
          Lead.find({
            ...scope,
            isArchived: false,
            $or: [
              { fullName: prefixRegex },
              { emailAddress: prefixRegex },
              { companyName: prefixRegex },
            ],
          })
            .select({ fullName: 1, companyName: 1, emailAddress: 1 })
            .limit(3)
            .lean()
        )
      : Promise.resolve([]),

    canViewCustomers
      ? buildScopeFilter(auth, "Customers", {
          ownerField: "createdBy",
          assignedField: "assignedEmployeeId",
        }).then((scope) =>
          Company.find({
            ...scope,
            isArchived: false,
            $or: [{ companyName: prefixRegex }, { industry: prefixRegex }],
          })
            .select({ companyName: 1, industry: 1 })
            .limit(3)
            .lean()
        )
      : Promise.resolve([]),

    canViewDeals
      ? buildScopeFilter(auth, "Deals", {
          ownerField: "createdBy",
          assignedField: "assignedEmployeeId",
        }).then((scope) =>
          Deal.find({
            ...scope,
            isArchived: false,
            dealName: prefixRegex,
          })
            .select({ dealName: 1, closureStatus: 1, serviceProduct: 1 })
            .limit(3)
            .lean()
        )
      : Promise.resolve([]),

    canViewCapa
      ? buildScopeFilter(auth, "Capa", {
          ownerField: "createdBy",
          assignedField: "assignedEmployeeId",
        }).then((scope) =>
          SupportIssue.find({
            $and: [
              scope,
              {
                isArchived: false,
                $or: [{ issueNumber: prefixRegex }, { title: prefixRegex }],
              },
            ],
          })
            .select({ issueNumber: 1, title: 1, status: 1 })
            .limit(3)
            .lean()
        )
      : Promise.resolve([]),

    canViewCapa
      ? buildScopeFilter(auth, "Capa", {
          ownerField: "createdBy",
          assignedField: "ownerEmployeeId",
        }).then((scope) =>
          Capa.find({
            $and: [
              scope,
              {
                isArchived: false,
                $or: [{ capaNumber: prefixRegex }, { title: prefixRegex }],
              },
            ],
          })
            .select({ capaNumber: 1, title: 1, status: 1 })
            .limit(3)
            .lean()
        )
      : Promise.resolve([]),
  ]);

  return ok<{
    leads: SearchResultItem[];
    companies: SearchResultItem[];
    deals: SearchResultItem[];
    issues: SearchResultItem[];
    capas: SearchResultItem[];
  }>({
    leads: leads.map((l) => ({
      id: l._id.toString(),
      label: l.fullName,
      subLabel: l.companyName || l.emailAddress || "Lead",
    })),
    companies: companies.map((c) => ({
      id: c._id.toString(),
      label: c.companyName,
      subLabel: c.industry || "Company",
    })),
    deals: deals.map((d) => ({
      id: d._id.toString(),
      label: d.dealName,
      subLabel: d.serviceProduct || d.closureStatus,
    })),
    issues: issues.map((i) => ({
      id: i._id.toString(),
      label: `${i.issueNumber} — ${i.title}`,
      subLabel: i.status,
    })),
    capas: capas.map((c) => ({
      id: c._id.toString(),
      label: `${c.capaNumber} — ${c.title}`,
      subLabel: c.status,
    })),
  });
});
