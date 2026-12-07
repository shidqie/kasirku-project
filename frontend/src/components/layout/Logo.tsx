interface LogoProps {
  className?: string;
}

export function Logo({ className = "h-8 w-8" }: LogoProps) {
  return (
    <img
      src="/logo.png"
      alt="Kasirku"
      className={`${className} shrink-0 object-contain dark:invert`}
    />
  );
}
