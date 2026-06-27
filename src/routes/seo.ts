import { Router } from "express";

const router = Router();

// API Route: Dynamic Multilingual sitemap.xml with full hreflang alternates
router.get("/sitemap.xml", (req, res) => {
  res.header("Content-Type", "application/xml");
  const origin = "https://pdf-saas.com";
  const locales = ["fr", "en", "es", "de"];
  const paths = ["", "/convert", "/pricing", "/about"];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n`;

  paths.forEach(subPath => {
    locales.forEach(lang => {
      const url = `${origin}/${lang}${subPath}`;
      xml += `  <url>\n`;
      xml += `    <loc>${url}</loc>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>${subPath === "" ? "1.0" : "0.8"}</priority>\n`;
      locales.forEach(altLang => {
        xml += `    <xhtml:link rel="alternate" hreflang="${altLang}" href="${origin}/${altLang}${subPath}"/>\n`;
      });
      xml += `    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}/fr${subPath}"/>\n`;
      xml += `  </url>\n`;
    });
  });

  xml += `</urlset>\n`;
  res.send(xml);
});

// API Route: Multi-language robots.txt (Specific per language in DEV environments)
router.get("/robots.txt", (req, res) => {
  res.header("Content-Type", "text/plain");
  const isDev = process.env.NODE_ENV !== "production";
  
  if (isDev) {
    let devRobots = `User-agent: *\n`;
    const locales = ["fr", "en", "es", "de"];
    locales.forEach(lang => {
      devRobots += `Disallow: /${lang}/sentry\n`;
      devRobots += `Disallow: /${lang}/codebase\n`;
    });
    devRobots += `Disallow: /metrics\n`;
    devRobots += `Disallow: /api/\n`;
    devRobots += `\nSitemap: https://pdf-saas.com/sitemap.xml\n`;
    return res.send(devRobots);
  } else {
    let prodRobots = `User-agent: *\n`;
    prodRobots += `Allow: /\n`;
    prodRobots += `Disallow: /api/\n`;
    prodRobots += `Disallow: /metrics\n`;
    prodRobots += `\nSitemap: https://pdf-saas.com/sitemap.xml\n`;
    return res.send(prodRobots);
  }
});

export default router;
