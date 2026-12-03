import { MARK_SRC } from "@/config/brandAssets";

/*
 * NEV4 mark (public/brand/mark.webp: placeholder art until the owner sends files) drawn as a CSS mask, so it takes the
 * surrounding text colour and stays visible on every surface (dark hero, paper pages, footer, wallet dialog).
 */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  const mask = `url(${MARK_SRC}) center / contain no-repeat`;
  return (
    <span
      aria-hidden="true"
      className={className ? `mark ${className}` : "mark"}
      style={{ display: "inline-block", flex: "none", width: size, height: size, backgroundColor: "currentColor", WebkitMask: mask, mask }}
    />
  );
}
