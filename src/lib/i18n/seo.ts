import type { Metadata } from "next";

import {
  alternateOgLocale,
  localizePath,
  ogLocaleForRouteLocale,
  type RouteLocale,
} from "@/lib/i18n/routing";
import {
  defaultOgImagePath,
  defaultOgImageSize,
  portraitOgImagePath,
  portraitOgImageSize,
  siteUrl,
} from "@/lib/site";
import type { WorkCategoryId } from "@/lib/works";

/**
 * Crawlable titles and descriptions. English matches the live site;
 * Japanese is new SEO copy — listed in the PR for owner review.
 */
export const seoCopy = {
  en: {
    siteTitle: "SKMNG | TOKYO BASED VISUAL STORYTELLER",
    siteDescription:
      "SKMNG — Tokyo based visual storyteller. Cinematic photography archive and image-led work.",
    siteOgDescription:
      "Tokyo based visual storyteller — photography archive, work, and info.",
    siteTwitterDescription:
      "Tokyo based visual storyteller — photography archive and visual portfolio.",
    homeDescription:
      "SKMNG photography archive — cinematic frames, composition-led imagery, and the full catalogue.",
    homeOgDescription:
      "Tokyo based visual storyteller — photography archive, cinematic frames, and image-led work.",
    homeJsonLdName: "SKMNG — Tokyo-based visual storyteller and photographer",
    homeJsonLdDescription:
      "The complete archive of cinematic, composition-led photographs by SKMNG, a Tokyo-based visual storyteller.",
    homeGalleryName: "SKMNG — photography archive",
    homeSrHeading: "SKMNG",
    homeSrParagraph:
      "Tokyo based visual storyteller. Cinematic photography archive and image-led work.",
    projectTitle: "Project",
    projectDescription:
      "Selected client and personal projects by SKMNG — visual storytelling, photography, and design.",
    projectOgDescription: "Selected client and personal projects by SKMNG.",
    projectSrParagraph: "Selected client and personal projects by SKMNG.",
    projectDetailDescription: (title: string, category: string) =>
      `${title} — ${category.toLowerCase()} photography project by SKMNG, Tokyo-based visual storyteller.`,
    graphTitle: "Graph",
    graphDescription:
      "Graphic design and poster work by SKMNG — an immersive exhibition of printed sheets.",
    graphOgDescription: "Poster and graphic design exhibition by SKMNG.",
    graphSrParagraph:
      "Graphic design and poster work by SKMNG — view as a continuous exhibition.",
    graphJsonLdName: "Graph — SKMNG",
    graphJsonLdDescription: "Graphic design and poster work by SKMNG.",
    infoTitle: "Info",
    infoDescription:
      "About SKMNG — Hong Kong born, Tokyo based visual storyteller. Instagram, email, and prime lenses.",
    infoOgDescription:
      "Biography, Instagram, email, and how to reach SKMNG in Tokyo.",
    infoJsonLdName: "About SKMNG — Tokyo-based visual storyteller",
    breadcrumbHome: "Home",
    breadcrumbProject: "Project",
    breadcrumbInfo: "Info",
    profileTagline:
      "SKMNG is a Hong Kong–born, Tokyo-based visual storyteller, photographer, artist and graphic designer.",
    profileBio:
      "SKMNG is a visual storyteller, photographer, artist and graphic designer. Born in Hong Kong and based in Tokyo, Japan, his work centres on composition, silhouette and emotional resonance. He began photographing with his mother's camera at the age of 14 and works exclusively with prime lenses — 28mm and 43mm — moving with the frame rather than zooming.",
    keywords: [
      "SKMNG",
      "photography",
      "Tokyo photographer",
      "visual storyteller",
      "cinematic photography",
      "photography portfolio",
    ],
    categoryLabel: {
      PORTRAIT: "portrait",
      INTERIOR: "interior",
      LOCATION: "location",
    } satisfies Record<WorkCategoryId, string>,
  },
  ja: {
    siteTitle: "SKMNG｜東京を拠点とするビジュアルストーリーテラー",
    siteDescription:
      "SKMNG——東京を拠点とするビジュアルストーリーテラー。シネマティックな写真アーカイブとイメージ主導の作品。",
    siteOgDescription:
      "東京を拠点とするビジュアルストーリーテラー——写真アーカイブ、作品、インフォ。",
    siteTwitterDescription:
      "東京を拠点とするビジュアルストーリーテラー——写真アーカイブとビジュアルポートフォリオ。",
    homeDescription:
      "SKMNGの写真アーカイブ——シネマティックなフレーム、構図を軸としたイメージ、全カタログ。",
    homeOgDescription:
      "東京を拠点とするビジュアルストーリーテラー——写真アーカイブ、シネマティックなフレーム、イメージ主導の作品。",
    homeJsonLdName: "SKMNG——東京を拠点とするビジュアルストーリーテラー／フォトグラファー",
    homeJsonLdDescription:
      "東京を拠点とするビジュアルストーリーテラー、SKMNGによるシネマティックで構図主導の写真アーカイブ全点。",
    homeGalleryName: "SKMNG——写真アーカイブ",
    homeSrHeading: "SKMNG",
    homeSrParagraph:
      "東京を拠点とするビジュアルストーリーテラー。シネマティックな写真アーカイブとイメージ主導の作品。",
    projectTitle: "プロジェクト",
    projectDescription:
      "SKMNGによるクライアントワークと個人プロジェクト——ビジュアルストーリーテリング、写真、デザイン。",
    projectOgDescription: "SKMNGによる厳選のクライアント／個人プロジェクト。",
    projectSrParagraph: "SKMNGによる厳選のクライアント／個人プロジェクト。",
    projectDetailDescription: (title: string, category: string) =>
      `${title}——SKMNG（東京を拠点とするビジュアルストーリーテラー）による${category}写真プロジェクト。`,
    graphTitle: "グラフィック",
    graphDescription:
      "SKMNGのグラフィックデザインとポスター作品——印刷物の没入型展示。",
    graphOgDescription: "SKMNGによるポスターとグラフィックデザインの展示。",
    graphSrParagraph:
      "SKMNGのグラフィックデザインとポスター作品——連続した展示としてご覧ください。",
    graphJsonLdName: "グラフィック——SKMNG",
    graphJsonLdDescription: "SKMNGのグラフィックデザインとポスター作品。",
    infoTitle: "インフォ",
    infoDescription:
      "SKMNGについて——香港生まれ、東京を拠点とするビジュアルストーリーテラー。Instagram、メール、単焦点レンズ。",
    infoOgDescription:
      "経歴、Instagram、メール、東京のSKMNGへの連絡先。",
    infoJsonLdName: "SKMNGについて——東京を拠点とするビジュアルストーリーテラー",
    breadcrumbHome: "ホーム",
    breadcrumbProject: "プロジェクト",
    breadcrumbInfo: "インフォ",
    profileTagline:
      "SKMNGは香港生まれ、東京を拠点とするビジュアルストーリーテラー、フォトグラファー、アーティスト、グラフィックデザイナーです。",
    profileBio:
      "SKMNGはビジュアルストーリーテラー、フォトグラファー、アーティスト、グラフィックデザイナーです。香港に生まれ、日本・東京を拠点に、構図とシルエット、感情の共鳴を中心に制作しています。14歳のとき母のカメラで写真を始め、28mmと43mmの単焦点レンズのみを用い、ズームではなくフレームとともに動きます。",
    keywords: [
      "SKMNG",
      "写真",
      "東京 フォトグラファー",
      "ビジュアルストーリーテラー",
      "シネマティック写真",
      "写真ポートフォリオ",
    ],
    categoryLabel: {
      PORTRAIT: "ポートレート",
      INTERIOR: "インテリア",
      LOCATION: "ロケーション",
    } satisfies Record<WorkCategoryId, string>,
  },
} as const;

