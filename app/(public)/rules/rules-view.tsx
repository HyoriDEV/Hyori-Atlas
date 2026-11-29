"use client";

import { useMemo, useState } from "react";
import { CaretDown, ListBullets, MagnifyingGlass, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface RuleItemData {
  id: string;
  content: string;
  order: number;
}

export interface RuleArticleData {
  id: string;
  title: string;
  order: number;
  rules: RuleItemData[];
}

export interface RuleSectionData {
  id: string;
  title: string;
  order: number;
  isPreface: boolean;
  articles: RuleArticleData[];
}

type RuleHeading = { anchor: string; label: string };
type RuleArticleView = RuleArticleData & RuleHeading & { number: number | null };
type RuleSectionView = Omit<RuleSectionData, "articles"> &
  RuleHeading & { articles: RuleArticleView[] };

function formatVoletArticleTitle(num: number, rawTitle: string): string {
  const cleaned = rawTitle
    .trim()
    .replace(/^article\s*\d+\s*[:\-–—]?\s*/i, "")
    .trim();
  return cleaned ? `Article ${num} : ${cleaned}` : `Article ${num}`;
}

function prepareSections(sections: RuleSectionData[]): RuleSectionView[] {
  const preface = sections.find((section) => section.isPreface);
  const volets = sections.filter((section) => !section.isPreface);
  let articleNumber = 0;

  return (preface ? [preface, ...volets] : volets).map((section, index) => {
    const letter = String.fromCharCode(65 + index - (preface ? 1 : 0));
    return {
      ...section,
      anchor: section.isPreface ? "preface" : `volet-${letter.toLowerCase()}`,
      label: section.isPreface ? "Préface" : `Volet ${letter} : ${section.title}`,
      articles: section.articles.map((article) => {
        if (section.isPreface) {
          return {
            ...article,
            anchor: `preface-${article.id}`,
            label:
              article.title.replace(/^article\s*\d*\s*[:\-–—]?\s*/i, "").trim() || article.title,
            number: null,
          };
        }

        articleNumber += 1;
        return {
          ...article,
          anchor: `article-${articleNumber}`,
          label: formatVoletArticleTitle(articleNumber, article.title),
          number: articleNumber,
        };
      }),
    };
  });
}

function filterSections(sections: RuleSectionView[], query: string) {
  if (!query) return { visibleSections: sections, matchCount: 0 };

  const matches = (text: string) => text.toLowerCase().includes(query);
  let matchCount = 0;

  const visibleSections = sections.flatMap((section) => {
    const sectionMatches = matches(section.title) || matches(section.label);
    const articles = section.articles.flatMap((article) => {
      const matchedRules = article.rules.filter((rule) =>
        matches(rule.content.replace(/<[^>]+>/g, " "))
      );

      if (sectionMatches || matches(article.title) || matches(article.label)) {
        matchCount += Math.max(matchedRules.length, 1);
        return [article];
      }

      if (matchedRules.length === 0) return [];
      matchCount += matchedRules.length;
      return [{ ...article, rules: matchedRules }];
    });

    return sectionMatches || articles.length > 0 ? [{ ...section, articles }] : [];
  });

  return { visibleSections, matchCount };
}

function RulesContents({ sections }: { sections: RuleSectionView[] }) {
  return (
    <nav aria-label="Sommaire du règlement">
      <ul className="flex flex-col gap-2.5 text-sm">
        {sections.map(({ anchor, label, articles }) => {
          const titledArticles = articles.filter((article) => article.label);

          return (
            <li key={anchor}>
              <a
                href={`#${anchor}`}
                className="hover:text-primary focus-visible:text-primary block rounded-sm py-1 font-medium"
              >
                {label}
              </a>
              {titledArticles.length > 0 && (
                <ul className="border-border/80 ml-1.5 border-l pl-3">
                  {titledArticles.map((article) => (
                    <li key={article.anchor}>
                      <a
                        href={`#${article.anchor}`}
                        className="text-muted-foreground hover:text-primary focus-visible:text-primary block rounded-sm py-1 text-[0.8125rem] leading-snug"
                      >
                        {article.label}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function RulesView({ sections }: { sections: RuleSectionData[] }) {
  const [searchQuery, setSearchQuery] = useState("");
  const preparedSections = useMemo(() => prepareSections(sections), [sections]);
  const cleanQuery = searchQuery.trim().toLowerCase();
  const { visibleSections, matchCount } = useMemo(
    () => filterSections(preparedSections, cleanQuery),
    [preparedSections, cleanQuery]
  );

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="relative w-full">
          <MagnifyingGlass
            aria-hidden="true"
            className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2 select-none"
          />
          <Input
            type="search"
            aria-label="Rechercher dans le règlement"
            placeholder="Rechercher une règle ou un mot-clé..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-card/70 border-border/80 placeholder:text-muted-foreground/70 h-9 w-full pr-9 pl-9 text-sm"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => setSearchQuery("")}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {cleanQuery && (
          <div className="text-muted-foreground flex items-center justify-between gap-2 px-1 text-xs">
            <span>
              {matchCount === 0
                ? "Aucun résultat trouvé pour cette recherche."
                : `${matchCount} règle(s) ou article(s) trouvé(s) pour "${cleanQuery}".`}
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-primary cursor-pointer underline-offset-4 hover:underline"
            >
              Effacer la recherche
            </button>
          </div>
        )}
      </div>

      {visibleSections.length === 0 ? (
        <div className="border-border/60 bg-card/30 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-8 text-center">
          <p className="text-foreground text-sm font-medium">Aucun résultat</p>
          <p className="text-muted-foreground max-w-sm text-xs wrap-break-word">
            Aucun article ou règle ne correspond au terme &quot;{cleanQuery}&quot;.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchQuery("")}
            className="mt-1 h-8 text-xs"
          >
            Réinitialiser la recherche
          </Button>
        </div>
      ) : (
        <>
          <details className="group border-border bg-card/50 rounded-lg border lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <ListBullets aria-hidden="true" className="text-primary size-4" />
              Sommaire
              <CaretDown
                aria-hidden="true"
                className="text-muted-foreground ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <div className="border-border/80 border-t px-3.5 py-3">
              <RulesContents sections={visibleSections} />
            </div>
          </details>

          <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="flex min-w-0 flex-col gap-10">
              {visibleSections.map((section) => (
                <section
                  key={section.id}
                  id={section.anchor}
                  tabIndex={-1}
                  className="flex min-w-0 scroll-mt-24 flex-col gap-5"
                >
                  <h2 className="font-heading text-foreground border-border/50 border-b pb-2 text-2xl font-semibold tracking-tight">
                    {section.label}
                  </h2>

                  <div className="flex min-w-0 flex-col gap-6">
                    {section.articles.length === 0 ? (
                      <p className="text-muted-foreground text-sm italic">
                        {section.isPreface
                          ? "Aucun article défini dans la préface."
                          : "Aucun article défini dans ce volet."}
                      </p>
                    ) : (
                      section.articles.map((article) => (
                        <article
                          key={article.id}
                          id={article.anchor}
                          tabIndex={-1}
                          className="flex min-w-0 scroll-mt-24 flex-col gap-2.5"
                        >
                          {article.label && (
                            <h3 className="font-heading text-foreground text-lg font-semibold tracking-tight">
                              {article.label}
                            </h3>
                          )}

                          <div className="flex min-w-0 flex-col gap-2 pl-1 sm:pl-2">
                            {article.rules.length === 0 ? (
                              <p className="text-muted-foreground text-sm italic">
                                Aucune règle définie pour cet article.
                              </p>
                            ) : (
                              article.rules.map((rule, index) => (
                                <div
                                  key={rule.id}
                                  className={cn(
                                    "flex min-w-0 items-start",
                                    section.isPreface ? "gap-3" : "gap-2.5"
                                  )}
                                >
                                  {article.number === null ? (
                                    <span
                                      className="bg-primary/80 mt-2 size-1.5 shrink-0 rounded-full select-none"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <span className="text-primary shrink-0 font-sans text-sm font-medium tabular-nums select-none">
                                      {article.number}.{index + 1}
                                    </span>
                                  )}
                                  <div
                                    className="text-foreground/90 min-w-0 flex-1 font-sans text-sm leading-relaxed wrap-break-word [&_p]:my-0 [&_p]:leading-relaxed"
                                    dangerouslySetInnerHTML={{ __html: rule.content }}
                                  />
                                </div>
                              ))
                            )}
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>
              ))}
            </div>

            <aside className="border-border bg-card/50 sticky top-24 hidden max-h-[calc(100dvh-7.5rem)] overflow-y-auto rounded-lg border p-3.5 lg:block">
              <p className="border-border/80 mb-2.5 flex items-center gap-2 border-b pb-2.5 text-sm font-semibold">
                <ListBullets aria-hidden="true" className="text-primary size-4" />
                Sommaire
              </p>
              <RulesContents sections={visibleSections} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
