import React, { useEffect, useState } from "react";

export default function RoleModuleOverview({
  role,
  accent,
  title,
  ticker,
  tickerItems,
  metrics,
  menus,
  onOpenSettings,
  onExport,
  onArchive,
  onTickerClick,
  resetKey,
  children,
}) {
  const [openMenu, setOpenMenu] = useState(false);

  useEffect(() => {
    setOpenMenu(false);
  }, [resetKey]);

  return (
    <section className="muziki-module-overview" aria-label={`Vue d'ensemble ${title}`}>
      <style>{`
        .muziki-module-overview {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          overflow-x: hidden;
          box-sizing: border-box;
        }
        .muziki-ticker-group {
          display: flex;
          flex: 0 0 auto;
          width: max-content;
          align-items: center;
        }
        .muziki-module-metrics {
          grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
          gap: 6px !important;
          margin-bottom: 12px !important;
        }
        .muziki-kpi-card {
          min-width: 0;
          border-radius: 8px !important;
          padding: 7px 6px !important;
          text-align: center;
          overflow: hidden;
        }
        .muziki-kpi-label {
          font-size: 11px !important;
          line-height: 1.15;
          font-weight: 800;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .muziki-kpi-value {
          min-width: 0;
          margin-top: 3px;
          color: var(--muziki-text, #0f172a);
          font-size: 15px !important;
          line-height: 1.2;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        @media (max-width: 900px) {
          .muziki-module-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
        }
        @media (max-width: 520px) {
          .muziki-module-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
        }
      `}</style>
      <div
        className="muziki-ticker-wrap"
        style={{
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
          background: "var(--muziki-ticker-bg, #0f172a)",
          color: "var(--muziki-ticker-text, #f8fafc)",
          border: `1px solid ${accent}66`,
          borderRadius: 12,
          marginBottom: 12,
        }}
      >
        <div className="muziki-ticker-track" style={{ paddingLeft: 0 }}>
          {Array.isArray(tickerItems) && tickerItems.length > 0
            ? [0, 1].map((copyIndex) => (
                <div key={copyIndex} className="muziki-ticker-group" aria-hidden={copyIndex === 1 ? "true" : undefined}>
                  {tickerItems.map((item) => (
                    <button
                      key={`${copyIndex}-${item.key || item.label}`}
                      type="button"
                      tabIndex={copyIndex === 1 ? -1 : undefined}
                      onClick={copyIndex === 0 ? item.onClick || onTickerClick : undefined}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        boxSizing: "border-box",
                        padding: "10px 14px",
                        whiteSpace: "nowrap",
                        border: 0,
                        borderRight: "1px solid #334155",
                        background: "transparent",
                        color: "inherit",
                        font: "inherit",
                        cursor: copyIndex === 0 ? "pointer" : "default",
                        fontWeight: item.alert ? 900 : 700,
                        textAlign: "left",
                      }}
                    >
                      {item.alert ? "⚠ " : "• "}{item.label}
                    </button>
                  ))}
                </div>
              ))
            : (
                <button
                  type="button"
                  onClick={onTickerClick}
                  style={{
                    display: "block",
                    boxSizing: "border-box",
                    padding: "10px 14px",
                    width: "100%",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    border: 0,
                    background: "transparent",
                    color: "inherit",
                    font: "inherit",
                    cursor: onTickerClick ? "pointer" : "default",
                    textAlign: "left",
                  }}
                >
                  {ticker}
                </button>
              )}
        </div>
      </div>

      <div
        style={{
          ...panelStyle(accent),
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ color: accent, fontSize: 11, fontWeight: 900, letterSpacing: ".08em" }}>
            MODULE {role.toUpperCase()}
          </div>
          <h2 style={{ margin: "3px 0 0", color: "var(--muziki-text, #0f172a)", fontSize: 20 }}>{title}</h2>
        </div>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={`Ouvrir les paramètres du module ${role}`}
            title="Paramètres"
            style={{
              width: 34,
              height: 34,
              flex: "0 0 34px",
              borderRadius: "50%",
              border: `1px solid ${accent}66`,
              background: "var(--muziki-surface, #fff)",
              color: accent,
              cursor: "pointer",
              fontSize: 19,
              lineHeight: 1,
            }}
          >
            <span aria-hidden="true">⚙</span>
          </button>
        )}
      </div>

      <div
        className="muziki-module-metrics"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(118px, 1fr))",
          gap: 8,
          marginBottom: 14,
        }}
      >
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="muziki-kpi-card"
            title={metric.title || metric.exact || String(metric.value)}
            style={{
              background: metric.background || "var(--muziki-surface, #fff)",
              border: `1px solid ${metric.color || accent}44`,
            }}
          >
            <div className="muziki-kpi-label" title={metric.label} style={{ color: metric.color || accent }}>
              {metric.label}
            </div>
            <div className="muziki-kpi-value" title={metric.exact || String(metric.value)}>
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {children && (
        <div style={{ marginBottom: 14 }}>
          {children}
        </div>
      )}

      <div className="muziki-module-accordions" style={{ display: "grid", gap: 9 }}>
        {menus.map((menu) => {
          const isOpen = openMenu === menu.key;
          const color = menu.color || accent;
          return (
            <div
              key={menu.key}
              style={{
                border: `1px solid ${color}55`,
                borderLeft: `6px solid ${color}`,
                borderRadius: 12,
                overflow: "hidden",
                background: "var(--muziki-surface, #fff)",
              }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenMenu(isOpen ? false : menu.key)}
                style={{
                  width: "100%",
                  border: 0,
                  background: `${color}14`,
                  color,
                  padding: "12px 13px",
                  cursor: "pointer",
                  fontWeight: 900,
                  textAlign: "left",
                }}
              >
                {isOpen ? "▼" : "▶"} {menu.title}
              </button>
              {isOpen && (
                <div style={{ padding: 12, color: "var(--muziki-muted, #334155)", fontSize: 12, lineHeight: 1.55 }}>
                  <div>{menu.description}</div>
                  {menu.content && (
                    <div style={{ marginTop: 10 }}>
                      {menu.content}
                    </div>
                  )}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: menu.actionLabel || menu.actions?.length ? 9 : 0 }}>
                    {menu.actionLabel && menu.onClick && (
                      <button
                        type="button"
                        onClick={menu.onClick}
                        style={accordionActionStyle(color)}
                      >
                        {menu.actionLabel}
                      </button>
                    )}
                    {(menu.actions || []).map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        onClick={action.onClick}
                        style={accordionActionStyle(action.color || color)}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(onExport || onArchive) && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          {onExport && (
            <button type="button" onClick={onExport} style={actionButtonStyle(accent)}>
              Exporter les données
            </button>
          )}
          {onArchive && (
            <button type="button" onClick={onArchive} style={actionButtonStyle(accent)}>
              Archiver
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function accordionActionStyle(color) {
  return {
    border: 0,
    borderRadius: 8,
    padding: "7px 11px",
    background: color,
    color: "#fff",
    fontWeight: 800,
    cursor: "pointer",
  };
}

function actionButtonStyle(accent) {
  return {
    border: `1px solid ${accent}55`,
    borderRadius: 8,
    background: "var(--muziki-surface, #fff)",
    color: accent,
    padding: "8px 10px",
    fontSize: 12,
    fontWeight: 800,
    cursor: "pointer",
  };
}

function panelStyle(accent) {
  return {
    background: "var(--muziki-surface, #fff)",
    border: `1px solid var(--muziki-border, ${accent}44)`,
    borderRadius: 14,
    padding: 13,
    boxShadow: "0 2px 8px rgba(15,23,42,.05)",
  };
}
