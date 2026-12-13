import { useEffect, useRef, useState } from 'react';
import { shuffleGifts, type GiftChoice, type GiftId, type OpeningStage } from './giftConfig';
import { advanceGift, confirmGift, giftStorageKey, readGift, resumeGift, type GiftRecord } from './giftStorage';

const storageMessage = '当前浏览器无法保存选择。允许网站存储后，可再确认礼盒。';

function restore(enabled: boolean, storageKey: string) {
  try { return { record: enabled ? readGift(storageKey) : null, error: '' }; }
  catch { return { record: null, error: storageMessage }; }
}

export function useGiftJourney(enabled: boolean, preview: boolean, storageKey = giftStorageKey) {
  const persistent = enabled && !preview;
  const [initial] = useState(() => restore(persistent, storageKey));
  const [draw] = useState(shuffleGifts);
  const [pendingGift, setPendingGift] = useState<GiftId | null>(null);
  const [locked, setLocked] = useState(initial.record);
  const [reveal, setReveal] = useState<GiftChoice | null>(initial.record?.version === 2 ? initial.record : null);
  const [openingGift, setOpeningGift] = useState<GiftId | null>(null);
  const [openingStage, setOpeningStage] = useState<OpeningStage>('approach');
  const [busy, setBusy] = useState(false);
  const [storageError, setStorageError] = useState(initial.error);
  const pendingRef = useRef<GiftId | null>(null);
  const openingRef = useRef<GiftChoice | null>(null);
  const confirming = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    if (preview) {
      // Clear the record left by older local previews. The public site has its own origin.
      try { localStorage.removeItem(storageKey); } catch { /* Preview does not require storage. */ }
      return;
    }
    let active = true;
    function revealSaved(saved: GiftRecord) {
      setLocked(saved);
      if (!confirming.current && !openingRef.current) {
        pendingRef.current = null;
        setPendingGift(null);
        setReveal(saved);
      }
    }
    function resume() {
      void resumeGift(draw, storageKey).then(saved => {
        if (active && saved) revealSaved(saved);
      }).catch(() => { if (active) setStorageError(storageMessage); });
    }
    const synchronize = (event: StorageEvent) => {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        const saved = readGift(storageKey);
        if (!saved) return;
        if (saved.version === 2) revealSaved(saved);
        else {
          setLocked(saved);
          resume();
        }
      } catch { setStorageError(storageMessage); }
    };
    window.addEventListener('storage', synchronize);
    if (initial.record?.version === 1) resume();
    else if (initial.record && initial.record.status !== 'REVEALED') {
      void advanceGift(initial.record.giftId, 'REVEALED', storageKey).catch(() => {});
    }
    return () => {
      active = false;
      window.removeEventListener('storage', synchronize);
    };
  }, [draw, enabled, preview, initial.record, storageKey]);

  function select(giftId: GiftId) {
    if (!enabled || pendingRef.current || openingRef.current) return false;
    if (locked) {
      if (locked.giftId === giftId && locked.version === 2) setReveal(locked);
      return false;
    }
    pendingRef.current = giftId;
    setPendingGift(giftId);
    return true;
  }

  function cancel() {
    if (confirming.current) return;
    pendingRef.current = null;
    setPendingGift(null);
  }

  async function confirm(animated: boolean) {
    const id = pendingRef.current;
    if (!id || confirming.current) return;
    confirming.current = true;
    setBusy(true);
    setStorageError('');
    try {
      const saved = persistent ? await confirmGift(id, draw, storageKey) : null;
      const choice = saved?.record ?? { giftId: id, prizeId: draw[id] };
      pendingRef.current = null;
      setPendingGift(null);
      if (saved) setLocked(saved.record);
      if (animated && (saved?.fresh ?? true)) {
        openingRef.current = choice;
        setOpeningStage('approach');
        setOpeningGift(choice.giftId);
        if (persistent) void advanceGift(choice.giftId, 'OPENING', storageKey).catch(() => {});
      } else {
        setReveal(choice);
        if (persistent) void advanceGift(choice.giftId, 'REVEALED', storageKey).catch(() => {});
      }
    } catch { setStorageError(storageMessage); }
    finally {
      confirming.current = false;
      setBusy(false);
    }
  }

  function finish(giftId: GiftId) {
    const choice = openingRef.current;
    if (choice?.giftId !== giftId) return false;
    openingRef.current = null;
    setOpeningGift(null);
    setReveal(choice);
    if (persistent) void advanceGift(giftId, 'REVEALED', storageKey).catch(() => {});
    return true;
  }

  return {
    pendingGift, lockedGift: locked?.giftId ?? null, reveal, openingGift,
    openingStage, setOpeningStage, busy, storageError,
    select, cancel, confirm, finish, closeReveal: () => setReveal(null),
  };
}