export function getSeoCopy(locale: RouteLocale) {
  return seoCopy[locale];
}

/** hreflang map: en, ja, x-default → English. */
export function languageAlternates(englishPath: string): Metadata["alternates"] {
  const en = localizePath(englishPath, "en");
  const ja = localizePath(englishPath, "ja");
  return {
    canonical: undefined, // set per call
    languages: {
      en,
      ja,
      "x-default": en,
    },
  };
}

export function buildLanguageAlternates(
  englishPath: string,
  locale: RouteLocale,
): NonNullable<Metadata["alternates"]> {
  const en = localizePath(englishPath, "en");
  const ja = localizePath(englishPath, "ja");
  return {
    canonical: localizePath(englishPath, locale),
    languages: {
      en,
      ja,
      "x-default": en,
    },
  };
}

type PageMetaInput = {
  locale: RouteLocale;
  englishPath: string;
  title?: string;
  absoluteTitle?: string;
  description: string;
  ogDescription?: string;
  image?: {
    url: string;
    width?: number;
    height?: number;
    alt: string;
  };
};

export function buildPageMetadata({
  locale,
  englishPath,
  title,
  absoluteTitle,
  description,
  ogDescription,
  image,
}: PageMetaInput): Metadata {
  const copy = getSeoCopy(locale);
  const canonical = localizePath(englishPath, locale);
  const ogTitle =
    absoluteTitle ??
    (title ? `${title} | SKMNG` : copy.siteTitle);
  const desc = ogDescription ?? description;
  const ogImage = image ?? {
    url: defaultOgImagePath,
    width: defaultOgImageSize.width,
    height: defaultOgImageSize.height,
    alt: locale === "ja" ? "SKMNG——写真" : "SKMNG — photography",
  };

  return {
    ...(absoluteTitle
      ? { title: { absolute: absoluteTitle } }
      : title
        ? { title }
        : { title: { absolute: copy.siteTitle } }),
    description,
    keywords: [...copy.keywords],
    alternates: buildLanguageAlternates(englishPath, locale),
    openGraph: {
      type: "website",
      locale: ogLocaleForRouteLocale(locale),
      alternateLocale: [alternateOgLocale(locale)],
      url: canonical,
      siteName: "SKMNG",
      title: ogTitle,
      description: desc,
      images: [
        {
          url: ogImage.url,
          ...(ogImage.width && ogImage.height
            ? { width: ogImage.width, height: ogImage.height }
            : {}),
          alt: ogImage.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: desc,
      images: [ogImage.url],
    },
  };
}

export function homeMetadata(locale: RouteLocale): Metadata {
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    englishPath: "/",
    absoluteTitle: copy.siteTitle,
    description: copy.homeDescription,
    ogDescription: copy.homeOgDescription,
  });
}

