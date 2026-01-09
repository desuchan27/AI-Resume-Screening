import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Title } from "@/components/typography/title";
import { PageTabs } from "@/components/ui/page-tabs";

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
  deadlineText: string;
  pageTabs: PageTab[];
};

export function JobHeader({
  breadcrumbItems,
  jobTitle,
  deadlineText,
  pageTabs,
}: JobHeaderProps) {
  return (
    <div className="flex flex-col gap-[1rem]">
      <Breadcrumb items={breadcrumbItems} />
      <div className="flex flex-col md:flex-row justify-between border-b border-slate-200">
        <div className="flex flex-row justify-between items-center">
          <Title
            title={jobTitle}
            subtitle={deadlineText}
            textAlign="left"
            className="!pt-0 !pb-[1rem]"
          />
        </div>
        <PageTabs tabs={pageTabs} />
      </div>
    </div>
  );
}
