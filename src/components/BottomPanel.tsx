'use client';

interface BottomPanelProps {
  picked: { lat: number; lng: number } | null;
  onCancel: () => void;
  comment: string;
  setComment: (val: string) => void;
  onSend: (type: 'power' | 'water', status: 'off' | 'on') => void;
  sending: boolean;
  bgColor: string;
  textColor: string;
  borderColor: string;
  panelShadow: string;
}

export default function BottomPanel({ picked, onCancel, comment, setComment, onSend, sending, bgColor, textColor, borderColor, panelShadow }: BottomPanelProps) {
  return (
    <div style={{ position: 'absolute', bottom: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, width: '92%', maxWidth: '400px' }}>
      {!picked ? (
        <div style={{ backgroundColor: bgColor, color: textColor, textAlign: 'center', padding: '12px', borderRadius: '12px', fontSize: '14px', boxShadow: panelShadow }}>
          Ткните на карту или нажмите 🎯
        </div>
      ) : (
        <div style={{ backgroundColor: bgColor, borderRadius: '12px', padding: '12px', boxShadow: panelShadow }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', padding: '0 4px' }}>
            <span style={{ fontSize: '12px', color: textColor, fontWeight: 'bold' }}>Что у вас с ресурсами?</span>
            <button onClick={onCancel} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 'bold', cursor: 'pointer' }}>Отмена ✕</button>
          </div>
          <input type="text" placeholder="Комментарий (во сколько выключили?)" value={comment} onChange={(e) => setComment(e.target.value)}
            style={{ width: '100%', padding: '8px', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: 'transparent', color: textColor, marginBottom: '8px', fontSize: '14px', boxSizing: 'border-box' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button disabled={sending} onClick={() => onSend('power', 'off')} style={{ backgroundColor: '#ef4444', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Света нет</button>
            <button disabled={sending} onClick={() => onSend('power', 'on')} style={{ backgroundColor: '#22c55e', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Свет есть</button>
            <button disabled={sending} onClick={() => onSend('water', 'off')} style={{ backgroundColor: '#3b82f6', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Воды нет</button>
            <button disabled={sending} onClick={() => onSend('water', 'on')} style={{ backgroundColor: '#14b8a6', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Вода есть</button>
          </div>
        </div>
      )}
    </div>
  );
}