export function projectIndexMetadata(locale: RouteLocale): Metadata {
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    englishPath: "/project",
    title: copy.projectTitle,
    description: copy.projectDescription,
    ogDescription: copy.projectOgDescription,
    image: {
      url: defaultOgImagePath,
      width: defaultOgImageSize.width,
      height: defaultOgImageSize.height,
      alt: locale === "ja" ? "SKMNG——プロジェクト" : "SKMNG — project",
    },
  });
}

export function graphMetadata(locale: RouteLocale): Metadata {
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    englishPath: "/graph",
    title: copy.graphTitle,
    description: copy.graphDescription,
    ogDescription: copy.graphOgDescription,
    image: {
      url: defaultOgImagePath,
      width: defaultOgImageSize.width,
      height: defaultOgImageSize.height,
      alt: locale === "ja" ? "SKMNG——グラフィック" : "SKMNG — graph",
    },
  });
}

export function infoMetadata(locale: RouteLocale): Metadata {
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    englishPath: "/info-contact",
    title: copy.infoTitle,
    description: copy.infoDescription,
    ogDescription: copy.infoOgDescription,
    image: {
      url: portraitOgImagePath,
      width: portraitOgImageSize.width,
      height: portraitOgImageSize.height,
      alt: locale === "ja" ? "SKMNG——ポートレート" : "SKMNG — portrait",
    },
  });
}

export function projectDetailMetadata(
  locale: RouteLocale,
  project: {
    slug: string;
    title: string;
    category: WorkCategoryId;
    thumbnailUrl: string;
    width?: number;
    height?: number;
  },
): Metadata {
  const copy = getSeoCopy(locale);
  const englishPath = `/project/${encodeURIComponent(project.slug)}`;
  const categoryLabel = copy.categoryLabel[project.category];
  const description = copy.projectDetailDescription(
    project.title,
    categoryLabel,
  );

  return buildPageMetadata({
    locale,
    englishPath,
    title: project.title,
    description,
    image: {
      url: project.thumbnailUrl,
      width: project.width,
      height: project.height,
      alt: `${project.title} — SKMNG`,
    },
  });
}

export function absoluteLocalizedUrl(
  englishPath: string,
  locale: RouteLocale,
): string {
  const path = localizePath(englishPath, locale);
  return path === "/" ? siteUrl : `${siteUrl}${path}`;
}

export function sitemapLanguageAlternates(englishPath: string) {
  return {
    languages: {
      en: absoluteLocalizedUrl(englishPath, "en"),
      ja: absoluteLocalizedUrl(englishPath, "ja"),
    },
  };
}
