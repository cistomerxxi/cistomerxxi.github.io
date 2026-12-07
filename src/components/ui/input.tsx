import * as React from "react";
import { cn } from "@/lib/utils";

// Di HP: tinggi 44 piksel dan huruf 16 piksel (mencegah layar iPhone membesar sendiri saat mengetik).
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-11 w-full min-w-0 rounded-xl border border-transparent bg-background px-4 py-1 text-base neu-inset outline-none transition-shadow placeholder:text-muted-foreground/60 focus-visible:ring-4 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/50 sm:h-10 sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
