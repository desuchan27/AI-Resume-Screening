import { SettingsHeaderWrapper } from "@/components/layout/settings-header-wrapper";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";

export default async function SettingsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <BreadcrumbProvider>
      <div className="flex flex-col gap-[3rem]">
        <SettingsHeaderWrapper />
        {children}
      </div>
    </BreadcrumbProvider>
  );
}
