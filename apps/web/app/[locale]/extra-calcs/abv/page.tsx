import { defaultLocale } from "@meadtools/i18n";
import { redirect } from "next/navigation";

export default async function AbvCalc({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(locale === defaultLocale ? "/extra-calcs" : `/${locale}/extra-calcs`);
}
