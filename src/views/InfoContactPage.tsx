import { InfoContactContent } from "@/components/InfoContactContent";
import { InfoExperience } from "@/components/InfoExperience";
import { JsonLd } from "@/components/JsonLd";
import type { RouteLocale } from "@/lib/i18n/routing";
import { infoGraph } from "@/lib/seoSchema";

export function InfoContactPageView({ locale }: { locale: RouteLocale }) {
  return (
    <main className="h-[100dvh] overflow-hidden bg-background">
      <JsonLd id="info-jsonld" data={infoGraph(locale)} />
      <InfoExperience>
        <InfoContactContent />
      </InfoExperience>
    </main>
  );
}
