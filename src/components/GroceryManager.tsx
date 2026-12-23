import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Copy,
  Heart,
  Image as ImageIcon,
  Keyboard,
  Lock,
  Mic,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBasket,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import { GroceryScannerWizard } from '@/src/components/GroceryScannerWizard';
import { getUnitLabel } from '@/src/i18n/translations';
import {
  addGroceryItem,
  createGroceryList,
  createSharedOrderFromList,
  deleteGroceryItem,
  deleteGroceryList,
  deleteGroceryListPhoto,
  duplicateGroceryList,
  getGroceryListPhoto,
  updateGroceryItem,
} from '@/src/lib/khataService';
import {
  GROCERY_CATEGORIES,
  GROCERY_UNITS,
  type CreateGroceryMode,
  type Family,
  type FamilyRole,
  type GroceryItem,
  type GroceryList,
  type GroceryListPhoto,
  type GroceryUnit,
  type Language,
  type Shop,
} from '@/src/types/khata';

interface GroceryManagerProps {
  family: Family;
  lists: GroceryList[];
  items: GroceryItem[];
  shops: Shop[];
  userUid: string;
  userName: string;
  role: FamilyRole;
  lang: Language;
  onOrderShared: (payload: { orderId: string; rawCode: string; expiresAtMs: number }) => void;
}

