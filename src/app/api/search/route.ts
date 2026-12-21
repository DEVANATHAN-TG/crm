import { withAuth } from "@/server/auth/withAuth";
import { Company, Deal, Lead } from "@/server/models";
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
    }>({ leads: [], companies: [], deals: [] });
  }

  const escaped = escapeRegex(q);
  // Prefix regex keeps index usage efficient and prevents regex injection
  const prefixRegex = new RegExp(`^${escaped}`, "i");

  const canViewLeads = hasAction(auth.permissions, "Leads", "View");
  const canViewCustomers = hasAction(auth.permissions, "Customers", "View");
  const canViewDeals = hasAction(auth.permissions, "Deals", "View");

  const [leads, companies, deals] = await Promise.all([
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
  ]);

  return ok<{
    leads: SearchResultItem[];
    companies: SearchResultItem[];
    deals: SearchResultItem[];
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
  });
});
