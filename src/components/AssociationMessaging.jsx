import React, { useEffect, useState } from "react";
import axios from "axios";

export default function AssociationMessaging({ apiUrl, associationId, role, userId, userName, members = [], openChannel = "", openMessageId = "" }) {
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [channel, setChannel] = useState("inter_modules");
  const [recipientRole, setRecipientRole] = useState("");

  const loadMessages = async () => {
    if (!associationId) return;
    try {
      const response = await axios.get(`${apiUrl}/api/messages`, { params: { recipientId: recipientId || userId || "", channel } });
      setMessages(Array.isArray(response.data) ? response.data : []);
    } catch {
      setMessages([]);
    }
  };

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
    }
  }, [openChannel]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    await axios.post(`${apiUrl}/api/messages`, {
      body: text,
      recipientType: channel === "inter_members" ? (recipientId ? "member" : "common") : (recipientRole ? "role" : "common"),
      recipientId: channel === "inter_members" ? (recipientId || null) : null,
      recipientRole: channel === "inter_modules" ? (recipientRole || null) : null,
      channel,
      authorName: userName || role || "Utilisateur",
    });
    setBody("");
    await loadMessages();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: 390, minHeight: 0 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <select value={channel} onChange={(event) => setChannel(event.target.value)} style={{ border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
          <option value="inter_modules">Inter-modules</option>
          <option value="inter_members">Inter-membres</option>
        </select>
        {channel === "inter_members" ? (
          <select value={recipientId} onChange={(event) => setRecipientId(event.target.value)} style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
            <option value="">Tous les membres de l'association</option>
            {members.map((member, index) => (
              <option key={member.id || index} value={member.id || ""}>
                {`${member.first_name || member.prenom || ""} ${member.last_name || member.nom || ""}`.trim() || `Membre ${index + 1}`}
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
      </div>
      <div style={{ flex: 1, overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: 10, background: "#f8fafc", padding: 10, marginBottom: 8 }}>
        {messages.length === 0 && <p style={{ color: "#64748b", textAlign: "center", marginTop: 20 }}>Aucun message.</p>}
        {messages.map((message) => (
          <div key={message.id} style={{ marginBottom: 8, padding: "8px 10px", borderRadius: 10, background: openMessageId === message.id ? "#fff7ed" : "#fff", border: openMessageId === message.id ? "2px solid #f59e0b" : "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#475569", fontSize: 11 }}>
              <strong>{message.author_name || "Utilisateur"} · {message.author_role || "member"}</strong>
              <span>
                {message.created_at ? new Date(message.created_at).toLocaleString("fr-FR") : ""}
                {message.author_id === userId ? ` · ${message.is_read ? "Lu" : "Envoyé"}` : ` · ${message.is_read ? "Lu" : "Non lu"}`}
              </span>
            </div>
            <div style={{ marginTop: 4, color: "#0f172a", whiteSpace: "pre-wrap" }}>{message.body}</div>
          </div>
        ))}
      </div>
      <form onSubmit={sendMessage} style={{ display: "flex", gap: 8 }}>
        <input value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} placeholder="Écrire un message..." style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 8, padding: "9px 10px" }} />
        <button type="submit" style={{ border: 0, borderRadius: 8, background: "#0f766e", color: "#fff", fontWeight: 800, padding: "9px 12px" }}>Envoyer</button>
      </form>
    </div>
  );
}
