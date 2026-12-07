import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cn } from "@/lib/utils";

// Grup tombol pilihan (Radix UI): satu pilihan aktif, bisa dioperasikan dengan keyboard dan pembaca layar.
function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn("grid grid-cols-2 gap-2 sm:grid-cols-4", className)}
      {...props}
    />
  );
}

function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        "inline-flex h-11 items-center justify-center rounded-xl border border-transparent bg-background px-3 text-sm font-medium neu-raised-sm transition-all hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30 data-[state=on]:neu-inset data-[state=on]:text-primary data-[state=on]:font-semibold sm:h-10",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
