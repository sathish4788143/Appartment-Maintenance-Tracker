import React, { useMemo, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { APARTMENT_IDS, ROTATION_AREAS, type ApartmentId } from '../types';
import { currentMonthKey, formatMonthKey } from '../utils/format';

export const RotationView: React.FC = () => {
  const {
    building,
    authUser,
    currentResident,
    isAdmin,
    lang,
    rotations,
    updateBuilding,
    logAudit,
    showToast,
    getApartmentLabel,
  } = useHub();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());

  const existingRotation = useMemo(
    () => rotations.find((r) => r.monthKey === selectedMonth),
    [rotations, selectedMonth]
  );

  const defaultAssignments = useMemo(() => {
    const base: Record<string, ApartmentId> = {};
    ROTATION_AREAS.forEach((area, idx) => {
      base[area.key] = APARTMENT_IDS[idx % 4];
    });
    return existingRotation?.assignments || base;
  }, [existingRotation]);

  const [draftAssignments, setDraftAssignments] = useState<Record<string, ApartmentId> | null>(null);
  const [notes, setNotes] = useState(existingRotation?.notes || '');
  const activeAssignments = draftAssignments || defaultAssignments;

  const handleToggleEnabled = async () => {
    if (!building) return;
    const next = !building.rotationEnabled;
    await updateBuilding(
      { rotationEnabled: next },
      `${next ? 'Enabled' : 'Disabled'} monthly responsibility rotation`
    );
  };

  const handleShiftOneStep = () => {
    const shifted: Record<string, ApartmentId> = {};
    for (const area of ROTATION_AREAS) {
      const cur = activeAssignments[area.key] || 'A1';
      const idx = APARTMENT_IDS.indexOf(cur);
      shifted[area.key] = APARTMENT_IDS[(idx + 1) % 4];
    }
    setDraftAssignments(shifted);
    showToast('Shifted all areas to next apartment — tap Save Roster to confirm');
  };

  const handleSave = async () => {
    if (!authUser || !building) return;
    const id = `rot_${selectedMonth.replace('-', '_')}`;
    const actorName = currentResident?.displayName || authUser.displayName || 'Treasurer';

    try {
      if (existingRotation) {
        await updateDoc(doc(db, 'rotations', existingRotation.id), {
          assignments: activeAssignments,
          notes: notes.trim().slice(0, 400),
          updatedByUid: authUser.uid,
          updatedByName: actorName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'rotations', id), {
          monthKey: selectedMonth,
          assignments: activeAssignments,
          notes: notes.trim().slice(0, 400),
          updatedByUid: authUser.uid,
          updatedByName: actorName.slice(0, 80),
          memberUids: building.memberUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (activeAssignments.treasurer) {
        const aptObj = building.apartments.find((a) => a.id === activeAssignments.treasurer);
        await updateBuilding(
          {
            currentTreasurerApartment: activeAssignments.treasurer,
            currentTreasurerName: aptObj?.residentName || `Flat ${activeAssignments.treasurer}`,
          },
          `Updated ${formatMonthKey(selectedMonth)} responsibility rotation (Treasurer: ${activeAssignments.treasurer})`
        );
      } else {
        await logAudit(
          'UPDATE_ROTATION',
          'Rotation',
          id,
          `Saved responsibility rotation for ${formatMonthKey(selectedMonth)}`
        );
        showToast(`Saved ${formatMonthKey(selectedMonth)} roster`);
      }
      setDraftAssignments(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rotations/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toggle Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Monthly Responsibility Rotation</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Optional module: rotate EB, Metro Water, Lift, Door, CCTV, and Cleaning ownership across A1, A2, B1, and B2 each month.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              building?.rotationEnabled
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {building?.rotationEnabled ? 'Enabled on Dashboard' : 'Enable on Dashboard'}
          </button>
        )}
      </div>

      {/* Month & Auto-Rotate Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <label htmlFor="rot-month" className="text-sm font-medium text-slate-700">
            Month
          </label>
          <input
            id="rot-month"
            type="month"
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setDraftAssignments(null);
            }}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          />
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShiftOneStep}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4 text-teal-700" />
              <span>Rotate All (+1 Flat)</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>Save Roster</span>
            </button>
          </div>
        )}
      </div>

      {/* Assignment Matrix */}
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {ROTATION_AREAS.map((area) => {
          const assignedApt = activeAssignments[area.key] || 'A1';
          return (
            <div
              key={area.key}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {lang === 'ta' ? area.taLabel : area.label}
                </p>
                <p className="text-xs text-slate-500">
                  Owner for {formatMonthKey(selectedMonth)}: {getApartmentLabel(assignedApt)}
                </p>
              </div>

              {isAdmin ? (
                <div className="flex items-center gap-1.5">
                  {APARTMENT_IDS.map((aptId) => (
                    <button
                      key={aptId}
                      type="button"
                      onClick={() =>
                        setDraftAssignments({
                          ...activeAssignments,
                          [area.key]: aptId,
                        })
                      }
                      className={`min-h-[40px] min-w-[48px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        assignedApt === aptId
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {aptId}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-sm font-semibold text-teal-800">{getApartmentLabel(assignedApt)}</span>
              )}
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Handover / Month Notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Keys for terrace motor room handed over to Flat B1"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
          />
        </div>
      )}
    </div>
  );
};
