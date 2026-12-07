export function GreetingHeader({ nama }: { nama: string }) {
  const hariTanggal = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <header>
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-app-text sm:text-3xl">
        Halo, {nama}
      </h1>
      <p className="mt-1 text-sm text-app-muted">{hariTanggal}</p>
    </header>
  );
}
