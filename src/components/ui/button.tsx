import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Di HP tombol lebih besar (min. 44 piksel) agar mudah diketuk jempol.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-transparent text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground neu-raised-sm hover:brightness-110 active:neu-inset active:brightness-95",
        destructive:
          "bg-destructive text-white neu-raised-sm hover:brightness-110 active:neu-inset active:brightness-95",
        outline:
          "bg-background text-foreground neu-raised-sm hover:text-primary active:neu-inset",
        secondary:
          "bg-secondary text-secondary-foreground neu-raised-sm hover:text-primary active:neu-inset",
        ghost: "hover:bg-accent hover:text-accent-foreground active:neu-inset",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 py-2 sm:h-9",
        sm: "h-10 px-3 sm:h-8",
        lg: "h-12 px-6 text-base sm:h-10 sm:text-sm",
        icon: "size-11 sm:size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
  );
}

export { Button, buttonVariants };
