import React, { useEffect, useState } from "react";
import { generateMemberPassword } from "../utils/generateMemberPassword";

export function MemberPasswordResetCard({
  members = [],
  onResetPassword, // ex. async ({ memberId, email, tempPassword }) => ...
}) {
  const [selectedMemberId, setSelectedMemberId] = useState(
    members[0]?.id ?? ""
  );
  const [tempPassword, setTempPassword] = useState(() =>
    generateMemberPassword(10)
  );
  const [statusMessage, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedMember =
    members.find((m) => String(m.id) === String(selectedMemberId)) || null;

  const memberLoginEmail = (selectedMember?.email || "")
    .trim()
    .toLowerCase();

  // Génère automatiquement un nouveau mot de passe dès que le membre change
  useEffect(() => {
    setTempPassword(generateMemberPassword(10));
    setStatusMessage("");
  }, [selectedMemberId]);

  const handleRegenerate = () => {
    setTempPassword(generateMemberPassword(10));
    setStatusMessage("");
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;

    const passwordToApply = tempPassword || generateMemberPassword(10);
    setTempPassword(passwordToApply);
    setIsSubmitting(true);
    setStatusMessage("");

    try {
      await onResetPassword?.({
        memberId: selectedMember.id,
        email: memberLoginEmail,
        tempPassword: passwordToApply,
      });
      setStatusMessage(
        `Identifiant : ${memberLoginEmail || "(e-mail non renseigné)"} | Mot de passe provisoire : ${passwordToApply}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleResetSubmit}>
      <h3>Mot de passe des membres</h3>

      <select
        value={selectedMemberId}
        onChange={(e) => setSelectedMemberId(e.target.value)}
      >
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.fullName || `${member.nom} ${member.prenom}`}
          </option>
        ))}
      </select>

      <div>
        <span>Identifiant (e-mail) : </span>
        <strong>{memberLoginEmail || "Aucun e-mail sur la fiche"}</strong>
      </div>

      <div>
        <input
          type="text"
          value={tempPassword}
          onChange={(e) => setTempPassword(e.target.value)}
          placeholder="Mot de passe généré automatiquement"
          readOnly
        />
        <button type="button" onClick={handleRegenerate}>
          Générer
        </button>
      </div>

      <button type="submit" disabled={isSubmitting || !selectedMember}>
        {isSubmitting
          ? "Réinitialisation..."
          : "Réinitialiser le mot de passe membre"}
      </button>

      {statusMessage && <p>{statusMessage}</p>}
    </form>
  );
}
