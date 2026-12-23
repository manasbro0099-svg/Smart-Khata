import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  CopyCheck,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getUnitLabel } from '@/src/i18n/translations';
import { parseVoiceGroceryText, scanGroceryListImage } from '@/src/lib/api';
import {
  canConfirmScannedList,
  LOW_CONFIDENCE_THRESHOLD,
  MAX_SAVED_PHOTO_DATA_URL_LEN,
  validateScanImageFile,
} from '@/src/lib/groceryScanValidation';
import { createGroceryListFromScan } from '@/src/lib/khataService';
import {
  GROCERY_CATEGORIES,
  GROCERY_UNITS,
  type Family,
  type GroceryScanResponse,
  type GroceryUnit,
  type Language,
  type ScannedGroceryItem,
  type Shop,
} from '@/src/types/khata';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function resizeDataUrl(
  sourceDataUrl: string,
  maxDimension: number,
  quality: number
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image in browser.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = sourceDataUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

interface GroceryScannerWizardProps {
  mode: 'scan' | 'voice';
  family: Family;
  shops: Shop[];
  userUid: string;
  lang: Language;
  onCancel: () => void;
  onListCreated: (listId: string, itemCount: number) => void;
}

export const GroceryScannerWizard: React.FC<GroceryScannerWizardProps> = ({
  mode,
  family,
  shops,
  userUid,
  lang,
  onCancel,
  onListCreated,
}) => {
  const [step, setStep] = useState<'capture' | 'processing' | 'review'>('capture');
  const [errorMsg, setErrorMsg] = useState('');
  const [voiceGuideOn, setVoiceGuideOn] = useState(false);

  // Image capture & gallery state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [keepPhotoPrivately, setKeepPhotoPrivately] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Voice input state
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>(lang === 'hi' ? 'hi-IN' : 'en-IN');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const ttsSupported = useMemo(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
    []
  );

  // Review state
  const [scanResult, setScanResult] = useState<GroceryScanResponse | null>(null);
  const [items, setItems] = useState<ScannedGroceryItem[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [listName, setListName] = useState(
    mode === 'scan'
      ? lang === 'hi'
        ? 'स्कैन की गई किराना सूची'
        : 'Scanned Grocery List'
      : lang === 'hi'
        ? 'बोलकर बनाई किराना सूची'
        : 'Voice Grocery List'
  );
  const [preferredShopId, setPreferredShopId] = useState(family.preferredShopId || '');
  const [saving, setSaving] = useState(false);

  const speakText = (text: string) => {
    if (!ttsSupported || !voiceGuideOn) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      utter.rate = 0.92;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors
    }
  };

  useEffect(() => {
    if (!voiceGuideOn) return;
    if (step === 'capture') {
      speakText(
        mode === 'scan'
          ? lang === 'hi'
            ? 'कागज की सूची की साफ फोटो खींचें या गैलरी से चुनें।'
            : 'Take a clear photo of your paper grocery list, or upload from your gallery.'
          : lang === 'hi'
            ? 'बोलना शुरू करें बटन दबाएँ और धीरे-धीरे अपनी किराना सूची बोलें।'
            : 'Press Start Speaking and slowly read out your grocery items.'
      );
    } else if (step === 'review') {
      speakText(
        lang === 'hi'
          ? 'कृपया सभी आइटम और मात्रा की जांच करें, फिर सूची बनाएँ बटन दबाएँ।'
          : 'Please review every item and quantity, then press Create Grocery List.'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, voiceGuideOn]);

  // Cleanup camera and speech resources on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupported]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setErrorMsg('');
    setCameraError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch {
      setCameraError(
        lang === 'hi'
          ? 'कैमरा अनुमति नहीं मिली। आप नीचे से फोटो चुन सकते हैं।'
          : 'Camera permission unavailable. You can pick or capture a photo using your device camera app below.'
      );
      cameraInputRef.current?.click();
    }
  };

  const processDataUrlForScan = async (rawDataUrl: string, mimeHint: string) => {
    setErrorMsg('');
    setStep('processing');
    try {
      // High-clarity resized photo for Gemini Vision reading
      const scanImg = await resizeDataUrl(rawDataUrl, 1600, 0.84);
      setPreviewDataUrl(scanImg.dataUrl);

      // Compact thumbnail for optional family-only private reference storage
      try {
        let thumb = await resizeDataUrl(rawDataUrl, 900, 0.62);
        if (thumb.dataUrl.length > MAX_SAVED_PHOTO_DATA_URL_LEN) {
          thumb = await resizeDataUrl(rawDataUrl, 700, 0.5);
        }
        setThumbnailDataUrl(thumb.dataUrl.length <= MAX_SAVED_PHOTO_DATA_URL_LEN ? thumb.dataUrl : '');
      } catch {
        setThumbnailDataUrl('');
      }

      const result = await scanGroceryListImage({
        mimeType: scanImg.mimeType || (mimeHint === 'image/png' ? 'image/png' : 'image/jpeg'),
        imageBase64: scanImg.base64,
        language: lang,
      });

      setScanResult(result);
      setItems(result.items);
      setNotesById({});
      setKeepPhotoPrivately(false);
      setStep('review');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'hi'
            ? 'फोटो स्कैन नहीं हो सकी। कृपया दोबारा प्रयास करें।'
            : 'Could not scan this photo. Please try again.'
      );
      setStep('capture');
    }
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    await processDataUrlForScan(dataUrl, 'image/jpeg');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');

    const validation = validateScanImageFile(file.type, file.size);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await processDataUrlForScan(dataUrl, validation.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load image.');
    }
  };

  // --- Voice recognition ---
  const toggleListening = () => {
    setErrorMsg('');
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      setInterimText('');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(
        lang === 'hi'
          ? 'इस ब्राउज़र में माइक्रोफोन पहचान उपलब्ध नहीं है। कृपया नीचे अपनी सूची टाइप या पेस्ट करें।'
          : 'Live microphone speech recognition is not supported in this browser. You can type or paste your spoken list below.'
      );
      return;
    }

    const recognition = new Ctor();
    recognition.lang = voiceLang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalChunk += `${text} `;
        } else {
          interimChunk += text;
        }
      }
      if (finalChunk.trim()) {
        setTranscript((prev) => `${prev ? `${prev.trim()} ` : ''}${finalChunk.trim()}`);
      }
      setInterimText(interimChunk);
    };

    recognition.onerror = (ev) => {
      setListening(false);
      setInterimText('');
      if (ev.error === 'not-allowed' || ev.error === 'permission-denied') {
        setErrorMsg(
          lang === 'hi'
            ? 'माइक्रोफोन की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।'
            : 'Microphone permission was denied. Allow mic access in your browser settings or type your list below.'
        );
      } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setErrorMsg(
          lang === 'hi'
            ? 'आवाज़ सुनने में समस्या आई। कृपया दोबारा प्रयास करें।'
            : `Voice recognition issue (${ev.error}). Please try again or type below.`
        );
      }
    };

    recognition.onend = () => {
      setListening(false);
      setInterimText('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setErrorMsg(
        lang === 'hi'
          ? 'माइक्रोफोन शुरू नहीं हो सका।'
          : 'Could not start microphone. Please try again.'
      );
    }
  };

  const handleParseVoice = async () => {
    const cleanText = `${transcript} ${interimText}`.trim();
    if (!cleanText) {
      setErrorMsg(
        lang === 'hi'
          ? 'कृपया पहले बोलें या अपनी किराना सूची लिखें।'
          : 'Please speak or enter your grocery list first.'
      );
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    setErrorMsg('');
    setStep('processing');
    try {
      const result = await parseVoiceGroceryText({
        transcript: cleanText,
        language: lang,
      });
      setScanResult(result);
      setItems(result.items);
      setNotesById({});
      setStep('review');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'hi'
            ? 'आवाज़ की सूची प्रोसेस नहीं हो सकी।'
            : 'Could not parse your spoken grocery list.'
      );
      setStep('capture');
    }
  };

  // --- Review Screen Mutations ---
  const gate = useMemo(() => canConfirmScannedList(items), [items]);

  const stats = useMemo(() => {
    const active = items.filter((i) => !i.skipped);
    const needsReview = active.filter(
      (i) => i.reviewStatus === 'needs_review' && !i.confirmed
    ).length;
    const duplicates = active.filter((i) => i.reviewStatus === 'duplicate' && !i.confirmed).length;
    const crossedOut = items.filter((i) => i.reviewStatus === 'crossed_out').length;
    return { total: items.length, active: active.length, needsReview, duplicates, crossedOut };
  }, [items]);

  const updateItem = (id: string, patch: Partial<ScannedGroceryItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        return next;
      })
    );
  };

  const confirmItemReviewed = (id: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const valid =
          it.name.trim().length > 0 &&
          typeof it.quantity === 'number' &&
          it.quantity > 0 &&
          (GROCERY_UNITS as string[]).includes(it.unit);
        if (!valid) return it;
        return {
          ...it,
          reviewStatus: 'ok',
          reviewReason: '',
          confirmed: true,
          skipped: false,
        };
      })
    );
  };

  const deleteItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addMissingItem = () => {
    const newId = `manual_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    setItems((prev) => [
      ...prev,
      {
        id: newId,
        originalText: lang === 'hi' ? 'मैनुअल जोड़ा गया' : 'Manually added',
        name: '',
        quantity: 1,
        unit: 'kg',
        category: GROCERY_CATEGORIES[0],
        confidence: 1,
        reviewStatus: 'needs_review',
        reviewReason: lang === 'hi' ? 'उत्पाद का नाम दर्ज करें।' : 'Enter the product name.',
        skipped: false,
        confirmed: false,
      },
    ]);
  };

  const handleSaveList = async () => {
    if (!gate.allowed) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const shop = shops.find((s) => s.id === preferredShopId);
      const confirmedItems = items
        .filter((it) => !it.skipped)
        .map((it) => ({
          name: it.name.trim(),
          category: it.category || 'Other',
          quantity: Number(it.quantity),
          unit: it.unit as GroceryUnit,
          note: (notesById[it.id] || '').trim(),
        }));

      const listId = await createGroceryListFromScan({
        familyId: family.id,
        name: listName.trim() || (mode === 'scan' ? 'Scanned Grocery List' : 'Voice Grocery List'),
        preferredShopId: shop?.id || '',
        preferredShopName: shop?.name || '',
        createdBy: userUid,
        items: confirmedItems,
        privatePhoto:
          mode === 'scan' && keepPhotoPrivately && thumbnailDataUrl
            ? { mimeType: 'image/jpeg', dataUrl: thumbnailDataUrl }
            : null,
      });

      onListCreated(listId, confirmedItems.length);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'hi'
            ? 'सूची सहेजी नहीं जा सकी।'
            : 'Could not save grocery list.'
      );
    } finally {
      setSaving(false);
    }
  };

  const confidenceMeta = (score: number) => {
    const pct = Math.round(score * 100);
    if (score >= 0.85) {
      return { label: `${lang === 'hi' ? 'उच्च' : 'High'} ${pct}%`, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (score >= LOW_CONFIDENCE_THRESHOLD) {
      return { label: `${lang === 'hi' ? 'मध्यम' : 'Medium'} ${pct}%`, cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    return { label: `${lang === 'hi' ? 'कम' : 'Low'} ${pct}%`, cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="bg-[#0B1220] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onCancel();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'hi' ? 'वापस' : 'Back'}</span>
          </button>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {step === 'review'
                ? lang === 'hi'
                  ? 'चरण 2: आइटम जांचें और पुष्टि करें'
                  : 'Step 2: Review & Confirm Items'
                : mode === 'scan'
                  ? lang === 'hi'
                    ? 'कागज की सूची स्कैन करें'
                    : 'Scan Paper Grocery List'
                  : lang === 'hi'
                    ? 'बोलकर किराना सूची बनाएँ'
                    : 'Speak Your Grocery List'}
            </div>
            <h3 className="font-display text-base sm:text-lg font-bold leading-snug">
              {step === 'review'
                ? lang === 'hi'
                  ? 'पहचाने गए आइटम की समीक्षा करें'
                  : 'Recognition Review'
                : mode === 'scan'
                  ? lang === 'hi'
                    ? 'हिंदी, इंग्लिश या हिंग्लिश हाथ से लिखी सूची'
                    : 'Hindi, English & Hinglish Handwriting Supported'
                  : lang === 'hi'
                    ? 'अपनी आवाज़ में बोलें, सूची अपने आप बनेगी'
                    : 'Speak naturally — AI converts it into a list'}
            </h3>
          </div>
        </div>

        {ttsSupported && (
          <button
            type="button"
            onClick={() => setVoiceGuideOn((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              voiceGuideOn
                ? 'bg-emerald-500 text-[#0B1220] border-emerald-400'
                : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10'
            }`}
          >
            {voiceGuideOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{lang === 'hi' ? 'आवाज़ मार्गदर्शन' : 'Voice Guide'}</span>
          </button>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {errorMsg && (
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-medium">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={handleFileSelected}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileSelected}
        />

        {/* STEP 1A: IMAGE SCAN CAPTURE */}
        {step === 'capture' && mode === 'scan' && (
          <div className="space-y-5">
            {cameraOpen ? (
              <div className="space-y-4">
                <div className="relative bg-black rounded-2xl overflow-hidden aspect-[4/3] max-h-[460px] mx-auto border border-slate-300">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-6 top-6 border-t-2 border-l-2 border-r-2 border-emerald-400/70 h-8 rounded-t-lg pointer-events-none" />
                  <div className="absolute inset-x-6 bottom-6 border-b-2 border-l-2 border-r-2 border-emerald-400/70 h-8 rounded-b-lg pointer-events-none" />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={captureFromVideo}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                    <span>{lang === 'hi' ? 'फोटो खींचें और स्कैन करें' : 'Take Photo & Scan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={openCamera}
                    className="group p-6 sm:p-8 rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 hover:border-emerald-500 transition-all text-left space-y-3 cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      <Camera className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="font-display text-lg font-bold text-slate-900">
                        {lang === 'hi' ? 'कैमरे से फोटो खींचें' : 'Capture Photo'}
                      </div>
                      <p className="text-sm text-slate-600 mt-1">
                        {lang === 'hi'
                          ? 'अपने फोन या लैपटॉप कैमरे से कागज की सूची की सीधी फोटो लें।'
                          : 'Use your device camera to photograph a handwritten or printed paper list.'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="group p-6 sm:p-8 rounded-2xl border-2 border-slate-200 bg-slate-50/70 hover:bg-white hover:border-[#0B1220] transition-all text-left space-y-3 cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#0B1220] text-emerald-400 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      <Upload className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="font-display text-lg font-bold text-slate-900">
                        {lang === 'hi' ? 'गैलरी से फोटो चुनें' : 'Upload from Gallery'}
                      </div>
                      <p className="text-sm text-slate-600 mt-1">
                        {lang === 'hi'
                          ? 'पहले से खींची हुई JPG, PNG या WebP फोटो चुनें (अधिकतम 8 MB)।'
                          : 'Choose an existing JPG, PNG, or WebP photo from your phone or computer (max 8 MB).'}
                      </p>
                    </div>
                  </button>
                </div>

                {cameraError && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                    {cameraError}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {lang === 'hi' ? 'बेहतर स्कैन के लिए सुझाव' : 'Tips for Best Results'}
                    </div>
                    <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-5">
                      <li>{lang === 'hi' ? 'अच्छी रोशनी में फोटो लें ताकि परछाई न पड़े।' : 'Take the photo in bright, even light without shadows.'}</li>
                      <li>{lang === 'hi' ? 'कागज को सीधा रखें और पूरा पन्ना फ्रेम में लाएँ।' : 'Keep the paper flat and straight inside the frame.'}</li>
                      <li>{lang === 'hi' ? 'उदाहरण: "5 kg aata", "चीनी 2 किलो", "2 litre tel".' : 'Supports "5 kg aata", "चीनी 2 किलो", "2 litre tel", and mixed lines.'}</li>
                    </ul>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'गोपनीयता और सटीकता सूचना' : 'Privacy & Accuracy Note'}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {lang === 'hi'
                        ? 'आपकी सूची की फोटो कभी भी दुकानदार को नहीं भेजी जाती। धुंधली या कठिन लिखावट में कुछ शब्द गलत पढ़े जा सकते हैं — इसलिए अगली स्क्रीन पर हर आइटम की जांच जरूरी है।'
                        : 'Your paper list photo is never sent to shopkeepers. Handwriting recognition is not always perfect — unclear or low-confidence items will be highlighted for your review before creating the list.'}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 1B: VOICE INPUT */}
        {step === 'capture' && mode === 'voice' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-800">
                {lang === 'hi' ? 'बोलने की भाषा चुनें:' : 'Spoken language:'}
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setVoiceLang('hi-IN')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    voiceLang === 'hi-IN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  हिन्दी / Hinglish
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceLang('en-IN')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    voiceLang === 'en-IN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  English (India)
                </button>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 sm:p-8 text-center space-y-4">
              <button
                type="button"
                onClick={toggleListening}
                className={`w-24 h-24 rounded-full mx-auto flex items-center justify-center transition-all shadow-md cursor-pointer ${
                  listening
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-8 ring-rose-100 animate-pulse'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white ring-8 ring-emerald-100'
                }`}
                aria-label={listening ? 'Stop recording' : 'Start speaking'}
              >
                {listening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
              </button>

              <div>
                <div className="font-display text-lg font-bold text-slate-900">
                  {listening
                    ? lang === 'hi'
                      ? 'सुन रहे हैं... रुकने के लिए दोबारा दबाएँ'
                      : 'Listening... Tap again when done'
                    : lang === 'hi'
                      ? 'बोलना शुरू करने के लिए माइक दबाएँ'
                      : 'Tap Microphone to Start Speaking'}
                </div>
                <p className="text-sm text-slate-600 mt-1 max-w-lg mx-auto">
                  {lang === 'hi'
                    ? 'उदाहरण: "मुझे पांच किलो आटा, दो किलो चीनी और एक लीटर तेल चाहिए।"'
                    : 'Example: "Mujhe paanch kilo aata, do kilo chini aur ek litre tel chahiye."'}
                </p>
                {!speechSupported && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3 inline-block">
                    {lang === 'hi'
                      ? 'आपका ब्राउज़र लाइव माइक को सपोर्ट नहीं करता — आप नीचे अपनी सूची सीधे लिख सकते हैं।'
                      : 'Live microphone dictation is unavailable in this browser — type or paste your list below instead.'}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-bold text-slate-800">
                {lang === 'hi' ? 'सुना हुआ टेक्स्ट (आप इसमें सुधार भी कर सकते हैं)' : 'Transcript (editable before converting)'}
              </label>
              <textarea
                rows={4}
                maxLength={2000}
                value={interimText ? `${transcript ? `${transcript} ` : ''}${interimText}` : transcript}
                onChange={(e) => {
                  setInterimText('');
                  setTranscript(e.target.value);
                }}
                placeholder={
                  lang === 'hi'
                    ? 'यहाँ बोलकर या लिखकर आइटम दर्ज करें...'
                    : 'Spoken words appear here, or type e.g. 5 kg aata, 2 kg sugar, 1 litre oil...'
                }
                className="w-full px-4 py-3 text-base bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              {transcript && (
                <button
                  type="button"
                  onClick={() => {
                    setTranscript('');
                    setInterimText('');
                  }}
                  className="px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  {lang === 'hi' ? 'साफ करें' : 'Clear'}
                </button>
              )}
              <button
                type="button"
                onClick={handleParseVoice}
                disabled={!transcript.trim() && !interimText.trim()}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>{lang === 'hi' ? 'आइटम पहचानें' : 'Convert to Grocery Items'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PROCESSING */}
        {step === 'processing' && (
          <div className="py-14 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <div>
              <h4 className="font-display text-lg font-bold text-slate-900">
                {mode === 'scan'
                  ? lang === 'hi'
                    ? 'आपकी किराना सूची पढ़ी जा रही है...'
                    : 'Reading your grocery list...'
                  : lang === 'hi'
                    ? 'आपकी बोलकर दी गई सूची समझी जा रही है...'
                    : 'Organizing your spoken grocery items...'}
              </h4>
              <p className="text-sm text-slate-500 mt-1">
                {lang === 'hi'
                  ? 'हिंदी, इंग्लिश और हिंग्लिश नाम, मात्रा और यूनिट पहचानी जा रही हैं।'
                  : 'Detecting Hindi, English & Hinglish product names, quantities, units, and crossed-out entries.'}
              </p>
            </div>
          </div>
        )}

        {/* STEP 3: RECOGNITION REVIEW SCREEN */}
        {step === 'review' && (
          <div className="space-y-5">
            {/* Quality / Summary Banner */}
            <div
              className={`rounded-xl border px-4 py-3 text-sm flex flex-wrap items-start justify-between gap-3 ${
                scanResult?.imageQuality === 'poor' || scanResult?.imageQuality === 'empty'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="space-y-1">
                <div className="font-bold flex flex-wrap items-center gap-2">
                  <span>
                    {lang === 'hi'
                      ? `कुल ${stats.total} आइटम पहचाने गए`
                      : `${stats.total} item(s) detected`}
                  </span>
                  {scanResult?.imageQuality && mode === 'scan' && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md border bg-white border-slate-200 capitalize">
                      {lang === 'hi' ? 'स्पष्टता:' : 'Clarity:'} {scanResult.imageQuality}
                    </span>
                  )}
                  {scanResult?.detectedLanguages?.length ? (
                    <span className="text-xs font-medium text-slate-500">
                      {scanResult.detectedLanguages.join(', ')}
                    </span>
                  ) : null}
                </div>
                {scanResult?.summaryNote && (
                  <p className="text-xs opacity-90">{scanResult.summaryNote}</p>
                )}
                <p className="text-xs text-slate-500">
                  {lang === 'hi'
                    ? 'अनुमानित मूल्य अपने आप नहीं जोड़े जाते — दुकानदार कोटेशन में सही कीमत भेजेगा।'
                    : 'Prices are never guessed — your chosen shopkeeper will enter exact prices in the quotation.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('capture');
                  setErrorMsg('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{mode === 'scan' ? (lang === 'hi' ? 'दूसरी फोटो स्कैन करें' : 'Scan Another') : (lang === 'hi' ? 'दोबारा बोलें' : 'Speak Again')}</span>
              </button>
            </div>

            <div className={`grid grid-cols-1 gap-6 ${mode === 'scan' && previewDataUrl ? 'lg:grid-cols-12' : ''}`}>
              {/* Left: Original Uploaded Photo (for scan mode) */}
              {mode === 'scan' && previewDataUrl && (
                <div className="lg:col-span-5 space-y-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <ImageIcon className="w-4 h-4 text-emerald-600" />
                        {lang === 'hi' ? 'मूल अपलोड की गई फोटो' : 'Original Uploaded Photo'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setZoomed((z) => !z)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                        >
                          {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                          <span>{zoomed ? (lang === 'hi' ? 'सामान्य' : 'Fit') : (lang === 'hi' ? 'ज़ूम' : 'Zoom')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewDataUrl('');
                            setThumbnailDataUrl('');
                            setKeepPhotoPrivately(false);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-600 bg-white border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer"
                          title="Delete photo from this session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'फोटो हटाएँ' : 'Remove'}</span>
                        </button>
                      </div>
                    </div>

                    <div className={`overflow-auto rounded-lg border border-slate-200 bg-white ${zoomed ? 'max-h-[520px]' : 'max-h-[380px]'}`}>
                      <img
                        src={previewDataUrl}
                        alt="Uploaded grocery list"
                        className={zoomed ? 'w-[160%] max-w-none' : 'w-full h-auto object-contain'}
                      />
                    </div>

                    {/* Privacy Choice */}
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepPhotoPrivately}
                        disabled={!thumbnailDataUrl}
                        onChange={(e) => setKeepPhotoPrivately(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-bold text-slate-900 block">
                          {lang === 'hi'
                            ? 'यह फोटो केवल अपने परिवार के लिए निजी रखें'
                            : 'Save a private reference copy for my family only'}
                        </span>
                        {lang === 'hi'
                          ? 'दुकानदार को यह फोटो कभी नहीं दिखाई देती। आप इसे बाद में कभी भी हटा सकते हैं।'
                          : 'Unchecked by default — photos are NEVER sent to shopkeepers and can be deleted anytime.'}
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* Right: Extracted Editable Items */}
              <div className={mode === 'scan' && previewDataUrl ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
                {/* List name & preferred shop */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {lang === 'hi' ? 'किराना सूची का नाम' : 'Grocery List Name'}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={listName}
                      onChange={(e) => setListName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {lang === 'hi' ? 'पसंदीदा दुकानदार (वैकल्पिक)' : 'Preferred Shop (optional)'}
                    </label>
                    <select
                      value={preferredShopId}
                      onChange={(e) => setPreferredShopId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    >
                      <option value="">
                        {lang === 'hi' ? 'बाद में चुनें' : 'Choose later'}
                      </option>
                      {shops
                        .filter((s) => s.isActive)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.city})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Add Missing Item Button */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {stats.active} {lang === 'hi' ? 'सक्रिय' : 'active'}
                    </span>
                    {stats.needsReview > 0 && (
                      <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                        {stats.needsReview} {lang === 'hi' ? 'जांच जरूरी' : 'need review'}
                      </span>
                    )}
                    {stats.duplicates > 0 && (
                      <span className="px-2.5 py-1 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                        {stats.duplicates} {lang === 'hi' ? 'डुप्लिकेट' : 'duplicate'}
                      </span>
                    )}
                    {stats.crossedOut > 0 && (
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                        {stats.crossedOut} {lang === 'hi' ? 'काटे गए' : 'crossed out'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={addMissingItem}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'छूटा आइटम जोड़ें' : 'Add Missing Item'}</span>
                  </button>
                </div>

                {/* Empty state */}
                {items.length === 0 ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center space-y-3">
                    <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
                    <div className="text-sm font-bold text-amber-900">
                      {lang === 'hi'
                        ? 'कोई किराना आइटम स्पष्ट नहीं मिला।'
                        : 'No grocery items could be clearly detected.'}
                    </div>
                    <p className="text-xs text-amber-800">
                      {lang === 'hi'
                        ? 'कृपया अधिक साफ फोटो लें या नीचे से आइटम मैनुअल जोड़ें।'
                        : 'Please try a clearer, brighter photo or click "Add Missing Item" to build your list.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {items.map((it, idx) => {
                      const conf = confidenceMeta(it.confidence);
                      const needsAttention =
                        !it.skipped &&
                        ((it.reviewStatus === 'needs_review' && !it.confirmed) ||
                          (it.reviewStatus === 'duplicate' && !it.confirmed) ||
                          (it.reviewStatus === 'crossed_out' && !it.confirmed) ||
                          !it.name.trim() ||
                          !it.quantity ||
                          it.quantity <= 0 ||
                          !it.unit);

                      return (
                        <div
                          key={it.id}
                          className={`rounded-xl border p-4 space-y-3 transition-colors ${
                            it.skipped
                              ? 'bg-slate-50 border-slate-200 opacity-65'
                              : needsAttention
                                ? 'bg-amber-50/40 border-amber-300 ring-1 ring-amber-200'
                                : 'bg-white border-slate-200'
                          }`}
                        >
                          {/* Row Header */}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-mono-num font-bold text-slate-400">
                                  #{idx + 1}
                                </span>
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${conf.cls}`}>
                                  {conf.label}
                                </span>
                                {it.reviewStatus === 'crossed_out' && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                                    {lang === 'hi' ? 'काटा हुआ आइटम' : 'Crossed Out'}
                                  </span>
                                )}
                                {it.reviewStatus === 'duplicate' && !it.confirmed && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 inline-flex items-center gap-1">
                                    <CopyCheck className="w-3 h-3" />
                                    {lang === 'hi' ? 'संभावित डुप्लिकेट' : 'Duplicate'}
                                  </span>
                                )}
                                {needsAttention && it.reviewStatus !== 'duplicate' && it.reviewStatus !== 'crossed_out' && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" />
                                    {lang === 'hi' ? 'जांच जरूरी' : 'Review Required'}
                                  </span>
                                )}
                                {!it.skipped && !needsAttention && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3" />
                                    {lang === 'hi' ? 'सत्यापित' : 'Verified'}
                                  </span>
                                )}
                              </div>
                              {it.originalText && (
                                <div className="text-xs text-slate-500">
                                  {lang === 'hi' ? 'पहचाना गया:' : 'Recognized:'}{' '}
                                  <span className={`font-medium text-slate-700 ${it.reviewStatus === 'crossed_out' ? 'line-through' : ''}`}>
                                    “{it.originalText}”
                                  </span>
                                </div>
                              )}
                              {it.reviewReason && !it.confirmed && !it.skipped && (
                                <div className="text-xs font-medium text-amber-800">{it.reviewReason}</div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {!it.skipped && needsAttention && (
                                <button
                                  type="button"
                                  onClick={() => confirmItemReviewed(it.id)}
                                  disabled={!it.name.trim() || !it.quantity || it.quantity <= 0 || !it.unit}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{lang === 'hi' ? 'ठीक है' : 'Looks Good'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => updateItem(it.id, { skipped: !it.skipped })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                {it.skipped ? (lang === 'hi' ? 'वापस जोड़ें' : 'Restore') : (lang === 'hi' ? 'छोड़ें' : 'Skip')}
                              </button>
                              <button
                                type="button"
                                aria-label="Delete scanned item"
                                onClick={() => deleteItem(it.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Editable Fields */}
                          {!it.skipped && (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              <div className="sm:col-span-5">
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  {lang === 'hi' ? 'उत्पाद का नाम' : 'Product Name'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={it.name}
                                  onChange={(e) => updateItem(it.id, { name: e.target.value })}
                                  placeholder={lang === 'hi' ? 'नाम दर्ज करें...' : 'Enter product name...'}
                                  className={`w-full px-3 py-2 text-sm font-semibold rounded-lg border focus:outline-none focus:border-emerald-600 ${
                                    !it.name.trim() ? 'border-amber-400 bg-amber-50' : 'border-slate-300 bg-white'
                                  }`}
                                />
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  {lang === 'hi' ? 'मात्रा' : 'Qty'}
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  value={it.quantity ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    updateItem(it.id, {
                                      quantity: raw === '' ? null : Number(raw),
                                    });
                                  }}
                                  placeholder="?"
                                  className={`w-full px-3 py-2 text-sm font-mono-num font-bold rounded-lg border focus:outline-none focus:border-emerald-600 ${
                                    !it.quantity || it.quantity <= 0 ? 'border-amber-400 bg-amber-50' : 'border-slate-300 bg-white'
                                  }`}
                                />
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  {lang === 'hi' ? 'यूनिट' : 'Unit'}
                                </label>
                                <select
                                  value={it.unit}
                                  onChange={(e) => updateItem(it.id, { unit: e.target.value as GroceryUnit | '' })}
                                  className={`w-full px-2.5 py-2 text-xs font-semibold rounded-lg border focus:outline-none focus:border-emerald-600 ${
                                    !it.unit ? 'border-amber-400 bg-amber-50' : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  <option value="">{lang === 'hi' ? 'चुनें' : 'Select'}</option>
                                  {GROCERY_UNITS.map((u) => (
                                    <option key={u} value={u}>
                                      {getUnitLabel(u, lang)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  {lang === 'hi' ? 'श्रेणी' : 'Category'}
                                </label>
                                <select
                                  value={it.category}
                                  onChange={(e) => updateItem(it.id, { category: e.target.value })}
                                  className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                                >
                                  {GROCERY_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-12">
                                <input
                                  type="text"
                                  maxLength={200}
                                  value={notesById[it.id] || ''}
                                  onChange={(e) =>
                                    setNotesById((prev) => ({ ...prev, [it.id]: e.target.value }))
                                  }
                                  placeholder={lang === 'hi' ? 'ब्रांड या नोट (वैकल्पिक)...' : 'Brand or packing note (optional)...'}
                                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Bottom Action & Strict Review Gate */}
                <div className="sticky bottom-2 bg-[#0B1220] text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg border border-white/10">
                  <div className="text-xs sm:text-sm">
                    {gate.allowed ? (
                      <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? `${gate.activeCount} सत्यापित आइटम किराना सूची बनाने के लिए तैयार हैं।`
                            : `${gate.activeCount} verified item(s) ready to save as a grocery list.`}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-amber-300 font-semibold">
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                        <span>{gate.blockerReason}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={addMissingItem}
                      className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                    >
                      + {lang === 'hi' ? 'आइटम' : 'Item'}
                    </button>
                    <button
                      type="button"
                      disabled={!gate.allowed || saving}
                      onClick={handleSaveList}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1220] text-sm font-bold transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>
                        {saving
                          ? lang === 'hi'
                            ? 'सहेजा जा रहा है...'
                            : 'Saving...'
                          : lang === 'hi'
                            ? 'किराना सूची बनाएँ'
                            : 'Create Grocery List'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
