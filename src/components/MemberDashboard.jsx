import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = import.meta.env.VITE_API_URL || 'https://muziki-api-k69m.onrender.com';

export default function MemberDashboard({ member, token, devise }) {
  const [stats, setStats] = useState({
    soldeAsso: 0,
    membresActifs: 0,
    prochaineReunion: null,
    dernierDoc: null,
    monStatut: 'inconnu',
    monDette: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        
        const [resDash, resDocs, resEvents] = await Promise.all([
          axios.get(`${API}/api/dashboard`, { headers }),
          axios.get(`${API}/api/documents`, { headers }),
          axios.get(`${API}/api/events`, { headers }).catch(() => ({ data: [] })),
        ]);

        const prochainEvent = (resEvents.data || []).sort((a, b) => new Date(a.date) - new Date(b.date))[0] || null;
        const dernierDoc = (resDocs.data || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0] || null;

        setStats({
          soldeAsso: resDash.data?.solde || 0,
          membresActifs: resDash.data?.total_membres || 0,
          prochaineReunion: prochainEvent,
          dernierDoc: dernierDoc,
          monStatut: member?.statut || 'inconnu',
          monDette: member?.dette || 0,
        });
      } catch (err) {
        console.error("Erreur chargement dashboard membre:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [member, token]);

  if (loading) return <div style={{ padding: '20px', textAlign: 'center' }}>Chargement de votre vue globale...</div>;

  return (
    <div style={{ padding: '16px', fontFamily: 'system-ui, sans-serif' }}>
      <h2 style={{ fontSize: '20px', color: '#1e293b', marginBottom: '16px' }}>Bonjour {member?.nom || 'Membre'} 👋</h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
        <div style={{ backgroundColor: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <p style={{ margin: 0, fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>TRESORERIE DE L'ASSO</p>
          <p style={{ margin: '8px 0 0 0', fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>
            {stats.soldeAsso.toLocaleString()} {devise || '€'}
          </p>
        </div>

        <div style={{ backgroundColor: stats.monStatut === 'paye' ? '#ecfdf5' : '#fef2f2', padding: '16px', borderRadius: '12px', border: `1px solid ${stats.monStatut === 'paye' ? '#10b981' : '#ef4444'}` }}>
          <p style={{ margin: 0, fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>MA COTISATION</p>
          <p style={{ margin: '8px 0 0 0', fontSize: '24px', fontWeight: '800', color: stats.monStatut === 'paye' ? '#047857' : '#b91c1c' }}>
            {stats.monStatut === 'paye' ? 'À JOUR ✅' : 'EN RETARD ⚠️'}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#eff6ff', padding: '16px', borderRadius: '12px', border: '1px solid #bfdbfe', marginBottom: '20px' }}>
        <div>
          <p style={{ margin: 0, fontSize: '12px', color: '#1e40af', fontWeight: 'bold' }}>FORCE DU RESEAU</p>
          <p style={{ margin: '4px 0 0 0', fontSize: '16px', fontWeight: '700', color: '#1e3a8a' }}>
            {stats.membresActifs} membres actifs
          </p>
        </div>
        <div style={{ fontSize: '28px' }}>👥</div>
      </div>

      <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '15px', color: '#1e293b' }}>📅 Prochaine Réunion</h3>
        {stats.prochaineReunion ? (
          <div>
            <p style={{ margin: '0 0 4px 0', fontWeight: 'bold', color: '#1e293b' }}>{stats.prochaineReunion.titre}</p>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Le {new Date(stats.prochaineReunion.date).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucune réunion planifiée pour le moment.</p>
        )}
      </div>

      <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '15px', color: '#1e293b' }}>📄 Dernier compte rendu</h3>
        {stats.dernierDoc ? (
          <div>
            <p style={{ margin: '0 0 4px 0', fontWeight: 'bold', color: '#1e293b' }}>{stats.dernierDoc.titre}</p>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Publié le {new Date(stats.dernierDoc.created_at).toLocaleDateString('fr-FR')}
            </p>
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Aucun document publié récemment.</p>
        )}
      </div>
    </div>
  );
}
