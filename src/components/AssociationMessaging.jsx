import React, { useEffect, useState } from "react";
import axios from "axios";

export default function AssociationMessaging({
  apiUrl,
  associationId,
  role,
  userId,
  userName,
  members = [],
  openChannel = "",
  openMessageId = "",
  memberMode = false,
}) {
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [channel, setChannel] = useState(memberMode ? "inter_members" : "inter_modules");
  const [recipientRole, setRecipientRole] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [recipients, setRecipients] = useState([]);

  const loadMessages = async () => {
    if (!associationId) return;
    if (memberMode && !recipientId) {
      setMessages([]);
      return;
    }
    try {
      const response = await axios.get(`${apiUrl}/api/messages`, {
        params: {
          recipientId: recipientId || userId || "",
          peerId: channel === "inter_members" ? recipientId || null : null,
          channel,
        },
      });
      setMessages(Array.isArray(response.data) ? response.data : []);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const loadRecipients = async () => {
      if (!associationId) return;
      try {
        const response = await axios.get(`${apiUrl}/api/messages/recipients`);
        if (!cancelled) {
          setRecipients(Array.isArray(response.data) ? response.data : []);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError?.response?.data?.error || "Impossible de charger les destinataires.");
        }
      }
    };
    loadRecipients();
    return () => { cancelled = true; };
  }, [apiUrl, associationId]);

  useEffect(() => {
    loadMessages();
    const timer = window.setInterval(loadMessages, 3000);
    return () => window.clearInterval(timer);
  }, [associationId, recipientId, apiUrl, userId, channel]);

  useEffect(() => {
    if (!associationId || !userId) return;
    if (openMessageId) {
      axios.post(`${apiUrl}/api/messages/read`, { readerId: userId, messageIds: [openMessageId] }).catch(() => {});
    }
  }, [openMessageId, apiUrl, associationId, userId]);

  useEffect(() => {
    if (openChannel === "inter_modules" || openChannel === "inter_members") {
      setChannel(openChannel);
      setRecipientRole("");
    }
  }, [openChannel]);

  useEffect(() => {
    if (memberMode) setChannel("inter_members");
  }, [memberMode]);

  useEffect(() => {
    const unreadIds = messages
      .filter((message) => !message.is_mine && !message.is_read && message.id)
      .map((message) => message.id);
    if (!unreadIds.length) return;
    axios.post(`${apiUrl}/api/messages/read`, { messageIds: unreadIds }).catch(() => {});
  }, [messages, apiUrl]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    if (memberMode && !recipientId) {
      setError("Sélectionnez un destinataire.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await axios.post(`${apiUrl}/api/messages`, {
        body: text,
        recipientType: channel === "inter_members" ? "member" : "role",
        recipientId: channel === "inter_members" ? recipientId : null,
        recipientRole: channel === "inter_modules" ? recipientRole : null,
        channel,
        authorName: userName || role || "Utilisateur",
      });
      setBody("");
      await loadMessages();
    } catch (requestError) {
      setError(requestError?.response?.data?.error || "Impossible d’envoyer le message.");
    } finally {
      setSending(false);
    }
  };

  const unreadCount = messages.filter((message) => !message.is_mine && !message.is_read).length;
  const memberOptions = recipients.length
    ? recipients
    : members
        .filter((member) => String(member.id || "") !== String(userId || ""))
        .map((member) => ({
          id: member.id,
          role: "member",
          name: `${member.first_name || member.prenom || ""} ${member.last_name || member.nom || ""}`.trim(),
          display_name: `${`${member.first_name || member.prenom || ""} ${member.last_name || member.nom || ""}`.trim()} — Membre`,
        }));
  const accent = memberMode ? "#a21caf" : "#0f766e";
  const softAccent = memberMode ? "#fdf4ff" : "#f8fafc";

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 420 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        {!memberMode && (
          <select value={channel} onChange={(event) => {
            setChannel(event.target.value);
            setRecipientId("");
            setRecipientRole("");
          }} style={{ border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
            <option value="inter_modules">Inter-modules</option>
            <option value="inter_members">Inter-membres</option>
          </select>
        )}
        {memberMode ? (
          <select
            value={recipientId ? `member:${recipientId}` : ""}
            onChange={(event) => {
              const target = event.target.value;
              if (target.startsWith("member:")) {
                setRecipientId(target.slice(7));
                setRecipientRole("");
                setChannel("inter_members");
              } else if (target === "office") {
                const president = memberOptions.find((member) => member.role === "president");
                setRecipientId(president?.id || "");
                setRecipientRole("");
                setChannel("inter_members");
              } else {
                setRecipientId("");
              }
            }}
            style={{ flex: 1, border: "1px solid #d8b4fe", borderRadius: 10, padding: 10, background: "#fff" }}
          >
            <option value="">Sélectionner un destinataire</option>
            {memberOptions.some((member) => member.role === "president") && <option value="office">Contacter le bureau / Président</option>}
            {memberOptions.map((member, index) => (
              <option key={member.id || index} value={`member:${member.id || ""}`}>
                {member.display_name || member.name || `Membre ${index + 1}`}
              </option>
            ))}
          </select>
        ) : channel === "inter_members" ? (
          <select value={recipientId} onChange={(event) => setRecipientId(event.target.value)} style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
            <option value="">Choisir un membre</option>
            {memberOptions.map((member, index) => (
              <option key={member.id || index} value={member.id || ""}>
                {member.display_name || member.name || `Membre ${index + 1}`}
              </option>
            ))}
          </select>
        ) : (
          <select value={recipientRole} onChange={(event) => setRecipientRole(event.target.value)} style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
            <option value="">Tous les rôles de l'association</option>
            <option value="president">Président</option>
            <option value="tresorier">Trésorier</option>
            <option value="secretaire">Secrétaire</option>
            <option value="member">Membre</option>
          </select>
        )}
        {memberMode && unreadCount > 0 && (
          <span style={{ alignSelf: "center", padding: "5px 9px", borderRadius: 999, background: "#be185d", color: "#fff", fontSize: 12, fontWeight: 800 }}>
            {unreadCount} non lu{unreadCount > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 280, overflowY: "auto", border: `1px solid ${memberMode ? "#e9d5ff" : "#e2e8f0"}`, borderRadius: 12, background: softAccent, padding: 10, marginBottom: 8 }}>
        {messages.length === 0 && <p style={{ color: "#64748b", textAlign: "center", marginTop: 20 }}>Aucun message.</p>}
        {messages.map((message) => (
          <div key={message.id} style={{ marginLeft: message.is_mine ? 46 : 0, marginRight: message.is_mine ? 0 : 46, marginBottom: 8, padding: "8px 10px", borderRadius: 10, background: message.is_mine ? (memberMode ? "#f3e8ff" : "#ecfdf5") : "#fff", border: openMessageId === message.id ? "2px solid #f59e0b" : `1px solid ${memberMode ? "#e9d5ff" : "#e2e8f0"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#475569", fontSize: 11 }}>
              <strong>{message.author_name || "Utilisateur"} · {message.author_role || "member"}</strong>
              <span>
                {message.created_at ? new Date(message.created_at).toLocaleString("fr-FR") : ""}
                {message.is_mine ? ` · ${message.is_read ? "Lu" : "Envoyé"}` : ` · ${message.is_read ? "Lu" : "Non lu"}`}
              </span>
            </div>
            <div style={{ marginTop: 4, color: "#0f172a", whiteSpace: "pre-wrap" }}>{message.body}</div>
          </div>
        ))}
      </div>
      {error && <div style={{ marginBottom: 8, color: "#be123c", fontSize: 12, fontWeight: 700 }}>{error}</div>}
      <form onSubmit={sendMessage} style={{ display: "flex", gap: 8 }}>
        <input value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} placeholder="Écrire un message privé..." style={{ flex: 1, border: `1px solid ${memberMode ? "#d8b4fe" : "#cbd5e1"}`, borderRadius: 10, padding: "10px 11px" }} />
        <button type="submit" disabled={sending} style={{ border: 0, borderRadius: 10, background: accent, color: "#fff", fontWeight: 800, padding: "9px 13px", cursor: sending ? "wait" : "pointer" }}>{sending ? "Envoi…" : "Envoyer"}</button>
      </form>
    </div>
  );
}
