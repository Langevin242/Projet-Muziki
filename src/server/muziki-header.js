export function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolveLogoMUrl(logoUrl) {
  if (logoUrl && /^https?:\/\//i.test(logoUrl)) {
    return logoUrl;
  }
  const baseUrl = (
    process.env.MUZIKI_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://muziki-api-k69m.onrender.com"
  ).replace(/\/+$/, "");
  return `${baseUrl}/logo-m.png`;
}

export function renderMuzikiHeader({
  logoUrl,
  appName = "Muziki",
  subtitle = "Gestion et vie associative",
  docType = "Document",
  docMeta = "",
} = {}) {
  const safeLogoUrl = escapeHtml(resolveLogoMUrl(logoUrl));
  const safeAppName = escapeHtml(appName);
  const safeSubtitle = escapeHtml(subtitle);
  const safeDocType = escapeHtml(docType);
  const safeDocMeta = escapeHtml(docMeta);

  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; border-collapse:collapse; margin:0; padding:0; background-color:#2B58C3; background:linear-gradient(135deg, #2B58C3 0%, #257A8C 100%); border-radius:10px 10px 0 0; font-family:Arial, Helvetica, sans-serif;">
  <tr>
    <td style="padding:18px 22px; vertical-align:middle;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; border-collapse:collapse;">
        <tr>
          <td width="56" style="width:56px; vertical-align:middle; padding-right:14px;">
            <img
              src="${safeLogoUrl}"
              alt="Logo Muziki"
              width="44"
              height="44"
              style="display:block; width:44px; height:44px; border-radius:10px; border:1px solid rgba(255,255,255,0.28); background-color:#257A8C; color:#FFFFFF; font-weight:bold; text-align:center; line-height:44px;"
            />
          </td>
          <td style="vertical-align:middle; color:#FFFFFF;">
            <div style="font-size:18px; font-weight:700; line-height:1.25; letter-spacing:0.2px; color:#FFFFFF;">
              ${safeAppName}
            </div>
            <div style="font-size:12px; font-weight:400; line-height:1.4; color:#E6F4F7; margin-top:2px;">
              ${safeSubtitle}
            </div>
          </td>
          <td align="right" style="vertical-align:middle; text-align:right; white-space:nowrap;">
            <span style="display:inline-block; padding:5px 10px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#FFFFFF; background-color:rgba(255,255,255,0.16); border:1px solid rgba(255,255,255,0.32); border-radius:999px;">
              ${safeDocType}
            </span>
            ${safeDocMeta ? `<div style="font-size:11px; color:#E6F4F7; margin-top:5px;">${safeDocMeta}</div>` : ""}
          </td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="height:4px; line-height:4px; font-size:4px; background-color:#257A8C;">&nbsp;</td>
  </tr>
</table>`.trim();
}

module.exports = {
  renderMuzikiHeader,
  resolveLogoMUrl,
};

