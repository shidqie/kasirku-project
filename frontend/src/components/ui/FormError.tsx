import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FormErrorProps {
  children: ReactNode;
  id?: string;
  className?: string;
}

export function FormError({ children, id, className }: FormErrorProps) {
  return (
    <p id={id} role="alert" className={cn("text-xs text-danger", className)}>
      {children}
    </p>
  );
}
