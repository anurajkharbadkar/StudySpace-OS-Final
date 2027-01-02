import { handleAnalyticsGet } from "@/lib/domain/analytics-route";

export async function GET(request: Request) {
  return handleAnalyticsGet(request, { requireFinancialView: true });
}
