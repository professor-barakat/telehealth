// T-090: likely duplicate patient records, identity facts only.
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { findDuplicates } from "@/server/mpi";

export const GET = handle(async () => {
  await requireUser("admin");
  return ok(await findDuplicates());
});