export const GroceryManager: React.FC<GroceryManagerProps> = ({
  family,
  lists,
  items,
  shops,
  userUid,
  userName,
  role,
  lang,
  onOrderShared,
}) => {
  const canWrite = role === 'owner' || role === 'member';
  const [selectedListId, setSelectedListId] = useState<string>(lists[0]?.id || '');
  const [newListName, setNewListName] = useState('');
  const [newListShopId, setNewListShopId] = useState(family.preferredShopId || '');
  const [loadSample, setLoadSample] = useState(true);
  const [creatingList, setCreatingList] = useState(false);

  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState<GroceryUnit>('kg');
  const [itemCategory, setItemCategory] = useState<string>(GROCERY_CATEGORIES[0]);
  const [itemNote, setItemNote] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'fav' | 'frequent'>('all');
  const [shareNotes, setShareNotes] = useState('');
  const [expiryHours, setExpiryHours] = useState(24);
  const [sharing, setSharing] = useState(false);
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [createMode, setCreateMode] = useState<CreateGroceryMode>('manual');
  const [showScanner, setShowScanner] = useState(false);
  const [activePhoto, setActivePhoto] = useState<GroceryListPhoto | null>(null);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  const activeList = useMemo(() => {
    if (lists.length === 0) return null;
    return lists.find((l) => l.id === selectedListId) || lists[0];
  }, [lists, selectedListId]);

  useEffect(() => {
    let cancelled = false;
    if (!activeList?.id) {
      setActivePhoto(null);
      return;
    }
    void getGroceryListPhoto(activeList.id).then((photo) => {
      if (!cancelled) setActivePhoto(photo);
    });
    return () => {
      cancelled = true;
    };
  }, [activeList?.id]);

  const handleDeletePrivatePhoto = async () => {
    if (!activeList?.id) return;
    setDeletingPhoto(true);
    setErrorMsg('');
    try {
      await deleteGroceryListPhoto(activeList.id);
      setActivePhoto(null);
      setShowPhotoModal(false);
      setInfoMsg(
        lang === 'hi'
          ? 'निजी फोटो सफलतापूर्वक हटा दी गई।'
          : 'Private reference photo deleted permanently.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete photo.');
    } finally {
      setDeletingPhoto(false);
    }
  };

  const listItems = useMemo(() => {
    if (!activeList) return [];
    const q = search.trim().toLowerCase();
    return items
      .filter((it) => it.listId === activeList.id)
      .filter((it) => {
        if (filterMode === 'fav' && !it.isFavourite) return false;
        if (filterMode === 'frequent' && it.purchaseCount < 2) return false;
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q) ||
          it.note.toLowerCase().includes(q)
        );
      });
  }, [items, activeList, search, filterMode]);

  const allActiveListItems = useMemo(
    () => (activeList ? items.filter((it) => it.listId === activeList.id) : []),
    [items, activeList]
  );

  const frequentSuggestions = useMemo(() => {
    const map = new Map<string, GroceryItem>();
    for (const it of items) {
      const key = it.name.toLowerCase();
      const prev = map.get(key);
      if (!prev || it.isFavourite || it.purchaseCount > prev.purchaseCount) {
        map.set(key, it);
      }
    }
    return Array.from(map.values())
      .filter((it) => it.isFavourite || it.purchaseCount >= 1)
      .slice(0, 6);
  }, [items]);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    setErrorMsg('');
    setInfoMsg('');
    setCreatingList(true);
    try {
      const shop = shops.find((s) => s.id === newListShopId);
      const id = await createGroceryList({
        familyId: family.id,
        name: newListName.trim(),
        preferredShopId: shop?.id || '',
        preferredShopName: shop?.name || '',
        createdBy: userUid,
        loadSample,
      });
      setSelectedListId(id);
      setNewListName('');
      setInfoMsg(
        lang === 'hi'
          ? 'नई किराना सूची सफलतापूर्वक बनाई गई।'
          : 'Grocery list created successfully.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create list.');
    } finally {
      setCreatingList(false);
    }
  };

  const handleDuplicateList = async (list: GroceryList) => {
    setErrorMsg('');
    try {
      const sourceItems = items.filter((it) => it.listId === list.id);
      const newId = await duplicateGroceryList({
        sourceList: list,
        sourceItems,
        createdBy: userUid,
      });
      setSelectedListId(newId);
      setInfoMsg(lang === 'hi' ? 'सूची की प्रतिलिपि बनाई गई।' : 'List duplicated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not duplicate list.');
    }
  };

  const handleDeleteList = async (list: GroceryList) => {
    setErrorMsg('');
    try {
      const listIts = items.filter((it) => it.listId === list.id);
      await deleteGroceryList(list.id, listIts);
      setConfirmDeleteListId(null);
      if (selectedListId === list.id) setSelectedListId('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete list.');
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeList || !itemName.trim()) return;
    setErrorMsg('');
    const qty = Number(itemQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg(lang === 'hi' ? 'कृपया सही मात्रा दर्ज करें।' : 'Enter a valid positive quantity.');
      return;
    }
    setAddingItem(true);
    try {
      await addGroceryItem({
        listId: activeList.id,
        familyId: family.id,
        currentCount: allActiveListItems.length,
        name: itemName.trim(),
        category: itemCategory,
        quantity: qty,
        unit: itemUnit,
        note: itemNote,
        createdBy: userUid,
      });
      setItemName('');
      setItemQty('1');
      setItemNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add item.');
    } finally {
      setAddingItem(false);
    }
  };

  const handleQuickAddSuggestion = async (src: GroceryItem) => {
    if (!activeList || !canWrite) return;
    setAddingItem(true);
    try {
      await addGroceryItem({
        listId: activeList.id,
        familyId: family.id,
        currentCount: allActiveListItems.length,
        name: src.name,
        category: src.category,
        quantity: src.quantity,
        unit: src.unit,
        note: src.note,
        createdBy: userUid,
      });
    } finally {
      setAddingItem(false);
    }
  };

  const handleAdjustQty = async (item: GroceryItem, delta: number) => {
    const next = Math.max(0.25, Number((item.quantity + delta).toFixed(2)));
    await updateGroceryItem({
      itemId: item.id,
      quantity: next,
      unit: item.unit,
      isFavourite: item.isFavourite,
      note: item.note,
    });
  };

  const handleToggleFav = async (item: GroceryItem) => {
    await updateGroceryItem({
      itemId: item.id,
      quantity: item.quantity,
      unit: item.unit,
      isFavourite: !item.isFavourite,
      note: item.note,
    });
  };

  const handleShareAsOrder = async () => {
    if (!activeList || allActiveListItems.length === 0) {
      setErrorMsg(
        lang === 'hi'
          ? 'ऑर्डर साझा करने से पहले कम से कम एक आइटम जोड़ें।'
          : 'Add at least one item before generating an order code.'
      );
      return;
    }
    setErrorMsg('');
    setSharing(true);
    try {
      const result = await createSharedOrderFromList({
        family,
        list: activeList,
        items: allActiveListItems,
        createdBy: userUid,
        createdByName: userName,
        notes: shareNotes,
        expiryHours,
      });
      setShareNotes('');
      onOrderShared(result);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not generate secure order sharing code.'
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {lang === 'hi' ? 'डिजिटल किराना सूचियाँ' : 'Digital Grocery Lists'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'मासिक राशन सूची बनाएँ, आइटम जोड़ें और एन्क्रिप्टेड QR कोड से दुकानदार को भेजें।'
              : 'Build household grocery lists and share them with local shopkeepers via encrypted one-time QR codes.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-3 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-4 py-3 text-xs font-medium">
          {infoMsg}
        </div>
      )}

      {/* Three Prominent Create Grocery List Modes (Manual, Scan Paper, Speak) */}
      {canWrite && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                {lang === 'hi' ? 'किराना सूची कैसे बनाना चाहते हैं?' : 'Create Grocery List'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'hi'
                  ? 'आसान तरीका चुनें — लिखें, कागज की फोटो स्कैन करें, या बोलकर सूची बनाएँ।'
                  : 'Choose your easiest way — type manually, scan a handwritten paper list, or speak in Hindi/English.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                setCreateMode('manual');
                setShowScanner(false);
                document.getElementById('manual-grocery-list-input')?.focus();
              }}
              className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3.5 cursor-pointer ${
                !showScanner && createMode === 'manual'
                  ? 'border-emerald-600 bg-emerald-50/60'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-400 hover:bg-white'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-[#0B1220] text-white flex items-center justify-center shrink-0">
                <Keyboard className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-slate-900">
                  {lang === 'hi' ? 'खुद टाइप करें' : 'Type Manually'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {lang === 'hi' ? 'आइटम एक-एक कर जोड़ें' : 'Add items by hand'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateMode('scan');
                setShowScanner(true);
                setErrorMsg('');
              }}
              className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3.5 cursor-pointer ${
                showScanner && createMode === 'scan'
                  ? 'border-emerald-600 bg-emerald-50/60'
                  : 'border-emerald-200 bg-emerald-50/30 hover:border-emerald-500 hover:bg-emerald-50/60'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Camera className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-slate-900">
                  {lang === 'hi' ? 'कागज की सूची स्कैन करें' : 'Scan Paper List'}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {lang === 'hi' ? 'फोटो खींचें या अपलोड करें' : 'Camera or gallery photo'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateMode('voice');
                setShowScanner(true);
                setErrorMsg('');
              }}
              className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3.5 cursor-pointer ${
                showScanner && createMode === 'voice'
                  ? 'border-emerald-600 bg-emerald-50/60'
                  : 'border-slate-200 bg-slate-50/50 hover:border-emerald-500 hover:bg-white'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Mic className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-slate-900">
                  {lang === 'hi' ? 'बोलकर सूची बनाएँ' : 'Speak Your List'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {lang === 'hi' ? 'हिंदी, इंग्लिश या हिंग्लिश' : 'Hindi, English & Hinglish'}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {showScanner && canWrite && (createMode === 'scan' || createMode === 'voice') && (
        <GroceryScannerWizard
          mode={createMode}
          family={family}
          shops={shops}
          userUid={userUid}
          lang={lang}
          onCancel={() => {
            setShowScanner(false);
            setCreateMode('manual');
          }}
          onListCreated={(newListId, count) => {
            setShowScanner(false);
            setCreateMode('manual');
            setSelectedListId(newListId);
            setInfoMsg(
              lang === 'hi'
                ? `${count} आइटम के साथ आपकी किराना सूची सफलतापूर्वक बनाई गई। अब आप इसे QR कोड से दुकानदार को भेज सकते हैं।`
                : `Grocery list created with ${count} reviewed item(s). You can now share it with a shopkeeper using QR code.`
            );
          }}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column: Lists & Create List */}
        <aside className="lg:col-span-4 space-y-4">
          {canWrite && (
            <form
              onSubmit={handleCreateList}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
            >
              <div className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? 'नई किराना सूची बनाएँ' : 'Create Grocery List'}
              </div>
              <input
                id="manual-grocery-list-input"
                type="text"
                required
                maxLength={80}
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder={lang === 'hi' ? 'जैसे: जनवरी का राशन' : 'e.g., Monthly Ration'}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
              {shops.length > 0 && (
                <select
                  aria-label="Preferred shopkeeper"
                  value={newListShopId}
                  onChange={(e) => setNewListShopId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                >
                  <option value="">
                    {lang === 'hi' ? 'पसंदीदा दुकानदार (वैकल्पिक)' : 'Preferred shop (optional)'}
                  </option>
                  {shops
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                </select>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loadSample}
                  onChange={(e) => setLoadSample(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {lang === 'hi'
                    ? 'नमूना राशन जोड़ें (आटा, चावल, चीनी, तेल, दाल)'
                    : 'Pre-fill sample essentials (Wheat, Rice, Sugar, Oil, Dal)'}
                </span>
              </label>
              <button
                type="submit"
                disabled={creatingList}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-emerald-400" />
                <span>{creatingList ? (lang === 'hi' ? 'बन रही है...' : 'Creating...') : (lang === 'hi' ? 'सूची बनाएँ' : 'Create List')}</span>
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === 'hi' ? `सहेजी गई सूचियाँ (${lists.length})` : `Saved Lists (${lists.length})`}
            </div>
            {lists.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {lang === 'hi'
                  ? 'अभी कोई सूची नहीं है। ऊपर से अपनी पहली सूची बनाएँ।'
                  : 'No lists yet. Create your first grocery list above.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lists.map((l) => {
                  const selected = activeList?.id === l.id;
                  const count = items.filter((it) => it.listId === l.id).length;
                  return (
                    <div
                      key={l.id}
                      className={`p-3.5 transition-colors ${
                        selected ? 'bg-emerald-50/60 border-l-2 border-emerald-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedListId(l.id)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="text-sm font-bold text-slate-900 truncate">{l.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center justify-between">
                          <span className="font-mono-num">
                            {count} {lang === 'hi' ? 'आइटम' : 'items'}
                          </span>
                          {l.preferredShopName && (
                            <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                              <Store className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="truncate">{l.preferredShopName}</span>
                            </span>
                          )}
                        </div>
                      </button>

                      {canWrite && (
                        <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleDuplicateList(l)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{lang === 'hi' ? 'डुप्लिकेट' : 'Duplicate'}</span>
                          </button>
                          {confirmDeleteListId === l.id ? (
                            <div className="ml-auto flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteList(l)}
                                className="px-2 py-0.5 text-[11px] font-semibold text-white bg-rose-600 rounded cursor-pointer"
                              >
                                {lang === 'hi' ? 'पुष्टि करें' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteListId(null)}
                                className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 rounded cursor-pointer"
                              >
                                {lang === 'hi' ? 'रद्द' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteListId(l.id)}
                              className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{lang === 'hi' ? 'हटाएँ' : 'Delete'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right column: Active List Items & Share Order */}
        <section className="lg:col-span-8 space-y-4">
          {!activeList ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <ShoppingBasket className="w-6 h-6" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-900">
                {lang === 'hi' ? 'शुरू करने के लिए सूची चुनें या बनाएँ' : 'Select or create a grocery list'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {lang === 'hi'
                  ? 'किराना आइटम जोड़ने, मात्रा बदलने और सुरक्षित QR ऑर्डर कोड बनाने के लिए बाईं ओर से एक सूची बनाएँ।'
                  : 'Create a household list on the left to add products across 7 units and generate a secure temporary order code.'}
              </p>
            </div>
          ) : (
            <>
              {/* Share Bar Card */}
              {canWrite && (
                <div className="bg-[#0B1220] text-white rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                        {lang === 'hi' ? 'सुरक्षित ऑर्डर साझाकरण' : 'Encrypted Order Sharing'}
                      </div>
                      <h3 className="font-display text-lg font-bold mt-0.5">{activeList.name}</h3>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {allActiveListItems.length} {lang === 'hi' ? 'आइटम तैयार' : 'items ready'}
                        {activeList.preferredShopName ? ` · ${activeList.preferredShopName}` : ''}
                      </p>
                    </div>
                    <QrCode className="w-7 h-7 text-emerald-400 shrink-0" />
                  </div>

                  <div className="grid sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      maxLength={200}
                      value={shareNotes}
                      onChange={(e) => setShareNotes(e.target.value)}
                      placeholder={
                        lang === 'hi'
                          ? 'दुकानदार के लिए निर्देश (जैसे: शाम 6 बजे तक)...'
                          : 'Note for shopkeeper (e.g., pack separately, evening pickup)...'
                      }
                      className="sm:col-span-6 px-3.5 py-2 text-xs bg-white/10 border border-white/15 text-white placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-emerald-400"
                    />
                    <select
                      aria-label="Code expiry hours"
                      value={expiryHours}
                      onChange={(e) => setExpiryHours(Number(e.target.value))}
                      className="sm:col-span-3 px-3 py-2 text-xs bg-slate-900 border border-white/15 text-white rounded-lg focus:outline-none focus:border-emerald-400"
                    >
                      <option value={6}>{lang === 'hi' ? '6 घंटे मान्य' : 'Expires in 6h'}</option>
                      <option value={24}>{lang === 'hi' ? '24 घंटे मान्य' : 'Expires in 24h'}</option>
                      <option value={48}>{lang === 'hi' ? '48 घंटे मान्य' : 'Expires in 48h'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={sharing || allActiveListItems.length === 0}
                      onClick={handleShareAsOrder}
                      className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#0B1220] text-xs font-bold rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>
                        {sharing
                          ? lang === 'hi'
                            ? 'बन रहा है...'
                            : 'Generating...'
                          : lang === 'hi'
                            ? 'QR ऑर्डर बनाएँ'
                            : 'Share & Get QR'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Family-Only Private Reference Photo Bar */}
              {activePhoto && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setShowPhotoModal(true)}
                      className="w-12 h-12 rounded-lg overflow-hidden border border-slate-300 bg-white shrink-0 cursor-pointer"
                    >
                      <img
                        src={activePhoto.dataUrl}
                        alt="Saved family reference list"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          {lang === 'hi' ? 'निजी संदर्भ फोटो (केवल परिवार के लिए)' : 'Private Reference Photo (Family Only)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {lang === 'hi'
                          ? 'दुकानदार को यह फोटो कभी नहीं भेजी जाती।'
                          : 'Never shared with shopkeepers or included in orders.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowPhotoModal(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'देखें' : 'View'}</span>
                    </button>
                    {canWrite && (
                      <button
                        type="button"
                        disabled={deletingPhoto}
                        onClick={handleDeletePrivatePhoto}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'हटाएँ' : 'Delete Photo'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Add Item Form */}
              {canWrite && (
                <form
                  onSubmit={handleAddItem}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder={lang === 'hi' ? 'उत्पाद का नाम (जैसे: बासमती चावल)' : 'Product name (e.g., Basmati rice)'}
                      className="sm:col-span-4 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={itemQty}
                      onChange={(e) => setItemQty(e.target.value)}
                      className="sm:col-span-2 px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                    <select
                      aria-label="Unit"
                      value={itemUnit}
                      onChange={(e) => setItemUnit(e.target.value as GroceryUnit)}
                      className="sm:col-span-2 px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    >
                      {GROCERY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {getUnitLabel(u, lang)}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Category"
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    >
                      {GROCERY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={addingItem}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'जोड़ें' : 'Add'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={200}
                    value={itemNote}
                    onChange={(e) => setItemNote(e.target.value)}
                    placeholder={lang === 'hi' ? 'ब्रांड या नोट (वैकल्पिक)...' : 'Brand or packing note (optional)...'}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </form>
              )}

              {/* Quick Suggestions */}
              {canWrite && frequentSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    {lang === 'hi' ? 'त्वरित जोड़ें:' : 'Quick add:'}
                  </span>
                  {frequentSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleQuickAddSuggestion(s)}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-emerald-500 hover:text-emerald-700 rounded-lg transition-colors cursor-pointer"
                    >
                      + {s.name} ({s.quantity} {getUnitLabel(s.unit, lang)})
                    </button>
                  ))}
                </div>
              )}

              {/* Search & Filter */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={lang === 'hi' ? 'उत्पाद खोजें...' : 'Search products...'}
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'all', en: 'All', hi: 'सभी' },
                        { id: 'fav', en: 'Favourites', hi: 'पसंदीदा' },
                        { id: 'frequent', en: 'Frequent', hi: 'नियमित' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilterMode(f.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          filterMode === f.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lang === 'hi' ? f.hi : f.en}
                      </button>
                    ))}
                  </div>
                </div>

                {listItems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {lang === 'hi'
                      ? 'इस सूची में कोई उत्पाद नहीं मिला।'
                      : 'No matching products in this list.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {listItems.map((it) => (
                      <div
                        key={it.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {it.name}
                            </span>
                            <span className="text-[11px] text-slate-400">{it.category}</span>
                          </div>
                          {it.note && (
                            <div className="text-xs text-slate-500 truncate mt-0.5">{it.note}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canWrite ? (
                            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => handleAdjustQty(it, -1)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 text-xs font-mono-num font-bold text-slate-900 whitespace-nowrap">
                                {it.quantity} {getUnitLabel(it.unit, lang)}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => handleAdjustQty(it, 1)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-mono-num font-bold text-slate-800 whitespace-nowrap">
                              {it.quantity} {getUnitLabel(it.unit, lang)}
                            </span>
                          )}

                          {canWrite && (
                            <>
                              <button
                                type="button"
                                aria-label="Toggle favourite"
                                onClick={() => handleToggleFav(it)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  it.isFavourite
                                    ? 'text-rose-500 bg-rose-50'
                                    : 'text-slate-400 hover:text-rose-500'
                                }`}
                              >
                                <Heart className="w-4 h-4" fill={it.isFavourite ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete item"
                                onClick={() =>
                                  deleteGroceryItem(activeList.id, it.id, allActiveListItems.length)
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Private Reference Photo Lightbox Modal */}
      {showPhotoModal && activePhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowPhotoModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-emerald-600" />
                {lang === 'hi' ? 'निजी परिवार संदर्भ फोटो' : 'Private Family Reference Photo'}
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoModal(false)}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-50">
              <img
                src={activePhoto.dataUrl}
                alt="Saved family grocery list photo"
                className="w-full h-auto object-contain"
              />
            </div>
            {canWrite && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-500">
                  {lang === 'hi'
                    ? 'यह फोटो कभी भी दुकानदार को दिखाई नहीं देती।'
                    : 'This photo is never visible to shopkeepers.'}
                </span>
                <button
                  type="button"
                  disabled={deletingPhoto}
                  onClick={handleDeletePrivatePhoto}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'फोटो स्थायी रूप से हटाएँ' : 'Delete Photo'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
