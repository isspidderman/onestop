import { DocumentVault } from "@/components/documents/DocumentVault";
import { PageHeader } from "@/components/ui";
import { studentPage } from "@/lib/auth/guards";
import { vaultDocuments } from "@/lib/profile/service";

export const metadata = { title: "Document vault" };

export default async function Documents() {
  const s = await studentPage();
  const docs = await vaultDocuments(s.user.id);
  return (
    <>
      <PageHeader title="Document vault" description="Upload once, reuse in every application. Files are stored privately, never at a public URL, and every view is logged." />
      <DocumentVault initial={docs} />
    </>
  );
}
