import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, orderBy, query } from 'firebase/firestore';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { getOrderStatusLabel, getUnitLabel } from '@/src/i18n/translations';
import { createBackendPaymentOrder, verifyBackendPayment } from '@/src/lib/api';
import { db } from '@/src/lib/firebase';
import { formatCurrency } from '@/src/lib/formatters';
import { downloadInvoicePdf } from '@/src/lib/invoicePdf';
import {
  finalizeVerifiedPaymentAndExpense,
  regenerateOrderShareCode,
  respondToQuotation,
  revokeOrderShareCode,
  toggleAlternativeAcceptance,
} from '@/src/lib/khataService';
import {
  ORDER_STATUS_FLOW,
  type CurrencyCode,
  type FamilyRole,
  type Invoice,
  type Language,
  type Order,
  type OrderHistoryEvent,
  type OrderItem,
  type Shop,
} from '@/src/types/khata';

interface OrdersAndInvoicesViewProps {
  mode: 'orders' | 'invoices';
  orders: Order[];
  invoices: Invoice[];
  currency: CurrencyCode;
  userUid: string;
  userName: string;
  role: FamilyRole;
  lang: Language;
  initialOrderId?: string;
  ephemeralCodeMap: Record<string, { rawCode: string; expiresAtMs: number }>;
  onSaveEphemeralCode: (orderId: string, rawCode: string, expiresAtMs: number) => void;
  onClearEphemeralCode: (orderId: string) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const OrdersAndInvoicesView: React.FC<OrdersAndInvoicesViewProps> = ({
  mode,
  orders,
  invoices,
  currency,
  userUid,
  userName,
  role,
  lang,
  initialOrderId,
  ephemeralCodeMap,
  onSaveEphemeralCode,
  onClearEphemeralCode,
}) => {
  const canWrite = role === 'owner' || role === 'member';
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialOrderId || orders[0]?.id || ''
  );
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [history, setHistory] = useState<OrderHistoryEvent[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'cod' | 'razorpay'>('cod');
  const [sandboxModal, setSandboxModal] = useState<{
    order: Order;
    razorpayOrderId: string;
    simulatedPaymentId: string;
    simulatedSignature: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (initialOrderId) setSelectedOrderId(initialOrderId);
  }, [initialOrderId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) || orders[0] || null;

  const activeEphemeral = selectedOrder ? ephemeralCodeMap[selectedOrder.id] : undefined;

  // Listen to subcollections items + history of selected order
  useEffect(() => {
    if (!selectedOrder) {
      setOrderItems([]);
      setHistory([]);
      return;
    }
    const unsubItems = onSnapshot(
      collection(db, 'orders', selectedOrder.id, 'items'),
      (snap) => {
        setOrderItems(snap.docs.map((d) => d.data() as OrderItem));
      }
    );
    const unsubHistory = onSnapshot(
      query(collection(db, 'orders', selectedOrder.id, 'history'), orderBy('createdAt', 'desc')),
      (snap) => {
        setHistory(snap.docs.map((d) => d.data() as OrderHistoryEvent));
      }
    );
    return () => {
      unsubItems();
      unsubHistory();
    };
  }, [selectedOrder?.id]);

  // Render QR Code data URL from raw one-time code
  useEffect(() => {
    let cancelled = false;
    if (!activeEphemeral?.rawCode || !selectedOrder?.activeCodeHash) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(activeEphemeral.rawCode, {
      width: 240,
      margin: 2,
      color: { dark: '#0B1220', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeEphemeral?.rawCode, selectedOrder?.activeCodeHash]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleRegenerateCode = async (order: Order) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusyAction('regen');
    try {
      const res = await regenerateOrderShareCode({
        order,
        actorUid: userUid,
        actorName: userName,
        expiryHours: 24,
      });
      onSaveEphemeralCode(order.id, res.rawCode, res.expiresAtMs);
      setSuccessMsg(
        lang === 'hi'
          ? 'नया सुरक्षित QR कोड बनाया गया।'
          : 'New encrypted single-use sharing code generated.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not regenerate code.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRevokeCode = async (order: Order) => {
    setErrorMsg('');
    setBusyAction('revoke');
    try {
      await revokeOrderShareCode({
        order,
        actorUid: userUid,
        actorName: userName,
      });
      onClearEphemeralCode(order.id);
      setSuccessMsg(lang === 'hi' ? 'साझाकरण कोड रद्द किया गया।' : 'Order sharing code revoked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not revoke code.');
    } finally {
      setBusyAction('');
    }
  };

  const handleApproveQuotation = async (order: Order) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusyAction('approve');
    try {
      await respondToQuotation({
        order,
        decision: 'approved',
        paymentMethod: paymentChoice,
        actorUid: userUid,
        actorName: userName,
      });
      setSuccessMsg(
        paymentChoice === 'cod'
          ? lang === 'hi'
            ? 'कोटेशन स्वीकृत! डिलीवरी पर नकद भुगतान (COD) चुना गया।'
            : 'Quotation approved with Cash on Delivery.'
          : lang === 'hi'
            ? 'कोटेशन स्वीकृत! अब ऑनलाइन भुगतान पूरा करें।'
            : 'Quotation approved! You can now complete online payment.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve quotation.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRejectOrCancel = async (order: Order, decision: 'rejected' | 'cancelled') => {
    setErrorMsg('');
    setBusyAction(decision);
    try {
      await respondToQuotation({
        order,
        decision,
        actorUid: userUid,
        actorName: userName,
        reason: decision === 'rejected' ? 'Quotation declined by family.' : 'Cancelled by family.',
      });
      setSuccessMsg(
        decision === 'rejected'
          ? lang === 'hi'
            ? 'कोटेशन अस्वीकार कर दिया गया।'
            : 'Quotation rejected.'
          : lang === 'hi'
            ? 'ऑर्डर रद्द कर दिया गया।'
            : 'Order cancelled.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update order.');
    } finally {
      setBusyAction('');
    }
  };

  const handleStartRazorpayPayment = async (order: Order) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusyAction('pay');
    try {
      const created = await createBackendPaymentOrder({
        orderId: order.id,
        amountInr: order.grandTotal,
      });

      if (created.mode === 'sandbox_simulation') {
        setSandboxModal({
          order,
          razorpayOrderId: created.razorpayOrderId,
          simulatedPaymentId: created.simulatedPaymentId || `pay_sim_${Date.now()}`,
          simulatedSignature: created.simulatedSignature || '',
        });
        setBusyAction('');
        return;
      }

      const ok = await loadRazorpayScript();
      if (!ok || !window.Razorpay || !created.keyId) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const rzp = new window.Razorpay({
        key: created.keyId,
        amount: created.amountPaise,
        currency: 'INR',
        name: 'Smart Khata',
        description: `Grocery Order ${order.id.slice(-6).toUpperCase()}`,
        order_id: created.razorpayOrderId,
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await verifyBackendPayment({
              mode: 'razorpay',
              orderId: order.id,
              amountInr: order.grandTotal,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            let shop: Shop | null = null;
            if (order.shopId) {
              const sSnap = await getDoc(doc(db, 'shops', order.shopId));
              if (sSnap.exists()) shop = sSnap.data() as Shop;
            }
            await finalizeVerifiedPaymentAndExpense({
              order,
              shop,
              method: 'razorpay',
              mode: verified.mode,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              verificationRef: verified.verificationRef,
              actorUid: userUid,
              actorName: userName,
            });
            setSuccessMsg(
              lang === 'hi'
                ? 'भुगतान सत्यापित! इनवॉइस और पारिवारिक खर्च अपने-आप जुड़ गए।'
                : 'Payment verified! Invoice and family expense synced automatically.'
            );
          } catch (verifyErr) {
            setErrorMsg(
              verifyErr instanceof Error ? verifyErr.message : 'Payment verification failed.'
            );
          }
        },
        theme: { color: '#0B1220' },
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not initiate payment.');
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmSandboxVerification = async () => {
    if (!sandboxModal) return;
    setBusyAction('sandbox_verify');
    setErrorMsg('');
    try {
      const verified = await verifyBackendPayment({
        mode: 'sandbox_simulation',
        orderId: sandboxModal.order.id,
        amountInr: sandboxModal.order.grandTotal,
        razorpayOrderId: sandboxModal.razorpayOrderId,
        razorpayPaymentId: sandboxModal.simulatedPaymentId,
        razorpaySignature: sandboxModal.simulatedSignature,
      });
      let shop: Shop | null = null;
      if (sandboxModal.order.shopId) {
        const sSnap = await getDoc(doc(db, 'shops', sandboxModal.order.shopId));
        if (sSnap.exists()) shop = sSnap.data() as Shop;
      }
      await finalizeVerifiedPaymentAndExpense({
        order: sandboxModal.order,
        shop,
        method: 'razorpay',
        mode: 'sandbox_simulation',
        razorpayOrderId: sandboxModal.razorpayOrderId,
        razorpayPaymentId: sandboxModal.simulatedPaymentId,
        verificationRef: verified.verificationRef,
        actorUid: userUid,
        actorName: userName,
      });
      setSandboxModal(null);
      setSuccessMsg(
        lang === 'hi'
          ? 'सैंडबॉक्स भुगतान सत्यापित! इनवॉइस और ऑटो-खर्च दर्ज हो गया।'
          : 'Sandbox payment verified via server HMAC! Invoice and expense recorded automatically.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sandbox verification failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadInvoice = async (inv: Invoice) => {
    const snap = await new Promise<OrderItem[]>((resolve) => {
      const unsub = onSnapshot(collection(db, 'orders', inv.orderId, 'items'), (s) => {
        unsub();
        resolve(s.docs.map((d) => d.data() as OrderItem));
      });
    });
    downloadInvoicePdf(inv, snap);
  };

  if (mode === 'invoices') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {lang === 'hi' ? 'डिजिटल इनवॉइस' : 'Digital Invoices'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'सत्यापित ऑर्डर बिल देखें और PDF के रूप में डाउनलोड करें।'
              : 'View and download PDF invoices for all confirmed grocery orders.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {invoices.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'hi' ? 'अभी कोई इनवॉइस नहीं है' : 'No invoices yet'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'hi'
                  ? 'ऑर्डर भुगतान सत्यापित होने पर इनवॉइस स्वतः बनता है।'
                  : 'Invoices generate automatically as soon as COD or online payment is confirmed.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{lang === 'hi' ? 'इनवॉइस #' : 'Invoice #'}</th>
                    <th className="py-3 px-4">{lang === 'hi' ? 'दुकान' : 'Shop'}</th>
                    <th className="py-3 px-4">{lang === 'hi' ? 'भुगतान' : 'Payment'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'hi' ? 'राशि' : 'Total'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'hi' ? 'डाउनलोड' : 'PDF'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{inv.shopName}</div>
                        <div className="text-xs text-slate-500">
                          {inv.createdAt?.toDate().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span className="font-semibold text-emerald-700 uppercase">
                          {inv.paymentMethod} · {inv.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrency(inv.grandTotal, currency, lang)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDownloadInvoice(inv)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1220] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-400" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  const remainingMin = activeEphemeral
    ? Math.max(0, Math.floor((activeEphemeral.expiresAtMs - nowMs) / 60000))
    : 0;
  const matchedInvoice = selectedOrder
    ? invoices.find((i) => i.orderId === selectedOrder.id)
    : undefined;
  const statusIdx = selectedOrder ? ORDER_STATUS_FLOW.indexOf(selectedOrder.status) : -1;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">
          {lang === 'hi' ? 'ऑर्डर, QR कोड व ट्रैकिंग' : 'Orders, QR Codes & Tracking'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {lang === 'hi'
            ? 'एक-बार उपयोग होने वाले QR कोड साझा करें, कोटेशन स्वीकृत करें और डिलीवरी ट्रैक करें।'
            : 'Share single-use encrypted QR codes, review shopkeeper quotations, approve alternatives, and pay securely.'}
        </p>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-3 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-4 py-3 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <QrCode className="w-9 h-9 text-slate-300 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'hi' ? 'अभी कोई ऑर्डर नहीं है' : 'No shared orders yet'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {lang === 'hi'
              ? 'किराना सूची टैब से "QR ऑर्डर बनाएँ" पर क्लिक करके अपना पहला ऑर्डर शुरू करें।'
              : 'Open Grocery Lists and click "Share & Get QR" to generate a secure one-time order code.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Order List */}
          <aside className="lg:col-span-4 space-y-2.5">
            {orders.map((ord) => {
              const selected = selectedOrder?.id === ord.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setSelectedOrderId(ord.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#0B1220] text-white border-[#0B1220] shadow-sm'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold truncate">{ord.listName}</span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded whitespace-nowrap ${
                        selected
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {getOrderStatusLabel(ord.status, lang)}
                    </span>
                  </div>
                  <div
                    className={`text-xs mt-1.5 flex items-center justify-between ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    <span className="truncate">
                      {ord.shopName || (lang === 'hi' ? 'दुकानदार प्रतीक्षित' : 'Awaiting shop')}
                    </span>
                    <span className="font-mono-num font-semibold">
                      {ord.grandTotal > 0
                        ? formatCurrency(ord.grandTotal, currency, lang)
                        : `${ord.itemCount} items`}
                    </span>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Order Details */}
          {selectedOrder && (
            <section className="lg:col-span-8 space-y-4">
              {/* Header + QR Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono-num text-slate-400">
                      REF: {selectedOrder.id.toUpperCase()}
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                      {selectedOrder.listName}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Store className="w-3.5 h-3.5 text-emerald-600" />
                        {selectedOrder.shopName || (lang === 'hi' ? 'अभी किसी दुकान ने स्वीकार नहीं किया' : 'Not claimed yet')}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-emerald-700">
                        {getOrderStatusLabel(selectedOrder.status, lang)}
                      </span>
                    </div>
                  </div>
                  {matchedInvoice && (
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(matchedInvoice)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{lang === 'hi' ? 'इनवॉइस PDF' : 'Download Invoice'}</span>
                    </button>
                  )}
                </div>

                {/* Live 12-status compact tracker */}
                {selectedOrder.status !== 'cancelled' && selectedOrder.status !== 'rejected' && (
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 pt-2">
                    {ORDER_STATUS_FLOW.map((st, idx) => {
                      const done = statusIdx >= idx;
                      return (
                        <div key={st} className="space-y-1 text-center">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                          <div className="text-[9px] font-medium text-slate-500 truncate">
                            {getOrderStatusLabel(st, lang)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Encrypted QR / One-Time Sharing Code Box */}
                {(selectedOrder.status === 'shared' || selectedOrder.activeCodeHash) &&
                  !selectedOrder.shopkeeperId && (
                    <div className="bg-[#0B1220] text-white rounded-xl p-5 flex flex-col sm:flex-row items-center gap-5">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="Order sharing QR code"
                          className="w-36 h-36 rounded-lg bg-white p-1.5 shrink-0"
                        />
                      ) : (
                        <div className="w-36 h-36 rounded-lg bg-white/10 border border-white/15 flex flex-col items-center justify-center text-center p-3 shrink-0">
                          <QrCode className="w-8 h-8 text-emerald-400 mb-1.5" />
                          <span className="text-[11px] text-slate-300">
                            {lang === 'hi'
                              ? 'कोड केवल एक बार दिखता है। नया कोड बनाएँ।'
                              : 'Raw code shown once for security. Regenerate to display QR.'}
                          </span>
                        </div>
                      )}

                      <div className="flex-1 space-y-2.5 text-center sm:text-left min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'hi'
                              ? 'एक-बार उपयोग सुरक्षित ऑर्डर कोड'
                              : 'Single-Use Encrypted Sharing Code'}
                          </span>
                        </div>

                        <div className="font-mono text-2xl font-bold tracking-wider break-all">
                          {activeEphemeral?.rawCode || selectedOrder.activeCodePreview || 'REVOKED'}
                        </div>

                        {activeEphemeral && (
                          <div className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                            <Clock className="w-3.5 h-3.5 text-emerald-400" />
                            <span>
                              {remainingMin > 0
                                ? lang === 'hi'
                                  ? `${Math.floor(remainingMin / 60)} घंटे ${remainingMin % 60} मिनट शेष`
                                  : `Expires in ${Math.floor(remainingMin / 60)}h ${remainingMin % 60}m`
                                : lang === 'hi'
                                  ? 'समय समाप्त — नया कोड बनाएँ'
                                  : 'Expired — regenerate a new code'}
                            </span>
                          </div>
                        )}

                        {canWrite && (
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                            {activeEphemeral?.rawCode && (
                              <button
                                type="button"
                                onClick={() => handleCopyCode(activeEphemeral.rawCode)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#0B1220] text-xs font-bold rounded-lg cursor-pointer"
                              >
                                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedCode ? (lang === 'hi' ? 'कॉपी हुआ' : 'Copied') : (lang === 'hi' ? 'कोड कॉपी करें' : 'Copy Code')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyAction === 'regen'}
                              onClick={() => handleRegenerateCode(selectedOrder)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'regen' ? 'animate-spin' : ''}`} />
                              <span>{lang === 'hi' ? 'नया कोड बनाएँ' : 'Regenerate'}</span>
                            </button>
                            {selectedOrder.activeCodeHash && (
                              <button
                                type="button"
                                disabled={busyAction === 'revoke'}
                                onClick={() => handleRevokeCode(selectedOrder)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{lang === 'hi' ? 'रद्द करें' : 'Revoke'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
              </div>

              {/* Itemized Quotation Review */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {lang === 'hi' ? 'आइटम विवरण व कोटेशन' : 'Order Items & Quotation'}
                  </h4>
                  <span className="text-xs font-mono-num text-slate-500">
                    {orderItems.length} {lang === 'hi' ? 'आइटम' : 'items'}
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {orderItems.map((it) => (
                    <div key={it.id} className="px-5 py-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{it.name}</div>
                          <div className="text-xs text-slate-500 font-mono-num">
                            {lang === 'hi' ? 'माँगी गई:' : 'Requested:'} {it.requestedQty} {getUnitLabel(it.unit, lang)}
                            {it.availability !== 'pending' && (
                              <span>
                                {' '}
                                · {lang === 'hi' ? 'उपलब्ध:' : 'Available:'} {it.availableQty}{' '}
                                {getUnitLabel(it.unit, lang)} ·{' '}
                                <strong className="uppercase">{it.availability}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono-num text-sm font-bold text-slate-900">
                          {it.unitPrice > 0
                            ? formatCurrency(
                                it.alternativeAccepted && it.alternativePrice > 0
                                  ? (it.availableQty || it.requestedQty) * it.alternativePrice
                                  : it.totalPrice,
                                currency,
                                lang
                              )
                            : '—'}
                        </div>
                      </div>

                      {it.alternativeName && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-amber-900">
                            <strong>{lang === 'hi' ? 'वैकल्पिक सुझाव:' : 'Suggested alternative:'}</strong>{' '}
                            {it.alternativeName}{' '}
                            {it.alternativePrice > 0 &&
                              `(${formatCurrency(it.alternativePrice, currency, lang)}/${getUnitLabel(it.unit, lang)})`}
                          </span>
                          {canWrite && selectedOrder.status === 'awaiting_customer_approval' && (
                            <button
                              type="button"
                              onClick={() =>
                                toggleAlternativeAcceptance({
                                  order: selectedOrder,
                                  item: it,
                                  accept: !it.alternativeAccepted,
                                  allItems: orderItems,
                                })
                              }
                              className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                it.alternativeAccepted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white border border-amber-400 text-amber-900'
                              }`}
                            >
                              {it.alternativeAccepted
                                ? lang === 'hi'
                                  ? 'स्वीकार किया'
                                  : 'Accepted'
                                : lang === 'hi'
                                  ? 'विकल्प चुनें'
                                  : 'Accept Alternative'}
                            </button>
                          )}
                        </div>
                      )}
                      {it.note && <div className="text-xs text-slate-500">Note: {it.note}</div>}
                    </div>
                  ))}
                </div>

                {/* Totals + Approval / Payment Actions */}
                {selectedOrder.grandTotal > 0 && (
                  <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 space-y-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>{lang === 'hi' ? 'उप-योग' : 'Subtotal'}</span>
                        <span className="font-mono-num">
                          {formatCurrency(selectedOrder.subtotal, currency, lang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>{lang === 'hi' ? 'डिलीवरी / अतिरिक्त शुल्क' : 'Delivery / Extra Charges'}</span>
                        <span className="font-mono-num">
                          {formatCurrency(selectedOrder.extraCharges, currency, lang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
                        <span>{lang === 'hi' ? 'कुल देय राशि' : 'Grand Total'}</span>
                        <span className="font-mono-num text-emerald-700">
                          {formatCurrency(selectedOrder.grandTotal, currency, lang)}
                        </span>
                      </div>
                    </div>

                    {canWrite && selectedOrder.status === 'awaiting_customer_approval' && (
                      <div className="pt-2 space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPaymentChoice('cod')}
                            className={`p-3 rounded-lg border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                              paymentChoice === 'cod'
                                ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                                : 'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            <Truck className="w-4 h-4 text-emerald-600" />
                            <span>{lang === 'hi' ? 'कैश ऑन डिलीवरी (COD)' : 'Cash on Delivery'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentChoice('razorpay')}
                            className={`p-3 rounded-lg border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                              paymentChoice === 'razorpay'
                                ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                                : 'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            <CreditCard className="w-4 h-4 text-emerald-600" />
                            <span>{lang === 'hi' ? 'Razorpay ऑनलाइन' : 'Razorpay Online'}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyAction === 'approve'}
                            onClick={() => handleApproveQuotation(selectedOrder)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {lang === 'hi' ? 'कोटेशन स्वीकृत करें' : 'Approve Quotation'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === 'rejected'}
                            onClick={() => handleRejectOrCancel(selectedOrder, 'rejected')}
                            className="px-4 py-2.5 bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            {lang === 'hi' ? 'अस्वीकार करें' : 'Reject'}
                          </button>
                        </div>
                      </div>
                    )}

                    {canWrite &&
                      selectedOrder.status === 'approved' &&
                      selectedOrder.paymentMethod === 'razorpay' &&
                      selectedOrder.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          disabled={busyAction === 'pay'}
                          onClick={() => handleStartRazorpayPayment(selectedOrder)}
                          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-bold rounded-lg cursor-pointer"
                        >
                          <CreditCard className="w-4 h-4 text-emerald-400" />
                          <span>
                            {busyAction === 'pay'
                              ? lang === 'hi'
                                ? 'लोड हो रहा है...'
                                : 'Starting Payment...'
                              : `${lang === 'hi' ? 'Razorpay से भुगतान करें' : 'Pay with Razorpay'} · ${formatCurrency(selectedOrder.grandTotal, currency, lang)}`}
                          </span>
                        </button>
                      )}

                    {selectedOrder.paymentStatus === 'paid' && (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>
                          {lang === 'hi'
                            ? `भुगतान पूर्ण (${selectedOrder.paymentMethod.toUpperCase()}) · पारिवारिक खर्च खाते में स्वतः दर्ज`
                            : `Payment verified (${selectedOrder.paymentMethod.toUpperCase()}) · Expense automatically logged to family ledger`}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {canWrite &&
                  (selectedOrder.status === 'shared' || selectedOrder.status === 'accepted') && (
                    <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                      <button
                        type="button"
                        disabled={busyAction === 'cancelled'}
                        onClick={() => handleRejectOrCancel(selectedOrder, 'cancelled')}
                        className="px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                      >
                        {lang === 'hi' ? 'ऑर्डर रद्द करें' : 'Cancel Order'}
                      </button>
                    </div>
                  )}
              </div>

              {/* Order Activity Timeline */}
              {history.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {lang === 'hi' ? 'ऑर्डर इतिहास' : 'Order Activity History'}
                  </h4>
                  <div className="space-y-2.5">
                    {history.map((ev) => (
                      <div key={ev.id} className="flex items-start gap-3 text-xs">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{ev.detail}</div>
                          <div className="text-slate-500 mt-0.5">
                            {ev.actorName}{' '}
                            {ev.createdAt &&
                              `· ${ev.createdAt.toDate().toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN')}`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Transparent Server-Signed Sandbox Verification Modal (when Razorpay keys unset) */}
      {sandboxModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {lang === 'hi'
                    ? 'सैंडबॉक्स भुगतान सत्यापन'
                    : 'Razorpay Sandbox Verification'}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {lang === 'hi'
                    ? 'सर्वर पर Razorpay API कुंजियाँ सेट नहीं हैं, इसलिए यह टेस्ट भुगतान सर्वर HMAC हस्ताक्षर से सत्यापित होगा (कोई वास्तविक राशि नहीं कटेगी)।'
                    : 'Live/test Razorpay API keys are not set in server secrets yet. This simulates payment verification using server-side HMAC-SHA256 signing — no real charge occurs.'}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1 font-mono-num">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Ref:</span>
                <span className="font-semibold text-slate-900">{sandboxModal.razorpayOrderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount:</span>
                <span className="font-bold text-emerald-700">
                  {formatCurrency(sandboxModal.order.grandTotal, currency, lang)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSandboxModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyAction === 'sandbox_verify'}
                onClick={handleConfirmSandboxVerification}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'sandbox_verify'
                  ? lang === 'hi'
                    ? 'सत्यापित हो रहा है...'
                    : 'Verifying...'
                  : lang === 'hi'
                    ? 'टेस्ट भुगतान सत्यापित करें'
                    : 'Verify Sandbox Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
