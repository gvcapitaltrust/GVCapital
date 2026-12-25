import { redirect } from "next/navigation";

// Deposits are approved on the Deposits page, dividends paid on the Dividends page.
export default function ApprovalsPage() {
    redirect("/admin/deposits");
}
