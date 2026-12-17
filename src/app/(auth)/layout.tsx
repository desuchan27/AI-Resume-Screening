export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white p-[1rem] md:p-[2rem] 2xl:p-[4rem]">{children}</main>
  );
}
