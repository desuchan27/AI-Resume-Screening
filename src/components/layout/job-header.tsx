import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Title } from "@/components/typography/title";
import { PageTabs } from "@/components/ui/page-tabs";
import { LinkButton } from "@/components/buttons/link-button";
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
      <div className="flex flex-col md:flex-row justify-between border-b border-slate-200">
        <div className="flex flex-col justify-between items-start gap-0 pb-[1rem]">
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
              leftIcon={<Archive className="w-4 h-4" />}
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
