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
  openRecipientId = "",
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
    if (channel === "inter_members" && !recipientId) {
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
    if (!openRecipientId) return;
    setChannel("inter_members");
    setRecipientId(openRecipientId);
    setRecipientRole("");
  }, [openRecipientId]);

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
    if (channel === "inter_members" && !recipientId) {
      setError("Sélectionnez un destinataire.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await axios.post(`${apiUrl}/api/messages`, {
        body: text,
        recipientType: channel === "inter_members"
          ? "member"
          : recipientRole
            ? "role"
            : "common",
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
  const selectedRecipient = memberOptions.find((member) => String(member.id) === String(recipientId));
  const formatMessageDate = (value) => value
    ? new Date(value).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
        {!memberMode && (
          <select value={channel} onChange={(event) => {
            setChannel(event.target.value);
            setRecipientId("");
            setRecipientRole("");
          }} style={{ border: "1px solid #cbd5e1", borderRadius: 7, padding: "7px 8px" }}>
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
            style={{ flex: 1, minWidth: 190, border: "1px solid #d8b4fe", borderRadius: 8, padding: "8px 9px", background: "#fff" }}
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
          <select value={recipientId} onChange={(event) => setRecipientId(event.target.value)} style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 7, padding: "7px 8px" }}>
            <option value="">Choisir un membre</option>
            {memberOptions.map((member, index) => (
              <option key={member.id || index} value={member.id || ""}>
                {member.display_name || member.name || `Membre ${index + 1}`}
              </option>
            ))}
          </select>
        ) : (
          <select value={recipientRole} onChange={(event) => setRecipientRole(event.target.value)} style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: 7, padding: "7px 8px" }}>
            <option value="">Tous les rôles de l'association</option>
            <option value="president">Président</option>
            <option value="tresorier">Trésorier</option>
            <option value="secretaire">Secrétaire</option>
            <option value="member">Membre</option>
          </select>
        )}
        {unreadCount > 0 && (
          <span style={{ padding: "4px 8px", borderRadius: 999, background: "#be185d", color: "#fff", fontSize: 11, fontWeight: 800, whiteSpace: "nowrap" }}>
            {unreadCount} non lu{unreadCount > 1 ? "s" : ""}
          </span>
        )}
      </div>
      {selectedRecipient && (
        <div style={{ marginBottom: 5, color: memberMode ? "#86198f" : "#475569", fontSize: 11, fontWeight: 800 }}>
          Discussion avec {selectedRecipient.display_name || selectedRecipient.name}
        </div>
      )}
      <div style={{ minHeight: 140, maxHeight: 200, height: 170, overflowY: "auto", border: `1px solid ${memberMode ? "#e9d5ff" : "#e2e8f0"}`, borderRadius: 9, background: softAccent, padding: 8, marginBottom: 6 }}>
        {messages.length === 0 && (
          <p style={{ color: "#64748b", textAlign: "center", margin: "34px 12px 0", fontSize: 12 }}>
            {selectedRecipient
              ? `Aucun message avec ${selectedRecipient.name || "ce destinataire"}. Vous pouvez démarrer la discussion.`
              : "Choisissez un membre dans la liste ci-dessus pour afficher ou démarrer une discussion."}
          </p>
        )}
        {messages.map((message) => (
          <div key={message.id} style={{ marginLeft: message.is_mine ? 30 : 0, marginRight: message.is_mine ? 0 : 30, marginBottom: 5, padding: "6px 8px", borderRadius: 8, background: message.is_mine ? (memberMode ? "#f3e8ff" : "#ecfdf5") : "#fff", border: openMessageId === message.id ? "2px solid #f59e0b" : `1px solid ${memberMode ? "#e9d5ff" : "#e2e8f0"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 6, color: "#475569", fontSize: 10 }}>
              <strong>{message.author_name || "Utilisateur"} · {message.author_role || "member"}</strong>
              <span>
                {formatMessageDate(message.created_at)}
                {message.is_mine ? ` · ${message.is_read ? "Lu" : "Envoyé"}` : ` · ${message.is_read ? "Lu" : "Non lu"}`}
              </span>
            </div>
            <div style={{ marginTop: 3, color: "#0f172a", whiteSpace: "pre-wrap", fontSize: 12, lineHeight: 1.35 }}>{message.body}</div>
          </div>
        ))}
      </div>
      {error && <div role="alert" style={{ marginBottom: 5, color: "#be123c", fontSize: 11, fontWeight: 700 }}>{error}</div>}
      <form onSubmit={sendMessage} style={{ display: "flex", gap: 6, alignItems: "stretch" }}>
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={5000}
          disabled={channel === "inter_members" && !recipientId}
          aria-label="Écrire un message privé"
          placeholder={channel === "inter_members" ? "Écrire un message privé..." : "Écrire un message à l'association..."}
          style={{ flex: 1, minWidth: 0, border: `1px solid ${memberMode ? "#d8b4fe" : "#cbd5e1"}`, borderRadius: 8, padding: "8px 9px" }}
        />
        <button
          type="submit"
          disabled={sending || (channel === "inter_members" && !recipientId) || !body.trim()}
          style={{
            border: 0,
            borderRadius: 8,
            background: accent,
            color: "#fff",
            fontWeight: 800,
            padding: "8px 12px",
            cursor: sending || (channel === "inter_members" && !recipientId) || !body.trim() ? "not-allowed" : "pointer",
            opacity: sending || (channel === "inter_members" && !recipientId) || !body.trim() ? 0.65 : 1,
          }}
        >
          {sending ? "Envoi…" : "Envoyer"}
        </button>
      </form>
    </div>
  );
}
