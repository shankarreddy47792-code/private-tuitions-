import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { MarketplaceTrainer } from '../types/marketplace.ts';

interface TrainerBookingModalProps {
  trainer: MarketplaceTrainer | null;
  onClose: () => void;
  onRequireRegistration: () => void;
  onBooked: () => void;
}

export const TrainerBookingModal: React.FC<TrainerBookingModalProps> = ({
  trainer,
  onClose,
  onRequireRegistration,
  onBooked,
}) => {
  const { user, apiFetch, currency, formatPrice } = useApp();
  const slots = useMemo(() => {
    if (!trainer) return [];
    try {
      const parsed = JSON.parse(trainer.availabilitySlots);
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }, [trainer]);

  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState(slots[0] || 'Mon 18:00');
  const [hours, setHours] = useState(1);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  if (!trainer) return null;

  const totalInr = trainer.hourlyRateInr * hours;
  const price = formatPrice(totalInr);
  const hourly = formatPrice(trainer.hourlyRateInr);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!user.studentFeePaid && user.role !== 'admin')) {
      onRequireRegistration();
      return;
    }
    setError('');
    setLoading(true);
    try {
      const resp = await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          trainerId: trainer.id,
          scheduledDate,
          timeSlot: timeSlot || slots[0] || 'Flexible Slot',
          hours,
          currency,
          notes,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not create booking.');
      }
      setConfirmed(true);
      onBooked();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 sm:p-8 shadow-xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close booking modal"
          className="absolute top-4 right-4 p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {confirmed ? (
          <div className="text-center py-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="font-display text-2xl font-semibold text-slate-900 mt-4">
              Session Scheduled
            </h3>
            <p className="text-sm text-slate-600 mt-2">
              Your {hours}-hour session with {trainer.name} on {scheduledDate} ({timeSlot}) is
              recorded in your Student Dashboard.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <h3 className="font-display text-2xl font-semibold text-slate-900">
              Schedule with {trainer.name}
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              {trainer.qualifications} · {hourly.local}/hr ({hourly.inr})
            </p>

            {(!user || (!user.studentFeePaid && user.role !== 'admin')) && (
              <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                Active student registration (₹5,000 advance fee) is required to confirm trainer
                bookings.{' '}
                <button
                  type="button"
                  onClick={onRequireRegistration}
                  className="font-semibold underline cursor-pointer"
                >
                  Complete Student Registration
                </button>
              </div>
            )}

            <form onSubmit={handleBook} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Preferred Date</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Duration (Hours)</span>
                  </label>
                  <select
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    {[1, 2, 3, 4].map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? 'Hour' : 'Hours'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Available Weekly Slots
                </label>
                <div className="flex flex-wrap gap-2">
                  {(slots.length > 0 ? slots : ['Mon 18:00', 'Wed 18:00', 'Sat 10:00']).map(
                    (slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setTimeSlot(slot)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          timeSlot === slot
                            ? 'border-blue-700 bg-blue-50 text-blue-800'
                            : 'border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {slot}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Learning Goals / Session Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share your current skill level or topics to focus on..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-sm">
                <span className="text-slate-600">Session Total ({hours}h)</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {price.local} <span className="text-xs text-slate-500 font-normal">({price.inr})</span>
                </span>
              </div>

              {error && (
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Scheduling...' : 'Confirm Session Booking'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
