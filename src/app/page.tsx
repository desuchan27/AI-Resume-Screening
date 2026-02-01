import Image from "next/image";


export default function Home() {
  return (
    <main className="flex flex-col items-center justify-center min-h-[calc(100vh-4rem)] p-8 text-center">
      <Image
        src="/undraw_construction-workers_z99i.svg"
        alt="Work in progress illustration"
        width={500}
        height={500}
        className="w-full max-w-md h-auto mb-6"
      />
      <h1 className="text-2xl font-bold text-slate-900">Work in Progress</h1>
      <p className="text-slate-600 mt-2 max-w-xl">
        Please expect this will be ready before Febuary 9th, 2026. Thank you!
      </p>
    </main>
  );
}
