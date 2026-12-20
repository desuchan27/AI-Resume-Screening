export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="p-[1rem] md:p-[2rem] 2xl:p-[4rem] bg-white min-h-screen">{children}</main>;
}
