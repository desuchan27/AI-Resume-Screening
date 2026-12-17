import { notFound } from "next/navigation";
import { MyAccountForm } from "@/components/forms/my-account-form";
import Separator from "@/components/layout/separator";
import { getMyAccount } from "@/server/data/account";

export default async function MyAccountPage() {
  const account = await getMyAccount();
  if (!account) notFound();

  return (
    <>
      <Separator />
      <MyAccountForm user={account} />
    </>
  );
}
