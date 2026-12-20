import { useProfilToko } from "@/lib/profileToko";

interface LogoProps {
  className?: string;
}

export function Logo({ className = "h-10 w-10" }: LogoProps) {
  const { logo, namaToko } = useProfilToko();
  const alt = namaToko.trim() || "Kasirku";

  if (logo) {
    return (
      <img
        src={logo}
        alt={alt}
        className={`${className} shrink-0 rounded-md object-contain`}
      />
    );
  }

  return (
    <img
      src="/logo.png"
      alt={alt}
      className={`${className} shrink-0 object-contain dark:invert`}
    />
  );
}
