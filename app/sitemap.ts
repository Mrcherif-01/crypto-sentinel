import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://crypto-sentinel.vercel.app";
  const now = new Date();
  return [
    { url: siteUrl, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: siteUrl + "/dashboard", lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: siteUrl + "/stocks", lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: siteUrl + "/track-record", lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: siteUrl + "/about", lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];
}
