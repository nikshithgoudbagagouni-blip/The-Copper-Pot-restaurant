import React, { useState } from 'react';
import { X, Check, Tags } from 'lucide-react';
import { apiUrl } from '../config/api';

const TableCategoriesModal = ({
  table,
  floorName,
  categories,
  menuItems,
  initialCategoryIds,
  token,
  onClose,
  onSaved,
  onNotify
}) => {
  // Initialize once on mount so AdminDashboard's 5s background poll never wipes unsaved checkbox edits
  const [selectedIds, setSelectedIds] = useState(() =>
    Array.isArray(initialCategoryIds) ? [...initialCategoryIds] : []
  );
  const [saving, setSaving] = useState(false);

  if (!table) return null;

  const toggleCategory = (catId) => {
    setSelectedIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleSelectAll = () => {
    setSelectedIds(categories.map((c) => c.id));
  };

  const handleClearAll = () => {
    setSelectedIds([]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/tables/${table.id}/categories`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ category_ids: selectedIds })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save category assignments');
      }
      if (onNotify) {
        onNotify(
          selectedIds.length > 0
            ? `Updated ${selectedIds.length} menu categories for ${table.name}`
            : `Reset ${table.name} to display all menu categories`,
          'success'
        );
      }
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      if (onNotify) onNotify(err.message || 'Could not update table categories', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', zIndex: 600, padding: '20px'
      }}
      onClick={onClose}
    >
      <div
        className="glass-card animate-fade-in"
        style={{
          width: '100%', maxWidth: '480px', border: '1px solid var(--color-primary)',
          padding: '24px', maxHeight: '90vh', display: 'flex', flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-primary)', fontSize: '0.72rem', letterSpacing: '1.2px', textTransform: 'uppercase', fontWeight: 'bold' }}>
              <Tags size={13} /> Table Menu Categories
            </div>
            <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.35rem', margin: '2px 0 0 0' }}>
              {table.name}
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              {floorName || 'Dining Section'} &bull; Table #{table.table_number}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.06)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}
            aria-label="Close Categories Modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Selection status notice */}
        <div style={{
          background: selectedIds.length > 0 ? 'rgba(212,175,55,0.08)' : 'rgba(255,255,255,0.03)',
          border: selectedIds.length > 0 ? '1px solid rgba(212,175,55,0.28)' : '1px solid rgba(255,255,255,0.08)',
          borderRadius: '10px',
          padding: '10px 14px',
          fontSize: '0.8rem',
          color: 'var(--color-text-secondary)',
          marginBottom: '14px'
        }}>
          {selectedIds.length > 0 ? (
            <>
              <strong style={{ color: 'var(--color-primary-light)' }}>Restricted Menu ({selectedIds.length} selected): </strong>
              Customers scanning {table.name} will only see the checked food categories and their dishes.
            </>
          ) : (
            <>
              <strong style={{ color: '#fff' }}>All Categories Visible: </strong>
              No restrictions assigned. Customers at {table.name} will see every active category.
            </>
          )}
        </div>

        {/* Quick actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
            Available Categories ({categories.length})
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handleSelectAll}
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            >
              Clear All
            </button>
          </div>
        </div>

        {/* Checkbox list */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px', paddingRight: '4px' }}>
          {categories.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '24px 0', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              No food categories found. Create categories in Menu Catalog first.
            </p>
          ) : (
            categories.map((cat) => {
              const checked = selectedIds.includes(cat.id);
              const dishCount = menuItems.filter((m) => m.category_id === cat.id).length;
              return (
                <label
                  key={cat.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 14px',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    background: checked ? 'rgba(212,175,55,0.1)' : 'rgba(255,255,255,0.02)',
                    border: checked ? '1px solid rgba(212,175,55,0.45)' : '1px solid rgba(255,255,255,0.06)',
                    transition: 'var(--transition-smooth)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat.id)}
                      style={{ width: '16px', height: '16px', accentColor: '#D4AF37', cursor: 'pointer' }}
                    />
                    <span style={{ color: '#fff', fontWeight: checked ? '600' : '400', fontSize: '0.92rem' }}>
                      {cat.name}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: checked ? 'var(--color-primary-light)' : 'var(--color-text-muted)' }}>
                    {dishCount} {dishCount === 1 ? 'dish' : 'dishes'}
                  </span>
                </label>
              );
            })
          )}
        </div>

        {/* Footer buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            style={{ flex: 1, padding: '11px 0', fontSize: '0.85rem' }}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn-primary"
            style={{ flex: 2, padding: '11px 0', fontSize: '0.88rem' }}
            disabled={saving}
          >
            {saving ? <div className="loading-spinner" /> : <><Check size={16} /> Save Assignments</>}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TableCategoriesModal;
