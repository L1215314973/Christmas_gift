export const giftIds = ['gift-01', 'gift-02', 'gift-03'] as const;
export type GiftId = (typeof giftIds)[number];
export type SceneTarget = GiftId | 'star' | 'ornament' | 'tree';
export type OpeningStage = 'approach' | 'shake' | 'ribbon' | 'lid' | 'light' | 'stars';

export const goldBoxLabels: Record<GiftId, string> = {
  'gift-01': '酒红礼盒', 'gift-02': '香槟金礼盒', 'gift-03': '松绿礼盒',
};

const prizeIds = ['snacks', 'cookies', 'dessert'] as const;
export type PrizeId = (typeof prizeIds)[number];
export type GiftDraw = Record<GiftId, PrizeId>;
export type GiftChoice = { giftId: GiftId; prizeId: PrizeId };

export const prizes: Record<PrizeId, { title: string; image: string; imageAlt: string; blessing: string }> = {
  snacks: {
    title: '脆升升零食礼包',
    image: 'images/gifts/crisp-snack-pack.jpg', imageAlt: '脆升升和 Pingu 联名的红色圣诞零食礼包',
    blessing: '找一部想看的电影，拆一包最想吃的零食。\n今晚就窝在被子里，咔嚓咔嚓过圣诞。',
  },
  cookies: {
    title: '圣诞曲奇礼盒',
    image: 'images/gifts/christmas-cookies.jpg', imageAlt: '圣诞老人包装旁摆着一盒九宫格曲奇',
    blessing: '给曲奇配一杯热饮，挑块最喜欢的先尝。\n愿你有一个暖乎乎的圣诞夜。',
  },
  dessert: {
    title: '随机甜品',
    image: 'images/gifts/surprise-dessert.webp', imageAlt: '奶油色礼盒里的莓果挞、巧克力慕斯和奶油小蛋糕',
    blessing: '给你的圣诞留了一点甜。\n至于是哪一款，就等收到时再揭晓吧。',
  },
};

export function shuffleGifts(): GiftDraw {
  const order = [...prizeIds];
  for (let i = order.length - 1; i > 0; i--) {
    const pick = Math.floor(Math.random() * (i + 1));
    [order[i], order[pick]] = [order[pick], order[i]];
  }
  return { 'gift-01': order[0], 'gift-02': order[1], 'gift-03': order[2] };
}

export function isGiftId(value: unknown): value is GiftId {
  return giftIds.some(id => id === value);
}

export function isPrizeId(value: unknown): value is PrizeId {
  return prizeIds.some(id => id === value);
}
