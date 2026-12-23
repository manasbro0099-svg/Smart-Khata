import React, { useEffect, useMemo, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import jsQR from 'jsqr';
import {
  Bell,
  Camera,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  Shield,
  ShoppingBag,
  Store,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { NotificationsPanel } from '@/src/components/NotificationsPanel';
import { PWAInstallButton } from '@/src/components/PWAControls';
import { getOrderStatusLabel, getUnitLabel, translations } from '@/src/i18n/translations';
import { auth, db } from '@/src/lib/firebase';
import { formatCurrency } from '@/src/lib/formatters';
import { downloadInvoicePdf } from '@/src/lib/invoicePdf';
import {
  advanceOrderStatus,
  finalizeVerifiedPaymentAndExpense,
  redeemOrderCodeAsShopkeeper,
  submitQuotation,
  updateShopProfile,
} from '@/src/lib/khataService';
import {
  ADMIN_EMAIL,
  type AppNotification,
  type Invoice,
  type ItemAvailability,
  type Language,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Shop,
  type ShopkeeperTab,
  type UserProfile,
} from '@/src/types/khata';

interface ShopkeeperDashboardProps {
  user: User;
  profile: UserProfile;
  shopId: string;
  lang: Language;
  onChangeLang: (next: Language) => void;
  onSwitchWorkspace?: (target: 'family' | 'admin') => void;
}

interface QuoteDraftItem {
  id: string;
  name: string;
  requestedQty: number;
  unit: OrderItem['unit'];
  availableQty: number;
  unitPrice: number;
  availability: ItemAvailability;
  alternativeName: string;
  alternativePrice: number;
  note: string;
}

export const ShopkeeperDashboard: React.FC<ShopkeeperDashboardProps> = ({
  user,
  profile,
  shopId,
  lang,
  onChangeLang,
  onSwitchWorkspace,
}) => {
  const t = translations[lang];
  const [activeTab, setActiveTab] = useState<ShopkeeperTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [shop, setShop] = useState<Shop | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  // Receive order state
  const [codeInput, setCodeInput] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [redeemSuccess, setRedeemSuccess] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  // Orders & Quotation state
  const [orderFilter, setOrderFilter] = useState<'all' | 'incoming' | 'active' | 'previous'>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [quoteDraft, setQuoteDraft] = useState<QuoteDraftItem[]>([]);
  const [extraCharges, setExtraCharges] = useState('0');
  const [shopNotes, setShopNotes] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  // Profile editor state
  const [pName, setPName] = useState('');
  const [pOwner, setPOwner] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pAddress, setPAddress] = useState('');
  const [pCity, setPCity] = useState('');
  const [pCategory, setPCategory] = useState('');
  const [pActive, setPActive] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  const isAdmin =
    (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
    profile.accountType === 'admin';

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(doc(db, 'shops', shopId), (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Shop;
          setShop(data);
          setPName(data.name);
          setPOwner(data.ownerName);
          setPPhone(data.phone);
          setPAddress(data.address);
          setPCity(data.city);
          setPCategory(data.category);
          setPActive(data.isActive);
        }
        setLoading(false);
      })
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'orders'),
          where('shopkeeperId', '==', user.uid),
          orderBy('updatedAt', 'desc')
        ),
        (snap) => {
          setOrders(snap.docs.map((d) => d.data() as Order));
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'invoices'),
          where('shopkeeperId', '==', user.uid),
          orderBy('createdAt', 'desc')
        ),
        (snap) => {
          setInvoices(snap.docs.map((d) => d.data() as Invoice));
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'notifications'),
          where('recipientUid', '==', user.uid),
          orderBy('createdAt', 'desc')
        ),
        (snap) => {
          setNotifications(snap.docs.map((d) => d.data() as AppNotification));
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [shopId, user.uid]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;

  useEffect(() => {
    if (!selectedOrder) {
      setOrderItems([]);
      setQuoteDraft([]);
      return;
    }
    setExtraCharges(String(selectedOrder.extraCharges || 0));
    setShopNotes(selectedOrder.notes || '');
    const unsub = onSnapshot(collection(db, 'orders', selectedOrder.id, 'items'), (snap) => {
      const list = snap.docs.map((d) => d.data() as OrderItem);
      setOrderItems(list);
      setQuoteDraft(
        list.map((it) => ({
          id: it.id,
          name: it.name,
          requestedQty: it.requestedQty,
          unit: it.unit,
          availableQty: it.availability === 'pending' ? it.requestedQty : it.availableQty,
          unitPrice: it.unitPrice,
          availability: it.availability === 'pending' ? 'available' : it.availability,
          alternativeName: it.alternativeName,
          alternativePrice: it.alternativePrice,
          note: it.note,
        }))
      );
    });
    return () => unsub();
  }, [selectedOrder?.id]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'incoming') {
        return o.status === 'accepted' || o.status === 'quotation_ready';
      }
      if (orderFilter === 'active') {
        return (
          o.status === 'awaiting_customer_approval' ||
          o.status === 'approved' ||
          o.status === 'preparing' ||
          o.status === 'ready' ||
          o.status === 'out_for_delivery'
        );
      }
      if (orderFilter === 'previous') {
        return o.status === 'delivered' || o.status === 'rejected' || o.status === 'cancelled';
      }
      return true;
    });
  }, [orders, orderFilter]);

  const stats = useMemo(() => {
    const incoming = orders.filter((o) => o.status === 'accepted').length;
    const active = orders.filter((o) =>
      ['awaiting_customer_approval', 'approved', 'preparing', 'ready', 'out_for_delivery'].includes(
        o.status
      )
    ).length;
    const delivered = orders.filter((o) => o.status === 'delivered').length;
    const revenue = invoices
      .filter((i) => i.paymentStatus === 'paid')
      .reduce((acc, i) => acc + i.grandTotal, 0);
    return { incoming, active, delivered, revenue };
  }, [orders, invoices]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleRedeemCode = async (raw: string) => {
    if (!shop || !raw.trim()) return;
    setRedeemError('');
    setRedeemSuccess('');
    setRedeemBusy(true);
    try {
      const res = await redeemOrderCodeAsShopkeeper({
        rawCode: raw.trim(),
        shop,
        shopkeeperUid: user.uid,
        shopkeeperName: shop.name || profile.displayName,
      });
      if (!res.ok || !res.orderId) {
        setRedeemError(res.reason || 'Could not redeem order code.');
        return;
      }
      stopCamera();
      setCodeInput('');
      setRedeemSuccess(
        lang === 'hi'
          ? 'ऑर्डर सफलतापूर्वक स्वीकार किया गया! अब कोटेशन भेजें।'
          : 'Order claimed! Opening quotation builder.'
      );
      setSelectedOrderId(res.orderId);
      setActiveTab('orders');
    } finally {
      setRedeemBusy(false);
    }
  };

  const handleStartCamera = async () => {
    setRedeemError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          const tick = () => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height);
                if (decoded?.data) {
                  setCodeInput(decoded.data.trim().toUpperCase());
                  stopCamera();
                  void handleRedeemCode(decoded.data);
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }, 150);
    } catch {
      setRedeemError(
        lang === 'hi'
          ? 'कैमरा उपलब्ध नहीं है। कृपया QR इमेज अपलोड करें या कोड टाइप करें।'
          : 'Camera permission denied or unavailable. Upload a QR image or type the code manually.'
      );
    }
  };

  const handleScanImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRedeemError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, img.width, img.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          setCodeInput(decoded.data.trim().toUpperCase());
          void handleRedeemCode(decoded.data);
        } else {
          setRedeemError(
            lang === 'hi'
              ? 'इस इमेज में कोई मान्य QR कोड नहीं मिला।'
              : 'No valid QR code found in the selected image.'
          );
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const quoteSubtotal = useMemo(() => {
    return quoteDraft.reduce((acc, row) => {
      if (row.availability === 'unavailable') return acc;
      return acc + (Number(row.availableQty) || 0) * (Number(row.unitPrice) || 0);
    }, 0);
  }, [quoteDraft]);

  const quoteTotal = quoteSubtotal + (Number(extraCharges) || 0);

  const handleSendQuotation = async () => {
    if (!selectedOrder || !shop) return;
    setActionErr('');
    setActionMsg('');
    setBusyAction('quote');
    try {
      await submitQuotation({
        order: selectedOrder,
        items: quoteDraft.map((d) => ({
          id: d.id,
          availableQty: d.availableQty,
          unitPrice: d.unitPrice,
          availability: d.availability,
          alternativeName: d.alternativeName,
          alternativePrice: d.alternativePrice,
          note: d.note,
        })),
        extraCharges: Number(extraCharges) || 0,
        shopNotes,
        actorUid: user.uid,
        actorName: shop.name,
      });
      setActionMsg(
        lang === 'hi'
          ? 'कोटेशन परिवार को भेज दिया गया।'
          : 'Quotation sent to the family for approval.'
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not send quotation.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAdvanceStatus = async (order: Order, nextStatus: OrderStatus) => {
    if (!shop) return;
    setActionErr('');
    setActionMsg('');
    setBusyAction(nextStatus);
    try {
      await advanceOrderStatus({
        order,
        nextStatus,
        actorUid: user.uid,
        actorName: shop.name,
      });
      setActionMsg(
        lang === 'hi'
          ? `स्थिति अपडेट की गई: ${getOrderStatusLabel(nextStatus, lang)}`
          : `Order updated to ${getOrderStatusLabel(nextStatus, lang)}.`
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmCodPaid = async (order: Order) => {
    if (!shop) return;
    setActionErr('');
    setActionMsg('');
    setBusyAction('cod_paid');
    try {
      await finalizeVerifiedPaymentAndExpense({
        order,
        shop,
        method: 'cod',
        mode: 'cod',
        verificationRef: `COD-${order.id.slice(-6).toUpperCase()}-${Date.now().toString().slice(-4)}`,
        actorUid: user.uid,
        actorName: shop.name,
      });
      setActionMsg(
        lang === 'hi'
          ? 'COD भुगतान दर्ज! इनवॉइस तैयार और परिवार का खर्च स्वतः सिंक हो गया।'
          : 'COD payment confirmed! Invoice generated and synced to family ledger.'
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not confirm COD payment.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveShopProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      await updateShopProfile({
        shopId: shop.id,
        name: pName,
        ownerName: pOwner,
        phone: pPhone,
        address: pAddress,
        city: pCity,
        category: pCategory,
        isActive: pActive,
      });
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 3000);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDownloadInvoice = (inv: Invoice) => {
    const unsub = onSnapshot(collection(db, 'orders', inv.orderId, 'items'), (snap) => {
      unsub();
      downloadInvoicePdf(
        inv,
        snap.docs.map((d) => d.data() as OrderItem)
      );
    });
  };

  const navItems: { id: ShopkeeperTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: t.shopOverview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'receive', label: t.shopReceive, icon: <QrCode className="w-4 h-4" /> },
    { id: 'orders', label: t.shopOrders, icon: <ShoppingBag className="w-4 h-4" />, badge: stats.incoming || undefined },
    { id: 'invoices', label: t.shopInvoices, icon: <FileText className="w-4 h-4" /> },
    { id: 'notifications', label: t.navNotifications, icon: <Bell className="w-4 h-4" />, badge: unreadCount || undefined },
    { id: 'profile', label: t.shopProfile, icon: <Store className="w-4 h-4" /> },
  ];

  if (loading || !shop) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">{t.loadingKhata}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Deep Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1220] text-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-[#0B1220] flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-bold text-white truncate">
                  {t.brand}
                </div>
                <div className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wider">
                  {t.roleShopkeeper}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-4 py-3.5 border-b border-white/10">
            <div className="text-xs font-bold text-white truncate">{shop.name}</div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">{shop.city || shop.category}</div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={active ? 'text-emerald-400' : 'text-slate-400'}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500 text-[#0B1220] rounded-full">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          {onSwitchWorkspace && (
            <div className="space-y-1.5 pb-2 border-b border-white/10">
              <button
                type="button"
                onClick={() => onSwitchWorkspace('family')}
                className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                <span>{lang === 'hi' ? 'परिवार डैशबोर्ड' : 'Family Portal'}</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onSwitchWorkspace('admin')}
                  className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  <span>{lang === 'hi' ? 'एडमिन कंसोल' : 'Admin Console'}</span>
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-bold text-slate-900 truncate">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t.switchLang}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('receive')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.shopReceive}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {lang === 'hi' ? 'नए प्राप्त ऑर्डर' : 'Pending Quotations'}
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-[#0B1220] mt-2">
                    {stats.incoming}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {lang === 'hi' ? 'सक्रिय ऑर्डर' : 'Active Fulfillment'}
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-amber-600 mt-2">
                    {stats.active}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {lang === 'hi' ? 'पूर्ण डिलीवरी' : 'Delivered Orders'}
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-2">
                    {stats.delivered}
                  </div>
                </div>
                <div className="bg-[#0B1220] text-white rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-300">
                    {lang === 'hi' ? 'कुल सत्यापित आय' : 'Verified Revenue'}
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-2">
                    {formatCurrency(stats.revenue, 'INR', lang)}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    {lang === 'hi' ? 'ग्राहक ऑर्डर तुरंत स्वीकार करें' : 'Ready to accept a customer order?'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'hi'
                      ? 'परिवार का QR कोड स्कैन करें या अद्वितीय ऑर्डर कोड दर्ज करें।'
                      : 'Scan a family QR code with your camera, upload a QR image, or enter their temporary code.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('receive')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{t.shopReceive}</span>
                </button>
              </div>
            </div>
          )}

          {/* Receive Customer Order (Code + Camera/Image QR Scanner) */}
          {activeTab === 'receive' && (
            <div className="max-w-2xl space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {lang === 'hi' ? 'ग्राहक ऑर्डर प्राप्त करें' : 'Receive Customer Order'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'hi'
                    ? 'सुरक्षित एक-बार उपयोग ऑर्डर कोड दर्ज करें या QR स्कैन करें।'
                    : 'Enter a customer sharing code or scan their encrypted QR code to claim the order atomically.'}
                </p>
              </div>

              {redeemError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3.5 text-xs font-medium">
                  {redeemError}
                </div>
              )}
              {redeemSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3.5 text-xs font-medium">
                  {redeemSuccess}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRedeemCode(codeInput);
                  }}
                  className="space-y-3"
                >
                  <label htmlFor="order-code-input" className="block text-xs font-bold text-slate-700">
                    {lang === 'hi' ? 'ऑर्डर शेयरिंग कोड' : 'Order Sharing Code'}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="order-code-input"
                      type="text"
                      required
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="SK-XXXX-XXXX-XXXX"
                      className="flex-1 px-4 py-2.5 font-mono text-sm font-bold tracking-wider uppercase bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={redeemBusy}
                      className="px-5 py-2.5 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {redeemBusy
                        ? lang === 'hi'
                          ? 'जाँच हो रही है...'
                          : 'Claiming...'
                        : lang === 'hi'
                          ? 'ऑर्डर प्राप्त करें'
                          : 'Claim Order'}
                    </button>
                  </div>
                </form>

                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <div className="flex flex-wrap gap-2.5">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={handleStartCamera}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'कैमरे से QR स्कैन करें' : 'Scan QR with Camera'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'कैमरा बंद करें' : 'Stop Camera'}</span>
                      </button>
                    )}

                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer">
                      <Upload className="w-4 h-4 text-emerald-600" />
                      <span>{lang === 'hi' ? 'QR इमेज अपलोड करें' : 'Upload QR Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleScanImageUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {cameraActive && (
                    <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-700 aspect-video max-w-md">
                      <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                      <canvas ref={canvasRef} className="hidden" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Orders & Itemized Quotation Builder */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                  {(
                    [
                      { id: 'all', en: 'All', hi: 'सभी' },
                      { id: 'incoming', en: 'Incoming', hi: 'नए' },
                      { id: 'active', en: 'Active', hi: 'सक्रिय' },
                      { id: 'previous', en: 'Previous', hi: 'पिछले' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrderFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                        orderFilter === f.id
                          ? 'bg-[#0B1220] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lang === 'hi' ? f.hi : f.en}
                    </button>
                  ))}
                </div>
              </div>

              {actionErr && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-3 text-xs font-medium">
                  {actionErr}
                </div>
              )}
              {actionMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-4 py-3 text-xs font-medium">
                  {actionMsg}
                </div>
              )}

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
                  <Package className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">
                    {lang === 'hi' ? 'कोई ऑर्डर नहीं मिला' : 'No orders in this filter'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <aside className="lg:col-span-4 space-y-2.5">
                    {filteredOrders.map((ord) => {
                      const selected = selectedOrder?.id === ord.id;
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => setSelectedOrderId(ord.id)}
                          className={`w-full text-left p-4 rounded-xl border cursor-pointer ${
                            selected
                              ? 'bg-[#0B1220] text-white border-[#0B1220]'
                              : 'bg-white text-slate-900 border-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold truncate">{ord.familyName}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded whitespace-nowrap ${
                                selected
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {getOrderStatusLabel(ord.status, lang)}
                            </span>
                          </div>
                          <div
                            className={`text-xs mt-1 flex items-center justify-between ${
                              selected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            <span className="truncate">{ord.listName}</span>
                            <span className="font-mono-num font-semibold">
                              {ord.grandTotal > 0
                                ? formatCurrency(ord.grandTotal, 'INR', lang)
                                : `${ord.itemCount} items`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </aside>

                  {selectedOrder && (
                    <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono-num text-slate-400">
                            {selectedOrder.id.toUpperCase()}
                          </div>
                          <h3 className="font-display text-lg font-bold text-slate-900">
                            {selectedOrder.familyName} — {selectedOrder.listName}
                          </h3>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {getOrderStatusLabel(selectedOrder.status, lang)}
                            {selectedOrder.paymentMethod !== 'unset' &&
                              ` · ${selectedOrder.paymentMethod.toUpperCase()} (${selectedOrder.paymentStatus})`}
                          </div>
                        </div>

                        {/* Status Progression Buttons (only after customer approves!) */}
                        <div className="flex flex-wrap gap-2">
                          {selectedOrder.status === 'approved' && (
                            <button
                              type="button"
                              disabled={busyAction === 'preparing'}
                              onClick={() => handleAdvanceStatus(selectedOrder, 'preparing')}
                              className="px-3.5 py-2 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              {lang === 'hi' ? 'तैयारी शुरू करें' : 'Start Preparing'}
                            </button>
                          )}
                          {selectedOrder.status === 'preparing' && (
                            <button
                              type="button"
                              disabled={busyAction === 'ready'}
                              onClick={() => handleAdvanceStatus(selectedOrder, 'ready')}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              {lang === 'hi' ? 'तैयार चिह्नित करें' : 'Mark Ready'}
                            </button>
                          )}
                          {selectedOrder.status === 'ready' && (
                            <button
                              type="button"
                              disabled={busyAction === 'out_for_delivery'}
                              onClick={() => handleAdvanceStatus(selectedOrder, 'out_for_delivery')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>{lang === 'hi' ? 'डिलीवरी पर भेजें' : 'Out for Delivery'}</span>
                            </button>
                          )}
                          {selectedOrder.status === 'out_for_delivery' && (
                            <button
                              type="button"
                              disabled={busyAction === 'delivered'}
                              onClick={() => handleAdvanceStatus(selectedOrder, 'delivered')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{lang === 'hi' ? 'डिलीवर पूर्ण' : 'Mark Delivered'}</span>
                            </button>
                          )}
                          {selectedOrder.paymentMethod === 'cod' &&
                            selectedOrder.paymentStatus !== 'paid' &&
                            ['approved', 'preparing', 'ready', 'out_for_delivery', 'delivered'].includes(
                              selectedOrder.status
                            ) && (
                              <button
                                type="button"
                                disabled={busyAction === 'cod_paid'}
                                onClick={() => handleConfirmCodPaid(selectedOrder)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{lang === 'hi' ? 'COD नकद प्राप्त' : 'Confirm COD Collected'}</span>
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Quotation Editor when accepted / quotation_ready */}
                      {['accepted', 'quotation_ready', 'awaiting_customer_approval'].includes(
                        selectedOrder.status
                      ) ? (
                        <div className="p-5 space-y-4">
                          <div className="space-y-3">
                            {quoteDraft.map((row, idx) => (
                              <div
                                key={row.id}
                                className="p-3.5 border border-slate-200 rounded-xl bg-slate-50/50 space-y-2.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="text-sm font-bold text-slate-900">{row.name}</div>
                                    <div className="text-xs text-slate-500 font-mono-num">
                                      Requested: {row.requestedQty} {getUnitLabel(row.unit, lang)}
                                    </div>
                                  </div>
                                  <select
                                    value={row.availability}
                                    onChange={(e) => {
                                      const next = [...quoteDraft];
                                      next[idx] = {
                                        ...row,
                                        availability: e.target.value as ItemAvailability,
                                        availableQty:
                                          e.target.value === 'unavailable' ? 0 : row.availableQty || row.requestedQty,
                                      };
                                      setQuoteDraft(next);
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                                  >
                                    <option value="available">Available</option>
                                    <option value="partial">Partial Stock</option>
                                    <option value="unavailable">Unavailable</option>
                                  </select>
                                </div>

                                <div className="grid sm:grid-cols-4 gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.1"
                                    disabled={row.availability === 'unavailable'}
                                    value={row.availableQty}
                                    onChange={(e) => {
                                      const next = [...quoteDraft];
                                      next[idx] = { ...row, availableQty: Number(e.target.value) };
                                      setQuoteDraft(next);
                                    }}
                                    placeholder="Qty"
                                    className="px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    disabled={row.availability === 'unavailable'}
                                    value={row.unitPrice}
                                    onChange={(e) => {
                                      const next = [...quoteDraft];
                                      next[idx] = { ...row, unitPrice: Number(e.target.value) };
                                      setQuoteDraft(next);
                                    }}
                                    placeholder={`Price/${row.unit}`}
                                    className="px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={row.alternativeName}
                                    onChange={(e) => {
                                      const next = [...quoteDraft];
                                      next[idx] = { ...row, alternativeName: e.target.value };
                                      setQuoteDraft(next);
                                    }}
                                    placeholder="Alternative product"
                                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    value={row.alternativePrice || ''}
                                    onChange={(e) => {
                                      const next = [...quoteDraft];
                                      next[idx] = { ...row, alternativePrice: Number(e.target.value) };
                                      setQuoteDraft(next);
                                    }}
                                    placeholder="Alt price (INR)"
                                    className="px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-slate-700">
                                {lang === 'hi' ? 'डिलीवरी / अतिरिक्त शुल्क (INR)' : 'Delivery / Extra Charges (INR)'}
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={extraCharges}
                                onChange={(e) => setExtraCharges(e.target.value)}
                                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-slate-700">
                                {lang === 'hi' ? 'दुकानदार टिप्पणी' : 'Shopkeeper Note'}
                              </label>
                              <input
                                type="text"
                                value={shopNotes}
                                onChange={(e) => setShopNotes(e.target.value)}
                                placeholder="e.g., Fresh stock, ready in 45 mins"
                                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          <div className="bg-[#0B1220] text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-xs text-slate-300">
                                {lang === 'hi' ? 'कुल कोटेशन राशि' : 'Total Quotation'}
                              </div>
                              <div className="font-mono-num text-xl font-bold text-emerald-400">
                                {formatCurrency(quoteTotal, 'INR', lang)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction === 'quote'}
                              onClick={handleSendQuotation}
                              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#0B1220] text-xs font-bold rounded-lg disabled:opacity-60 cursor-pointer"
                            >
                              {busyAction === 'quote'
                                ? lang === 'hi'
                                  ? 'भेजा जा रहा है...'
                                  : 'Sending...'
                                : lang === 'hi'
                                  ? 'कोटेशन परिवार को भेजें'
                                  : 'Send Quotation to Family'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {orderItems.map((it) => (
                            <div key={it.id} className="px-5 py-3 flex items-center justify-between text-sm">
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {it.alternativeAccepted && it.alternativeName
                                    ? `${it.alternativeName} (alt)`
                                    : it.name}
                                </div>
                                <div className="text-xs text-slate-500 font-mono-num">
                                  {it.availableQty} {getUnitLabel(it.unit, lang)} · {it.availability}
                                </div>
                              </div>
                              <div className="font-mono-num font-bold text-slate-900">
                                {formatCurrency(it.totalPrice, 'INR', lang)}
                              </div>
                            </div>
                          ))}
                          <div className="px-5 py-3.5 bg-slate-50 flex justify-between font-bold text-slate-900">
                            <span>{lang === 'hi' ? 'कुल राशि' : 'Grand Total'}</span>
                            <span className="font-mono-num text-emerald-700">
                              {formatCurrency(selectedOrder.grandTotal, 'INR', lang)}
                            </span>
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Invoices */}
          {activeTab === 'invoices' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {invoices.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-500">
                  {lang === 'hi' ? 'अभी कोई इनवॉइस नहीं है।' : 'No invoices issued yet.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Invoice #</th>
                        <th className="py-3 px-4">Family</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-3 px-4 font-mono-num font-bold">{inv.invoiceNumber}</td>
                          <td className="py-3 px-4">{inv.familyName}</td>
                          <td className="py-3 px-4 text-xs uppercase font-semibold text-emerald-700">
                            {inv.paymentMethod} · {inv.paymentStatus}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold">
                            {formatCurrency(inv.grandTotal, 'INR', lang)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownloadInvoice(inv)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1220] text-white text-xs font-semibold rounded-lg cursor-pointer"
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
          )}

          {/* Notifications */}
          {activeTab === 'notifications' && (
            <NotificationsPanel
              notifications={notifications}
              lang={lang}
              onOpenOrder={(orderId) => {
                setSelectedOrderId(orderId);
                setActiveTab('orders');
              }}
            />
          )}

          {/* Shop Profile Editor */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveShopProfile}
              className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">{t.shopProfile}</h2>
              {profileSaved && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs font-medium">
                  {lang === 'hi' ? 'दुकान प्रोफ़ाइल अपडेट हो गई।' : 'Shop profile updated.'}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Shop Name</label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Owner Name</label>
                  <input
                    type="text"
                    required
                    value={pOwner}
                    onChange={(e) => setPOwner(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Phone</label>
                  <input
                    type="tel"
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">City</label>
                  <input
                    type="text"
                    value={pCity}
                    onChange={(e) => setPCity(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Address</label>
                  <input
                    type="text"
                    value={pAddress}
                    onChange={(e) => setPAddress(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Category</label>
                  <input
                    type="text"
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pActive}
                    onChange={(e) => setPActive(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>{lang === 'hi' ? 'ऑर्डर स्वीकार करने के लिए सक्रिय' : 'Active & accepting orders'}</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? t.savingBtn : t.saveBtn}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
