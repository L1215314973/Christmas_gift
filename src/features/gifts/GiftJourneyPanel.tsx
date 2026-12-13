import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Gift, LockKeyhole, Sparkles } from 'lucide-react';
import { giftIds, goldBoxLabels, prizes, type GiftChoice, type GiftId, type OpeningStage, type PrizeId } from './giftConfig';
import type { useGiftJourney } from './useGiftJourney';

const openingText: Record<OpeningStage, string> = {
  approach: '礼盒从树上飞来',
  shake: '礼盒轻轻晃动',
  ribbon: '缎带解开了',
  lid: '盒盖慢慢升起',
  light: '金光从盒中溢出',
  stars: '星光散开了',
};

const iceBoxLabels: Record<GiftId, string> = {
  'gift-01': '冰蓝礼盒', 'gift-02': '雪银礼盒', 'gift-03': '霜紫礼盒',
};

function GiftDialog({ children, giftId, title, onCancel, prizeId }: {
  children: ReactNode; giftId: GiftId; title: string; onCancel: () => void; prizeId?: PrizeId;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reveal = Boolean(prizeId);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);
  return (
    <dialog className="gold-dialog" data-gift={giftId} data-reveal={reveal} data-prize={prizeId} ref={ref}
      aria-labelledby="gold-dialog-title" aria-describedby={reveal ? undefined : 'gold-choice-note'} onCancel={event => {
        event.preventDefault();
        onCancel();
      }}>
      {reveal ? (
        <p className="gold-gift-status">神秘礼物 <span aria-hidden="true">·</span> 已揭晓</p>
      ) : (
        <span className="gold-gift-seal" aria-hidden="true">
          <LockKeyhole />
          <Sparkles />
        </span>
      )}
      <h2 id="gold-dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

function GiftReveal({ choice, close }: { choice: GiftChoice; close: () => void }) {
  const [missingImage, setMissingImage] = useState(false);
  const { giftId, prizeId } = choice;
  const gift = prizes[prizeId];
  return (
    <GiftDialog giftId={giftId} prizeId={prizeId} title={gift.title} onCancel={close}>
      <figure className="gold-gift-photo">
        {missingImage ? <figcaption>礼物图片暂时无法显示</figcaption> : (
          <img src={`${import.meta.env.BASE_URL}${gift.image}`} alt={gift.imageAlt} width={800} height={800}
            onError={() => setMissingImage(true)} />
        )}
      </figure>
      <p className="gold-gift-message">{gift.blessing}</p>
      <button type="button" className="scene-button" onClick={close}>
        <ArrowLeft aria-hidden="true" /> 回到圣诞树
      </button>
    </GiftDialog>
  );
}

export default function GiftJourneyPanel({ journey, sceneAvailable, select, confirm, ice }: {
  journey: ReturnType<typeof useGiftJourney>;
  sceneAvailable: boolean;
  select: (gift: GiftId) => void;
  confirm: () => void;
  ice: boolean;
}) {
  const { openingGift, openingStage, lockedGift, pendingGift, reveal, busy, storageError } = journey;
  return (
    <>
      {openingGift ? (
        <div className="gold-opening" role="status" data-opening-stage={openingStage}>
          <Sparkles aria-hidden="true" />
          <p>礼盒正在打开</p>
          <span>{ice && openingStage === 'light' ? '冰蓝色的光从盒中溢出' : openingText[openingStage]}</span>
        </div>
      ) : (
        <section className={sceneAvailable ? 'gold-gifts gold-gifts--keyboard' : 'gold-gifts'} aria-label="圣诞礼盒">
          <p>{lockedGift ? '你的圣诞礼物' : '选一份圣诞礼物'}</p>
          <div className="gold-gift-buttons">
            {giftIds.map(id => {
              const label = ice ? iceBoxLabels[id] : goldBoxLabels[id];
              return (
                <button key={id} type="button" className="scene-button" disabled={Boolean(lockedGift && lockedGift !== id)}
                  data-selected={lockedGift === id} onClick={() => select(id)}>
                  <Gift aria-hidden="true" />{lockedGift === id ? `查看${label}` : label}
                </button>
              );
            })}
          </div>
          {!pendingGift && storageError && <p className="gold-error" role="status">{storageError}</p>}
        </section>
      )}
      {pendingGift && (
        <GiftDialog giftId={pendingGift} title="神秘礼物" onCancel={journey.cancel}>
          <p className="gold-gift-prompt" id="gold-choice-note">三个礼物，只能选一个哦。</p>
          {storageError && <p className="gold-error" role="alert">{storageError}</p>}
          <div className="gold-dialog-actions">
            <button type="button" className="scene-button" disabled={busy} onClick={journey.cancel}>再看看</button>
            <button type="button" className="scene-button gold-primary" disabled={busy} onClick={confirm}>
              {busy ? '正在确认…' : '揭开惊喜'}
            </button>
          </div>
        </GiftDialog>
      )}
      {reveal && <GiftReveal key={reveal.prizeId} choice={reveal} close={journey.closeReveal} />}
    </>
  );
}
