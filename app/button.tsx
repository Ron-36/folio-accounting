import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
const styles = cva("btn", {
  variants: {
    variant: { default: "primary", outline: "outline", ghost: "ghost" },
  },
});
export function Button({
  asChild,
  variant = "default",
  className = "",
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost";
}) {
  const Component = asChild ? Slot : "button";
  return <Component className={styles({ variant, className })} {...props} />;
}
