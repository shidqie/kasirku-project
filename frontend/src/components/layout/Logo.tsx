interface LogoProps {
  className?: string;
}

export function Logo({ className = "h-10 w-10" }: LogoProps) {
  return (
    <img
      src="/logo.png"
      alt="Kasirku"
      className={`${className} shrink-0 object-contain dark:invert`}
    />
  );
}
