import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Title } from "@/components/ui/title";
import { PageTabs } from "@/components/ui/page-tabs";
import { LinkButton } from "@/components/ui/link-button";
import { Archive } from "lucide-react";

type BreadcrumbItem = {
  label: string;
  href?: string;
};

type PageTab = {
  label: string;
  href: string;
};

type JobHeaderProps = {
  breadcrumbItems: BreadcrumbItem[];
  jobTitle: string;
  jobSlug: string;
  deadlineText: string;
  pageTabs: PageTab[];
  showHistoryButton?: boolean;
};

export function JobHeader({
  breadcrumbItems,
  jobTitle,
  jobSlug,
  deadlineText,
  pageTabs,
  showHistoryButton = true,
}: JobHeaderProps) {
  const jobSlugHistoryLink = `/history/${jobSlug}`;
  return (
    <div className="flex flex-col gap-[1rem]">
      <Breadcrumb items={breadcrumbItems} />
      <div className="flex flex-col justify-between border-b border-slate-200 md:flex-row">
        <div className="flex flex-col items-start justify-between gap-0 pb-[1rem]">
          <Title
            title={jobTitle}
            subtitle={deadlineText}
            textAlign="left"
            className="!pt-0 !pb-[1rem]"
          />
          {showHistoryButton && (
            <LinkButton
              href={jobSlugHistoryLink}
              variant="outlined"
              size="sm"
              leftIcon={<Archive className="h-4 w-4" />}
            >
              History
            </LinkButton>
          )}
        </div>
        <PageTabs tabs={pageTabs} />
      </div>
    </div>
  );
}
