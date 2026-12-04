import React, { useState } from 'react';
import { CheckCircle2, CreditCard, Lock, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PaymentRecord } from '../types/marketplace.ts';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  purpose: 'student_registration' | 'trainer_joining' | 'ebook_purchase';
  title: string;
  amountInr: number;
  referenceId?: string;
  onSuccess: (payment: PaymentRecord, referralAwardedInr: number) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  onClose,
  purpose,
  title,
  amountInr,
  referenceId,
  onSuccess,
}) => {
  const { apiFetch, currency, formatPrice, refreshMe } = useApp();
  const [gateway, setGateway] = useState<'stripe' | 'razorpay'>(
    currency === 'INR' ? 'razorpay' : 'stripe'
  );
  const [step, setStep] = useState<'select' | 'processing' | 'done'>('select');
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);
  const [referralAwarded, setReferralAwarded] = useState(0);
  const [error, setError] = useState('');

  if (!open) return null;

  const price = formatPrice(amountInr);

  const handlePay = async () => {
    setError('');
    setStep('processing');
    try {
      const createResp = await apiFetch('/api/payments/create-checkout', {
        method: 'POST',
        body: JSON.stringify({
          purpose,
          gateway,
          currency,
          referenceId,
        }),
      });
      const createData = (await createResp.json()) as {
        payment?: PaymentRecord;
        mode?: 'live' | 'sandbox';
        checkoutUrl?: string | null;
        error?: string;
      };

      if (!createResp.ok || !createData.payment) {
        throw new Error(createData.error || 'Unable to start payment session.');
      }

      if (createData.mode === 'live' && createData.checkoutUrl) {
        window.location.assign(createData.checkoutUrl);
        return;
      }

      // Verify / complete sandbox or direct order
      const confirmResp = await apiFetch('/api/payments/confirm', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: createData.payment.id,
        }),
      });
      const confirmData = (await confirmResp.json()) as {
        payment?: PaymentRecord;
        referralAwardedInr?: number;
        error?: string;
      };

      if (!confirmResp.ok || !confirmData.payment) {
        throw new Error(confirmData.error || 'Payment confirmation failed.');
      }

      await refreshMe();
      setReceipt(confirmData.payment);
      setReferralAwarded(confirmData.referralAwardedInr || 0);
      setStep('done');
      onSuccess(confirmData.payment, confirmData.referralAwardedInr || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Payment error occurred.');
      setStep('select');
    }
  };

  const resetAndClose = () => {
    setStep('select');
    setError('');
    setReceipt(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 sm:p-8 shadow-xl relative">
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close checkout"
          className="absolute top-4 right-4 p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {step === 'done' && receipt ? (
          <div className="text-center py-2">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="font-display text-2xl font-semibold text-slate-900 mt-4">
              Payment Confirmed
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              A payment receipt has been sent to your registered email address.
            </p>

            <div className="mt-6 text-left border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt Number</span>
                <span className="font-mono font-medium text-slate-900">{receipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Gateway</span>
                <span className="font-medium text-slate-900 uppercase">{receipt.gateway}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Converted Total</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {receipt.convertedAmount} ({receipt.currency})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Base INR Value</span>
                <span className="font-mono text-slate-700 tabular-nums">₹{receipt.amountInr} INR</span>
              </div>
              {referralAwarded > 0 && (
                <div className="pt-2 border-t border-slate-200 flex justify-between text-emerald-700 font-medium">
                  <span>60% Referrer Commission Credited</span>
                  <span className="font-mono tabular-nums">₹{referralAwarded} INR</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={resetAndClose}
              className="mt-6 w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              Continue
            </button>
          </div>
        ) : (
          <>
            <h3 className="font-display text-2xl font-semibold text-slate-900">Complete Payment</h3>
            <p className="text-sm text-slate-600 mt-1">{title}</p>

            <div className="mt-5 border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-slate-500">Total Payable Now</span>
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {price.local}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>Converted at live INR rate</span>
                <span className="font-mono tabular-nums">Base: {price.inr} INR</span>
              </div>
            </div>

            <div className="mt-5">
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Select Payment Gateway
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setGateway('stripe')}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    gateway === 'stripe'
                      ? 'border-blue-700 bg-blue-50/70'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Stripe</span>
                    <CreditCard className="w-4 h-4 text-slate-600" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    International Cards · Apple / Google Pay
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGateway('razorpay')}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    gateway === 'razorpay'
                      ? 'border-blue-700 bg-blue-50/70'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Razorpay</span>
                    <ShieldCheck className="w-4 h-4 text-slate-600" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    India UPI · RuPay · NetBanking · Cards
                  </p>
                </button>
              </div>
            </div>

            {error && (
              <p className="mt-4 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={step === 'processing'}
              onClick={handlePay}
              className="mt-6 w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>
                {step === 'processing'
                  ? 'Verifying & Issuing Receipt...'
                  : `Pay ${price.local} via ${gateway === 'stripe' ? 'Stripe' : 'Razorpay'}`}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
