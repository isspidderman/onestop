import { Badge, fmtDate } from "@/components/ui";

export function TrustBadges({ dataStatus, partnership, isDemo, verifiedAt }: { dataStatus: string; partnership: string; isDemo: boolean; verifiedAt: Date | null }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {isDemo && <Badge tone="violet">Demo institution (fictional)</Badge>}
      {dataStatus === "verified" ? (
        <Badge tone="green">Verified {verifiedAt ? fmtDate(verifiedAt) : ""}</Badge>
      ) : (
        <Badge tone="amber">Unverified information</Badge>
      )}
      {partnership === "partner" ? <Badge tone="blue">OneStop partner</Badge> : null}
    </div>
  );
}
