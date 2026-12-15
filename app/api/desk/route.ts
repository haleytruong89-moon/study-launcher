import { NextResponse } from "next/server";
import { readDesk } from "@/lib/desk/deskData";
import { requireChild, serverError } from "@/lib/today/service";

const NO_STORE = { "Cache-Control": "no-store" };

/** H2b "Bàn làm việc" (lib/desk/deskData.ts). Child's own session only. */
export async function GET() {
  const guard = await requireChild();
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(await readDesk(guard.ctx), { headers: NO_STORE });
  } catch (e) {
    return serverError("desk.get", e);
  }
}
