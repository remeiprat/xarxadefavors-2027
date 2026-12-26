<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:atom="http://www.w3.org/2005/Atom">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="ca">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title><xsl:value-of select="/rss/channel/title"/> — Canal RSS</title>
        <style>
          body {
            margin: 0;
            padding: 2rem 1.25rem 4rem;
            background: #fcf7ef;
            color: #162040;
            font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            line-height: 1.6;
          }
          .wrap {
            max-width: 760px;
            margin: 0 auto;
          }
          .banner {
            background: #d8f2f9;
            border: 1px solid #b1e5f3;
            border-radius: 16px;
            padding: 1.15rem 1.35rem;
            margin-bottom: 1.75rem;
          }
          .banner strong {
            display: block;
            font-size: 1.02rem;
            margin-bottom: 0.3rem;
          }
          .banner p {
            margin: 0.25rem 0 0;
            color: #1f6f80;
            font-size: 0.94rem;
          }
          .banner-actions {
            margin-top: 0.85rem;
            display: flex;
            flex-wrap: wrap;
            gap: 0.6rem;
            align-items: center;
          }
          .btn {
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            padding: 0.5rem 1rem;
            border-radius: 9999px;
            border: 1px solid transparent;
            background: #3cbee1;
            color: #162040;
            font-weight: 700;
            font-size: 0.9rem;
            text-decoration: none;
            cursor: pointer;
          }
          .btn--ghost {
            background: #fefbf9;
            border-color: #ddd8d1;
          }
          .feed-url {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.84rem;
            background: #fefbf9;
            border: 1px solid #ddd8d1;
            border-radius: 8px;
            padding: 0.35rem 0.65rem;
            color: #162040;
            word-break: break-all;
          }
          h1 {
            margin: 0 0 0.4rem;
            font-size: 1.9rem;
            line-height: 1.2;
          }
          .lead {
            margin: 0 0 1.75rem;
            color: #4b5575;
            font-size: 1.04rem;
          }
          .item {
            background: #fefbf9;
            border: 1px solid #ddd8d1;
            border-radius: 14px;
            padding: 1.1rem 1.25rem;
            margin-bottom: 0.9rem;
          }
          .item h2 {
            margin: 0 0 0.35rem;
            font-size: 1.15rem;
            line-height: 1.3;
          }
          .item h2 a {
            color: #162040;
            text-decoration: none;
          }
          .item h2 a:hover {
            color: #1f6f80;
            text-decoration: underline;
          }
          .date {
            font-size: 0.82rem;
            color: #4b5575;
            margin-bottom: 0.4rem;
          }
          .desc {
            margin: 0;
            color: #4b5575;
            font-size: 0.96rem;
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="banner">
            <strong>Canal RSS de la Xarxa de Favors de Terrassa</strong>
            <p>Aquesta pàgina és un canal RSS estàndard. Copia aquesta adreça al teu lector de notícies (Feedly, Inoreader, NetNewsWire, Thunderbird...) per rebre automàticament les noves publicacions:</p>
            <div class="banner-actions">
              <span class="feed-url"><xsl:value-of select="/rss/channel/atom:link/@href"/></span>
              <a class="btn btn--ghost">
                <xsl:attribute name="href"><xsl:value-of select="/rss/channel/link"/></xsl:attribute>
                ← Tornar al blog
              </a>
            </div>
          </div>

          <h1><xsl:value-of select="/rss/channel/title"/></h1>
          <p class="lead"><xsl:value-of select="/rss/channel/description"/></p>

          <xsl:for-each select="/rss/channel/item">
            <article class="item">
              <div class="date"><xsl:value-of select="substring(pubDate, 1, 16)"/></div>
              <h2>
                <a>
                  <xsl:attribute name="href"><xsl:value-of select="link"/></xsl:attribute>
                  <xsl:value-of select="title"/>
                </a>
              </h2>
              <p class="desc"><xsl:value-of select="description"/></p>
            </article>
          </xsl:for-each>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
