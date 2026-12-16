import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
export function Button({
  asChild,
  className = "",
  ...props
}: ComponentProps<"button"> & { asChild?: boolean }) {
  const Tag = asChild ? Slot : "button";
  return <Tag className={"primary " + className} {...props} />;
}
