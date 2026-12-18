import { withAuth } from "@/server/auth/withAuth";
import { createContact, listContacts } from "@/server/services/contact.service";
import { ok } from "@/server/utils/apiResponse";
import { parsePagination } from "@/server/utils/pagination";
import { createContactSchema } from "@/server/validators/customer";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const companyId = searchParams.get("companyId")?.trim() || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listContacts(auth, pagination, {
    companyId,
    search,
    isArchived,
  });

  return ok(items, 200, {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  });
});

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = createContactSchema.parse(body);

  const contact = await createContact(auth, input);
  return ok(contact, 201);
});
