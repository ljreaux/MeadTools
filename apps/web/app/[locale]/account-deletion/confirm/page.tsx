import initTranslations from "@/lib/i18n";
import { findDeletionRequest, getDeletionSummary } from "@/lib/account-deletion/service";

import { ConfirmDeletion } from "./ConfirmDeletion";

export const dynamic = "force-dynamic";

/**
 * The page an emailed deletion link opens (#669). Opening it deletes
 * nothing: email scanners open links, so deletion needs the button below.
 */
export default async function ConfirmAccountDeletionPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale }, { token }] = await Promise.all([params, searchParams]);
  const { t } = await initTranslations(locale, ["default"]);
  const { request } = token ? await findDeletionRequest(token) : { request: null };
  const summary = request ? await getDeletionSummary(request.user_id).catch(() => null) : null;

  return (
    <main className="relative flex w-full justify-center pt-[6rem] sm:pt-24">
      <section className="flex w-11/12 max-w-[720px] flex-col gap-5 rounded-xl bg-background p-6 md:p-12">
        <h1 className="text-3xl font-bold">{t("accountDeletion.self.confirmTitle")}</h1>
        {token && request && summary ? (
          <ConfirmDeletion
            token={token}
            summary={summary}
            keepPublicRecipes={request.keep_public_recipes}
          />
        ) : (
          <p role="alert" className="text-destructive">{t("accountDeletion.self.invalid")}</p>
        )}
      </section>
    </main>
  );
}
