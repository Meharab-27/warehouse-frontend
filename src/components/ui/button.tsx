import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const variants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_#ffffff33,0_1px_2px_#0d204140] hover:bg-primary-strong",
        outline:
          "border-input bg-card text-foreground/85 shadow-[0_1px_2px_#0d20410d] hover:border-primary/35 hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/70",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
        destructive:
          "bg-destructive text-white shadow-[inset_0_1px_0_#ffffff2e,0_1px_2px_#0d204140] hover:bg-destructive/90 focus-visible:ring-destructive/30",
        caution:
          "border-destructive/25 bg-card text-destructive hover:bg-destructive-soft",
        glass:
          "border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20",
        link: "h-auto! px-0! max-md:min-h-11 text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 gap-2 px-4 md:h-9 md:px-3.5",
        sm: "h-10 gap-1.5 px-3 text-[13px] md:h-8",
        lg: "h-12 gap-2 px-6 text-[15px]",
        icon: "size-11 md:size-9",
        "icon-sm": "size-10 md:size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/** For links that look like buttons. Later classes replace earlier ones. */
const buttonVariants = (options?: Parameters<typeof variants>[0]) =>
  cn(variants(options));

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof variants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}

export { Button, buttonVariants };
