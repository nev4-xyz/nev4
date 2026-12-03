import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

const ROUTES = ["/", "/jobs/new", "/jobs", "/check", "/sdk", "/docs", "/token"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((p) => ({ url: `${BRAND.url}${p === "/" ? "" : p}` }));
}
